import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type Server as NetServer, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { HANDSHAKE_PREFIX } from './constants';
import { createCompanionMcpServer, type CompanionServerOptions } from './server';

// El extremo de la app del conector local: un pipe con nombre (Windows) o un
// socket de dominio (Linux) en el que el puente (`bridge.ts`) se conecta y por
// el que pasa el MCP por stdio tal cual, línea a línea.
//
// Por qué un pipe y no abrir la base desde otro proceso: así las herramientas
// corren en el main, sobre la única conexión a la base y por la puerta de
// escritura (ver `server.ts`).
//
// Seguridad: el nombre es aleatorio en cada arranque y, además, lo primero
// que manda el puente es un secreto de un solo arranque. Quien no lo sepa no
// llega al MCP: la conexión se cierra sin leer nada más. El secreto solo lo
// conoce el proceso que lanza la app (fase 2), por su entorno.

export { HANDSHAKE_PREFIX };
const HANDSHAKE_MAX_BYTES = 256;
const HANDSHAKE_TIMEOUT_MS = 5_000;

export interface CompanionConnector {
  /** Dónde se conecta el puente. */
  readonly address: string;
  /** El secreto de este arranque. No se registra en ningún log. */
  readonly token: string;
  /** Conexiones abiertas ahora mismo. */
  connections(): number;
  close(): Promise<void>;
}

export interface StartConnectorOptions extends CompanionServerOptions {
  /** Para los tests; por defecto, uno aleatorio. */
  readonly address?: string;
}

export function defaultConnectorAddress(): string {
  const name = `afterplay-companion-${randomBytes(12).toString('hex')}`;
  return process.platform === 'win32' ? `\\\\.\\pipe\\${name}` : join(tmpdir(), `${name}.sock`);
}

function sameToken(given: string, expected: string): boolean {
  const a = Buffer.from(given, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Lee la primera línea (el saludo con el secreto). Devuelve lo que llegó
 * detrás, que ya es MCP, o null si el saludo no vale.
 */
function readHandshake(socket: Socket, token: string): Promise<Buffer | null> {
  return new Promise((resolve) => {
    let buffered = Buffer.alloc(0);
    const finish = (rest: Buffer | null): void => {
      // Parado YA: sin oyente de 'data', lo que llegase antes de que el
      // transporte MCP se enganche se perdería.
      socket.pause();
      clearTimeout(timer);
      socket.off('data', onData);
      socket.off('close', onClose);
      resolve(rest);
    };
    const onData = (chunk: Buffer): void => {
      buffered = Buffer.concat([buffered, chunk]);
      const newline = buffered.indexOf(0x0a);
      if (newline === -1) {
        if (buffered.length > HANDSHAKE_MAX_BYTES) finish(null);
        return;
      }
      const line = buffered.subarray(0, newline).toString('utf8').replace(/\r$/, '');
      const ok =
        line.startsWith(HANDSHAKE_PREFIX) && sameToken(line.slice(HANDSHAKE_PREFIX.length), token);
      finish(ok ? buffered.subarray(newline + 1) : null);
    };
    const onClose = (): void => finish(null);
    const timer = setTimeout(() => finish(null), HANDSHAKE_TIMEOUT_MS);
    socket.on('data', onData);
    socket.on('close', onClose);
  });
}

/**
 * Arranca el conector. Solo se llama con Talk encendido (`manager.ts`); el
 * servidor MCP además vuelve a preguntar en cada llamada.
 */
export function startCompanionConnector(
  options: StartConnectorOptions,
): Promise<CompanionConnector> {
  const address = options.address ?? defaultConnectorAddress();
  const token = randomBytes(32).toString('hex');
  const open = new Set<Socket>();

  const server: NetServer = createServer((socket) => {
    open.add(socket);
    socket.on('close', () => open.delete(socket));
    socket.on('error', () => socket.destroy());
    void readHandshake(socket, token).then(async (rest) => {
      if (rest === null) {
        socket.destroy();
        return;
      }
      if (rest.length > 0) socket.unshift(rest);
      const mcp = createCompanionMcpServer(options);
      const transport = new StdioServerTransport(socket, socket);
      socket.on('close', () => void mcp.close());
      try {
        await mcp.connect(transport);
        socket.resume();
      } catch {
        socket.destroy();
      }
    });
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(address, () => {
      server.off('error', reject);
      resolve({
        address,
        token,
        connections: () => open.size,
        close: () =>
          new Promise<void>((done) => {
            for (const socket of open) socket.destroy();
            server.close(() => done());
          }),
      });
    });
  });
}

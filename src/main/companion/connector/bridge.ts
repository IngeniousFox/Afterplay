import { CONNECTOR_NAME, HANDSHAKE_PREFIX } from './constants';
import type { CompanionConnector } from './pipe';

// El puente de stdio del conector: lo que Claude Code arranca como servidor
// MCP «stdio» (fase 2). No abre la base ni sabe nada de Afterplay: se conecta
// al pipe de la app, manda el saludo con el secreto y copia bytes en los dos
// sentidos. Así el servidor de verdad corre en el main (ver `server.ts`).
//
// Es un texto y no un fichero del build a propósito: se ejecuta con el propio
// ejecutable de la app en modo Node (`ELECTRON_RUN_AS_NODE=1 <exe> -e …`), sin
// una entrada más en electron-vite ni nada que empaquetar. Depende de que el
// fusible `RunAsNode` de Electron siga activo (lo está: el proyecto no toca
// los fusibles); si algún día se apaga, el puente tendrá que ser un fichero.

export const ADDRESS_ENV = 'AFTERPLAY_TALK_ADDRESS';
export const TOKEN_ENV = 'AFTERPLAY_TALK_TOKEN';

// Una sola línea: viaja como argumento de la línea de órdenes.
export const BRIDGE_SOURCE = [
  "const net = require('node:net');",
  `const address = process.env.${ADDRESS_ENV};`,
  `const token = process.env.${TOKEN_ENV};`,
  "if (!address || !token) { process.stderr.write('afterplay bridge: not configured\\n'); process.exit(2); }",
  'const socket = net.connect(address, () => {',
  `  socket.write(${JSON.stringify(HANDSHAKE_PREFIX)} + token + '\\n');`,
  '  process.stdin.pipe(socket);',
  '  socket.pipe(process.stdout);',
  '});',
  "socket.on('error', (error) => { process.stderr.write('afterplay bridge: ' + error.message + '\\n'); process.exit(1); });",
  "socket.on('close', () => process.exit(0));",
  "process.stdin.on('end', () => socket.end());",
].join(' ');

export interface ConnectorLaunchSpec {
  /** Nombre del servidor en la configuración MCP (las herramientas serán `mcp__afterplay__<tool>`). */
  readonly name: string;
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}

/**
 * Cómo arrancar el puente para un conector en marcha: lo que la fase 2 pondrá
 * en el `--mcp-config` de Claude Code (`{ "mcpServers": { [name]: { command,
 * args, env } } }`, con `--strict-mcp-config`). `execPath` es el ejecutable
 * de la app (o `node` en los tests).
 */
export function connectorLaunchSpec(
  connector: Pick<CompanionConnector, 'address' | 'token'>,
  execPath: string = process.execPath,
): ConnectorLaunchSpec {
  return {
    name: CONNECTOR_NAME,
    command: execPath,
    args: ['-e', BRIDGE_SOURCE],
    env: {
      ELECTRON_RUN_AS_NODE: '1',
      [ADDRESS_ENV]: connector.address,
      [TOKEN_ENV]: connector.token,
    },
  };
}

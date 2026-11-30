import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import type { QueryContext } from '../../db/v2/queries/common/context';
import { listCompanionTools, runCompanionTool } from '../tools/registry';
import { CONNECTOR_NAME, CONNECTOR_VERSION } from './constants';

// El servidor MCP del compañero (AFTERPLAY-2.0.md §15.10). Expone EXACTAMENTE
// el registro de herramientas (`tools/registry.ts`) y nada más: ni recursos,
// ni prompts, ni muestreo. Cualquier otra herramienta se rechaza.
//
// Corre DENTRO del proceso main de la app, sobre la misma conexión a
// `Afterplay2.db` que usa todo lo demás (§8.9): no hay un segundo proceso que
// abra la base, así que no hace falta ningún candado ni suposición sobre WAL;
// las escrituras del cuaderno pasan por la misma puerta (§8.6) y suben con el
// sync como cualquier otra. Al Claude Code que lance la fase 2 le llega por
// un puente de stdio (`bridge.ts`) que solo copia bytes.

export { CONNECTOR_NAME, CONNECTOR_VERSION };

export interface CompanionServerOptions {
  /** El contexto de consultas de la app (o el de un test). */
  readonly ctx: () => QueryContext;
  /**
   * ¿Sigue Talk encendido? Se pregunta en cada llamada: si se apaga con una
   * conversación abierta, las herramientas dejan de responder en el acto.
   */
  readonly isEnabled: () => boolean;
  /**
   * ¿Puede hacer cosas en Afterplay (el ajuste de las manos)? Se pregunta en
   * cada llamada; sin la opción, sí. Apagado, esas herramientas no existen.
   */
  readonly actionsEnabled?: () => boolean;
  /** La cuenta de las manos del turno en marcha (el freno); sin ella, sin freno. */
  readonly brake?: () => { count: number };
}

const INSTRUCTIONS =
  "Afterplay's companion tools. Look things up in the player's real library instead of guessing, keep your notebook about the player up to date, and record every call you make about whether they will like a game. These are the only tools you have.";

export function createCompanionMcpServer(options: CompanionServerOptions): Server {
  const server = new Server(
    { name: CONNECTOR_NAME, version: CONNECTOR_VERSION },
    { capabilities: { tools: {} }, instructions: INSTRUCTIONS },
  );

  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: options.isEnabled()
      ? listCompanionTools({ actions: options.actionsEnabled?.() ?? true })
      : [],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    if (!options.isEnabled()) {
      return {
        content: [{ type: 'text', text: 'Talk is turned off on this PC.' }],
        isError: true,
      };
    }
    const outcome = await runCompanionTool(
      options.ctx(),
      request.params.name,
      request.params.arguments,
      { actions: options.actionsEnabled?.() ?? true, brake: options.brake?.() },
    );
    return { content: [{ type: 'text', text: outcome.text }], isError: !outcome.ok };
  });

  return server;
}

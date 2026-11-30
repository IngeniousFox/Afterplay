import { z } from 'zod';
import type { QueryContext } from '../../db/v2/queries/common/context';
import { LIBRARY_TOOLS } from './library';
import { NOTEBOOK_TOOLS } from './notebook';
import { WORLD_TOOLS } from './world';
import { ToolFailure, type CompanionTool, type ToolOutcome } from './types';

// EL registro de herramientas del compañero: lo único que ven los dos motores
// y el conector MCP. Añadir una herramienta es añadirla aquí; el conector no
// puede exponer nada que no esté en esta lista.

export const COMPANION_TOOLS: readonly CompanionTool[] = [
  ...LIBRARY_TOOLS,
  ...WORLD_TOOLS,
  ...NOTEBOOK_TOOLS,
] as unknown as readonly CompanionTool[];

/**
 * Tope de la salida de una herramienta, en caracteres de JSON. Va al contexto
 * de un modelo: Claude Code guarda en disco las respuestas de más de 50.000
 * caracteres y avisa a partir de 10.000 tokens (32.000 caracteres son unos 8.000). Las listas ya vienen acotadas;
 * esto es la red de seguridad.
 */
export const TOOL_OUTPUT_MAX_CHARS = 32_000;

const byName = new Map(COMPANION_TOOLS.map((tool) => [tool.name, tool]));

export const getCompanionTool = (name: string): CompanionTool | undefined => byName.get(name);

export interface ToolListing {
  readonly name: string;
  readonly description: string;
  /** JSON Schema (draft 2020-12) de la entrada: siempre `type: "object"`. */
  readonly inputSchema: { type: 'object' } & Record<string, unknown>;
}

/** El registro en la forma que piden la API de mensajes y MCP. */
export function listCompanionTools(): ToolListing[] {
  return COMPANION_TOOLS.map((tool) => {
    const schema = z.toJSONSchema(tool.input, { io: 'input' }) as Record<string, unknown>;
    delete schema.$schema;
    return {
      name: tool.name,
      description: tool.description,
      inputSchema: { ...schema, type: 'object' },
    };
  });
}

const fail = (
  code: Extract<ToolOutcome, { ok: false }>['error']['code'],
  message: string,
): ToolOutcome => ({
  ok: false,
  error: { code, message },
  text: JSON.stringify({ error: code, message }),
});

/**
 * Valida la entrada, ejecuta la herramienta y devuelve su salida y su texto
 * JSON. Nunca lanza: un nombre desconocido, una entrada inválida o un fallo
 * esperado vuelven como error que el modelo puede leer. Un fallo inesperado
 * vuelve como `internal_error` sin detalles internos.
 */
export async function runCompanionTool(
  ctx: QueryContext,
  name: string,
  rawInput: unknown,
): Promise<ToolOutcome> {
  const tool = byName.get(name);
  if (!tool) return fail('unknown_tool', `There is no tool called "${name}".`);
  const parsed = tool.input.safeParse(rawInput ?? {});
  if (!parsed.success) {
    const message = parsed.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || '(input)'}: ${issue.message}`)
      .join('; ');
    return fail('invalid_input', message);
  }
  let output: unknown;
  try {
    output = await tool.handler(ctx, parsed.data);
  } catch (error) {
    if (error instanceof ToolFailure) return fail(error.code, error.message);
    console.warn(`[companion] la herramienta ${name} falló:`, error);
    return fail('internal_error', `The tool "${name}" failed. Try again or continue without it.`);
  }
  const text = JSON.stringify(output);
  if (text.length > TOOL_OUTPUT_MAX_CHARS) {
    return fail('output_too_large', `The answer of "${name}" was too long. Ask for fewer items.`);
  }
  return { ok: true, output, text };
}

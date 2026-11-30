import type { z } from 'zod';
import type { QueryContext } from '../../db/v2/queries/common/context';

// Una herramienta del compañero: lo mismo para los dos motores (API y Claude
// Code local vía el conector MCP) y, más adelante, para un conector de la app
// de Claude. Recibe el contexto de consultas y una entrada ya validada, y
// devuelve un objeto JSON compacto. Las de la base son síncronas; las del
// catálogo salen a la red y devuelven una promesa (todos los que las llaman
// esperan: `runCompanionTool` es asíncrona).

/**
 * Lo que una herramienta puede escribir: el cuaderno y, las «manos»
 * (`hands.ts`), el Plan y las notas de un juego, siempre con Deshacer.
 */
export type ToolWriteScope = 'none' | 'notebook_notes' | 'notebook_calls' | 'plan' | 'game_notes';

export interface CompanionTool<TInput extends z.ZodObject = z.ZodObject> {
  /** snake_case, único. Es el nombre que ve el modelo. */
  readonly name: string;
  /** Escrita para el modelo: qué hace, cuándo usarla y qué NO hace. */
  readonly description: string;
  /** Entrada. Objeto estricto: las claves desconocidas se rechazan. */
  readonly input: TInput;
  readonly writes: ToolWriteScope;
  /**
   * Con la API, esquema estricto (de serie, sí). La API admite como mucho 20
   * herramientas estrictas y 24 opcionales por petición: las de consulta
   * fuera de la base van sin él (Zod valida igual al ejecutar).
   */
  readonly strict?: boolean;
  /**
   * Una de las «manos» (hacer cosas en Afterplay o proponerlas): solo existe
   * con el ajuste «Let it do things in Afterplay» encendido.
   */
  readonly hands?: boolean;
  readonly handler: (ctx: QueryContext, input: z.output<TInput>) => unknown;
}

/** Un fallo esperado (no existe, no está vivo…): se devuelve al modelo tal cual. */
export class ToolFailure extends Error {
  constructor(
    readonly code: 'not_found' | 'conflict' | 'unavailable',
    message: string,
  ) {
    super(message);
    this.name = 'ToolFailure';
  }
}

export type ToolErrorCode =
  | 'unknown_tool'
  | 'invalid_input'
  | 'not_found'
  | 'conflict'
  | 'unavailable'
  | 'output_too_large'
  | 'internal_error';

export type ToolOutcome =
  | { readonly ok: true; readonly output: unknown; readonly text: string }
  | {
      readonly ok: false;
      readonly error: { readonly code: ToolErrorCode; readonly message: string };
      readonly text: string;
    };

/** Ayuda de tipos: conserva la relación entre la entrada y el handler. */
export const defineTool = <TInput extends z.ZodObject>(
  tool: CompanionTool<TInput>,
): CompanionTool<TInput> => tool;

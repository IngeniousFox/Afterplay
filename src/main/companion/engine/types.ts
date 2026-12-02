import type {
  TalkApiModel,
  TalkEngine,
  TalkErrorReason,
  TalkEvent,
  TalkImage,
  TalkUsage,
} from '../../../shared/companion';
import type { TalkConversation, TalkMessage } from '../../db/v2/queries/companion';
import type { TalkToolUse } from '../../db/v2/schema';
import type { TurnContext } from './systemPrompt';

// La interfaz común de los dos motores del compañero (§15.10). El servicio
// (`service.ts`) guarda los mensajes y reparte los eventos; un motor solo
// habla con su modelo, ejecuta (o deja ejecutar) las herramientas y cuenta lo
// que pasa.

/** Un evento sin los campos que pone el servicio. */
export type EngineEvent = TalkEvent extends infer E
  ? E extends TalkEvent
    ? Omit<E, 'conversationId' | 'turnId'>
    : never
  : never;

export interface TurnInput {
  readonly conversation: TalkConversation;
  /** Los mensajes anteriores de la conversación, en orden (sin el de ahora). */
  readonly history: readonly TalkMessage[];
  readonly userText: string;
  readonly game: { readonly id: string; readonly title: string } | null;
  /** Hoy, en la zona del PC (`YYYY-MM-DD`). */
  readonly today: string;
  /** El día de juego de ahora (de 06:00 a 06:00): antes de las 06:00, el de ayer. */
  readonly playDay?: string;
  /** Pronósticos que resultaron fallidos y de los que aún no se habló. */
  readonly followUps?: TurnContext['followUps'];
  /** Solo en el primer turno de una charla: «cómo estás ahora» (`snapshot.ts`). */
  readonly snapshot?: TurnContext['snapshot'];
  /** Puede buscar en la web en este turno (el ajuste de Talk al empezarlo). */
  readonly webSearch: boolean;
  /**
   * Puede hacer cosas en Afterplay (las manos) en este turno. Sin el campo,
   * sí (el ajuste viene encendido de serie).
   */
  readonly actions?: boolean;
  /** Las imágenes que manda el jugador con este mensaje, en su orden. */
  readonly images?: readonly TalkImage[];
  /**
   * Los bytes (base64) de una imagen guardada, de este turno o del historial;
   * null si el fichero ya no está.
   */
  readonly loadImage?: (image: TalkImage) => string | null;
  readonly signal: AbortSignal;
  readonly emit: (event: EngineEvent) => void;
}

export interface TurnOutput {
  /** El texto del asistente, entero. */
  readonly text: string;
  readonly toolsUsed: TalkToolUse[];
  readonly notesUsed: string[];
  readonly usage: TalkUsage | null;
  readonly model: string | null;
  /** Solo el motor local: la sesión del CLI y cuántos mensajes ha visto tras este turno (sin contar la respuesta). */
  readonly cliSessionId?: string;
}

/** Un fallo con su motivo. El texto parcial (si lo hubo) se guarda igual. */
export class TurnError extends Error {
  constructor(
    readonly reason: TalkErrorReason,
    message: string,
    readonly partialText = '',
  ) {
    super(message);
    this.name = 'TurnError';
  }
}

/** El turno se canceló (la persona, Talk apagado o la app cerrándose). */
export class TurnCancelled extends Error {
  constructor(readonly partialText = '') {
    super('cancelled');
    this.name = 'TurnCancelled';
  }
}

export interface CompanionEngine {
  readonly kind: TalkEngine;
  /** Lanza `TurnError` (o lo que sea, que el servicio trata como `engine_failed`). */
  runTurn(input: TurnInput): Promise<TurnOutput>;
}

export type { TalkApiModel };

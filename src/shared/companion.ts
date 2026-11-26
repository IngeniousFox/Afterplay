// El compañero «Talk» (AFTERPLAY-2.0.md §7.4 «Compañero» y §15.10): claves,
// tipos de lo que viaja por IPC y el ajuste por PC. Sin dependencias: lo
// importan el esquema, el main y, más adelante, el renderer.

// ── Claves estables (se guardan en la base; la etiqueta es cosa de la UI) ───

/** Sección del cuaderno: qué te engancha / qué te cansa / dónde estás ahora. */
export const NOTEBOOK_SECTIONS = ['pulls_you_in', 'wears_you_out', 'where_you_are'] as const;
export type NotebookSection = (typeof NOTEBOOK_SECTIONS)[number];

/** De dónde salió una nota: una conversación, tus sesiones o tú. */
export const NOTE_ORIGINS = ['talk', 'sessions', 'user'] as const;
export type NoteOrigin = (typeof NOTE_ORIGINS)[number];

/** Un pronóstico: te va a gustar / no te va a gustar / no lo sé. */
export const CALL_STANCES = ['will_like', 'wont_like', 'unsure'] as const;
export type CallStance = (typeof CALL_STANCES)[number];

export const CALL_RESOLUTIONS = ['open', 'right', 'wrong'] as const;
export type CallResolution = (typeof CALL_RESOLUTIONS)[number];

/** Con qué se habla: el Claude Code de este PC o la clave de API. */
export const TALK_ENGINES = ['local-claude', 'api-key'] as const;
export type TalkEngine = (typeof TALK_ENGINES)[number];

export const TALK_MESSAGE_ROLES = ['user', 'assistant'] as const;
export type TalkMessageRole = (typeof TALK_MESSAGE_ROLES)[number];

/** Modelos que admite el motor de API. El primero es el de serie. */
export const TALK_API_MODELS = [
  'claude-opus-5-5',
  'claude-fable-5-2',
  'claude-sonnet-5-5',
] as const;
export type TalkApiModel = (typeof TALK_API_MODELS)[number];

// ── Límites de texto (lo que cabe en una nota o en una línea) ───────────────

export const NOTE_TEXT_MAX = 280;
export const ORIGIN_DETAIL_MAX = 80;
export const CALL_STATEMENT_MAX = 240;
export const CALL_RESOLUTION_TEXT_MAX = 240;
export const CALL_TITLE_MAX = 200;

// ── Lo que se lee ───────────────────────────────────────────────────────────

export type NotebookNote = {
  id: string;
  text: string;
  section: NotebookSection;
  originKind: NoteOrigin;
  originDetail: string | null;
  originAt: Date;
  createdAt: Date;
  updatedAt: Date;
  /** «Antes del <replacedAt> decía …». Un solo nivel. */
  previousText: string | null;
  replacedAt: Date | null;
  /** «¿Sigue siendo verdad?»: la última vez que se confirmó. */
  confirmedAt: Date | null;
};

export type NotebookCall = {
  id: string;
  /** Null si el juego no está (o ya no está) en la biblioteca. */
  gameId: string | null;
  gameTitle: string;
  /** `igdb:<id>` o `steam:<appid>`, si se conocía. */
  externalId: string | null;
  stance: CallStance;
  statement: string;
  madeAt: Date;
  resolution: CallResolution;
  resolvedAt: Date | null;
  resolutionText: string | null;
  /** La nota que se reescribió por este pronóstico, si sigue viva. */
  rewrittenNoteId: string | null;
};

// ── El ajuste Talk (por PC, NO sincroniza) ──────────────────────────────────

export type TalkSettings = {
  /** Interruptor maestro. Apagado de serie. */
  enabled: boolean;
  engine: TalkEngine;
  /** Solo para el motor de API. */
  apiModel: TalkApiModel;
};

export const TALK_SETTINGS_DEFAULTS: TalkSettings = {
  enabled: false,
  engine: 'local-claude',
  apiModel: 'claude-opus-5-5',
};

const isOneOf = <T extends string>(values: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && (values as readonly string[]).includes(value);

/**
 * Lo guardado, saneado: cualquier valor ausente o desconocido (un config.json
 * editado a mano, o escrito por una versión futura) vuelve a su valor de
 * serie. Nunca enciende Talk por accidente: solo `true` exacto lo enciende.
 */
export function sanitizeTalkSettings(raw: unknown): TalkSettings {
  const value = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    enabled: value.enabled === true,
    engine: isOneOf(TALK_ENGINES, value.engine) ? value.engine : TALK_SETTINGS_DEFAULTS.engine,
    apiModel: isOneOf(TALK_API_MODELS, value.apiModel)
      ? value.apiModel
      : TALK_SETTINGS_DEFAULTS.apiModel,
  };
}

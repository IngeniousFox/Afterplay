// El compañero «Talk» (AFTERPLAY-2.0.md §7.4 «Compañero» y §15.10): claves,
// tipos de lo que viaja por IPC y el ajuste por PC. Sin dependencias: lo
// importan el esquema, el main y, más adelante, el renderer.

import { foldText } from './talkSearch';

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

/** Quién resolvió un pronóstico: la regla de lo jugado, el modelo o la persona. */
export const CALL_RESOLVERS = ['rule', 'model', 'user'] as const;
export type CallResolver = (typeof CALL_RESOLVERS)[number];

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

/**
 * El modelo del motor local: `default` no pasa `--model` y deja que elija el
 * propio Claude Code (lo de siempre); los demás van con su nombre completo,
 * que `--model` admite según la referencia del CLI.
 */
export const TALK_LOCAL_MODELS = ['default', ...TALK_API_MODELS] as const;
export type TalkLocalModel = (typeof TALK_LOCAL_MODELS)[number];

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
  /** Quién lo resolvió (null mientras está abierto). */
  resolvedBy: CallResolver | null;
  /** Cuándo se habló del fallo en una conversación. */
  followedUpAt: Date | null;
  /** Abierto y sin jugarse en un año: fuera de la cuenta. */
  notPlayedSince: boolean;
};

// ── El ajuste Talk (por PC, NO sincroniza) ──────────────────────────────────

export type TalkSettings = {
  /** Interruptor maestro. Apagado de serie. */
  enabled: boolean;
  engine: TalkEngine;
  /** Solo para el motor de API. */
  apiModel: TalkApiModel;
  /** Solo para el motor local (Claude Code). */
  localModel: TalkLocalModel;
  /**
   * Puede buscar en la web y abrir páginas (los dos motores). Encendido de
   * serie: lo que sale es lo que busca y las direcciones que abre.
   */
  webSearch: boolean;
  /**
   * Puede hacer cosas en Afterplay que se deshacen (apuntar en el Plan, fijar
   * en Up next, añadir a las notas de un juego) y proponer cambios de estado.
   * Encendido de serie.
   */
  actions: boolean;
};

export const TALK_SETTINGS_DEFAULTS: TalkSettings = {
  enabled: false,
  engine: 'local-claude',
  apiModel: 'claude-opus-5-5',
  localModel: 'default',
  webSearch: true,
  actions: true,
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
    localModel: isOneOf(TALK_LOCAL_MODELS, value.localModel)
      ? value.localModel
      : TALK_SETTINGS_DEFAULTS.localModel,
    // Solo `false` exacto la apaga: lo ausente o raro vuelve al de serie.
    webSearch: value.webSearch === false ? false : TALK_SETTINGS_DEFAULTS.webSearch,
    actions: value.actions === false ? false : TALK_SETTINGS_DEFAULTS.actions,
  };
}

// ── Conversaciones y motores (fase 2) ───────────────────────────────────────

/** Por qué no salió un turno, en palabras que la interfaz traduce. */
export const TALK_ERROR_REASONS = [
  'talk_off',
  'busy',
  'not_found',
  'empty',
  'no_key',
  'bad_key',
  'rate_limited',
  'overloaded',
  'network',
  'refused',
  'too_long',
  'rejected',
  'claude_missing',
  'claude_too_old',
  'claude_unsupported',
  'claude_signed_out',
  'claude_model_rejected',
  'claude_images_unsupported',
  'too_many_images',
  'image_missing',
  'connector_failed',
  'engine_failed',
] as const;

/**
 * Desde qué versión del Claude Code de este PC se le mandan imágenes: la
 * comprobada con una prueba real (entrega 3, entrada `stream-json` con un
 * bloque de imagen y `--resume` después). Las anteriores pueden admitirlo,
 * pero no está comprobado: se dice en vez de mandar a medias.
 */
export const CLAUDE_IMAGES_MIN_VERSION = '2.1.322';
export type TalkErrorReason = (typeof TALK_ERROR_REASONS)[number];

export type TalkUsage = {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  /** Solo el motor local lo da (estimación del propio Claude Code). */
  costUsd: number | null;
};

type TalkEventBase = { conversationId: string; turnId: string };

/** Lo que va pasando en un turno, en orden. Siempre acaba en done, cancelled o error. */
export type TalkEvent = TalkEventBase &
  (
    | { type: 'started'; engine: TalkEngine }
    /** El modelo que contesta, en cuanto se sabe (el motor local lo lee de la línea init). */
    | { type: 'model'; model: string }
    | { type: 'text'; delta: string }
    /**
     * Lo escrito hasta ahora fue «entre herramientas» (vino una herramienta
     * detrás): no es la respuesta y se quita de lo que se ve en vivo.
     */
    | { type: 'discard' }
    /** `games` y `outside`: como en `TalkToolRecord`; ausentes si no hay. */
    | {
        type: 'tool';
        tool: string;
        summary: string;
        ok: boolean;
        games?: TalkToolGame[];
        outside?: TalkOutsideGame;
        shown?: TalkShownGame[];
        action?: TalkAction;
      }
    | { type: 'note'; kind: 'used' | 'added' | 'rewritten' | 'removed'; noteId: string }
    | { type: 'call'; kind: 'recorded' | 'resolved'; callId: string }
    | { type: 'done'; messageId: string; usage: TalkUsage | null }
    | { type: 'cancelled'; messageId: string | null }
    | { type: 'error'; reason: TalkErrorReason; message: string }
  );

export type LocalClaudeState =
  | { state: 'found'; version: string }
  | { state: 'missing' }
  | { state: 'too_old'; version: string; minimum: string }
  | { state: 'unsupported'; detail: string }
  | { state: 'signed_out'; version: string };

/**
 * El motor que contesta de verdad (REC-H12, TLK-H19): el elegido, salvo que no
 * pueda contestar y el otro sí. Así un perfil nuevo (de serie, Claude Code) con
 * la clave de la API puesta y sin Claude Code instalado habla con la clave en
 * vez de quedarse en «Chosen, not ready yet». Sin saber aún cómo está el
 * Claude Code de este PC (`local` null), el elegido.
 */
export const effectiveTalkEngine = (
  chosen: TalkEngine,
  apiKeyPresent: boolean,
  local: LocalClaudeState | null,
): TalkEngine => {
  if (local === null) return chosen;
  const localReady = local.state === 'found';
  if (chosen === 'local-claude' && !localReady && apiKeyPresent) return 'api-key';
  if (chosen === 'api-key' && !apiKeyPresent && localReady) return 'local-claude';
  return chosen;
};

export type TalkStatus = {
  enabled: boolean;
  /** El elegido en Settings. */
  engine: TalkEngine;
  /** El que contesta ahora (`effectiveTalkEngine`): puede no ser el elegido. */
  engineInUse: TalkEngine;
  apiModel: TalkApiModel;
  localModel: TalkLocalModel;
  apiKeyPresent: boolean;
  /** null mientras no se ha mirado (Talk apagado no mira nada). */
  localClaude: LocalClaudeState | null;
};

/**
 * La carátula de una charla en la lista: la del juego del que trata. Uno de
 * Afterplay va por su id (la app ya tiene su carátula); uno de fuera, con la
 * portada del catálogo si se supo.
 */
export type TalkCover = { gameId: string | null; title: string; coverUrl: string | null };

/**
 * De qué juego trata una charla, para su carátula: el suyo si nació de un
 * juego; si no, el de fuera por el que se preguntó (el primero que nombró, con
 * la portada que trajo al ponerlo delante); si no, el primero que el compañero
 * puso delante (`show_games`); y si no puso ninguno, el primero que miró.
 * `replies` son los registros de herramientas de sus respuestas, en el orden
 * de la charla. Null si la charla no ha tocado ningún juego.
 */
export function talkCoverOf(
  own: { id: string; title: string } | null,
  replies: readonly (readonly Pick<TalkToolRecord, 'games' | 'outside' | 'shown'>[])[],
): TalkCover | null {
  if (own) return { gameId: own.id, title: own.title, coverUrl: null };
  const tools = replies.flat();
  const named = tools.map((tool) => tool.outside?.title.trim() ?? '').find((title) => title !== '');
  if (named) {
    const folded = foldGameTitle(named);
    const shown = tools
      .flatMap((tool) => tool.shown ?? [])
      .find((game) => game.where === 'outside' && foldGameTitle(game.title) === folded);
    return { gameId: null, title: named, coverUrl: shown?.coverUrl ?? null };
  }
  for (const tool of tools) {
    const shown = tool.shown?.[0];
    if (shown) {
      return shown.where === 'outside' || !shown.gameId
        ? { gameId: null, title: shown.title, coverUrl: shown.coverUrl }
        : { gameId: shown.gameId, title: shown.title, coverUrl: null };
    }
  }
  for (const tool of tools) {
    const game = tool.games?.[0];
    if (game) return { gameId: game.id, title: game.title, coverUrl: null };
  }
  return null;
}

export type TalkConversationSummary = {
  id: string;
  title: string;
  createdAt: Date;
  lastActivityAt: Date;
  gameId: string | null;
  /** La carátula de su fila en la lista (null: no ha tocado ningún juego). */
  cover: TalkCover | null;
  engine: TalkEngine;
  model: string | null;
  running: boolean;
};

export type TalkMessageView = {
  id: string;
  position: number;
  role: TalkMessageRole;
  text: string;
  at: Date;
  toolsUsed: TalkToolRecord[] | null;
  notesUsed: string[] | null;
  endedAs: TalkMessageEnding | null;
  /** Las imágenes que mandó el jugador con este mensaje, en su orden. */
  attachments: TalkImageView[] | null;
};

// ── Imágenes (entrega 3) ────────────────────────────────────────────────────
//
// Las cifras salen de la documentación de visión de la API («Vision»,
// platform.claude.com/docs/en/build-with-claude/vision, consultada el
// 2026-11-30): formatos JPEG, PNG, GIF y WebP («Animations are unsupported,
// and only the first frame is used»); como mucho 10 MB por imagen en base64 y
// 8000×8000 px; los modelos de Talk (Claude 4.7 y posteriores) son del nivel
// de alta resolución: lado largo de 2.576 px y 4.784 «visual tokens» (parches
// de 28×28); lo que pasa de eso la API lo reduce. 600 imágenes por petición y,
// con más de 20, ningún lado por encima de 3.000 px.

export const TALK_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;
export type TalkImageType = (typeof TALK_IMAGE_TYPES)[number];

/** El lado largo que procesa la API en los modelos de alta resolución. */
export const TALK_IMAGE_MAX_EDGE = 2_576;
/** Los parches de 28×28 px que procesa como mucho. */
export const TALK_IMAGE_MAX_PATCHES = 4_784;
export const TALK_IMAGE_PATCH = 28;
/** 10 MB en base64 son 7,5 MB de bytes; se deja margen. */
export const TALK_IMAGE_MAX_BYTES = 7_000_000;
/** Imágenes por petición (historial incluido). */
export const TALK_IMAGES_PER_REQUEST = 600;

/** Una imagen guardada (o pendiente de mandar) de una charla. */
export type TalkImage = {
  id: string;
  mediaType: TalkImageType;
  width: number;
  height: number;
  bytes: number;
  /** El fichero, dentro de la carpeta de imágenes de Talk (solo el nombre). */
  fileName: string;
};

/** Una imagen para pintarla: con su dirección local (`afterplay-image:`). */
/**
 * `missing`: el fichero ya no está en este PC (se borró a mano): se dice con
 * una frase en vez de pintar una imagen rota (TLK-H12).
 */
export type TalkImageView = TalkImage & { src: string; missing?: boolean };

/** Lo que se ve en lugar de una imagen de una charla cuyo fichero ya no está. */
export const TALK_IMAGE_MISSING = 'This picture is no longer on this PC.';

/** Añadir una imagen pendiente: la imagen, o por qué no. */
export type TalkAddImageResult =
  | { ok: true; image: TalkImageView }
  | {
      ok: false;
      reason: 'talk_off' | 'not_image' | 'too_large' | 'too_many_pixels';
      message: string;
    };

/**
 * El tamaño al que se manda una imagen: el mismo si cabe; si no, el mayor que
 * conserva la proporción con el lado largo y los parches dentro del límite
 * (para que no la reduzca la API, que la haría peor de leer).
 */
export function talkImageTarget(width: number, height: number): { width: number; height: number } {
  const patches = (w: number, h: number): number =>
    Math.ceil(w / TALK_IMAGE_PATCH) * Math.ceil(h / TALK_IMAGE_PATCH);
  const fits = (w: number, h: number): boolean =>
    Math.max(w, h) <= TALK_IMAGE_MAX_EDGE && patches(w, h) <= TALK_IMAGE_MAX_PATCHES;
  if (fits(width, height)) return { width, height };
  let scale = Math.min(1, TALK_IMAGE_MAX_EDGE / Math.max(width, height));
  scale = Math.min(
    scale,
    Math.sqrt((TALK_IMAGE_MAX_PATCHES * TALK_IMAGE_PATCH ** 2) / (width * height)),
  );
  let w = Math.max(1, Math.floor(width * scale));
  let h = Math.max(1, Math.floor(height * scale));
  // Los parches redondean hacia arriba: se recorta de a poco hasta caber.
  while (!fits(w, h)) {
    scale *= 0.99;
    w = Math.max(1, Math.floor(width * scale));
    h = Math.max(1, Math.floor(height * scale));
  }
  return { width: w, height: h };
}

export type TalkConversationDetail = {
  conversation: TalkConversationSummary;
  messages: TalkMessageView[];
};

/** «Other nights»: cuántas charlas más trae cada «Show more» (TLK-H16). */
export const TALK_LIST_PAGE = 50;
/** El tope de una petición de la lista (cualquier historia de verdad cabe). */
export const TALK_LIST_MAX = 100_000;

export type StartTurnRequest = {
  /** null = conversación nueva. */
  conversationId: string | null;
  text: string;
  /** Solo al empezar una conversación: el juego del que trata. */
  gameId?: string | null;
  /** Las imágenes pendientes que van con el mensaje (ids de `talk:addImage`), en su orden. */
  imageIds?: string[];
  /**
   * «Try again»: si la última pregunta guardada es esta misma y se quedó sin
   * respuesta, se contesta esa y no se guarda otra (TLK-H6).
   */
  retry?: boolean;
};

export type StartTurnResult =
  | { ok: true; conversationId: string; turnId: string }
  | { ok: false; reason: TalkErrorReason; message: string };

/** El tope de un mensaje del jugador. */
export const TALK_MESSAGE_MAX = 8_000;

/** Lo que contesta una petición de Talk que no se puede atender (Talk apagado…). */
export type TalkRefusal = { ok: false; reason: TalkErrorReason; message: string };

// ── Interfaz (fase 3) ───────────────────────────────────────────────────────

/** Cómo acabó una respuesta que no terminó: la paró la persona o falló a medias. */
export const TALK_MESSAGE_ENDINGS = ['stopped', 'failed'] as const;
export type TalkMessageEnding = (typeof TALK_MESSAGE_ENDINGS)[number];

/** Qué hizo una herramienta con una nota o un pronóstico. */
export type TalkRefAction = 'used' | 'added' | 'rewritten' | 'removed' | 'recorded' | 'resolved';

/** Un juego de la biblioteca (o del Plan) que leyó o tocó una herramienta. */
export type TalkToolGame = { id: string; title: string };

/** Juegos como mucho por uso de herramienta. */
export const TALK_TOOL_GAMES_MAX = 6;

export type TalkToolRecord = {
  tool: string;
  summary: string;
  ref?: { kind: 'note' | 'call'; id: string; action: TalkRefAction };
  /**
   * Los juegos que leyó o tocó, en el orden en que los devolvió, sin repetir
   * y como mucho TALK_TOOL_GAMES_MAX. Ausente si no tocó ninguno (y en los
   * mensajes guardados antes de existir el campo).
   */
  games?: TalkToolGame[];
  /**
   * Solo la web: las páginas que usó una búsqueda (o que encontró, si no
   * citó ninguna) o la página que abrió; como mucho TALK_TOOL_SOURCES_MAX y
   * solo http/https. Ausente en lo demás.
   */
  sources?: TalkToolSource[];
  /**
   * Solo `name_game` que volvió `outside`: el juego del que trata la charla y
   * que no está ni en la biblioteca ni en el Plan (su título oficial, tal como
   * lo nombró). Ausente en lo demás y en los mensajes guardados antes.
   */
  outside?: TalkOutsideGame;
  /**
   * Solo `show_games`: los juegos que puso delante del jugador, en su orden.
   * Ausente en lo demás y en lo guardado antes de existir (las charlas viejas
   * traen, si acaso, `outside`, de cuando era `name_game`: se leen las dos).
   */
  shown?: TalkShownGame[];
  /**
   * Solo las herramientas que hacen algo (`add_to_plan`, `pin_up_next`,
   * `order_up_next`, `add_game_note`) y las propuestas (`propose_status`): lo
   * hecho o propuesto, con lo necesario para deshacerlo y en qué quedó.
   */
  action?: TalkAction;
};

/** Los estados que puede proponer (los del botón de la ficha). */
export const TALK_STATUS_PROPOSALS = [
  'playing',
  'beaten',
  'dropped',
  'on_hold',
  'resting',
] as const;
export type TalkStatusProposal = (typeof TALK_STATUS_PROPOSALS)[number];

/** Qué hizo (o propuso) una herramienta que escribe. */
export type TalkActionKind = 'add_to_plan' | 'pin' | 'unpin' | 'order' | 'note' | 'status';

/**
 * Una cosa hecha o propuesta en una charla. Va dentro del registro de la
 * respuesta (`toolsUsed`, una columna JSON) y se reescribe ahí al deshacerla
 * o al pulsar la propuesta, para que al reabrir la charla se vea igual.
 */
export type TalkAction = {
  kind: TalkActionKind;
  /** El juego (en `order`, el primero de Up next tras el cambio). */
  gameId: string;
  title: string;
  /** El estado propuesto, la nota añadida o el orden nuevo, en una línea. */
  detail: string | null;
  /** done/undone: lo hizo Talk. proposed/accepted/declined: una propuesta. */
  state: 'done' | 'undone' | 'proposed' | 'accepted' | 'declined';
  /** pin/unpin/order: Up next antes del cambio, en su orden (para volver a él). */
  upNextBefore?: string[];
  /**
   * order: Up next tal como lo dejó Talk. Deshacer solo vuelve al orden de
   * antes si sigue así: si la persona lo tocó después, no se pisa su cambio.
   */
  upNextAfter?: string[];
  /** note: el párrafo añadido, tal cual (se quita exactamente eso). */
  appended?: string;
  /**
   * status: lo propuesto. `on` es el día que dijo la persona («lo acabé
   * ayer»), `YYYY-MM-DD` de calendario; ausente o null = ahora (TLK-H18).
   */
  proposed?: { status: TalkStatusProposal; note: string | null; on?: string | null };
  /** status aceptado: lo que creó (para deshacerlo quitando esa entrada). */
  created?: { eventIds: string[]; iterationId: string | null };
  /** Solo al leer: por qué ya no se puede deshacer (null o ausente: se puede). */
  undoBlocked?: string | null;
};

/** Deshacer o pulsar una propuesta: en qué quedó, o por qué no se pudo. */
export type TalkActionResult =
  | { ok: true; action: TalkAction }
  | { ok: false; reason: 'talk_off' | 'not_found' | 'blocked'; message: string };

/** Un juego puesto delante del jugador (`show_games`), tal como se vio al ponerlo. */
export type TalkShownGame = {
  /** Dónde estaba: en la biblioteca, en el Plan o fuera de Afterplay. */
  where: 'library' | 'plan' | 'outside';
  /** Su id en Afterplay (biblioteca o Plan). */
  gameId: string | null;
  /** `igdb:<n>`, si se conoce. */
  externalId: string | null;
  title: string;
  year: number | null;
  genres: string[];
  /** Solo los de fuera: la portada del catálogo (una dirección pública). */
  coverUrl: string | null;
  /** Por qué para este jugador, en una línea. */
  why: string;
};

/**
 * La ficha corta de un juego del catálogo (IGDB): la que ve el compañero
 * (`catalog_game`) y la que abre la charla al pulsar un juego de fuera.
 */
export type TalkCatalogCard = {
  igdbId: number;
  title: string;
  year: number | null;
  genres: string[];
  platforms: string[];
  summary: string | null;
  coverUrl: string | null;
  release: { date: Date; precision: 'year' | 'month' | 'day' } | null;
  series: { id: number; name: string }[];
  similar: { igdbId: number; title: string; year: number | null }[];
  developer: string | null;
  publisher: string | null;
  /** 0-100. */
  criticScore: number | null;
  userScore: number | null;
  /** Horas (HowLongToBeat); null si no lo da o no contestó. */
  timeToBeat: {
    main: number | null;
    mainPlusExtras: number | null;
    completionist: number | null;
  } | null;
};

/** Un juego que no está en Afterplay, nombrado por la charla. */
export type TalkOutsideGame = { title: string };

/**
 * Un título plegado como en la búsqueda de títulos de Talk (sin mayúsculas ni
 * tildes, `foldText`) y además sin puntuación: «Part-Two:» y «part two» son lo
 * mismo, y el apóstrofo no separa («Keeper's» = «keepers»). Lo usan las
 * herramientas del main y el renderer, para decidir lo mismo.
 */
export const foldGameTitle = (text: string): string =>
  foldText(text)
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Una página de la web que salió en una búsqueda. */
export type TalkToolSource = { title: string; url: string };

/** Páginas como mucho por búsqueda. */
export const TALK_TOOL_SOURCES_MAX = 5;
/** Tope de un título de página guardado. */
export const TALK_SOURCE_TITLE_MAX = 160;
/** Tope de una dirección guardada (más larga, fuera). */
export const TALK_SOURCE_URL_MAX = 2_000;

/**
 * Los nombres con los que se guardan la búsqueda en la web y abrir una
 * página, los mismos en los dos motores (Claude Code los llama WebSearch y
 * WebFetch; el motor local los traduce).
 */
export const TALK_WEB_SEARCH_TOOL = 'web_search';
export const TALK_WEB_FETCH_TOOL = 'web_fetch';

/**
 * Una fuente saneada: solo http/https, título de una línea y acotado (sin
 * título, el sitio). Null si no vale.
 */
export function cleanSource(title: unknown, url: unknown): TalkToolSource | null {
  if (typeof url !== 'string' || url.length > TALK_SOURCE_URL_MAX) return null;
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  const site = parsed.hostname.replace(/^www\./, '');
  const raw = typeof title === 'string' ? title.replace(/\s+/g, ' ').trim() : '';
  const clipped =
    raw.length > TALK_SOURCE_TITLE_MAX ? `${raw.slice(0, TALK_SOURCE_TITLE_MAX - 1)}…` : raw;
  return { title: clipped || site, url: parsed.href };
}

/** Las fuentes de una lista, saneadas, sin repetir dirección y con tope. */
export function cleanSources(
  list: readonly { title?: unknown; url?: unknown }[],
  max = TALK_TOOL_SOURCES_MAX,
): TalkToolSource[] {
  const out: TalkToolSource[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (out.length >= max) break;
    const source = cleanSource(item.title, item.url);
    if (!source || seen.has(source.url)) continue;
    seen.add(source.url);
    out.push(source);
  }
  return out;
}

// ── Buscar, renombrar, borrar y empezar (fase 4) ────────────────────────────

/** El tope de un título de conversación (el derivado del primer mensaje y el puesto a mano). */
export const TALK_TITLE_MAX = 60;

/** El tope de lo que se escribe en el buscador de conversaciones. */
export const TALK_SEARCH_QUERY_MAX = 200;

/** Un tramo de texto: `start` incluido, `end` excluido, en unidades UTF-16 (índices de JS). */
export type TalkTextRange = { start: number; end: number };

export type TalkSearchResult = {
  conversation: TalkConversationSummary;
  /** Dónde está la mejor coincidencia: el título si tiene todas las palabras; si no, el mensaje. */
  matchIn: 'title' | TalkMessageRole;
  /** El mensaje con más palabras de la búsqueda (a igualdad, el primero); null si solo casa el título. */
  messageId: string | null;
  /** Texto plano (sin Markdown) de ese mensaje alrededor de la coincidencia; '' si no hay mensaje. */
  snippet: string;
  /** Las coincidencias dentro de `snippet`, en orden y sin solaparse. */
  snippetRanges: TalkTextRange[];
  /** Las coincidencias dentro del título (vacío si no hay). */
  titleRanges: TalkTextRange[];
  /** Cuántos mensajes contienen al menos una de las palabras. */
  messageMatches: number;
};

/**
 * Para una conversación vacía: de qué hablar, sacado SOLO de la biblioteca de
 * este PC (sin modelo ni red). La frase la escribe la interfaz; aquí van el
 * tipo, el juego y un dato.
 */
export type TalkStarter =
  | { kind: 'finished'; gameId: string; gameTitle: string; fact: { finishedAt: Date } }
  | { kind: 'playing'; gameId: string; gameTitle: string; fact: { lastPlayedAt: Date } }
  /** El Plan, con cuántos juegos tiene. */
  | { kind: 'plan'; fact: { planCount: number } }
  /**
   * Algo del Plan (`gameId`) o del radar (sin id: no está en Afterplay) que
   * sale en los próximos días. `days`: cuántos faltan (1 = mañana).
   */
  | {
      kind: 'release';
      gameId: string | null;
      gameTitle: string;
      fact: { releaseDate: Date; days: number };
    }
  /** Un mes con sesiones (el primer día del mes, local). */
  | { kind: 'month'; fact: { month: Date; sessions: number } }
  /** Algo que no tenga: siempre. */
  | { kind: 'discover' }
  | { kind: 'notebook'; fact: { noteCount: number } };

/** El cuaderno entero para su página y la de Talk. */
export type NotebookView = {
  notes: NotebookNote[];
  calls: NotebookCall[];
  /** open sin los de un año sin jugarse, que van en 
otPlayedSince. */
  counts: { right: number; wrong: number; open: number; notPlayedSince: number };
};

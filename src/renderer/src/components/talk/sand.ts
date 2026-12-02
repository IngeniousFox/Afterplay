import {
  foldGameTitle,
  type TalkAction,
  type TalkMessageView,
  type TalkOutsideGame,
  type TalkShownGame,
  type TalkToolGame,
  type TalkToolSource,
} from '../../../../shared/companion';
import type { LiveRef } from './useLiveTurns';

// LO QUE LA CHARLA HA TRAÍDO A LA ARENA (Talk «la orilla», el carril «On the
// sand»): de TODA la charla (cada respuesta guardada y la que llega), no solo
// de la última. El juego del que se pregunta y que no está en Afterplay, los
// juegos que miró, las páginas que leyó, lo que dejó en el cuaderno y tus
// preguntas como pasos. Puro: se prueba solo.

/** Lo que llega de la respuesta en vivo (lo mismo que se guardará). */
export type SandLive = {
  tools: readonly {
    games?: readonly TalkToolGame[];
    outside?: TalkOutsideGame;
    shown?: readonly TalkShownGame[];
  }[];
  refs: readonly LiveRef[];
};

/** Una respuesta, en lo que importa aquí: sus herramientas y su id. */
type Reply = {
  id: string | null;
  tools: readonly {
    games?: readonly TalkToolGame[];
    outside?: TalkOutsideGame;
    shown?: readonly TalkShownGame[];
    sources?: readonly TalkToolSource[];
    ref?: LiveRef;
  }[];
};

/** Las respuestas de la charla, de la más nueva a la más vieja (la viva primero). */
function repliesNewestFirst(messages: readonly TalkMessageView[], live: SandLive | null): Reply[] {
  const saved = messages
    .filter((message) => message.role === 'assistant')
    .map((message): Reply => ({ id: message.id, tools: message.toolsUsed ?? [] }))
    .reverse();
  if (!live) return saved;
  // Los farolillos y las notas de lo vivo llegan como referencias sueltas.
  const tools = [...live.tools, ...live.refs.map((ref) => ({ ref }))];
  return [{ id: null, tools }, ...saved];
}

/**
 * Los juegos (de la biblioteca o del Plan) que miró la charla: el de la charla
 * primero, luego de lo más reciente a lo más viejo (dentro de una respuesta,
 * en el orden en que salieron), sin repetir.
 */
export function sandGames(
  messages: readonly TalkMessageView[],
  live: SandLive | null,
  subject: TalkToolGame | null,
): TalkToolGame[] {
  const out: TalkToolGame[] = [];
  const seen = new Set<string>();
  const add = (game: TalkToolGame): void => {
    if (seen.has(game.id)) return;
    seen.add(game.id);
    out.push(game);
  };
  if (subject) add(subject);
  for (const reply of repliesNewestFirst(messages, live)) {
    for (const tool of reply.tools) for (const game of tool.games ?? []) add(game);
  }
  return out;
}

/** Un juego de fuera de Afterplay que trajo la charla. */
export type OutsideGame = {
  /** Estable: `igdb:<n>` si se conoce; si no, el título plegado. */
  key: string;
  title: string;
  igdbId: number | null;
  year: number | null;
  genres: string[];
  coverUrl: string | null;
};

/** El id de catálogo de un `igdb:<n>`, o null. */
export const igdbIdOf = (externalId: string | null): number | null => {
  const match = externalId ? /^igdb:([1-9][0-9]*)$/.exec(externalId) : null;
  return match ? Number(match[1]) : null;
};

/**
 * TODOS los juegos de fuera que ha traído la charla, lo más nuevo primero y sin
 * repetir: los que puso delante `show_games` y, de las charlas de antes, el
 * que nombró `name_game` (`outside`, solo el título). Se leen los dos formatos.
 */
export function sandOutsideGames(
  messages: readonly TalkMessageView[],
  live: SandLive | null,
): OutsideGame[] {
  const out: OutsideGame[] = [];
  const seen = new Set<string>();
  const add = (game: OutsideGame): void => {
    const folded = `title:${foldGameTitle(game.title)}`;
    if (seen.has(game.key) || seen.has(folded)) return;
    seen.add(game.key);
    seen.add(folded);
    out.push(game);
  };
  for (const reply of repliesNewestFirst(messages, live)) {
    for (const tool of [...reply.tools].reverse()) {
      for (const shown of tool.shown ?? []) {
        if (shown.where !== 'outside') continue;
        const igdbId = igdbIdOf(shown.externalId);
        add({
          key: igdbId === null ? `title:${foldGameTitle(shown.title)}` : `igdb:${igdbId}`,
          title: shown.title,
          igdbId,
          year: shown.year,
          genres: shown.genres,
          coverUrl: shown.coverUrl,
        });
      }
      const title = tool.outside?.title.trim();
      if (title) {
        add({
          key: `title:${foldGameTitle(title)}`,
          title,
          igdbId: null,
          year: null,
          genres: [],
          coverUrl: null,
        });
      }
    }
  }
  return out;
}

export type SandPage = {
  url: string;
  /** El sitio, sin «www.». */
  site: string;
  /** Lo que dice además del sitio: el título, o el camino si el título no dice nada. */
  detail: string;
  /** Las respuestas que la leyeron (sus ids). */
  from: string[];
};

/** Lo que una página dice además de su sitio: su título, o su camino si el título es el sitio. */
function pageDetail(title: string, url: URL, site: string): string {
  const clean = title.replace(/\s+/g, ' ').trim();
  const bare = (text: string): string => text.toLowerCase().replace(/^www\./, '');
  if (clean !== '' && bare(clean) !== bare(site) && bare(clean) !== bare(url.hostname)) {
    return clean;
  }
  let path = url.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
    // Un camino mal codificado se enseña tal cual.
  }
  const rest = `${path === '/' ? '' : path.replace(/\/$/, '')}${url.search}`;
  return rest;
}

/** Una página sin lo que no la cambia: protocolo, «www.», el «#…» y la barra final. */
export const samePageKey = (url: URL): string =>
  `${url.hostname.replace(/^www\./, '').toLowerCase()}${url.pathname.replace(/\/+$/, '')}${url.search}`;

/**
 * Las páginas que leyó la charla (las guardadas: lo vivo aún no las trae), una
 * fila por dirección, las de la respuesta más nueva primero; una página leída
 * en varias respuestas es una fila con todas ellas.
 */
export function sandPages(messages: readonly TalkMessageView[]): SandPage[] {
  const out: SandPage[] = [];
  const byUrl = new Map<string, SandPage>();
  for (const reply of repliesNewestFirst(messages, null)) {
    for (const tool of reply.tools) {
      for (const source of tool.sources ?? []) {
        let url: URL;
        try {
          url = new URL(source.url);
        } catch {
          continue;
        }
        if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;
        // La misma página con otra forma de dirección (http/https, «www.», un
        // «#» o la barra final) es la misma fila (TLK-H17).
        const key = samePageKey(url);
        const known = byUrl.get(key);
        if (known) {
          if (reply.id && !known.from.includes(reply.id)) known.from.push(reply.id);
          continue;
        }
        const site = url.hostname.replace(/^www\./, '');
        const page: SandPage = {
          url: url.href,
          site,
          detail: pageDetail(source.title, url, site),
          from: reply.id ? [reply.id] : [],
        };
        byUrl.set(key, page);
        out.push(page);
      }
    }
  }
  return out;
}

export type SandKept =
  | { kind: 'note'; id: string; action: 'added' | 'rewritten' }
  | { kind: 'call'; id: string; action: 'recorded' | 'resolved' };

/**
 * Lo que la charla dejó en el cuaderno: las notas que escribió o reescribió
 * (no las que quitó después) y los pronósticos que hizo o resolvió, lo más
 * reciente primero y una vez cada cosa (con lo último que se hizo con ella).
 */
export function sandKept(messages: readonly TalkMessageView[], live: SandLive | null): SandKept[] {
  const out: SandKept[] = [];
  const seen = new Set<string>();
  // De lo más nuevo a lo más viejo: lo primero que se ve de cada cosa es lo último que pasó.
  for (const reply of repliesNewestFirst(messages, live)) {
    const refs = reply.tools.flatMap((tool) => (tool.ref ? [tool.ref] : [])).reverse();
    for (const ref of refs) {
      const key = `${ref.kind}:${ref.id}`;
      if (seen.has(key)) continue;
      if (ref.kind === 'note') {
        if (ref.action === 'removed') {
          seen.add(key);
          continue;
        }
        if (ref.action !== 'added' && ref.action !== 'rewritten') continue;
        seen.add(key);
        out.push({ kind: 'note', id: ref.id, action: ref.action });
      } else if (ref.action === 'recorded' || ref.action === 'resolved') {
        seen.add(key);
        out.push({ kind: 'call', id: ref.id, action: ref.action });
      }
    }
  }
  return out;
}

export type SandDone = {
  /** La respuesta que lo hizo (a la que se salta). */
  messageId: string;
  action: TalkAction;
};

/**
 * Lo que la charla hizo en Afterplay (sus «manos») y los cambios de estado que
 * aceptaste: lo más reciente primero. Las propuestas sin contestar o
 * descartadas no cuentan (no se hizo nada); lo deshecho sale, apagado.
 * Solo lo guardado: lo vivo se ve bajo su respuesta.
 */
export function sandDone(messages: readonly TalkMessageView[]): SandDone[] {
  const out: SandDone[] = [];
  for (const message of [...messages].reverse()) {
    if (message.role !== 'assistant') continue;
    for (const tool of [...(message.toolsUsed ?? [])].reverse()) {
      const action = tool.action;
      if (!action) continue;
      if (action.kind === 'status' && action.state !== 'accepted' && action.state !== 'undone') {
        continue;
      }
      out.push({ messageId: message.id, action });
    }
  }
  return out;
}

export type SandStep = { id: string; text: string; at: Date };

/** Tus preguntas, en orden: los pasos a los que saltar. */
export const sandSteps = (messages: readonly TalkMessageView[]): SandStep[] =>
  messages
    .filter((message) => message.role === 'user')
    .map((message) => ({ id: message.id, text: message.text, at: message.at }));

/** Las primeras palabras de una pregunta, en una línea corta. */
export function firstWords(text: string, max = 64): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:]+$/, '')}…`;
}

/** Cuántas filas se ven de un grupo largo antes de «Show all N». */
export const SAND_ROWS = 6;

/**
 * Desde qué ancho de ventana la arena va junto a la charla; por debajo, un
 * cajón (las charlas siguen en columna desde 1100). Con menos, el hilo se
 * quedaba en 400-550 px junto a una arena de 340.
 */
export const SAND_WIDE = 1360;

/**
 * Lo que se ve de un grupo largo: las seis primeras filas; en «Your steps»,
 * las seis ÚLTIMAS (las preguntas recientes son entre las que se salta), en orden.
 */
export function sandCut<T>(rows: readonly T[], open: boolean, from: 'start' | 'end'): readonly T[] {
  if (open || rows.length <= SAND_ROWS) return rows;
  return from === 'end' ? rows.slice(-SAND_ROWS) : rows.slice(0, SAND_ROWS);
}
/** Desde cuántas preguntas salen «Your steps». */
export const SAND_STEPS_FROM = 2;
/** Con cuántas preguntas el carril sale aunque no haya traído nada más. */
export const SAND_QUESTIONS_ALONE = 3;

/** Si hay carril: algo en los grupos 1-4, o tres preguntas o más. */
export const sandShown = (things: number, questions: number): boolean =>
  things > 0 || questions >= SAND_QUESTIONS_ALONE;

import { bestRating } from '../../../shared/ratings';
import { isUnreleased } from '../../../shared/releaseDate';
import {
  askTextTooLong,
  type AskLibraryErrorKind,
  type AskLibrarySort,
  type HoursRange,
  type LibraryQuery,
  type YearRange,
} from '../../../shared/askLibrary';
import type { GameListItem, PlannedGameExtras, PlannedGameListItem } from '../../../shared/types';
import {
  statusKeyOf,
  type EraBucket,
  type GameFilters,
  type PlaytimeBucket,
  type SortKey,
} from './gameFilters';
import { STATUS_META } from './gameStatus';
import type { PlanLens } from './plan';
import { filterByTitle } from './search';

// «ASK YOUR LIBRARY», LA MITAD LOCAL: aplicar el filtro que devolvió el modelo
// (shared/askLibrary.ts) a la biblioteca y al Plan, sin red.
//
// Regla de los datos que faltan: un juego sin el dato que se pregunta NO casa.
// Un juego sin tiempo de HowLongToBeat no es «corto», uno sin notas no es
// «bien valorado» y uno de la biblioteca no está en «Up next». Es la misma
// honestidad que el Plan aplica en sus lentes (lib/plan.ts).

export type PlanExtrasById = ReadonlyMap<string, PlannedGameExtras>;

export type AskResults = {
  library: GameListItem[];
  plan: PlannedGameListItem[];
};

const inHours = (value: number, range: HoursRange): boolean =>
  (range.atLeast === null || value >= range.atLeast) &&
  (range.under === null || value < range.under);

const inYears = (value: number, range: YearRange): boolean =>
  (range.from === null || value >= range.from) && (range.to === null || value <= range.to);

const isPlanItem = (game: GameListItem): game is PlannedGameListItem => 'planPinnedAt' in game;

// «Empezado»: tiene horas, sesiones o un estado que solo se pone jugando.
const hasStarted = (game: GameListItem): boolean => {
  const status = statusKeyOf(game);
  return (
    game.totalHours > 0 || game.sessionCount > 0 || (status !== 'unplayed' && status !== 'plan')
  );
};

// Necesita los extras del Plan (fecha de salida exacta y notas): la paleta
// solo los pide cuando el filtro los usa, porque es el canal pesado.
export const needsPlanExtras = (query: LibraryQuery): boolean =>
  query.scope !== 'library' &&
  (query.released !== null || query.minRating !== null || query.sort === 'rating-desc');

const matches = (
  game: GameListItem,
  query: LibraryQuery,
  extras: PlannedGameExtras | undefined,
  now: Date,
): boolean => {
  if (query.statuses.length > 0 && !query.statuses.some((status) => status === statusKeyOf(game))) {
    return false;
  }
  if (query.genres.length > 0) {
    const genres = game.genres ?? [];
    if (!query.genres.every((genre) => genres.includes(genre))) return false;
  }
  if (query.hoursPlayed !== null && !inHours(game.totalHours, query.hoursPlayed)) return false;
  if (query.started !== null && hasStarted(game) !== query.started) return false;
  if (query.hltbMain !== null) {
    if (game.hltbMain === null || !inHours(game.hltbMain, query.hltbMain)) return false;
  }
  if (query.releaseYear !== null) {
    if (game.releaseYear === null || !inYears(game.releaseYear, query.releaseYear)) return false;
  }
  if (query.released !== null) {
    // Sin fecha conocida no se sabe si ha salido: no casa con ninguna de las dos.
    const release = {
      releaseDate: extras?.releaseDate ?? null,
      releaseDatePrecision: extras?.releaseDatePrecision ?? null,
      releaseYear: game.releaseYear,
    };
    if (release.releaseDate === null && release.releaseYear === null) return false;
    if (isUnreleased(release, now) === query.released) return false;
  }
  if (query.upNext !== null) {
    const pinned = isPlanItem(game) && game.planPinnedAt !== null;
    if (pinned !== query.upNext) return false;
  }
  if (query.emulated !== null && game.isEmulated !== query.emulated) return false;
  if (query.endless !== null && game.endless !== query.endless) return false;
  if (query.minRating !== null) {
    const rating = extras ? bestRating(extras) : null;
    if (rating === null || rating < query.minRating) return false;
  }
  return true;
};

const titleCollator = new Intl.Collator(undefined, { sensitivity: 'base' });

// Los «sin dato» van siempre al final, en cualquier orden (como en el Plan).
const nullsLast = (a: number | null, b: number | null, direction: 1 | -1): number => {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return (a - b) * direction;
};

const sorterFor = (
  sort: AskLibrarySort,
  extrasById: PlanExtrasById | null,
): ((a: GameListItem, b: GameListItem) => number) => {
  const rating = (game: GameListItem): number | null => {
    const extras = extrasById?.get(game.id);
    return extras ? bestRating(extras) : null;
  };
  const key = ((): ((a: GameListItem, b: GameListItem) => number) => {
    switch (sort) {
      case 'title':
        return () => 0;
      case 'last-played':
        return (a, b) =>
          nullsLast(a.lastPlayedAt?.getTime() ?? null, b.lastPlayedAt?.getTime() ?? null, -1);
      case 'hours-desc':
        return (a, b) => b.totalHours - a.totalHours;
      case 'hours-asc':
        return (a, b) => a.totalHours - b.totalHours;
      case 'added-desc':
        return (a, b) => b.addedAt.getTime() - a.addedAt.getTime();
      case 'added-asc':
        return (a, b) => a.addedAt.getTime() - b.addedAt.getTime();
      case 'release-desc':
        return (a, b) => nullsLast(a.releaseYear, b.releaseYear, -1);
      case 'release-asc':
        return (a, b) => nullsLast(a.releaseYear, b.releaseYear, 1);
      case 'sessions-desc':
        return (a, b) => b.sessionCount - a.sessionCount;
      case 'hltb-asc':
        return (a, b) => nullsLast(a.hltbMain, b.hltbMain, 1);
      case 'hltb-desc':
        return (a, b) => nullsLast(a.hltbMain, b.hltbMain, -1);
      case 'rating-desc':
        return (a, b) => nullsLast(rating(a), rating(b), -1);
    }
  })();
  // Desempate estable por título.
  return (a, b) => key(a, b) || titleCollator.compare(a.title, b.title);
};

// Sin orden pedido: la biblioteca por lo último jugado (como Library) y el
// Plan por lo que más lleva esperando (la lente por defecto del Plan).
const DEFAULT_SORT = { library: 'last-played', plan: 'added-asc' } as const;

export const applyLibraryQuery = (
  query: LibraryQuery,
  {
    games,
    planned,
    planExtras = null,
    now = new Date(),
  }: {
    games: GameListItem[];
    planned: PlannedGameListItem[];
    planExtras?: PlanExtrasById | null;
    now?: Date;
  },
): AskResults => {
  const pick = <T extends GameListItem>(list: T[], part: 'library' | 'plan'): T[] => {
    if (query.scope !== 'all' && query.scope !== part) return [];
    const titled = query.titleContains ? filterByTitle(list, query.titleContains) : list;
    const kept = titled.filter((game) => matches(game, query, planExtras?.get(game.id), now));
    kept.sort(sorterFor(query.sort ?? DEFAULT_SORT[part], planExtras));
    return query.limit === null ? kept : kept.slice(0, query.limit);
  };
  return { library: pick(games, 'library'), plan: pick(planned, 'plan') };
};

// ── Chips: el filtro interpretado, a la vista y quitable pieza a pieza ──────

export type QueryChip = {
  id: string;
  label: string;
  remove: (query: LibraryQuery) => LibraryQuery;
};

const fmtHours = (value: number): string => `${Number(value.toFixed(1))}h`;

const hoursLabel = (range: HoursRange, suffix: string): string => {
  if (range.atLeast !== null && range.under !== null) {
    return `${fmtHours(range.atLeast)}–${fmtHours(range.under)} ${suffix}`;
  }
  if (range.under !== null) return `Under ${fmtHours(range.under)} ${suffix}`;
  return `${fmtHours(range.atLeast ?? 0)}+ ${suffix}`;
};

const yearsLabel = ({ from, to }: YearRange): string => {
  if (from !== null && to !== null) {
    if (from === to) return `Released ${from}`;
    if (from % 10 === 0 && to === from + 9) return `${from}s`;
    return `${from}–${to}`;
  }
  if (from !== null) return `Since ${from}`;
  return `Up to ${to}`;
};

export const SORT_CHIP_LABELS: Record<AskLibrarySort, string> = {
  title: 'Title (A–Z)',
  'last-played': 'Last played',
  'hours-desc': 'Most played',
  'hours-asc': 'Least played',
  'added-desc': 'Recently added',
  'added-asc': 'Longest waiting',
  'release-desc': 'Newest release',
  'release-asc': 'Oldest release',
  'sessions-desc': 'Most sessions',
  'hltb-asc': 'Shortest first',
  'hltb-desc': 'Longest first',
  'rating-desc': 'Best rated',
};

export const describeQuery = (query: LibraryQuery): QueryChip[] => {
  const chips: QueryChip[] = [];
  if (query.scope !== 'all') {
    chips.push({
      id: 'scope',
      label: query.scope === 'plan' ? 'Plan only' : 'Library only',
      remove: (q) => ({ ...q, scope: 'all' }),
    });
  }
  for (const status of query.statuses) {
    chips.push({
      id: `status:${status}`,
      label: STATUS_META[status].label,
      remove: (q) => ({ ...q, statuses: q.statuses.filter((value) => value !== status) }),
    });
  }
  for (const genre of query.genres) {
    chips.push({
      id: `genre:${genre}`,
      label: genre,
      remove: (q) => ({ ...q, genres: q.genres.filter((value) => value !== genre) }),
    });
  }
  if (query.titleContains !== null) {
    chips.push({
      id: 'title',
      label: `Title has “${query.titleContains}”`,
      remove: (q) => ({ ...q, titleContains: null }),
    });
  }
  if (query.started !== null) {
    chips.push({
      id: 'started',
      label: query.started ? 'Started' : 'Not started',
      remove: (q) => ({ ...q, started: null }),
    });
  }
  if (query.hoursPlayed !== null) {
    chips.push({
      id: 'hoursPlayed',
      label: hoursLabel(query.hoursPlayed, 'played'),
      remove: (q) => ({ ...q, hoursPlayed: null }),
    });
  }
  if (query.hltbMain !== null) {
    chips.push({
      id: 'hltb',
      label: hoursLabel(query.hltbMain, 'to beat'),
      remove: (q) => ({ ...q, hltbMain: null }),
    });
  }
  if (query.releaseYear !== null) {
    chips.push({
      id: 'years',
      label: yearsLabel(query.releaseYear),
      remove: (q) => ({ ...q, releaseYear: null }),
    });
  }
  if (query.released !== null) {
    chips.push({
      id: 'released',
      label: query.released ? 'Out now' : 'Unreleased',
      remove: (q) => ({ ...q, released: null }),
    });
  }
  if (query.upNext !== null) {
    chips.push({
      id: 'upNext',
      label: query.upNext ? 'Up next' : 'Not in Up next',
      remove: (q) => ({ ...q, upNext: null }),
    });
  }
  if (query.emulated !== null) {
    chips.push({
      id: 'emulated',
      label: query.emulated ? 'Emulated' : 'Not emulated',
      remove: (q) => ({ ...q, emulated: null }),
    });
  }
  if (query.endless !== null) {
    chips.push({
      id: 'endless',
      label: query.endless ? 'Endless' : 'Has an ending',
      remove: (q) => ({ ...q, endless: null }),
    });
  }
  if (query.minRating !== null) {
    chips.push({
      id: 'rating',
      label: `Rated ${Math.round(query.minRating)}+`,
      remove: (q) => ({ ...q, minRating: null }),
    });
  }
  if (query.sort !== null) {
    chips.push({
      id: 'sort',
      label: SORT_CHIP_LABELS[query.sort],
      remove: (q) => ({ ...q, sort: null }),
    });
  }
  if (query.limit !== null) {
    chips.push({
      id: 'limit',
      label: `Top ${query.limit}`,
      remove: (q) => ({ ...q, limit: null }),
    });
  }
  return chips;
};

// ── «Open in Library» / «Open in Plan» ──────────────────────────────────────
//
// Solo se ofrece cuando la pantalla de destino puede enseñar EXACTAMENTE lo
// mismo. Abrir Library con un filtro aproximado sería enseñar otra lista con
// el mismo nombre.

const LIBRARY_SORTS: Partial<Record<AskLibrarySort, SortKey>> = {
  title: 'title',
  'last-played': 'last-played',
  'hours-desc': 'hours-desc',
  'hours-asc': 'hours-asc',
  'added-desc': 'added-desc',
  'release-desc': 'release-desc',
  'sessions-desc': 'sessions-desc',
};

// Los tramos de horas de Library: none = 0, short = (0, 5), medium = [5, 20),
// long = [20, ∞). Un rango se puede expresar si empieza y acaba justo en sus
// bordes.
const playtimeBuckets = (
  range: HoursRange | null,
  started: boolean | null,
): PlaytimeBucket[] | null => {
  if (range === null && started === null) return [];
  const low = range?.atLeast ?? 0;
  const high = range?.under ?? Infinity;
  if (![0, 5, 20].includes(low) || ![5, 20, Infinity].includes(high) || low >= high) return null;
  const buckets: PlaytimeBucket[] = [];
  if (low === 0 && started !== true) buckets.push('none');
  if (started !== false) {
    if (low === 0 && high >= 5) buckets.push('short');
    if (low <= 5 && high >= 20) buckets.push('medium');
    if (high === Infinity) buckets.push('long');
  }
  // «Empezado» en Library es tener horas: con un estado de Beaten pero 0 h,
  // la app y el filtro dirían cosas distintas. Se acepta el pequeño desfase
  // solo cuando la lista resultante no está vacía.
  return buckets.length > 0 ? buckets : null;
};

const ERA_EDGES: { era: EraBucket; from: number | null; to: number | null }[] = [
  { era: 'retro', from: null, to: 1999 },
  { era: 'aughts', from: 2000, to: 2009 },
  { era: 'tens', from: 2010, to: 2019 },
  { era: 'now', from: 2020, to: null },
];

const eraBuckets = (range: YearRange | null): EraBucket[] | null => {
  if (range === null) return [];
  const startIndex = ERA_EDGES.findIndex((edge) => edge.from === range.from);
  const endIndex = ERA_EDGES.findIndex((edge) => edge.to === range.to);
  if (startIndex === -1 || endIndex === -1 || startIndex > endIndex) return null;
  return ERA_EDGES.slice(startIndex, endIndex + 1).map((edge) => edge.era);
};

export const toLibraryView = (
  query: LibraryQuery,
): { search: string; filters: GameFilters } | null => {
  if (query.scope === 'plan') return null;
  if (
    query.hltbMain !== null ||
    query.released !== null ||
    query.upNext === true ||
    query.minRating !== null ||
    query.limit !== null ||
    query.emulated === false ||
    query.endless === false
  ) {
    return null;
  }
  const sort = query.sort === null ? 'last-played' : LIBRARY_SORTS[query.sort];
  if (sort === undefined) return null;
  // started:true solo no casa con un tramo concreto de Library si no hay
  // rango: «empezados» = short + medium + long.
  const playtime = playtimeBuckets(query.hoursPlayed, query.started);
  const eras = eraBuckets(query.releaseYear);
  if (playtime === null || eras === null) return null;
  return {
    search: query.titleContains ?? '',
    filters: {
      statuses: [...query.statuses],
      genres: [...query.genres],
      playtime,
      eras,
      flags: [
        ...(query.emulated === true ? (['emulated'] as const) : []),
        ...(query.endless === true ? (['endless'] as const) : []),
      ],
      sort,
    },
  };
};

// El Plan no tiene filtros, solo lentes: se ofrece cuando la pregunta es solo
// «ordéname el Plan» (scope Plan, sin ninguna condición).
const PLAN_LENSES: Partial<Record<AskLibrarySort, PlanLens>> = {
  'added-asc': 'oldest',
  'added-desc': 'newest',
  'hltb-asc': 'shortest',
  'rating-desc': 'best',
};

export const toPlanLens = (query: LibraryQuery): PlanLens | null => {
  if (query.scope === 'library') return null;
  const conditions = describeQuery(query).filter(
    (chip) => chip.id !== 'scope' && chip.id !== 'sort',
  );
  if (conditions.length > 0) return null;
  if (query.sort === null) return 'oldest';
  return PLAN_LENSES[query.sort] ?? null;
};

// ¿Parece una frase y no un título? Varias palabras, o una sola palabra que
// no casa con ningún título.
export const looksLikePhrase = (text: string, titleMatches: number): boolean => {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return false;
  return words.length >= 2 || (titleMatches === 0 && text.trim().length >= 3);
};

/**
 * Qué decir cuando la llamada a «Ask your library» se rechaza en vez de
 * contestar (ARM-H14). Antes todo rechazo era «Couldn't reach Anthropic», y
 * una pregunta de 400 caracteres (que la puerta del IPC no deja pasar) se leía
 * como un fallo de red. Ahora: demasiado larga se dice; un rechazo de la
 * puerta (sus mensajes dicen «invalid arguments») es «no se pudo enviar»; lo
 * demás sigue siendo la red.
 */
export const askRejectionKind = (error: unknown, text: string): AskLibraryErrorKind => {
  if (askTextTooLong(text)) return 'too-long';
  const message = error instanceof Error ? error.message : String(error);
  return /invalid arguments|IpcValidationError/.test(message) ? 'rejected' : 'network';
};

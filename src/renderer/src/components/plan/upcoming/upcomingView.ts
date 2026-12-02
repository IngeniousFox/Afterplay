import {
  UPCOMING_PLATFORM_LABELS,
  UPCOMING_PLATFORMS,
  UPCOMING_WINDOW_DAYS_AHEAD,
  UPCOMING_WINDOW_DAYS_BACK,
  formatUpcomingDate,
  hasUpcomingInterest,
  type UpcomingDatePrecision,
  type UpcomingFeed,
  type UpcomingPlatform,
  type UpcomingPlatformDate,
  type UpcomingRelease,
} from '../../../../../shared/upcoming';

// Plan > Upcoming: lo que la pantalla DERIVA del feed para pintarlo. Puro y
// sin React, con su test. Las reglas del feed (interés, tamaño, formato de
// fecha) son las del contrato `shared/upcoming.ts`; aquí solo se agrupa,
// filtra y ordena para cada vista.

export const DAY_MS = 86_400_000;

/** Cuántas portadas enseña un día como mucho. */
export const DAY_LIMIT = 8;
/** «These weeks» arranca enseñando de hoy a 14 días. */
export const DEFAULT_DAYS_AHEAD = 14;
/** Cuántos juegos enseña un mes pasado. */
export const MONTH_LIMIT = 10;
/** Cuántos enseña «Further out». */
export const LATER_LIMIT = 24;

/**
 * El día de hoy como medianoche UTC del día LOCAL. Las fechas del feed son
 * medianoche UTC de su día, así que «hoy» tiene que ser el día del calendario
 * de quien mira, no el de Greenwich: a las 00:30 en Madrid ya es mañana.
 */
export const localTodayUtc = (now: number): number => {
  const d = new Date(now);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
};

export const platformLabel = (platform: UpcomingPlatform): string =>
  UPCOMING_PLATFORM_LABELS[platform];

/** Las etiquetas de varias plataformas, en el orden canónico, unidas por «·». */
export const platformList = (platforms: readonly UpcomingPlatform[]): string =>
  UPCOMING_PLATFORMS.filter((platform) => platforms.includes(platform))
    .map(platformLabel)
    .join(' · ');

/** Las fechas de un lanzamiento en las plataformas activas. */
export const activeDates = (
  release: UpcomingRelease,
  active: ReadonlySet<UpcomingPlatform>,
): UpcomingPlatformDate[] => release.dates.filter((date) => active.has(date.platform));

// ── These weeks ─────────────────────────────────────────────────────────────

export type DayItem = {
  release: UpcomingRelease;
  /** Las plataformas activas que estrenan ESE día. */
  platforms: UpcomingPlatform[];
  /** En todas esas plataformas es un port. */
  port: boolean;
};

export type DayRow = {
  day: number;
  /** Días desde hoy: 0 hoy, negativo pasado. */
  offset: number;
  /** Los que se enseñan (como mucho DAY_LIMIT). */
  items: DayItem[];
  /** Cuántos había tras los filtros. */
  total: number;
};

export type DayRange = { earlier: boolean; ahead: boolean };

/**
 * Las filas por día de «These weeks». Un lanzamiento aparece en cada día en
 * que estrena en alguna plataforma activa (con fecha de día). Dentro del día,
 * las novedades primero y los ports detrás; en cada grupo, por interés.
 */
export const buildDays = (
  feed: UpcomingFeed,
  options: {
    today: number;
    active: ReadonlySet<UpcomingPlatform>;
    hidePorts: boolean;
    range: DayRange;
  },
): DayRow[] => {
  const { today, active, hidePorts, range } = options;
  const from = range.earlier ? today - UPCOMING_WINDOW_DAYS_BACK * DAY_MS : today;
  const to = today + (range.ahead ? UPCOMING_WINDOW_DAYS_AHEAD : DEFAULT_DAYS_AHEAD) * DAY_MS;
  const byId = releaseIndex(feed);
  const byDay = new Map<number, DayItem[]>();
  for (const id of feed.windowIds) {
    const release = byId.get(id);
    if (!release || !hasUpcomingInterest(release)) continue;
    const perDay = new Map<number, UpcomingPlatformDate[]>();
    for (const date of activeDates(release, active)) {
      if (date.precision !== 'day' || date.date === null) continue;
      const day = date.date;
      if (day < from || day >= to) continue;
      perDay.set(day, [...(perDay.get(day) ?? []), date]);
    }
    for (const [day, dates] of perDay) {
      const port = dates.every((date) => date.port);
      if (port && hidePorts) continue;
      const item: DayItem = {
        release,
        platforms: UPCOMING_PLATFORMS.filter((p) => dates.some((date) => date.platform === p)),
        port,
      };
      byDay.set(day, [...(byDay.get(day) ?? []), item]);
    }
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a - b)
    .map(([day, items]) => {
      const sorted = [...items].sort(
        (a, b) =>
          Number(a.port) - Number(b.port) ||
          b.release.interest - a.release.interest ||
          a.release.title.localeCompare(b.release.title),
      );
      return {
        day,
        offset: Math.round((day - today) / DAY_MS),
        items: sorted.slice(0, DAY_LIMIT),
        total: sorted.length,
      };
    });
};

/** «Today», «Tomorrow», «In 5 days», «3 days ago»… */
export const relativeDay = (offset: number): string => {
  if (offset === 0) return 'Today';
  if (offset === 1) return 'Tomorrow';
  if (offset === -1) return 'Yesterday';
  return offset > 0 ? `In ${offset} days` : `${-offset} days ago`;
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** «Mon 23 Nov» (en UTC: el día del feed). The app's date order, with the weekday (INT-H2). */
export const formatDayHeading = (day: number): string => {
  const d = new Date(day);
  return `${WEEKDAYS[d.getUTCDay()].slice(0, 3)} ${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`;
};

/** «23 Nov». */
export const formatShortDay = (day: number): string => {
  const d = new Date(day);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`;
};

export const monthName = (month: number): string => MONTHS_LONG[new Date(month).getUTCMonth()];
export const monthYear = (month: number): number => new Date(month).getUTCFullYear();

/** Lo que se lee bajo una portada antes de salir: el puesto en deseados o el hype. */
export const interestLabel = (release: UpcomingRelease): string | null => {
  if (release.steamWishlistRank !== null) return `#${release.steamWishlistRank} wishlisted`;
  if (release.hype > 0) return `Hype ${release.hype}`;
  if (release.ratingCount > 0) return `${release.ratingCount} ratings`;
  return null;
};

/** Hay nota que enseñar: la de IGDB con al menos 3 valoraciones. */
export const hasScore = (
  release: UpcomingRelease,
): release is UpcomingRelease & {
  rating: number;
} => release.rating !== null && release.ratingCount >= 3;

export type ScoreBand = 'high' | 'mid' | 'low';
export const scoreBand = (rating: number): ScoreBand =>
  rating >= 80 ? 'high' : rating >= 65 ? 'mid' : 'low';

// ── Meses pasados ───────────────────────────────────────────────────────────

/** Los juegos de un mes con alguna plataforma activa, como mucho MONTH_LIMIT. */
export const monthReleases = (
  feed: UpcomingFeed,
  month: number,
  active: ReadonlySet<UpcomingPlatform>,
): UpcomingRelease[] => {
  const entry = feed.months.find((m) => m.month === month);
  if (!entry) return [];
  const byId = releaseIndex(feed);
  return entry.releaseIds
    .map((id) => byId.get(id))
    .filter(
      (release): release is UpcomingRelease =>
        release !== undefined && activeDates(release, active).length > 0,
    )
    .slice(0, MONTH_LIMIT);
};

/** Los meses del carril agrupados por año, del más antiguo al más reciente. */
export const railYears = (feed: UpcomingFeed): { year: number; months: number[] }[] => {
  const out: { year: number; months: number[] }[] = [];
  for (const { month } of [...feed.months].sort((a, b) => a.month - b.month)) {
    const year = monthYear(month);
    const last = out.at(-1);
    if (last?.year === year) last.months.push(month);
    else out.push({ year, months: [month] });
  }
  return out;
};

// ── Further out ─────────────────────────────────────────────────────────────

const PRECISION_ORDER: Record<UpcomingDatePrecision, number> = {
  day: 0,
  month: 1,
  quarter: 2,
  year: 3,
  tba: 4,
};

export type DateKind = 'day' | 'vague' | 'tba';

export type BestDate = { label: string; kind: DateKind };

/**
 * La fecha más concreta (y, a igualdad, la más cercana) entre las plataformas
 * activas. Una fecha anterior a hoy (un acceso anticipado viejo) cuenta como
 * TBA: lo que se espera aún no ha salido.
 */
export const bestFutureDate = (dates: readonly UpcomingPlatformDate[], today: number): BestDate => {
  const usable = dates
    .map((date) =>
      date.date !== null && date.date < today
        ? { date: null, precision: 'tba' as const }
        : { date: date.date, precision: date.precision },
    )
    .sort(
      (a, b) =>
        PRECISION_ORDER[a.precision] - PRECISION_ORDER[b.precision] ||
        (a.date ?? Infinity) - (b.date ?? Infinity),
    );
  const best = usable[0] ?? { date: null, precision: 'tba' as const };
  return {
    label: formatUpcomingDate(best.date, best.precision),
    kind: best.precision === 'day' ? 'day' : best.precision === 'tba' ? 'tba' : 'vague',
  };
};

export const laterReleases = (
  feed: UpcomingFeed,
  active: ReadonlySet<UpcomingPlatform>,
): UpcomingRelease[] => {
  const byId = releaseIndex(feed);
  return feed.laterIds
    .map((id) => byId.get(id))
    .filter(
      (release): release is UpcomingRelease =>
        release !== undefined && activeDates(release, active).length > 0,
    )
    .slice(0, LATER_LIMIT);
};

// ── Detalle ─────────────────────────────────────────────────────────────────

export type Headline =
  | { kind: 'countdown'; days: number; date: number; platform: UpcomingPlatform }
  | { kind: 'scored'; rating: number; ratingCount: number }
  | { kind: 'released'; ratingCount: number }
  | { kind: 'vague'; label: string };

/** La cifra grande del detalle: cuenta atrás, nota o la fecha que se sepa. */
export const detailHeadline = (release: UpcomingRelease, today: number): Headline => {
  const future = release.dates
    .filter((d) => d.precision === 'day' && d.date !== null && d.date >= today)
    .sort((a, b) => (a.date ?? 0) - (b.date ?? 0))[0];
  if (future && future.date !== null) {
    return {
      kind: 'countdown',
      days: Math.round((future.date - today) / DAY_MS),
      date: future.date,
      platform: future.platform,
    };
  }
  const released =
    release.dates.some((d) => d.precision === 'day' && d.date !== null && d.date < today) ||
    (release.firstReleaseAt !== null && release.firstReleaseAt < today);
  if (released) {
    return hasScore(release)
      ? { kind: 'scored', rating: release.rating, ratingCount: release.ratingCount }
      : { kind: 'released', ratingCount: release.ratingCount };
  }
  return { kind: 'vague', label: bestFutureDate(release.dates, today).label };
};

/** El lanzamiento que se elige al abrir: el de más interés que aún no ha salido. */
export const defaultSelection = (feed: UpcomingFeed, today: number): string | null => {
  const byId = releaseIndex(feed);
  let best: UpcomingRelease | null = null;
  for (const id of feed.windowIds) {
    const release = byId.get(id);
    if (!release || !hasUpcomingInterest(release)) continue;
    const upcoming = release.dates.some(
      (d) => d.precision === 'day' && d.date !== null && d.date >= today && !d.port,
    );
    if (upcoming && (best === null || release.interest > best.interest)) best = release;
  }
  return best?.id ?? feed.laterIds[0] ?? null;
};

// ── For you y lo tuyo ───────────────────────────────────────────────────────

export type Ownership = 'plan' | 'library' | null;

export type OwnedGame = { igdbId: number | null; steamAppId: number | null };

export type OwnershipIndex = {
  plan: { igdb: Set<number>; steam: Set<number> };
  library: { igdb: Set<number>; steam: Set<number> };
};

const idSets = (games: readonly OwnedGame[]): { igdb: Set<number>; steam: Set<number> } => ({
  igdb: new Set(games.flatMap((g) => (g.igdbId === null ? [] : [g.igdbId]))),
  steam: new Set(games.flatMap((g) => (g.steamAppId === null ? [] : [g.steamAppId]))),
});

export const ownershipIndex = (
  planned: readonly OwnedGame[],
  library: readonly OwnedGame[],
): OwnershipIndex => ({ plan: idSets(planned), library: idSets(library) });

/** Si el lanzamiento ya está en tu biblioteca o en tu Plan, por IGDB o por Steam. */
export const ownershipOf = (release: UpcomingRelease, index: OwnershipIndex): Ownership => {
  const has = (sets: { igdb: Set<number>; steam: Set<number> }): boolean =>
    (release.igdbId !== null && sets.igdb.has(release.igdbId)) ||
    (release.steamAppId !== null && sets.steam.has(release.steamAppId));
  if (has(index.library)) return 'library';
  if (has(index.plan)) return 'plan';
  return null;
};

export type Affinity = {
  /** Las etiquetas de Steam del lanzamiento que están entre las tuyas. */
  tagHits: string[];
  /** Es de una saga de la que tienes algún juego en la biblioteca. */
  saga: boolean;
};

export const affinityOf = (
  release: UpcomingRelease,
  tasteTags: ReadonlySet<string>,
  sagaIds: ReadonlySet<number>,
): Affinity => ({
  tagHits: release.steamTags.filter((tag) => tasteTags.has(tag)),
  saga: release.collection !== null && sagaIds.has(release.collection.id),
});

export const isForYou = (affinity: Affinity): boolean =>
  affinity.tagHits.length > 0 || affinity.saga;

/** Cuántos lanzamientos del feed que aún no han salido están en tu Plan. */
export const countUpcomingInPlan = (
  feed: UpcomingFeed,
  index: OwnershipIndex,
  today: number,
): number =>
  feed.releases.filter(
    (release) =>
      ownershipOf(release, index) === 'plan' &&
      release.dates.some((d) => d.date === null || d.date >= today),
  ).length;

// ── Común ───────────────────────────────────────────────────────────────────

const indexCache = new WeakMap<UpcomingFeed, Map<string, UpcomingRelease>>();

export const releaseIndex = (feed: UpcomingFeed): Map<string, UpcomingRelease> => {
  const cached = indexCache.get(feed);
  if (cached) return cached;
  const index = new Map(feed.releases.map((release) => [release.id, release]));
  indexCache.set(feed, index);
  return index;
};

/** Plataformas a las que apunta el alta en el Plan, con los nombres de IGDB. */
export const IGDB_PLATFORM_NAMES: Record<UpcomingPlatform, string> = {
  pc: 'PC (Microsoft Windows)',
  switch: 'Nintendo Switch',
  switch2: 'Nintendo Switch 2',
  ps5: 'PlayStation 5',
  xbox: 'Xbox Series X|S',
};

// ── Navegación y tamaños ────────────────────────────────────────────────────

export type UpcomingSection =
  { kind: 'weeks' } | { kind: 'later' } | { kind: 'month'; month: number };

export const sectionKey = (section: UpcomingSection): string =>
  section.kind === 'month' ? `month:${section.month}` : section.kind;

/** Ancho por tamaño de portada (1 grande, 2 media, 3 pequeña). */
export const TIER_WIDTH = {
  1: 'w-41',
  2: 'w-31',
  3: 'w-23.5',
} as const;

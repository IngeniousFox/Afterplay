import {
  byDesc,
  calendarDaysBetween,
  currentState,
  fmtNumber,
  fmtPercent,
  hoursByGame,
  isDurationPrecision,
  isMonthPrecision,
  isYearPrecision,
  localParts,
  playYearOfKey,
  monthKeyOf,
  nextMonthKey,
  notEnoughSentence,
  pluralize,
  realEvents,
  safeRatio,
  sampleOf,
  sentence,
  sum,
  type DhRealState,
  type DhSample,
  type DhSentence,
} from './core';
import type {
  DhAchievement,
  DhInstall,
  DhOptions,
  DhPlaythrough,
  DhPurchase,
  DhSession,
} from './types';

// CAPÍTULO F: TU BIBLIOTECA EN EL TIEMPO.

// ── F1 · Tu estantería por estados ─────────────────────────────────────────

export const F1_MIN_PLAYTHROUGHS = 10;
// Mínimo de partidas en una foto para compararla en la frase.
export const F1_MIN_SNAPSHOT = 5;

export type ShelfState = 'playing' | 'completed' | 'resting' | 'dropped';
export const SHELF_STATES: readonly ShelfState[] = ['playing', 'completed', 'resting', 'dropped'];

const shelfStateOf = (type: DhRealState): ShelfState =>
  type === 'started'
    ? 'playing'
    : type === 'completed'
      ? 'completed'
      : type === 'dropped'
        ? 'dropped'
        : 'resting';

export interface F1Point {
  // 'YYYY-MM': la foto es a final de ese mes.
  month: string;
  counts: Record<ShelfState, number>;
  total: number;
  shares: Record<ShelfState, number>;
}

export interface F1Result extends DhSample {
  basis: 'reconstructed';
  months: F1Point[];
  // Foto a final de cada año (el año en curso, a final del mes actual).
  years: (F1Point & { year: number })[];
  // Partidas sin ningún evento fechado al menos al mes.
  undated: number;
  endlessExcluded: number;
  sentence: DhSentence;
}

interface DatedTimeline {
  playthroughId: string;
  steps: { month: string; state: ShelfState }[];
}

// Los cambios de estado con fecha (día, hora o mes) de cada partida. No usa
// la fecha de alta, que es la de la importación.
const timelinesOf = (
  playthroughs: readonly DhPlaythrough[],
  timeZone: string | null | undefined,
): { timelines: DatedTimeline[]; undated: number; endlessExcluded: number } => {
  const timelines: DatedTimeline[] = [];
  let undated = 0;
  let endlessExcluded = 0;
  for (const playthrough of playthroughs) {
    if (playthrough.endless) {
      endlessExcluded++;
      continue;
    }
    const steps = realEvents(playthrough.events)
      .filter((event) => isMonthPrecision(event.precision))
      .map((event) => ({
        month: monthKeyOf(event.occurredAt, timeZone),
        state: shelfStateOf(event.type as DhRealState),
      }))
      // Mismo orden cronológico salvo por la zona: se reordena por mes de
      // forma estable para no saltar atrás.
      .map((step, index) => ({ step, index }))
      .sort((a, b) => a.step.month.localeCompare(b.step.month) || a.index - b.index)
      .map(({ step }) => step);
    if (steps.length === 0) undated++;
    else timelines.push({ playthroughId: playthrough.id, steps });
  }
  return { timelines, undated, endlessExcluded };
};

const stateAt = (timeline: DatedTimeline, month: string): ShelfState | null => {
  let state: ShelfState | null = null;
  for (const step of timeline.steps) {
    if (step.month > month) break;
    state = step.state;
  }
  return state;
};

const snapshot = (timelines: readonly DatedTimeline[], month: string): F1Point => {
  const counts: Record<ShelfState, number> = { playing: 0, completed: 0, resting: 0, dropped: 0 };
  for (const timeline of timelines) {
    const state = stateAt(timeline, month);
    if (state) counts[state]++;
  }
  const total = sum(SHELF_STATES.map((state) => counts[state]));
  const shares = { playing: 0, completed: 0, resting: 0, dropped: 0 };
  for (const state of SHELF_STATES) shares[state] = safeRatio(counts[state], total) ?? 0;
  return { month, counts, total, shares };
};

export const shelfOverTime = (
  playthroughs: readonly DhPlaythrough[],
  options: DhOptions = {},
): F1Result => {
  const now = options.now ?? new Date();
  const { timelines, undated, endlessExcluded } = timelinesOf(playthroughs, options.timeZone);
  const sample = sampleOf(timelines.length, F1_MIN_PLAYTHROUGHS);
  const lastMonth = monthKeyOf(now, options.timeZone);
  const firstMonth = timelines.reduce<string | null>((first, timeline) => {
    const month = timeline.steps[0].month;
    return first === null || month < first ? month : first;
  }, null);

  const months: F1Point[] = [];
  if (firstMonth !== null) {
    for (let month = firstMonth; month <= lastMonth; month = nextMonthKey(month))
      months.push(snapshot(timelines, month));
  }
  const years = months
    .filter((point) => point.month.endsWith('-12') || point.month === lastMonth)
    .map((point) => ({ ...point, year: Number(point.month.slice(0, 4)) }));

  let text: DhSentence;
  const comparable = years.filter((point) => point.total >= F1_MIN_SNAPSHOT);
  const first = comparable[0];
  const last = comparable[comparable.length - 1];
  if (!sample.enough) text = notEnoughSentence(sample, 'dated playthrough', 'dated playthroughs');
  else if (!first || !last || first === last)
    text = sentence('Finished games make up {share} of your shelf.', {
      share: fmtPercent(last?.shares.completed ?? 0),
    });
  else
    text = sentence('Finished games went from {from} of your shelf in {firstYear} to {to} now.', {
      from: fmtPercent(first.shares.completed),
      firstYear: String(first.year),
      to: fmtPercent(last.shares.completed),
    });

  return {
    ...sample,
    basis: 'reconstructed',
    months,
    years,
    undated,
    endlessExcluded,
    sentence: text,
  };
};

// Desglose de una foto: qué partidas estaban en ese estado a final de mes.
export const shelfBreakdownAt = (
  playthroughs: readonly DhPlaythrough[],
  month: string,
  state: ShelfState,
  options: DhOptions = {},
): string[] =>
  timelinesOf(playthroughs, options.timeZone)
    .timelines.filter((timeline) => stateAt(timeline, month) === state)
    .map((timeline) => timeline.playthroughId);

// ── F2 · Plataformas, origen y emulación por año ───────────────────────────

export const F2_MIN_PLAYTHROUGHS = 5;
export const UNKNOWN_CATEGORY = 'Unknown';

export interface F2Year {
  year: number;
  total: number;
  byPlatform: Record<string, number>;
  byOrigin: Record<string, number>;
  emulated: number;
  playthroughIds: string[];
}

export interface F2Hours {
  category: string;
  measuredHours: number;
  manualHours: number;
  playthroughs: number;
}

export interface F2Result extends DhSample {
  basis: 'reconstructed';
  // Por año de INICIO de la partida (vale la precisión de año).
  years: F2Year[];
  // Todo el historial, sin año: horas por plataforma (medidas y manuales
  // por separado) y número de partidas por origen.
  platforms: F2Hours[];
  origins: { category: string; playthroughs: number }[];
  emulatedShare: number | null;
  undated: number;
  sentence: DhSentence;
}

const isEmulatedPlaythrough = (playthrough: DhPlaythrough): boolean =>
  playthrough.isEmulated || playthrough.platform?.toLowerCase() === 'emulated';

export const platformsByYear = (
  playthroughs: readonly DhPlaythrough[],
  options: DhOptions = {},
): F2Result => {
  const years = new Map<number, F2Year>();
  const platforms = new Map<string, F2Hours>();
  const origins = new Map<string, number>();
  let undated = 0;
  let emulated = 0;
  for (const playthrough of playthroughs) {
    const platform = playthrough.platform?.trim() || UNKNOWN_CATEGORY;
    const origin = playthrough.origin?.trim() || UNKNOWN_CATEGORY;
    const hours = platforms.get(platform) ?? {
      category: platform,
      measuredHours: 0,
      manualHours: 0,
      playthroughs: 0,
    };
    hours.measuredHours += Math.max(0, playthrough.measuredHours);
    hours.manualHours += Math.max(0, playthrough.manualHours);
    hours.playthroughs++;
    platforms.set(platform, hours);
    origins.set(origin, (origins.get(origin) ?? 0) + 1);
    if (isEmulatedPlaythrough(playthrough)) emulated++;

    const start = realEvents(playthrough.events).find(
      (event) => event.type === 'started' && isYearPrecision(event.precision),
    );
    if (!start) {
      undated++;
      continue;
    }
    const year = localParts(start.occurredAt, options.timeZone).year;
    const bucket = years.get(year) ?? {
      year,
      total: 0,
      byPlatform: {},
      byOrigin: {},
      emulated: 0,
      playthroughIds: [],
    };
    bucket.total++;
    bucket.byPlatform[platform] = (bucket.byPlatform[platform] ?? 0) + 1;
    bucket.byOrigin[origin] = (bucket.byOrigin[origin] ?? 0) + 1;
    if (isEmulatedPlaythrough(playthrough)) bucket.emulated++;
    bucket.playthroughIds.push(playthrough.id);
    years.set(year, bucket);
  }
  const yearList = [...years.values()].sort((a, b) => a.year - b.year);
  const platformList = [...platforms.values()].sort(
    byDesc<F2Hours>(
      (item) => item.playthroughs,
      (item) => item.category,
    ),
  );
  const originList = [...origins.entries()]
    .map(([category, count]) => ({ category, playthroughs: count }))
    .sort(
      byDesc(
        (item) => item.playthroughs,
        (item) => item.category,
      ),
    );
  const dated = sum(yearList.map((year) => year.total));
  const sample = sampleOf(dated, F2_MIN_PLAYTHROUGHS);
  const top = platformList.find((item) => item.category !== UNKNOWN_CATEGORY);
  const emulatedShare = safeRatio(emulated, playthroughs.length);

  return {
    ...sample,
    basis: 'reconstructed',
    years: yearList,
    platforms: platformList,
    origins: originList,
    emulatedShare,
    undated,
    sentence:
      sample.enough && top
        ? sentence('{platform} carries {share} of your playthroughs; {emulated} were emulated.', {
            platform: top.category,
            share: fmtPercent(safeRatio(top.playthroughs, playthroughs.length) ?? 0),
            emulated: pluralize(emulated, 'playthrough', 'playthroughs'),
          })
        : notEnoughSentence(
            sample,
            'playthrough with a start date',
            'playthroughs with a start date',
          ),
  };
};

// ── F3 · GB por PC ─────────────────────────────────────────────────────────

export const F3_MIN_INSTALLS = 1;
// «Sin tocar» = más de 6 meses sin jugarse (o nunca).
export const F3_STALE_DAYS = 183;
const GB = 1024 ** 3;

export interface F3Device {
  deviceId: string;
  deviceName: string;
  bytes: number;
  gb: number;
  installs: number;
  unknownSize: number;
  staleBytes: number;
  staleGb: number;
  staleGameIds: string[];
  gameIds: string[];
}

export interface F3Result extends DhSample {
  basis: 'measured';
  devices: F3Device[];
  totalGb: number;
  staleGb: number;
  sentence: DhSentence;
}

export const storageByDevice = (
  installs: readonly DhInstall[],
  options: DhOptions = {},
): F3Result => {
  const now = options.now ?? new Date();
  const staleBefore = now.getTime() - F3_STALE_DAYS * 86_400_000;
  const devices = new Map<string, F3Device>();
  let measured = 0;
  for (const install of installs) {
    const device = devices.get(install.deviceId) ?? {
      deviceId: install.deviceId,
      deviceName: install.deviceName,
      bytes: 0,
      gb: 0,
      installs: 0,
      unknownSize: 0,
      staleBytes: 0,
      staleGb: 0,
      staleGameIds: [],
      gameIds: [],
    };
    device.installs++;
    device.gameIds.push(install.gameId);
    if (install.bytes === null || !(install.bytes >= 0)) device.unknownSize++;
    else {
      measured++;
      device.bytes += install.bytes;
      const lastPlayed = install.lastPlayedAt?.getTime();
      if (lastPlayed === undefined || lastPlayed < staleBefore) {
        device.staleBytes += install.bytes;
        device.staleGameIds.push(install.gameId);
      }
    }
    device.gb = device.bytes / GB;
    device.staleGb = device.staleBytes / GB;
    devices.set(install.deviceId, device);
  }
  const list = [...devices.values()].sort(
    byDesc<F3Device>(
      (item) => item.bytes,
      (item) => item.deviceId,
    ),
  );
  const sample = sampleOf(measured, F3_MIN_INSTALLS);
  const totalGb = sum(list.map((item) => item.gb));
  const staleGb = sum(list.map((item) => item.staleGb));
  const biggest = list[0];
  return {
    ...sample,
    basis: 'measured',
    devices: list,
    totalGb,
    staleGb,
    sentence:
      sample.enough && biggest
        ? sentence('{device} holds {gb} GB. {stale} GB is games untouched for six months.', {
            device: biggest.deviceName,
            gb: fmtNumber(biggest.gb),
            stale: fmtNumber(staleGb),
          })
        : notEnoughSentence(sample, 'measured install', 'measured installs'),
  };
};

// ── F4 · Lo que compraste y sigue esperando ────────────────────────────────

export const F4_MIN_PURCHASED_GAMES = 5;
// «Apenas tocado»: menos de 1 h en total.
export const F4_MAX_HOURS = 1;
export const F4_AGE_LABELS: readonly string[] = ['<6 mo', '6–12 mo', '1–2 yr', '2–4 yr', '4 yr+'];
const F4_AGE_LIMITS_DAYS = [183, 365, 730, 1461];

export interface F4Game {
  gameId: string;
  title: string;
  hours: number;
  // Días desde la primera compra fechada al día.
  waitingDays: number;
}

export interface F4Result extends DhSample {
  basis: 'reconstructed';
  games: F4Game[];
  buckets: { label: string; count: number; gameIds: string[] }[];
  oldest: F4Game | null;
  overFourYearsShare: number | null;
  // Compras de juegos en espera con fecha de solo mes o año: sin antigüedad.
  undated: number;
  gameIds: string[];
  sentence: DhSentence;
}

export const waitingPurchases = (
  purchases: readonly DhPurchase[],
  playthroughs: readonly DhPlaythrough[],
  options: DhOptions = {},
): F4Result => {
  const now = options.now ?? new Date();
  const hours = hoursByGame(playthroughs);
  const statesByGame = new Map<string, (DhRealState | null)[]>();
  for (const playthrough of playthroughs) {
    const list = statesByGame.get(playthrough.gameId) ?? [];
    list.push(currentState(playthrough));
    statesByGame.set(playthrough.gameId, list);
  }
  const titles = new Map(
    playthroughs.map((playthrough) => [playthrough.gameId, playthrough.title]),
  );

  const firstPurchase = new Map<string, Date | null>();
  for (const purchase of purchases) {
    if (purchase.type !== 'purchase' || !(purchase.amount > 0)) continue;
    const current = firstPurchase.get(purchase.gameId);
    if (!isDurationPrecision(purchase.precision)) {
      if (current === undefined) firstPurchase.set(purchase.gameId, null);
      continue;
    }
    if (!current || purchase.occurredAt.getTime() < current.getTime())
      firstPurchase.set(purchase.gameId, purchase.occurredAt);
  }

  const games: F4Game[] = [];
  let undated = 0;
  for (const [gameId, purchasedAt] of firstPurchase) {
    const total = hours.get(gameId)?.totalHours ?? 0;
    const states = statesByGame.get(gameId) ?? [];
    const decided = states.some((state) => state === 'completed' || state === 'dropped');
    if (decided || total >= F4_MAX_HOURS) continue;
    if (purchasedAt === null) {
      undated++;
      continue;
    }
    games.push({
      gameId,
      title: titles.get(gameId) ?? gameId,
      hours: total,
      waitingDays: Math.max(0, calendarDaysBetween(purchasedAt, now, options.timeZone)),
    });
  }
  games.sort(
    byDesc<F4Game>(
      (game) => game.waitingDays,
      (game) => game.gameId,
    ),
  );
  const buckets = F4_AGE_LABELS.map((label) => ({ label, count: 0, gameIds: [] as string[] }));
  for (const game of games) {
    let index = F4_AGE_LIMITS_DAYS.findIndex((limit) => game.waitingDays < limit);
    if (index === -1) index = F4_AGE_LIMITS_DAYS.length;
    buckets[index].count++;
    buckets[index].gameIds.push(game.gameId);
  }
  const oldest = games[0] ?? null;
  const overFourYearsShare = safeRatio(buckets[4].count, games.length);
  const sample = sampleOf(firstPurchase.size, F4_MIN_PURCHASED_GAMES);

  let text: DhSentence;
  if (!sample.enough)
    text = notEnoughSentence(sample, 'game with a purchase', 'games with a purchase');
  else if (!oldest) text = sentence('Everything you bought has been played.');
  else
    text = sentence(
      '{count} you bought {verb} still waiting. The longest: {title}, for {years} years.',
      {
        count: pluralize(games.length, 'game', 'games'),
        verb: games.length === 1 ? 'is' : 'are',
        title: oldest.title,
        years: fmtNumber(oldest.waitingDays / 365.25, 1),
      },
    );

  return {
    ...sample,
    basis: 'reconstructed',
    games,
    buckets,
    oldest,
    overFourYearsShare,
    undated,
    gameIds: games.map((game) => game.gameId),
    sentence: text,
  };
};

// ── F5 · Juegos infinitos ──────────────────────────────────────────────────

export const F5_MIN_GAMES = 3;
export const F5_TOP = 5;

export interface F5Game {
  gameId: string;
  title: string;
  hours: number;
}

export interface F5Result extends DhSample {
  basis: 'registered';
  endlessCount: number;
  endlessHours: number;
  totalHours: number;
  hoursShare: number | null;
  top: F5Game[];
  // Juegos infinitos con alguna actividad fechada cada año (sesión medida,
  // cambio de estado con año o logro con fecha fiable).
  returnsByYear: { year: number; count: number; gameIds: string[] }[];
  averageReturnsPerYear: number | null;
  gameIds: string[];
  sentence: DhSentence;
}

export const endlessGames = (
  playthroughs: readonly DhPlaythrough[],
  sessions: readonly DhSession[],
  achievements: readonly DhAchievement[],
  options: DhOptions = {},
): F5Result => {
  const hours = hoursByGame(playthroughs);
  const endless = [...hours.values()].filter((game) => game.endless);
  const endlessIds = new Set(endless.map((game) => game.gameId));
  const totalHours = sum([...hours.values()].map((game) => game.totalHours));
  const endlessHours = sum(endless.map((game) => game.totalHours));

  const active = new Map<number, Set<string>>();
  const mark = (
    gameId: string,
    date: Date,
    year = localParts(date, options.timeZone).year,
  ): void => {
    if (!endlessIds.has(gameId)) return;
    const set = active.get(year) ?? new Set<string>();
    set.add(gameId);
    active.set(year, set);
  };
  // Una sesión medida va por su año de juego (de 06:00 a 06:00).
  for (const session of sessions)
    if (session.measured)
      mark(session.gameId, session.startedAt, playYearOfKey(session.startedAt, options.timeZone));
  for (const playthrough of playthroughs)
    for (const event of realEvents(playthrough.events))
      if (isYearPrecision(event.precision)) mark(playthrough.gameId, event.occurredAt);
  for (const achievement of achievements)
    if (achievement.dateReliable) mark(achievement.gameId, achievement.unlockedAt);

  const returnsByYear = [...active.entries()]
    .map(([year, set]) => ({ year, count: set.size, gameIds: [...set].sort() }))
    .sort((a, b) => a.year - b.year);
  const averageReturnsPerYear = returnsByYear.length
    ? sum(returnsByYear.map((year) => year.count)) / returnsByYear.length
    : null;
  const top = endless
    .map((game) => ({ gameId: game.gameId, title: game.title, hours: game.totalHours }))
    .sort(
      byDesc<F5Game>(
        (game) => game.hours,
        (game) => game.gameId,
      ),
    );
  const sample = sampleOf(endless.length, F5_MIN_GAMES);
  const hoursShare = safeRatio(endlessHours, totalHours);

  let text: DhSentence;
  if (!sample.enough) text = notEnoughSentence(sample, 'endless game', 'endless games');
  else if (averageReturnsPerYear === null)
    text = sentence('{share} of your hours go to {count}.', {
      share: fmtPercent(hoursShare ?? 0),
      count: pluralize(endless.length, 'endless game', 'endless games'),
    });
  else
    text = sentence(
      '{share} of your hours go to {count}. You come back to about {avg} of them a year.',
      {
        share: fmtPercent(hoursShare ?? 0),
        count: pluralize(endless.length, 'endless game', 'endless games'),
        avg: fmtNumber(averageReturnsPerYear),
      },
    );

  return {
    ...sample,
    basis: 'registered',
    endlessCount: endless.length,
    endlessHours,
    totalHours,
    hoursShare,
    top: top.slice(0, F5_TOP),
    returnsByYear,
    averageReturnsPerYear,
    gameIds: top.map((game) => game.gameId),
    sentence: text,
  };
};

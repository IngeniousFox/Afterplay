import {
  playDayKeyOf,
  sessionYearOf,
  dayNumberOfKey,
  fmtHours,
  fmtMoney,
  fmtNumber,
  fmtPercent,
  isMonthPrecision,
  isYearPrecision,
  localParts,
  median,
  realEvents,
  safeRatio,
  sentence,
  sum,
  timedSessions,
  type DhSentence,
} from './core';
import { pickHeadlines, type Headline, type HeadlineMetric } from './headlines';
import type { DhOptions, DhPlaythrough, DhPurchase, DhSession } from './types';

// CAPÍTULO H: TÚ FRENTE A TI MISMO. Las ~12 métricas de un año, la base de
// H1 (comparar dos años) y H4 (la frase del año).

export interface DhYearInput {
  playthroughs: readonly DhPlaythrough[];
  sessions: readonly DhSession[];
  purchases: readonly DhPurchase[];
  /**
   * The year's headline figures as Overview gives them (P2-H7, P2-H1): hours,
   * games played, games finished and everything spent per currency, from
   * `shared/domain/statsTotals`. With it, Compare and the year phrases show the
   * same hours, games, finished and cost per hour as Overview instead of
   * recounting them; without it (tests, the mobile web), they are recounted.
   */
  official?: (year: number) => DhOfficialYear;
}

export interface DhOfficialYear {
  hours: number;
  games: number;
  finished: number;
  spent: readonly { currency: string; amount: number }[];
}

export type YearMetricKey =
  | 'hours'
  | 'games'
  | 'finished'
  | 'dropRate'
  | 'medianSession'
  | 'nightShare'
  | 'releaseLag'
  | 'costPerHour'
  | 'topGenre'
  | 'concentration'
  | 'hltbRatio'
  | 'activeDays';

export type YearMetricKind = 'hours' | 'count' | 'share' | 'years' | 'money' | 'ratio' | 'category';

export interface YearMetricDef {
  key: YearMetricKey;
  label: string;
  kind: YearMetricKind;
  // measured = solo sesiones; registered = sesiones + horas manuales;
  // reconstructed = estados, compras o metadatos.
  basis: 'measured' | 'registered' | 'reconstructed';
  // Mínimo de elementos para que el valor de un año cuente.
  min: number;
}

// Mínimos de muestra de cada métrica.
export const H1_MIN_CLOSURES = 5;
export const H1_MIN_SESSIONS = 5;
export const H1_MIN_GAMES = 3;

export const YEAR_METRICS: readonly YearMetricDef[] = [
  { key: 'hours', label: 'Hours', kind: 'hours', basis: 'registered', min: 1 },
  { key: 'games', label: 'Games played', kind: 'count', basis: 'reconstructed', min: 1 },
  { key: 'finished', label: 'Finished', kind: 'count', basis: 'reconstructed', min: 1 },
  {
    key: 'dropRate',
    label: 'Drop rate',
    kind: 'share',
    basis: 'reconstructed',
    min: H1_MIN_CLOSURES,
  },
  {
    key: 'medianSession',
    label: 'Median session',
    kind: 'hours',
    basis: 'measured',
    min: H1_MIN_SESSIONS,
  },
  {
    key: 'nightShare',
    label: 'Night play',
    kind: 'share',
    basis: 'measured',
    min: H1_MIN_SESSIONS,
  },
  {
    key: 'releaseLag',
    label: 'Years after release',
    kind: 'years',
    basis: 'reconstructed',
    min: H1_MIN_GAMES,
  },
  { key: 'costPerHour', label: 'Cost per hour', kind: 'money', basis: 'registered', min: 1 },
  { key: 'topGenre', label: 'Top genre', kind: 'category', basis: 'registered', min: H1_MIN_GAMES },
  {
    key: 'concentration',
    label: 'Top 3 share',
    kind: 'share',
    basis: 'registered',
    min: H1_MIN_GAMES,
  },
  {
    key: 'hltbRatio',
    label: 'Time vs HLTB',
    kind: 'ratio',
    basis: 'reconstructed',
    min: H1_MIN_GAMES,
  },
  {
    key: 'activeDays',
    label: 'Active days',
    kind: 'share',
    basis: 'measured',
    min: H1_MIN_SESSIONS,
  },
];

export interface YearMetricValue {
  key: YearMetricKey;
  value: number | null;
  category: string | null;
  available: boolean;
  n: number;
  /** For money: the currency of `value` (absent = the options' currency). */
  currency?: string;
}

export type YearMetrics = Record<YearMetricKey, YearMetricValue>;

// «De noche» = sesiones que arrancan entre las 22:00 y las 06:00.
export const isNightHour = (hour: number): boolean => hour >= 22 || hour < 6;

const daysInYear = (year: number): number =>
  dayNumberOfKey(`${year + 1}-01-01`) - dayNumberOfKey(`${year}-01-01`);

// Las 12 métricas de un año. Cada una dice si está disponible y con cuántos
// elementos; un año sin datos sale con todo `available: false`.
export const yearMetrics = (
  input: DhYearInput,
  year: number,
  options: DhOptions = {},
): YearMetrics => {
  const tz = options.timeZone;
  const now = options.now ?? new Date();
  const inYear = (date: Date): boolean => localParts(date, tz).year === year;
  // Las sesiones van por su año de juego (de 06:00 a 06:00, `shared/playDay`).
  const sessionInYear = (session: { startedAt: Date; measured: boolean }): boolean =>
    sessionYearOf(session, tz) === year;

  // Sesiones: las medidas para lo horario; todas (también legacy_manual) para
  // el total de horas, que es «registrado».
  const timed = timedSessions(input.sessions).filter(sessionInYear);
  const allSessions = input.sessions.filter(
    (session) => session.durationSec !== null && session.durationSec > 0 && sessionInYear(session),
  );

  // Horas por juego en el año: sesiones del año + horas manuales ancladas a él.
  const hoursByGame = new Map<string, number>();
  for (const session of allSessions)
    hoursByGame.set(
      session.gameId,
      (hoursByGame.get(session.gameId) ?? 0) + (session.durationSec ?? 0) / 3600,
    );
  for (const playthrough of input.playthroughs)
    if (playthrough.manualYear === year && playthrough.manualHours > 0)
      hoursByGame.set(
        playthrough.gameId,
        (hoursByGame.get(playthrough.gameId) ?? 0) + playthrough.manualHours,
      );
  const totalHours = sum([...hoursByGame.values()]);

  // Juegos activos: horas del año o un cambio de estado fechado en él.
  const active = new Set(hoursByGame.keys());
  let finished = 0;
  let dropped = 0;
  const lags: number[] = [];
  const hltbRatios: number[] = [];
  for (const playthrough of input.playthroughs) {
    const events = realEvents(playthrough.events);
    for (const event of events)
      if (isYearPrecision(event.precision) && inYear(event.occurredAt))
        active.add(playthrough.gameId);
    const start = events.find(
      (event) => event.type === 'started' && isMonthPrecision(event.precision),
    );
    if (start && inYear(start.occurredAt) && playthrough.releaseYear) {
      const lag = year - playthrough.releaseYear;
      if (lag >= 0) lags.push(lag);
    }
    if (playthrough.endless) continue;
    const completedHere = events.some(
      (event) =>
        event.type === 'completed' && isYearPrecision(event.precision) && inYear(event.occurredAt),
    );
    const droppedHere = events.some(
      (event) =>
        event.type === 'dropped' && isYearPrecision(event.precision) && inYear(event.occurredAt),
    );
    if (completedHere) {
      finished++;
      const hours = playthrough.measuredHours + playthrough.manualHours;
      const ratio = safeRatio(hours, playthrough.hltbMainHours ?? 0);
      if (ratio !== null && hours > 0) hltbRatios.push(ratio);
    }
    if (droppedHere) dropped++;
  }
  // «Games played» del año con LA regla de la cifra de Overview (`gamesPlayedIn`,
  // statsTotals.ts), V14-3: la frase decía «You played 17 games» junto a un
  // «Games played 12» porque contaba `active`, que mete un cambio de estado
  // solo. Jugado = alguna sesión del año (la abierta y la de 0 s incluidas,
  // por su año de juego) o horas a mano atribuidas a él.
  const played = new Set<string>();
  for (const session of input.sessions) if (sessionInYear(session)) played.add(session.gameId);
  for (const playthrough of input.playthroughs)
    if (playthrough.manualYear === year && playthrough.manualHours > 0)
      played.add(playthrough.gameId);
  const official = input.official?.(year);
  const hasData =
    active.size > 0 ||
    played.size > 0 ||
    (official !== undefined && (official.hours > 0 || official.games > 0));

  // Gasto del año.
  const spend = sum(
    input.purchases
      .filter((purchase) => purchase.amount > 0 && inYear(purchase.occurredAt))
      .map((purchase) => purchase.amount),
  );
  const purchaseCount = input.purchases.filter(
    (purchase) => purchase.amount > 0 && inYear(purchase.occurredAt),
  ).length;

  // Género top por horas del año.
  const genreHours = new Map<string, number>();
  const genreOf = new Map<string, string>();
  for (const playthrough of input.playthroughs) {
    const genre = playthrough.genres?.[0];
    if (genre && !genreOf.has(playthrough.gameId)) genreOf.set(playthrough.gameId, genre);
  }
  let gamesWithGenre = 0;
  for (const [gameId, hours] of hoursByGame) {
    const genre = genreOf.get(gameId);
    if (!genre || hours <= 0) continue;
    gamesWithGenre++;
    genreHours.set(genre, (genreHours.get(genre) ?? 0) + hours);
  }
  const topGenre =
    [...genreHours.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ??
    null;

  // Concentración: cuota de horas de los 3 juegos con más horas.
  const sortedHours = [...hoursByGame.values()].filter((hours) => hours > 0).sort((a, b) => b - a);
  const concentration = safeRatio(sum(sortedHours.slice(0, 3)), totalHours);

  // Lo medido: mediana de sesión, % nocturno, días activos.
  const timedSeconds = sum(timed.map((session) => session.durationSec ?? 0));
  const nightSeconds = sum(
    timed
      .filter((session) => isNightHour(localParts(session.startedAt, tz).hour))
      .map((session) => session.durationSec ?? 0),
  );
  const activeDays = new Set(timed.map((session) => playDayKeyOf(session.startedAt, tz))).size;
  // Los días transcurridos del año, hasta el día de juego de ahora.
  const todayKey = playDayKeyOf(now, tz);
  const elapsedDays =
    Number(todayKey.slice(0, 4)) === year
      ? dayNumberOfKey(todayKey) - dayNumberOfKey(`${year}-01-01`) + 1
      : daysInYear(year);
  const medianSession = median(timed.map((session) => session.durationSec ?? 0));

  const value = (
    key: YearMetricKey,
    n: number,
    raw: number | null,
    category: string | null = null,
  ): YearMetricValue => {
    const def = YEAR_METRICS.find((item) => item.key === key) as YearMetricDef;
    const available = hasData && n >= def.min && (raw !== null || category !== null);
    return {
      key,
      value: available ? raw : null,
      category: available ? category : null,
      available,
      n,
    };
  };

  // P2-H7: with Overview's figures, its hours, games, finished and cost per
  // hour. Cost per hour exists only in ONE currency (P2-H5): a year paid in
  // two has no single figure to compare.
  const shownHours = official ? official.hours : totalHours;
  const shownGames = official ? official.games : played.size;
  const shownFinished = official ? official.finished : finished;
  const paid = official ? (official.spent.length === 1 ? official.spent[0] : null) : null;
  const costPerHour: YearMetricValue = official
    ? {
        ...value(
          'costPerHour',
          paid && paid.amount > 0 ? Math.max(1, purchaseCount) : 0,
          paid && paid.amount > 0 ? safeRatio(paid.amount, shownHours) : null,
        ),
        ...(paid ? { currency: paid.currency } : {}),
      }
    : value('costPerHour', purchaseCount, safeRatio(spend, totalHours));

  return {
    hours: value('hours', shownHours > 0 ? Math.max(1, hoursByGame.size) : 0, shownHours),
    games: value('games', shownGames, shownGames),
    // Terminados vale 0 si el año tiene datos: es una cifra, no un hueco.
    finished: value('finished', hasData ? Math.max(1, shownFinished) : 0, shownFinished),
    dropRate: value('dropRate', finished + dropped, safeRatio(dropped, finished + dropped)),
    medianSession: value(
      'medianSession',
      timed.length,
      medianSession === null ? null : medianSession / 3600,
    ),
    nightShare: value('nightShare', timed.length, safeRatio(nightSeconds, timedSeconds)),
    releaseLag: value('releaseLag', lags.length, median(lags)),
    costPerHour,
    topGenre: value('topGenre', gamesWithGenre, null, topGenre),
    concentration: value('concentration', sortedHours.length, concentration),
    hltbRatio: value('hltbRatio', hltbRatios.length, median(hltbRatios)),
    activeDays: value('activeDays', timed.length, safeRatio(activeDays, elapsedDays)),
  };
};

// Años con algún dato (actividad, estado o gasto), en orden.
export const yearsWithData = (input: DhYearInput, options: DhOptions = {}): number[] => {
  const years = new Set<number>();
  const add = (date: Date): void => {
    years.add(localParts(date, options.timeZone).year);
  };
  for (const session of input.sessions) years.add(sessionYearOf(session, options.timeZone));
  for (const playthrough of input.playthroughs) {
    if (playthrough.manualYear && playthrough.manualHours > 0) years.add(playthrough.manualYear);
    for (const event of realEvents(playthrough.events))
      if (isYearPrecision(event.precision)) add(event.occurredAt);
  }
  // A date typed in the future (a «Beaten» in 2030) opens no year (P3-H12).
  const latest = options.now ? localParts(options.now, options.timeZone).year : Infinity;
  return [...years].filter((year) => year <= latest).sort((a, b) => a - b);
};

export const formatYearMetric = (kind: YearMetricKind, value: number, currency = 'EUR'): string => {
  switch (kind) {
    case 'hours':
      return fmtHours(value);
    case 'share':
      return fmtPercent(value);
    case 'years':
      return `${fmtNumber(value, 1)} yr`;
    case 'money':
      return fmtMoney(value, currency);
    case 'ratio':
      return `${fmtNumber(value, 1)}×`;
    default:
      return fmtNumber(value);
  }
};

// ── H1 · Compara dos años ──────────────────────────────────────────────────

export const H1_MIN_SHARED_METRICS = 3;
export const H1_TOP_DIFFERENCES = 3;

const CHANGE_TEMPLATES: Record<Exclude<YearMetricKey, 'topGenre'>, [string, string]> = {
  hours: ['You played more: {a} → {b}.', 'You played less: {a} → {b}.'],
  games: ['You played more games: {a} → {b}.', 'You played fewer games: {a} → {b}.'],
  finished: ['You finished more games: {a} → {b}.', 'You finished fewer games: {a} → {b}.'],
  dropRate: [
    'You dropped more of what you closed: {a} → {b}.',
    'You dropped less of what you closed: {a} → {b}.',
  ],
  medianSession: ['Your sessions got longer: {a} → {b}.', 'Your sessions got shorter: {a} → {b}.'],
  nightShare: ['You played more at night: {a} → {b}.', 'You played less at night: {a} → {b}.'],
  releaseLag: [
    'You played older games: {a} → {b} after release.',
    'You played newer games: {a} → {b} after release.',
  ],
  costPerHour: ['Each hour cost more: {a} → {b}.', 'Each hour cost less: {a} → {b}.'],
  concentration: [
    'Your time was more concentrated: {a} → {b} in your top 3.',
    'Your time was more spread out: {a} → {b} in your top 3.',
  ],
  hltbRatio: [
    'You took longer against HLTB: {a} → {b}.',
    'You finished faster against HLTB: {a} → {b}.',
  ],
  activeDays: ['You played on more days: {a} → {b}.', 'You played on fewer days: {a} → {b}.'],
};

export interface H1Side {
  value: number | null;
  category: string | null;
  display: string | null;
  available: boolean;
  n: number;
}

export interface H1Metric {
  key: YearMetricKey;
  label: string;
  kind: YearMetricKind;
  basis: YearMetricDef['basis'];
  min: number;
  a: H1Side;
  b: H1Side;
  delta: number | null;
  // 0..1: cuánto cambió, comparable entre métricas.
  score: number | null;
}

export interface H1Difference {
  key: YearMetricKey;
  score: number;
  sentence: DhSentence;
}

export interface H1Result {
  yearA: number;
  yearB: number;
  metrics: H1Metric[];
  differences: H1Difference[];
  // Métricas disponibles en los dos años.
  n: number;
  min: number;
  enough: boolean;
  missing: number;
  sentence: DhSentence;
}

// Puntuación de un cambio: en cuotas, puntos porcentuales sobre 50; en el
// resto, cambio relativo sobre el mayor de los dos (1 si sale de cero).
const changeScore = (kind: YearMetricKind, a: number, b: number): number => {
  if (kind === 'share') return Math.min(1, Math.abs(b - a) / 0.5);
  const scale = Math.max(Math.abs(a), Math.abs(b));
  return scale > 0 ? Math.abs(b - a) / scale : 0;
};

export const compareYears = (
  input: DhYearInput,
  yearA: number,
  yearB: number,
  options: DhOptions = {},
): H1Result => {
  const currency = options.currency ?? 'EUR';
  const ma = yearMetrics(input, yearA, options);
  const mb = yearMetrics(input, yearB, options);
  const side = (def: YearMetricDef, item: YearMetricValue): H1Side => ({
    value: item.value,
    category: item.category,
    display:
      def.kind === 'category'
        ? item.category
        : item.value === null
          ? null
          : formatYearMetric(def.kind, item.value, item.currency ?? currency),
    available: item.available,
    n: item.n,
  });

  const metrics: H1Metric[] = YEAR_METRICS.map((def) => {
    const a = side(def, ma[def.key]);
    const b = side(def, mb[def.key]);
    let delta: number | null = null;
    let score: number | null = null;
    // Money in two different currencies is shown, never compared (P2-H5).
    const sameCurrency = (ma[def.key].currency ?? currency) === (mb[def.key].currency ?? currency);
    if (a.available && b.available && sameCurrency) {
      if (def.kind === 'category') score = a.category === b.category ? 0 : 0.5;
      else if (a.value !== null && b.value !== null) {
        delta = b.value - a.value;
        score = changeScore(def.kind, a.value, b.value);
      }
    }
    return {
      key: def.key,
      label: def.label,
      kind: def.kind,
      basis: def.basis,
      min: def.min,
      a,
      b,
      delta,
      score,
    };
  });

  const differences: H1Difference[] = metrics
    .filter((metric) => metric.score !== null && metric.score > 0)
    .sort((x, y) => (y.score ?? 0) - (x.score ?? 0) || x.key.localeCompare(y.key))
    .slice(0, H1_TOP_DIFFERENCES)
    .map((metric) => {
      const values = { a: metric.a.display ?? '', b: metric.b.display ?? '' };
      const text =
        metric.key === 'topGenre'
          ? sentence('Your top genre moved from {a} to {b}.', values)
          : sentence(CHANGE_TEMPLATES[metric.key][(metric.delta ?? 0) > 0 ? 0 : 1], values);
      return { key: metric.key, score: metric.score ?? 0, sentence: text };
    });

  const shared = metrics.filter((metric) => metric.a.available && metric.b.available).length;
  const emptyA = metrics.every((metric) => !metric.a.available);
  const emptyB = metrics.every((metric) => !metric.b.available);
  let text: DhSentence;
  if (emptyA || emptyB) {
    const years = [emptyA ? yearA : null, emptyB ? yearB : null].filter(
      (y): y is number => y !== null,
    );
    text = sentence(years.length === 2 ? 'No data for {a} or {b} yet.' : 'No data for {a} yet.', {
      a: String(years[0]),
      b: String(years[1] ?? ''),
    });
  } else if (shared < H1_MIN_SHARED_METRICS)
    text = sentence('{a} and {b} only share {n} comparable numbers.', {
      a: String(yearA),
      b: String(yearB),
      n: String(shared),
    });
  else if (differences.length === 0)
    text = sentence('{a} and {b} look almost the same.', { a: String(yearA), b: String(yearB) });
  else
    text = sentence('{changes}', {
      changes: differences.map((item) => item.sentence.text).join(' '),
    });

  return {
    yearA,
    yearB,
    metrics,
    differences,
    n: shared,
    min: H1_MIN_SHARED_METRICS,
    enough: shared >= H1_MIN_SHARED_METRICS,
    missing: Math.max(0, H1_MIN_SHARED_METRICS - shared),
    sentence: text,
  };
};

// ── H4 · La frase del año ──────────────────────────────────────────────────

const PHRASE_TEMPLATES: Record<Exclude<YearMetricKey, 'topGenre'>, HeadlineMetric['templates']> = {
  hours: {
    high: 'You played {value}, {diff} more than your usual year.',
    low: 'You played {value}, {diff} less than your usual year.',
    recordHigh: 'You played {value}, your biggest year yet.',
  },
  games: {
    high: 'You played {value} games, more than your usual {mean}.',
    low: 'You played {value} games, fewer than your usual {mean}.',
    recordHigh: 'You played {value} games, your most ever.',
  },
  finished: {
    high: 'You finished {value} games, more than your usual {mean}.',
    low: 'You finished {value} games, fewer than your usual {mean}.',
    recordHigh: 'You finished {value} games, your record.',
  },
  dropRate: {
    high: 'You dropped {value} of what you closed, above your usual {mean}.',
    low: 'You dropped only {value} of what you closed, below your usual {mean}.',
    recordLow: 'You dropped only {value} of what you closed, your lowest ever.',
  },
  medianSession: {
    high: 'Your sessions ran {diff} longer than usual.',
    low: 'Your sessions were {diff} shorter than usual.',
    recordHigh: 'Your sessions were the longest ever: {value} at the median.',
  },
  nightShare: {
    high: 'You played {value} of your time at night, above your usual {mean}.',
    low: 'You played less at night: {value} against your usual {mean}.',
  },
  releaseLag: {
    high: 'You played older games: {value} after release on average.',
    low: 'You played newer games: {value} after release on average.',
  },
  costPerHour: {
    high: 'Each hour cost {value}, above your usual {mean}.',
    low: 'Each hour cost {value}, below your usual {mean}.',
    recordLow: 'Each hour cost {value}, your best value yet.',
  },
  concentration: {
    high: 'Your top 3 games took {value} of your time, more focused than usual.',
    low: 'Your top 3 games took {value} of your time, more spread out than usual.',
  },
  hltbRatio: {
    high: 'You took {value} the HLTB time to finish, slower than usual.',
    low: 'You took {value} the HLTB time to finish, faster than usual.',
  },
  activeDays: {
    high: 'You played on {value} of days, more than your usual {mean}.',
    low: 'You played on {value} of days, fewer than your usual {mean}.',
  },
};

export const H4_MIN_HISTORY_YEARS = 3;

export interface H4Result {
  year: number;
  phrases: Headline[];
  // Años de historia usados (los demás años con datos).
  historyYears: number[];
  n: number;
  min: number;
  enough: boolean;
  missing: number;
  sentence: DhSentence;
}

// Las 3 métricas más extremas del año frente a TU historia (los otros años
// con datos), con plantillas. Lo medido compara solo con años medidos: cada
// métrica usa los años en los que está disponible.
export const yearPhrases = (
  input: DhYearInput,
  year: number,
  options: DhOptions = {},
): H4Result => {
  const currency = options.currency ?? 'EUR';
  const historyYears = yearsWithData(input, options).filter((item) => item !== year);
  const target = yearMetrics(input, year, options);
  const history = historyYears.map((item) => yearMetrics(input, item, options));

  const metrics: HeadlineMetric[] = [];
  for (const def of YEAR_METRICS) {
    if (def.kind === 'category') continue;
    const current = target[def.key];
    if (!current.available || current.value === null) continue;
    const currentCurrency = current.currency ?? currency;
    const past = history
      .map((metricsOfYear) => metricsOfYear[def.key])
      .filter(
        (item) =>
          item.available && item.value !== null && (item.currency ?? currency) === currentCurrency,
      )
      .map((item) => item.value as number);
    metrics.push({
      key: def.key,
      label: def.label,
      value: current.value,
      history: past,
      format: (value) => formatYearMetric(def.kind, value, currentCurrency),
      templates: PHRASE_TEMPLATES[def.key as Exclude<YearMetricKey, 'topGenre'>],
    });
  }
  const phrases = pickHeadlines(metrics, { minHistory: H4_MIN_HISTORY_YEARS });
  const n = historyYears.length;
  const enough = n >= H4_MIN_HISTORY_YEARS;
  return {
    year,
    phrases,
    historyYears,
    n,
    min: H4_MIN_HISTORY_YEARS,
    enough,
    missing: Math.max(0, H4_MIN_HISTORY_YEARS - n),
    sentence: !enough
      ? sentence('Needs {missing} more {unit} of history to show this.', {
          missing: String(H4_MIN_HISTORY_YEARS - n),
          unit: H4_MIN_HISTORY_YEARS - n === 1 ? 'year' : 'years',
        })
      : phrases.length === 0
        ? sentence('{year} looked a lot like your other years.', { year: String(year) })
        : sentence('{phrases}', {
            phrases: phrases.map((phrase) => phrase.sentence.text).join(' '),
          }),
  };
};

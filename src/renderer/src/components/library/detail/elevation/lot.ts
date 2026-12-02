import { weeksAtPace } from '../../../../../../shared/domain/home/shelf';
import type { HltbTimes } from './scale';
import { formatMonthYear } from '../../../../lib/format';
import { releaseDaysAway } from '../../../../lib/releaseDate';
import { cap, fullDate, hrs, num, roundH } from './words';

// EL SOLAR DE UN JUEGO DEL PLAN. Todavía no tiene edificio: un contorno a rayas
// tan alto como la duración elegida, en la calle de noche de la ficha, y a sus
// lados, para dar escala, dos juegos tuyos terminados de un tamaño parecido (el
// más cercano por debajo y el más cercano por encima). Sin tiempos o sin salir:
// el solar se desvanece hacia arriba y lleva un cartel clavado. Puro.

export type PlotFinished = {
  gameId: string;
  title: string;
  coverUrl: string | null;
  hours: number;
};

/**
 * Los dos vecinos del solar: el terminado más cercano en horas por debajo (o
 * igual) y el más cercano por encima, uno por juego (su partida más cercana) y
 * sin el propio. Cualquiera de los dos puede faltar.
 */
export const finishedNeighbours = (
  finished: readonly PlotFinished[],
  hours: number,
  selfId: string,
): { below: PlotFinished | null; above: PlotFinished | null } => {
  const best = new Map<string, PlotFinished>();
  for (const entry of finished) {
    if (entry.gameId === selfId || entry.hours <= 0) continue;
    const known = best.get(entry.gameId);
    if (!known || Math.abs(entry.hours - hours) < Math.abs(known.hours - hours))
      best.set(entry.gameId, entry);
  }
  const games = [...best.values()].sort(
    (a, b) =>
      Math.abs(a.hours - hours) - Math.abs(b.hours - hours) || a.title.localeCompare(b.title),
  );
  return {
    below: games.find((game) => game.hours <= hours) ?? null,
    above: games.find((game) => game.hours > hours) ?? null,
  };
};

export type PlotRelease = {
  at: number | null;
  precision: 'day' | 'month' | 'year' | null;
  year: number | null;
  unreleased: boolean;
};

/**
 * Días de calendario hasta la salida, con la regla de la fila del Plan
 * (`releaseDaysAway`, shared/releaseDate): 0 el mismo día. Null sin día exacto.
 */
export const plotDaysAway = (release: PlotRelease, now: number): number | null =>
  release.at === null
    ? null
    : releaseDaysAway(
        {
          releaseDate: release.at,
          releaseDatePrecision: release.precision,
          releaseYear: release.year,
        },
        new Date(now),
      );

/** «Out today!» el día de la salida, «One day to go.», «69 days to go.». */
const toGo = (days: number): string =>
  days <= 0 ? 'Out today!' : days === 1 ? 'One day to go.' : `${days} days to go.`;

/** «28 Jan 2027», «Jan 2027», «2027»: la fecha de la casa (shared/format). */
export const releaseWords = (release: PlotRelease): string | null => {
  if (release.at !== null && release.precision === 'day') return fullDate(release.at);
  if (release.at !== null && release.precision === 'month')
    return formatMonthYear(new Date(release.at));
  if (release.at !== null) return String(new Date(release.at).getFullYear());
  return release.year ? String(release.year) : null;
};

/**
 * El cartel clavado en el solar, si lo lleva: sin salir («Out on 28 January
 * 2027», «Out in 2027», «Not out yet») o sin tiempos («Not timed yet»), con la
 * frase que lo explica. Null cuando el solar tiene su contorno.
 */
export const plotSign = (
  hltb: HltbTimes,
  release: PlotRelease,
  /** Con él, el día de la salida no dice «not out yet» (P3-H11). */
  now?: number,
): { sign: string; caption: string } | null => {
  const main = hltb.main && hltb.main > 0 ? hltb.main : null;
  if (main && !release.unreleased) return null;
  const when = releaseWords(release);
  if (release.unreleased && now !== undefined && plotDaysAway(release, now) === 0) {
    return {
      sign: 'Out today!',
      caption: 'It comes out today, so nobody knows yet how tall its building will be.',
    };
  }
  const sign = release.unreleased
    ? when
      ? /^\d{4}$/.test(when) || !/^\d/.test(when)
        ? `Out in ${when}`
        : `Out on ${when}`
      : 'Not out yet'
    : 'Not timed yet';
  return {
    sign,
    caption: release.unreleased
      ? 'It is not out yet, so nobody knows how tall its building will be.'
      : 'Nobody has timed it yet, so there is no telling how tall its building will be.',
  };
};

// ── Lo que dice el solar ──

export type PlanPace = { eveningMin: number | null; weekHours: number | null };

/** [titular, segunda línea]. */
export const planHeadline = (input: {
  now: number;
  main: number | null;
  ratio: number;
  release: PlotRelease;
}): [string, string] => {
  const when = releaseWords(input.release);
  if (input.release.unreleased) {
    // Días de calendario, como la fila (P3-H11): a las 00:03 del día de la
    // salida es «Out today!», no «1 day to go» por las horas que faltan.
    const days = plotDaysAway(input.release, input.now);
    if (days !== null) return [`Out on ${when}.`, toGo(days)];
    return [when ? `Out in ${when}.` : 'Not out yet.', ''];
  }
  if (input.main)
    return [
      `${roundH(input.main)} for most people.`,
      `About ${roundH(input.main * input.ratio)} for you.`,
    ];
  return ['On your Plan.', ''];
};

/**
 * «About six and a half weeks, at the 11h a week you give the game you are on».
 * Las semanas salen de `weeksAtPace` (shared/domain/home/shelf.ts), la misma
 * cuenta que la estantería de Home: sin ritmo por debajo de una hora a la
 * semana (PLN-H11, HOM-H1) y «More than a year» pasado el año.
 */
export const atYourPace = (hours: number, pace: PlanPace): string => {
  if (pace.eveningMin !== null && pace.eveningMin > 0) {
    const evenings = Math.max(1, Math.ceil((hours * 60) / pace.eveningMin));
    if (evenings <= 4) return `About ${num(evenings)} evening${evenings > 1 ? 's' : ''}`;
  }
  const halves = weeksAtPace(hours, pace.weekHours);
  if (halves !== null && pace.weekHours !== null) {
    const tail = `at the ${Math.round(pace.weekHours)}h a week you give the game you are on`;
    if (halves === 'over-a-year') return `More than a year, ${tail}`;
    const weeks =
      halves <= 1
        ? 'a week'
        : Number.isInteger(halves)
          ? `${num(halves)} weeks`
          : `${num(Math.floor(halves))} and a half weeks`;
    return `About ${weeks}, ${tail}`;
  }
  return `About ${roundH(hours)}`;
};

/** «Only nine of your 137 finished games took you more than 68 h. The longest was X, 81 h 42». */
export const nextToYours = (finished: readonly PlotFinished[], hours: number): string | null => {
  const perGame = new Map<string, PlotFinished>();
  for (const entry of finished) {
    const known = perGame.get(entry.gameId);
    if (!known || entry.hours > known.hours) perGame.set(entry.gameId, entry);
  }
  const games = [...perGame.values()];
  if (games.length === 0) return null;
  const longest = games.reduce((a, b) => (b.hours > a.hours ? b : a));
  const more = games.filter((game) => game.hours > hours).length;
  const longestSaid = `The longest was ${longest.title}, ${hrs(longest.hours)}`;
  if (more === 0)
    return `None of your ${games.length} finished games took you this long. ${longestSaid}`;
  const count = more / games.length < 0.15 ? `Only ${num(more)}` : cap(num(more));
  return `${count} of your ${games.length} finished games took you more than ${roundH(hours)}. ${longestSaid}`;
};

const ORDINALS = [
  'First',
  'Second',
  'Third',
  'Fourth',
  'Fifth',
  'Sixth',
  'Seventh',
  'Eighth',
  'Ninth',
  'Tenth',
];

/** «Third in Up next», «#12 in Up next», «Not pinned to Up next». */
export const upNextWords = (place: number | null): string =>
  place === null ? 'Not pinned to Up next' : `${ORDINALS[place - 1] ?? `#${place}`} in Up next`;

/** «Out on 28 January 2027, in 62 days», «Out in 2027», «Out in 2018». */
export const releaseLine = (release: PlotRelease, now: number): string | null => {
  const when = releaseWords(release);
  if (!when) return release.unreleased ? 'Not out yet' : null;
  const days = release.unreleased ? plotDaysAway(release, now) : null;
  if (days !== null) {
    if (days <= 0) return `Out on ${when}, today`;
    return `Out on ${when}, in ${days === 1 ? 'one day' : `${days} days`}`;
  }
  if (release.unreleased) return `Out in ${when}`;
  return `Out since ${when}`;
};

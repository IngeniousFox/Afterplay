import {
  furtherUp,
  hltbMarks,
  placeMarks,
  scaleFor,
  ticksFor,
  type HltbTimes,
  type PlacedMark,
  type Scale,
} from './scale';
import { agoWord, cap, dateByPrecision, fullDate, hrs, num, roundH } from './words';

// EL SOLAR DE UN JUEGO DEL PLAN (B3). Todavía no tiene edificio: un contorno a
// rayas tan alto como sería a tu ritmo (duración habitual por tu ratio), las
// mismas líneas de cuánto tarda la gente y, al lado, para dar escala, hasta
// cuatro edificios tuyos de un tamaño parecido (los terminados más cercanos en
// horas). Sin tiempos o sin salir: solo el solar, que se desvanece hacia
// arriba, y un cartel. Puro.

export const NEIGHBOURS_MAX = 4;
/** Aire sobre lo más alto del solar (un poco menos que el del edificio). */
const PLOT_HEADROOM = 1.14;

export type PlotFinished = {
  gameId: string;
  title: string;
  coverUrl: string | null;
  hours: number;
};

export type Neighbour = PlotFinished & { side: 'left' | 'right' };

/**
 * Los terminados más cercanos en horas a `hours`: uno por juego (su partida más
 * cercana), sin el propio, como mucho cuatro, ordenados de menos a más horas.
 */
export const pickNeighbours = (
  finished: readonly PlotFinished[],
  hours: number,
  selfId: string,
  max = NEIGHBOURS_MAX,
): Neighbour[] => {
  const best = new Map<string, PlotFinished>();
  for (const entry of finished) {
    if (entry.gameId === selfId || entry.hours <= 0) continue;
    const known = best.get(entry.gameId);
    if (!known || Math.abs(entry.hours - hours) < Math.abs(known.hours - hours))
      best.set(entry.gameId, entry);
  }
  return [...best.values()]
    .sort(
      (a, b) =>
        Math.abs(a.hours - hours) - Math.abs(b.hours - hours) || a.title.localeCompare(b.title),
    )
    .slice(0, max)
    .sort((a, b) => a.hours - b.hours)
    .map((entry) => ({ ...entry, side: entry.hours <= hours ? 'left' : 'right' }));
};

export type PlotRelease = {
  at: number | null;
  precision: 'day' | 'month' | 'year' | null;
  year: number | null;
  unreleased: boolean;
};

/** «28 January 2027», «January 2027», «2027». */
export const releaseWords = (release: PlotRelease): string | null => {
  if (release.at !== null && release.precision === 'day') return fullDate(release.at);
  if (release.at !== null && release.precision === 'month')
    return new Date(release.at).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  if (release.at !== null) return String(new Date(release.at).getFullYear());
  return release.year ? String(release.year) : null;
};

export type Plot =
  | {
      kind: 'outline';
      scale: Scale;
      yours: number;
      marks: PlacedMark[];
      furtherUp: string | null;
      ticks: number[];
      neighbours: Neighbour[];
      caption: string;
    }
  | { kind: 'sign'; sign: string; caption: string };

export const buildPlot = (input: {
  hltb: HltbTimes;
  ratio: number;
  release: PlotRelease;
  neighbours: readonly Neighbour[];
}): Plot => {
  const main = input.hltb.main && input.hltb.main > 0 ? input.hltb.main : null;
  if (!main || input.release.unreleased) {
    const when = releaseWords(input.release);
    const sign = input.release.unreleased
      ? when
        ? /^\d{4}$/.test(when) || !/^\d/.test(when)
          ? `Out in ${when}`
          : `Out on ${when}`
        : 'Not out yet'
      : 'Not timed yet';
    return {
      kind: 'sign',
      sign,
      caption: main
        ? 'It is not out yet, so nobody knows how tall its building will be.'
        : 'Nobody has timed it yet, so there is no telling how tall its building will be.',
    };
  }
  const yours = main * input.ratio;
  const marks = [
    ...hltbMarks(input.hltb),
    { key: 'pace' as const, label: 'At your pace', hours: yours, you: true },
  ];
  const top =
    Math.max(yours, input.hltb.extras ?? 0, ...input.neighbours.map((n) => n.hours)) *
    PLOT_HEADROOM;
  const scale = scaleFor(top);
  const { placed, above } = placeMarks(marks, scale);
  const scaleWords = scale.unit === 1 ? 'an hour' : `${scale.unit} hours`;
  return {
    kind: 'outline',
    scale,
    yours,
    marks: placed,
    furtherUp: furtherUp(above),
    ticks: ticksFor(
      scale,
      placed.map((mark) => mark.hours),
    ),
    neighbours: [...input.neighbours],
    caption: input.neighbours.length
      ? `The dashed outline is how tall its building would be at your pace. Beside it, for scale, what you finished of about that size. One floor is ${scaleWords}.`
      : `The dashed outline is how tall its building would be at your pace. One floor is ${scaleWords}.`,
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
    if (input.release.at !== null && input.release.precision === 'day') {
      const days = Math.max(1, Math.ceil((input.release.at - input.now) / 86_400_000));
      return [`Out on ${when}.`, days === 1 ? 'One day to go.' : `${days} days to go.`];
    }
    return [when ? `Out in ${when}.` : 'Not out yet.', ''];
  }
  if (input.main)
    return [
      `${roundH(input.main)} for most people.`,
      `About ${roundH(input.main * input.ratio)} for you.`,
    ];
  return ['On your Plan.', ''];
};

/** «About six and a half weeks, at the 11 h a week you give the game you are on». */
export const atYourPace = (hours: number, pace: PlanPace): string => {
  if (pace.eveningMin !== null && pace.eveningMin > 0) {
    const evenings = Math.max(1, Math.ceil((hours * 60) / pace.eveningMin));
    if (evenings <= 4) return `About ${num(evenings)} evening${evenings > 1 ? 's' : ''}`;
  }
  if (pace.weekHours !== null && pace.weekHours > 0) {
    const halves = Math.round((hours / pace.weekHours) * 2) / 2;
    const weeks =
      halves <= 1
        ? 'a week'
        : Number.isInteger(halves)
          ? `${num(halves)} weeks`
          : `${num(Math.floor(halves))} and a half weeks`;
    return `About ${weeks}, at the ${Math.max(1, Math.round(pace.weekHours))} h a week you give the game you are on`;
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

/** «Since 19 July, four months ago. Pinned to Up next». */
export const onYourPlan = (plannedAt: number, pinned: boolean, now: number): string => {
  const since = dateByPrecision(plannedAt, 'day', now);
  const ago = agoWord(plannedAt, now);
  return `Since ${since}${ago === 'today' ? ', today' : `, ${ago}`}${pinned ? '. Pinned to Up next' : ''}`;
};

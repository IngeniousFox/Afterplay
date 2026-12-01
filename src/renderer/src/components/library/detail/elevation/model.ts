import {
  HEADROOM,
  hltbMarks,
  placeMarks,
  scaleFor,
  ticksFor,
  type HltbMark,
  type HltbTimes,
  type PlacedMark,
  type Scale,
} from './scale';
import { hrs, plural, type Precision } from './words';

// EL EDIFICIO DE UN JUEGO QUE TIENES (B2), visto de frente. Tan alto como sus
// horas; cada franja es una sentada, las horas escritas a mano son la base
// rayada, una luz es un logro a la hora en que cayó, y varios playthroughs se
// apilan en orden con su junta. Arriba, la grúa si lo estás jugando, tejado y
// bandera si lo terminaste, y solo las esperas de hierro si no tiene final, si
// descansa o si lo dejaste. En su eje, las tres duraciones de la gente como
// líneas; la elegida manda en la altura del eje. Sin rótulos fijos: lo que
// pasó en cada sentada lo dice su tarjeta. Puro: entra la ficha ya resumida,
// sale el dibujo.

/** Una sentada de verdad: dos minutos o más. */
export const SITTING_SECONDS = 120;
/** Franjas: se dibujan si cada una mide de media al menos esto, y ninguna por debajo de 3 px. */
const BAND_MIN_AVG_PX = 5;
const BAND_MIN_PX = 3;
/** Un logro cae dentro de una sentada con este margen. */
const UNLOCK_GRACE_MS = 5 * 60_000;

export type ElevState = 'playing' | 'finished' | 'dropped' | 'resting';

export type ElevSession = {
  id: string;
  start: number;
  seconds: number;
  note: string | null;
  /** En marcha ahora: su franja crece. */
  live: boolean;
};

export type ElevEvent = {
  type: 'started' | 'completed' | 'dropped' | 'on_hold' | 'resting' | 'plan_to_play';
  at: number;
  precision: Precision;
  note: string | null;
};

export type ElevPlaythrough = {
  id: string;
  /** Horas escritas a mano (y sesiones sin hora del reloj): la base rayada. */
  handHours: number;
  /** Las sentadas con hora, en orden. */
  sessions: readonly ElevSession[];
  events: readonly ElevEvent[];
  rating: number | null;
  state: ElevEvent['type'] | null;
};

export type ElevUnlock = {
  name: string;
  at: number;
  percent: number | null;
};

export type ElevationInput = {
  now: number;
  endless: boolean;
  state: ElevState;
  hltb: HltbTimes;
  /** Tu ritmo (`shelf.pace.ratio`): tus horas por hora habitual. */
  ratio: number;
  playthroughs: readonly ElevPlaythrough[];
  /** Solo los de fecha fiable. */
  unlocks: readonly ElevUnlock[];
  /**
   * La duración elegida (horas desde la junta del último playthrough): el eje
   * se estira para que su línea quepa. Null: ninguna.
   */
  goal?: number | null;
};

export type ElevBand = {
  id: string;
  playthroughId: string;
  from: number;
  to: number;
  start: number;
  seconds: number;
  note: string | null;
  live: boolean;
  /** Logros que cayeron en esta sentada (con fecha fiable). */
  unlocks: number;
};

export type ElevBase = { playthroughId: string; from: number; to: number };
export type ElevLight = { hours: number; slot: number };
export type ElevCap = 'crane' | 'roof' | 'rebar';
export type ElevSegment = { playthroughId: string; from: number; to: number };

export type Elevation = {
  scale: Scale;
  /** Horas del edificio (con la sentada en marcha). */
  hours: number;
  handHours: number;
  /** Desde qué hora se miden las duraciones: la junta del último playthrough. */
  base: number;
  /** Cada playthrough, de abajo arriba. */
  segments: ElevSegment[];
  bases: ElevBase[];
  bands: ElevBand[];
  showBands: boolean;
  /** Las juntas entre playthroughs (horas). */
  joints: number[];
  lights: ElevLight[];
  marks: PlacedMark[];
  ticks: number[];
  cap: ElevCap;
  /** «One floor is an hour of play; a light is…». */
  caption: string;
};

type Segment = {
  playthrough: ElevPlaythrough;
  offset: number;
  handEnd: number;
  top: number;
  bands: ElevBand[];
};

/** Un hash pequeño y estable para repartir las luces en sus vanos. */
const seeded = (text: string): (() => number) => {
  let seed = 7;
  for (const ch of text) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const segmentsOf = (playthroughs: readonly ElevPlaythrough[]): Segment[] => {
  const out: Segment[] = [];
  let at = 0;
  for (const playthrough of playthroughs) {
    const offset = at;
    const handEnd = offset + Math.max(0, playthrough.handHours);
    let cursor = handEnd;
    const bands: ElevBand[] = [...playthrough.sessions]
      .sort((a, b) => a.start - b.start)
      .map((session) => {
        const from = cursor;
        cursor += Math.max(0, session.seconds) / 3600;
        return {
          id: session.id,
          playthroughId: playthrough.id,
          from,
          to: cursor,
          start: session.start,
          seconds: session.seconds,
          note: session.note,
          live: session.live,
          unlocks: 0,
        };
      });
    out.push({ playthrough, offset, handEnd, top: cursor, bands });
    at = cursor;
  }
  return out;
};

/** La sentada (con hora) en la que cayó un instante, o null. */
const bandAt = (bands: readonly ElevBand[], at: number): ElevBand | null =>
  bands.find(
    (band) =>
      at >= band.start - UNLOCK_GRACE_MS &&
      at <= band.start + band.seconds * 1000 + UNLOCK_GRACE_MS,
  ) ?? null;

/**
 * Las horas de su playthrough al acabar cada sentada con hora («Reached»):
 * lo escrito a mano de ese playthrough más todo lo jugado hasta entonces.
 */
export const reachedOf = (playthroughs: readonly ElevPlaythrough[]): Map<string, number> => {
  const out = new Map<string, number>();
  for (const segment of segmentsOf(playthroughs))
    for (const band of segment.bands) out.set(band.id, band.to - segment.offset);
  return out;
};

/**
 * Cuándo pasó tu último playthrough una duración (horas desde su junta): el
 * inicio de la sentada que la cruzó, «hand» si ya la pasaban las horas escritas
 * a mano, o null si todavía no llega.
 */
export const crossingOf = (
  playthroughs: readonly ElevPlaythrough[],
  hours: number,
): number | 'hand' | null => {
  const last = segmentsOf(playthroughs).at(-1);
  if (!last) return null;
  const target = last.offset + hours;
  if (last.handEnd >= target && last.handEnd > last.offset) return 'hand';
  const band = last.bands.find((b) => b.from <= target && b.to > target);
  if (band) return band.start;
  return last.top >= target && last.top > last.offset ? 'hand' : null;
};

export const buildElevation = (input: ElevationInput): Elevation => {
  const { endless, state, hltb } = input;
  const segments = segmentsOf(input.playthroughs);
  const allBands = segments.flatMap((segment) => segment.bands);
  const hours = segments.at(-1)?.top ?? 0;
  const handHours = segments.reduce((sum, s) => sum + (s.handEnd - s.offset), 0);
  const main = hltb.main && hltb.main > 0 ? hltb.main : null;
  const goal = !endless && input.goal && input.goal > 0 ? input.goal : null;
  // Con varios playthroughs, cuánto tarda la gente se mide desde la junta del
  // último: es esa partida la que va camino de su final, no la suma de todas.
  const base = endless ? 0 : (segments.at(-1)?.offset ?? 0);

  const top =
    Math.max(hours, main && !endless ? base + main : 0, goal ? base + goal : 0, 0.4) * HEADROOM;
  const scale = scaleFor(top);
  const px = (h: number): number => h * scale.pxPerHour;

  // Las líneas: ninguna para un juego sin final.
  const marks: HltbMark[] = endless ? [] : hltbMarks(hltb);
  const { placed } = placeMarks(marks, scale, base);

  const showBands =
    allBands.length > 0 && px(hours - handHours) / allBands.length >= BAND_MIN_AVG_PX;

  // Las luces: los logros que cayeron dentro de una sentada.
  const random = seeded(`${hours.toFixed(3)}:${allBands.length}`);
  const placedUnlocks: { band: ElevBand; hours: number }[] = [];
  for (const unlock of input.unlocks) {
    const band = bandAt(allBands, unlock.at);
    if (!band) continue;
    band.unlocks += 1;
    const into = Math.min(band.seconds, Math.max(0, (unlock.at - band.start) / 1000)) / 3600;
    placedUnlocks.push({ band, hours: band.from + into });
  }
  const lights = placedUnlocks
    .sort((a, b) => a.hours - b.hours)
    .map((entry) => ({ hours: entry.hours, slot: Math.floor(random() * 5) }));
  const bands = showBands ? allBands.filter((band) => px(band.to - band.from) >= BAND_MIN_PX) : [];

  const joints = segments
    .slice(0, -1)
    .map((segment) => segment.top)
    .filter((h) => h > 0);

  const cap: ElevCap =
    state === 'finished' ? 'roof' : state === 'playing' && !endless ? 'crane' : 'rebar';

  const unitWords = scale.unit === 1 ? 'an hour' : `${scale.unit} hours`;
  const caption = [
    `One floor is ${unitWords} of play`,
    showBands ? 'a band is a sitting' : null,
    lights.length ? 'a light is an achievement, at the hour it fell' : null,
    // Con la duración de la casa, la misma que la placa (BIB-H11: «17h» en la
    // leyenda junto a «16h 30m» en la placa). roundH es para HowLongToBeat.
    handHours > 0 ? `the hatched base is ${hrs(handHours)} written down by hand` : null,
    joints.length ? `the joints divide ${plural(segments.length, 'playthrough')}` : null,
  ]
    .filter(Boolean)
    .join('; ');

  return {
    scale,
    hours,
    handHours,
    base,
    segments: segments.map((segment) => ({
      playthroughId: segment.playthrough.id,
      from: segment.offset,
      to: segment.top,
    })),
    bases: segments
      .filter((segment) => segment.handEnd > segment.offset)
      .map((segment) => ({
        playthroughId: segment.playthrough.id,
        from: segment.offset,
        to: segment.handEnd,
      })),
    bands,
    showBands,
    joints,
    lights,
    marks: placed,
    ticks: ticksFor(
      scale,
      placed.map((mark) => base + mark.hours),
    ),
    cap,
    caption: `${caption}.`,
  };
};

/** «6.8%», «12%». */
export const formatPercent = (value: number): string =>
  `${value < 10 ? Math.round(value * 10) / 10 : Math.round(value)}%`;

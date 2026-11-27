// LA ESCALA DEL ALZADO. Una sola regla para el edificio de un juego y para el
// solar de uno del Plan: honesta (como mucho 60 px por hora, así que un juego
// de dos horas es una casita) y sin dibujo más alto de lo que hace falta (de
// 300 a 470 px). Una planta es una hora, o 2, 5, 10, 25… cuando hay muchas.
// Pura.

export const MAX_PX_PER_HOUR = 60;
export const MIN_DRAWING_PX = 300;
export const MAX_DRAWING_PX = 470;
/** Aire sobre lo más alto que hay que enseñar. */
export const HEADROOM = 1.2;

const FLOOR_UNITS = [1, 2, 5, 10, 25, 50, 100, 250] as const;
/** Plantas como mucho en el alto del dibujo: con más, cada una es más de una hora. */
const MAX_FLOORS = 44;
const TICK_STEPS = [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500] as const;
/** Marcas de horas a la izquierda, como mucho. */
const MAX_TICKS = 6;

export type Scale = {
  /** Alto del dibujo, en px. */
  height: number;
  pxPerHour: number;
  /** Las horas que caben en el dibujo. */
  axis: number;
  /** Horas por planta. */
  unit: number;
};

/** La escala para que quepa `top` horas (ya con su aire). */
export const scaleFor = (top: number): Scale => {
  const safeTop = Math.max(top, 0.1);
  const pxPerHour = Math.min(MAX_DRAWING_PX / safeTop, MAX_PX_PER_HOUR);
  const height = Math.round(
    Math.min(MAX_DRAWING_PX, Math.max(MIN_DRAWING_PX, safeTop * pxPerHour)),
  );
  const axis = height / pxPerHour;
  const unit = FLOOR_UNITS.find((u) => axis / u <= MAX_FLOORS) ?? 500;
  return { height, pxPerHour, axis, unit };
};

/** «One floor is an hour of play», «One floor is 25 hours of play». */
export const floorWords = (unit: number): string =>
  unit === 1 ? 'an hour of play' : `${unit} hours of play`;

/**
 * Las marcas de horas de la izquierda («5 h», «10 h»…), sin las que caen a
 * menos de 20 px de una línea de HowLongToBeat (su rótulo ya dice las horas).
 */
export const ticksFor = (scale: Scale, avoid: readonly number[]): number[] => {
  const step = TICK_STEPS.find((s) => scale.axis / s <= MAX_TICKS) ?? 1000;
  const out: number[] = [];
  for (let value = step; value < scale.axis * 0.97; value += step) {
    const y = value * scale.pxPerHour;
    if (avoid.some((hours) => Math.abs(hours * scale.pxPerHour - y) < 20)) continue;
    out.push(Math.round(value * 100) / 100);
  }
  return out;
};

export type HltbMark = {
  key: 'main' | 'extras' | 'full' | 'pace';
  label: string;
  hours: number;
  /** La tuya (a tu ritmo): en fósforo. */
  you: boolean;
};

export type HltbTimes = {
  main: number | null;
  extras: number | null;
  full: number | null;
};

/** Las líneas de cuánto tarda la gente: «Usual ending», «With the extras», «Everything». */
export const hltbMarks = (times: HltbTimes): HltbMark[] => {
  const out: HltbMark[] = [];
  if (times.main && times.main > 0)
    out.push({ key: 'main', label: 'Usual ending', hours: times.main, you: false });
  if (times.extras && times.extras > 0)
    out.push({ key: 'extras', label: 'With the extras', hours: times.extras, you: false });
  if (times.full && times.full > 0)
    out.push({ key: 'full', label: 'Everything', hours: times.full, you: false });
  return out;
};

export type PlacedMark = HltbMark & {
  /** La línea, en px desde la calle. */
  y: number;
  /** El rótulo, en px desde la calle (sobre su línea, o un poco más arriba si choca). */
  labelY: number;
};

/** Alto de un rótulo de línea. */
const MARK_LABEL_PX = 19;

/**
 * Coloca las líneas que caben en el dibujo; los rótulos se apilan hacia
 * arriba si dos líneas caen demasiado juntas, para que nunca se pisen. Las
 * que no caben van a `above` («Further up: …»).
 */
export const placeMarks = (
  marks: readonly HltbMark[],
  scale: Scale,
  /** Desde qué hora se miden (la junta del último playthrough). */
  offset = 0,
): { placed: PlacedMark[]; above: HltbMark[] } => {
  const inside = marks
    .filter((mark) => offset + mark.hours <= scale.axis)
    .sort((a, b) => a.hours - b.hours);
  const above = marks
    .filter((mark) => offset + mark.hours > scale.axis)
    .sort((a, b) => a.hours - b.hours);
  const placed: PlacedMark[] = [];
  let floor = -Infinity;
  for (const mark of inside) {
    const y = (offset + mark.hours) * scale.pxPerHour;
    const labelY = Math.max(y, floor + MARK_LABEL_PX);
    placed.push({ ...mark, y, labelY });
    floor = labelY;
  }
  return { placed, above };
};

/** «Usual ending, 12 h», «At your pace, about 68 h». */
export const markText = (mark: HltbMark): string =>
  `${mark.label}, ${mark.you ? 'about ' : ''}${Math.max(1, Math.round(mark.hours))} h`;

/** «Further up: with the extras, 23 h; everything, 35 h.» */
export const furtherUp = (above: readonly HltbMark[]): string | null =>
  above.length === 0
    ? null
    : `Further up: ${above
        .map((mark) => {
          const text = markText(mark);
          return `${text.charAt(0).toLowerCase()}${text.slice(1)}`;
        })
        .join('; ')}.`;

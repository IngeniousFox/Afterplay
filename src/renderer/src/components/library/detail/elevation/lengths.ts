import type { LengthKey } from './sentences';
import type { HltbTimes } from './scale';
import { dayMonthShort, hrs, playDayOf, roundH } from './words';

// LAS TRES DURACIONES BAJO EL EDIFICIO: cuáles hay (una que falta no tiene ni
// línea ni botón), cuál se elige de entrada (la habitual, la que ya decía el
// titular), qué dice cada botón bajo su cifra («passed 11 Nov», «5h 7m to
// go») y dónde van los rótulos de las líneas para que no se pisen entre ellos
// ni con la placa del total. Puro.

export type LengthChoice = { key: LengthKey; label: string; hours: number };

const LABELS: Record<LengthKey, string> = {
  main: 'Usual ending',
  extras: 'With the extras',
  full: 'Everything',
};

/** Las duraciones que se saben, en orden: habitual, con los extras, todo. */
export const lengthsOf = (hltb: HltbTimes): LengthChoice[] => {
  const out: LengthChoice[] = [];
  if (hltb.main && hltb.main > 0) out.push({ key: 'main', label: LABELS.main, hours: hltb.main });
  if (hltb.extras && hltb.extras > 0)
    out.push({ key: 'extras', label: LABELS.extras, hours: hltb.extras });
  if (hltb.full && hltb.full > 0) out.push({ key: 'full', label: LABELS.full, hours: hltb.full });
  return out;
};

/** La de entrada: la habitual (la del titular de siempre), o la primera que haya. */
export const defaultLength = (lengths: readonly LengthChoice[]): LengthKey | null =>
  lengths.find((length) => length.key === 'main')?.key ?? lengths[0]?.key ?? null;

/**
 * La línea pequeña de un botón: «passed 11 Nov» si ya la pasaste (o «passed»
 * si la pasaron las horas escritas a mano), «5h 7m to go» mientras lo juegas,
 * «1h 50m short» si lo terminaste antes, y para uno sin empezar cuánto sería a
 * tu ritmo.
 */
export const lengthSub = (input: {
  now: number;
  /** Sin empezar: no hay horas que comparar. */
  unplayed: boolean;
  finished: boolean;
  /** Horas del playthrough de ahora. */
  hours: number;
  target: number;
  /** El inicio de la sentada que la cruzó, «hand», o null. */
  crossing: number | 'hand' | null;
  ratio: number;
}): string => {
  if (input.unplayed) return `about ${roundH(input.target * input.ratio)} for you`;
  if (input.hours >= input.target)
    return typeof input.crossing === 'number'
      ? // La sentada que la cruzó, por su día de juego (de 06:00 a 06:00).
        `passed ${dayMonthShort(playDayOf(input.crossing), input.now)}`
      : 'passed';
  const gap = hrs(input.target - input.hours);
  return input.finished ? `${gap} short` : `${gap} to go`;
};

/** Una franja vertical, en px desde la calle (`low` abajo, `high` arriba). */
export type LabelBox = { low: number; high: number };

/**
 * Dónde va el rótulo de cada línea (px desde la calle, su borde de abajo):
 * justo encima de su línea; si choca con el de debajo o con la placa del
 * total, sube lo justo. Las líneas llegan con su altura `y` (px desde la calle).
 */
export const placeLengthLabels = (
  lines: readonly { key: string; y: number }[],
  obstacles: readonly LabelBox[],
  labelHeight = 18,
  gap = 3,
): Map<string, number> => {
  const out = new Map<string, number>();
  const boxes = [...obstacles].sort((a, b) => a.low - b.low);
  let floor = -Infinity;
  for (const line of [...lines].sort((a, b) => a.y - b.y)) {
    let bottom = Math.max(line.y + gap, floor);
    // Sube por encima de cada estorbo que pise (ordenados de abajo arriba).
    for (const box of boxes)
      if (bottom < box.high + 2 && bottom + labelHeight > box.low - 2) bottom = box.high + 2;
    out.set(line.key, bottom);
    floor = bottom + labelHeight + 1;
  }
  return out;
};

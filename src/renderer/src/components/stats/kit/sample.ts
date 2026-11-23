import { FACT_MINIMUMS } from '../../../../../shared/domain/playerFacts';
import { formatNumber } from './format';

// MUESTRAS Y MÍNIMOS. Cada tarjeta dice su «n» y, si no llega al mínimo, se
// reduce a UNA línea («Needs 3 more finished games to show this»), nunca a
// un cero como titular.
//
// Los mínimos de Player DNA (shared/domain/playerFacts) son la base: una tasa
// que DNA no se atreve a dar tampoco la da Stats. Los de aquí son los que
// solo usan las tarjetas.

export const SAMPLE_MINIMUMS = {
  ...FACT_MINIMUMS,
  /** Partidas cerradas (terminadas o abandonadas) para una tasa. */
  closedPlaythroughs: 10,
  /** Juegos de una categoría (género, origen…) para compararla con tu media. */
  categoryGames: 3,
  /** Años con datos para comparar uno con tu historia. */
  historyYears: 2,
  /** Meses con datos para una curva por meses. */
  months: 3,
} as const;

/**
 * La muestra de una tarjeta: cuántos elementos la forman, de qué, y cuántos
 * hacen falta. `unit` en singular; el plural se forma con «s» salvo que se
 * dé `unitPlural`.
 */
export type Sample = {
  n: number;
  unit: string;
  unitPlural?: string;
  min: number;
};

const unitFor = (sample: Pick<Sample, 'unit' | 'unitPlural'>, count: number): string =>
  count === 1 ? sample.unit : (sample.unitPlural ?? `${sample.unit}s`);

/** ¿Llega al mínimo? */
export const hasEnough = (sample: Sample): boolean => sample.n >= sample.min;

/** Cuántos faltan (0 si ya llega). */
export const missingFor = (sample: Sample): number => Math.max(0, sample.min - sample.n);

/** «n = 112 games». */
export const sampleLabel = (sample: Sample): string =>
  `n = ${formatNumber(sample.n)} ${unitFor(sample, sample.n)}`;

/** «Needs 3 more finished games to show this.» (o «Needs 3 finished games…» con n = 0). */
export const insufficientLine = (sample: Sample): string => {
  const missing = missingFor(sample);
  const unit = unitFor(sample, missing);
  return sample.n === 0
    ? `Needs ${formatNumber(missing)} ${unit} to show this.`
    : `Needs ${formatNumber(missing)} more ${unit} to show this.`;
};

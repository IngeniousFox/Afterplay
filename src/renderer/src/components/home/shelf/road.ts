import { ORDER_WINDOW_DAYS } from '../../../../../shared/domain/home/shelf';

// LA GEOMETRÍA DEL CAMINO A CASA, pura y en porcentajes del ancho de la calle
// (el CSS coloca; nada se mide con JS). La puerta está a la derecha: un
// encargo está tan lejos de ella como días le faltan, en línea recta hasta
// `ORDER_WINDOW_DAYS`. Las etiquetas van en una fila repartida arriba, en el
// mismo orden que la calle, y un hilo une cada una con su paquete.

/** Una farola cada dos semanas: «2 wk» … «12 wk». */
export const ROAD_LAMPS: readonly { days: number; label: string }[] = Array.from(
  { length: Math.ceil(ORDER_WINDOW_DAYS / 14) - 1 },
  (_, index) => ({ days: (index + 1) * 14, label: `${(index + 1) * 2} wk` }),
);

/** Dónde está en la calzada algo a `days` días de la puerta: % desde la izquierda. */
export const roadAt = (days: number): number =>
  100 * (1 - Math.min(Math.max(days, 0), ORDER_WINDOW_DAYS) / ORDER_WINDOW_DAYS);

/**
 * El centro del hueco de una etiqueta en la fila de arriba (% desde la
 * izquierda). `index` cuenta desde el más cercano, que va a la derecha, junto
 * a la puerta: la fila se lee como la calle.
 */
export const tagAt = (index: number, count: number): number =>
  (100 * (count - index - 0.5)) / Math.max(count, 1);

/** Paquetes más juntos que esto (en % de la calle) se apilan en vez de pisarse. */
export const ROAD_TOUCH = 4;

/**
 * La altura de cada paquete en su montón: 0 en la calzada, 1 encima de otro…
 * Va del más cercano al más lejano; uno se sube encima del anterior si está a
 * menos de `ROAD_TOUCH` de él.
 */
export const roadLevels = (daysLeft: readonly number[]): number[] => {
  const levels: number[] = [];
  daysLeft.forEach((days, index) => {
    const previous = index > 0 ? daysLeft[index - 1] : undefined;
    const touching =
      previous !== undefined && Math.abs(roadAt(days) - roadAt(previous)) < ROAD_TOUCH;
    levels.push(touching ? (levels[index - 1] ?? 0) + 1 : 0);
  });
  return levels;
};

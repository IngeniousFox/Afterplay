// LOS TITULARES DEL PERIODO: tipos y puntuación de rareza (puro, sin React).
//
// Cada tarjeta puede proponer un «headline candidate»: una frase sobre el
// periodo elegido con una puntuación de lo RARO que es frente a tu propia
// historia (0 = lo de siempre, 1 = nunca había pasado). El hero de Overview
// enseña los tres con más puntuación. Sin IA: frase de plantilla y cifra
// calculada.

/** Una frase con UNA cifra destacada: «You finished **9 games**, your most in any year.» */
export type HeadlineText = {
  before: string;
  emphasis: string;
  after: string;
};

export type HeadlineCandidate = {
  /** Estable y único: el id de la tarjeta que lo propone más un sufijo. */
  id: string;
  text: HeadlineText;
  /** 0-1: lo raro que es frente a tu historia. */
  rarity: number;
  /** El id de la tarjeta o capítulo que lo propone (para depurar y enlazar). */
  source: string;
};

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * Rareza de `value` frente a los valores de los OTROS periodos (`history`).
 * Es el percentil que supera (o queda por debajo, con `direction: 'low'`),
 * con un plus por récord. Sin historia suficiente (menos de `minHistory`
 * periodos), 0: no se puede decir que algo sea raro sin con qué compararlo.
 */
export const rarityVsHistory = (
  value: number,
  history: readonly number[],
  options: { direction?: 'high' | 'low'; minHistory?: number } = {},
): number => {
  const direction = options.direction ?? 'high';
  const minHistory = options.minHistory ?? 2;
  if (history.length < minHistory) return 0;
  const beats = history.filter((other) =>
    direction === 'high' ? value > other : value < other,
  ).length;
  const share = beats / history.length;
  const record = beats === history.length;
  // Un récord sobre una historia larga es más raro que sobre dos años.
  const depth = Math.min(1, history.length / 8);
  return clamp01(share * 0.75 + (record ? 0.15 + 0.1 * depth : 0));
};

/**
 * Rareza de un múltiplo frente a lo habitual (una sesión 4× tu mediana). 1×
 * no tiene nada de raro; `saturateAt`× o más es lo máximo.
 */
export const rarityOfMultiple = (ratio: number, saturateAt = 6): number =>
  clamp01((ratio - 1) / (saturateAt - 1));

/** Los `limit` candidatos con más rareza (a igual rareza, por id para que sea estable). */
export const topHeadlines = (
  candidates: Iterable<HeadlineCandidate>,
  limit = 3,
): HeadlineCandidate[] =>
  [...candidates]
    .filter((candidate) => candidate.rarity > 0)
    .sort((a, b) => b.rarity - a.rarity || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, limit);

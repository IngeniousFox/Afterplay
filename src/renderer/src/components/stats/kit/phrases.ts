// PLANTILLAS DE FRASES. La frase de conclusión de cada tarjeta es
// determinista: sale de una plantilla y de cifras ya calculadas, nunca de la
// IA. Estas piezas evitan que cada tarjeta reinvente los plurales, las listas
// o la comparación con tu propia historia.

/** «1 game», «3 games»; con `plural` para los irregulares. */
export const plural = (count: number, singular: string, pluralForm = `${singular}s`): string =>
  `${count.toLocaleString('en-US')} ${count === 1 ? singular : pluralForm}`;

/** «Hades», «Hades and Celeste», «Hades, Celeste and Balatro». */
export const listPhrase = (items: readonly string[]): string => {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
};

/**
 * Rellena `{clave}` con valores ya formateados:
 * `fill('You finish {rate} of what you start.', { rate: '42%' })`.
 * Una clave que falta se deja tal cual, para que se vea en la revisión.
 */
export const fill = (template: string, values: Readonly<Record<string, string | number>>): string =>
  template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );

/**
 * Cómo queda un valor frente a los de otros periodos tuyos, en palabras.
 * `history` son los valores de los OTROS periodos (sin el actual).
 *   · «your most in any year» / «your fewest in any year» (récord)
 *   · «more than in 7 of your 9 other years»
 * Null si no hay historia con la que comparar.
 */
export const versusHistory = (
  value: number,
  history: readonly number[],
  options: { period?: string; higher?: string; lower?: string } = {},
): string | null => {
  if (history.length === 0) return null;
  const period = options.period ?? 'year';
  const higher = options.higher ?? 'most';
  const lower = options.lower ?? 'fewest';
  if (history.every((other) => value > other)) return `your ${higher} in any ${period}`;
  if (history.every((other) => value < other)) return `your ${lower} in any ${period}`;
  const beaten = history.filter((other) => value > other).length;
  return `more than in ${beaten} of your ${history.length} other ${period}s`;
};

/** «2× your usual», «half your usual»: un múltiplo legible. */
export const multipleOf = (ratio: number, reference = 'your usual'): string => {
  if (ratio >= 1.95) return `${Math.round(ratio)}× ${reference}`;
  if (ratio >= 1.15) return `${ratio.toFixed(1)}× ${reference}`;
  if (ratio <= 0.55 && ratio >= 0.45) return `half ${reference}`;
  return `${ratio.toFixed(1)}× ${reference}`;
};

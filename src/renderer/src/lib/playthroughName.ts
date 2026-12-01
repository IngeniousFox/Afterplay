// UNA NUMERACIÓN DE PLAYTHROUGHS (BIB-H30). El panel del Overview los numera
// por su sitio («#1», «#2»…) y el selector de Sessions enseñaba la etiqueta
// guardada al crearlos («Playthrough 5»), que no se renumera al borrar uno:
// el mismo playthrough era «#1» en un sitio y «Playthrough 5» en el otro.
// Ahora los dos dicen el número por su sitio; una etiqueta puesta a mano
// («NG+») va detrás, porque es tuya y dice algo.

// La etiqueta que pone la app sola al crear un playthrough (db labels.ts).
const AUTOMATIC_LABEL = /^Playthrough \d+$/;

/** «#2», o «#2 · NG+» si tiene una etiqueta propia. `index` empieza en 0. */
export const playthroughName = (label: string, index: number): string => {
  const number = `#${index + 1}`;
  const own = label.trim();
  return own === '' || AUTOMATIC_LABEL.test(own) ? number : `${number} · ${own}`;
};

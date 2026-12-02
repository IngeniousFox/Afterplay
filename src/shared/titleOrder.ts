// EL ORDEN ALFABÉTICO DE LOS TÍTULOS (P3-H7): uno para la biblioteca y el Plan.
//
// Se ordena por el título sin los espacios de los lados (un juego guardado como
// «  Spaced Out  » va entre la P y la T, no el primero), sin distinguir
// mayúsculas ni acentos («Élan» junto a «Elan») y con los números como números
// («Part 2» antes que «Part 10»). Un artículo inicial («The …») cuenta como una
// palabra más: la app no lo salta en ningún otro sitio.
//
// Un solo `Intl.Collator`, creado una vez (gameFilters.ts mide por qué: uno por
// comparación costaba 58 veces más), con el idioma fijo para que el orden no
// dependa del sistema en que corre.

const titleCollator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

/** Compara dos títulos para «Title (A–Z)». */
export const compareTitles = (a: string, b: string): number =>
  titleCollator.compare(a.trim(), b.trim());

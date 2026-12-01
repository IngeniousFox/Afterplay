import { normalizeForSearch } from './search';

// LOS JUEGOS DEL CATÁLOGO EN LA PALETA DE CTRL K: lo que todavía no está en
// Afterplay. La paleta busca lo suyo al instante (tus juegos, sitios y
// acciones) y, cuando dejas de escribir, añade al final lo que el catálogo
// (IGDB, el mismo buscador que «Add game») encuentra y tú no tienes. Aquí las
// reglas, puras: cuándo se pregunta, qué filas salen, cuáles son tuyos («Already
// in Afterplay»; «Games» no cambia nunca al contestar la red), dónde van respecto a «Ask your library» y qué fila es la activa.

/** Cuántos juegos nuevos enseña el grupo; con más, una fila «See all results». */
export const CATALOG_LIMIT = 5;

/** Con menos letras escritas no se pregunta al catálogo. */
export const CATALOG_MIN_LENGTH = 3;

/**
 * Si la paleta pregunta al catálogo: con 3 letras o más, con las claves de
 * IGDB puestas y en la búsqueda normal (no mientras pregunta a la biblioteca
 * ni mientras enseña su respuesta).
 */
export const shouldSearchCatalog = ({
  text,
  igdbReady,
  asking,
}: {
  text: string;
  igdbReady: boolean;
  asking: boolean;
}): boolean => igdbReady && !asking && text.trim().length >= CATALOG_MIN_LENGTH;

export type CatalogSplit<Result, Owned> = {
  /** Los que no tienes, en el orden del catálogo, hasta CATALOG_LIMIT. */
  fresh: Result[];
  /** Hay más que no tienes de los que se enseñan. */
  more: boolean;
  /** Tuyos que el catálogo encontró y la lista de arriba no enseña: «Already in Afterplay». */
  promoted: Owned[];
};

/**
 * Reparte lo que contesta el catálogo. Lo que ya tienes se cruza por igdbId:
 * si ya está arriba se quita; si no (el catálogo lo encontró por otro nombre),
 * sale en su propio grupo, «Already in Afterplay», como una fila tuya. `owned` lleva `null` para lo que tienes
 * pero aquí no se ofrece (los planeados en Stats y Sessions): se quita y ya.
 */
export const splitCatalog = <Result extends { igdbId: number }, Owned extends { id: string }>({
  results,
  owned,
  shownIds,
  limit = CATALOG_LIMIT,
}: {
  results: readonly Result[];
  owned: ReadonlyMap<number, Owned | null>;
  shownIds: ReadonlySet<string>;
  limit?: number;
}): CatalogSplit<Result, Owned> => {
  const fresh: Result[] = [];
  const promoted: Owned[] = [];
  const seenIgdb = new Set<number>();
  const seenOwned = new Set<string>();
  for (const result of results) {
    if (seenIgdb.has(result.igdbId)) continue;
    seenIgdb.add(result.igdbId);
    if (!owned.has(result.igdbId)) {
      fresh.push(result);
      continue;
    }
    const mine = owned.get(result.igdbId);
    if (!mine || shownIds.has(mine.id) || seenOwned.has(mine.id)) continue;
    seenOwned.add(mine.id);
    promoted.push(mine);
  }
  return { fresh: fresh.slice(0, limit), more: fresh.length > limit, promoted };
};

/**
 * Si el grupo del catálogo va ANTES que la fila de «Ask your library». Solo
 * cuando el primer juego nuevo lleva en su título lo escrito (el colador de
 * filterByTitle): eso era un título. Si no, lo escrito parece una frase y el
 * catálogo devuelve cosas sueltas: preguntar va antes. En Stats y Sessions el
 * catálogo va siempre al final.
 */
export const catalogBeforeAsk = ({
  firstFreshTitle,
  text,
  scoped,
}: {
  firstFreshTitle: string | null;
  text: string;
  scoped: boolean;
}): boolean => {
  if (scoped || firstFreshTitle === null) return false;
  const asked = normalizeForSearch(text);
  return asked !== '' && normalizeForSearch(firstFreshTitle).includes(asked);
};

export type PaletteTailGroup = 'fresh' | 'owned' | 'ask';

/**
 * La cola de la lista, tras los grupos de siempre (que no cambian nunca al
 * contestar el catálogo): «Not in Afterplay yet» (fresh), «Already in
 * Afterplay» (owned: tuyos que el catálogo encontró por otro nombre) y la fila
 * de preguntar. Si lo escrito era un título (catalogBeforeAsk), el catálogo va
 * primero y preguntar al final; si no, preguntar primero y lo nuevo al final.
 * Lo tuyo va siempre en medio: a la vista justo debajo de lo que toma Enter.
 */
export const paletteTailOrder = (catalogFirst: boolean): PaletteTailGroup[] =>
  catalogFirst ? ['fresh', 'owned', 'ask'] : ['ask', 'owned', 'fresh'];

/** La fila que la persona eligió a mano (flechas o ratón); null mientras no la mueva. */
export type PaletteSelection = { key: string; index: number } | null;

/**
 * La fila activa. Mientras la persona no mueva la selección, la primera de la
 * lista tal como esté. En cuanto la mueve, se sigue por su clave: que lleguen
 * filas nuevas no cambia lo que Enter va a hacer. Si esa fila se fue, la que
 * quede en su sitio.
 */
export const activeIndexFor = (keys: readonly string[], selection: PaletteSelection): number => {
  if (keys.length === 0 || selection === null) return 0;
  const found = keys.indexOf(selection.key);
  if (found >= 0) return found;
  return Math.max(0, Math.min(selection.index, keys.length - 1));
};

/**
 * Si la paleta añade la fila «Add game» con lo escrito (ARM-H15, «una puerta»).
 * Cuando no queda NADA en la lista ya sale el vacío de «Nothing matches» con
 * su botón; esto cubre el caso de en medio: nada tuyo casa, pero hay otras
 * filas (preguntar a la biblioteca, lo del catálogo) y faltaba la de alta. No
 * se repite si el catálogo ya ofrece «See all results», que abre lo mismo, ni
 * sale mientras el catálogo aún busca: la fila de preguntar sigue siendo la
 * única y la selección no se mueve a una fila que quizá sobre.
 */
export const shouldOfferAddRow = ({
  text,
  asking,
  waiting = false,
  matchedYours,
  otherRows,
  hasMoreRow,
}: {
  text: string;
  asking: boolean;
  waiting?: boolean;
  matchedYours: boolean;
  otherRows: number;
  hasMoreRow: boolean;
}): boolean =>
  text.trim() !== '' && !asking && !waiting && !matchedYours && otherRows > 0 && !hasMoreRow;

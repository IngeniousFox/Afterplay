import { filterByTitle, normalizeForSearch, withRomanDigits } from './search';

// LA RED PARA LAS ERRATAS (REC-H6), aparte de search.ts: Library va en el
// arranque y esto solo hace falta cuando lo escrito tal cual no encuentra
// NADA (Library lo carga entonces; la paleta, que ya va aparte, lo usa
// directo).
//
// Cada palabra de 4 letras o más puede llevar una errata (dos desde 8),
// contando como una sola el cambio de dos letras vecinas («hlolow»). Se compara
// con el principio de cada palabra del título, porque lo escrito suele ser
// medio título («balder» por «baldurs»). Lo que sale así se presenta como
// «Did you mean».

/** Distancia de edición con transposición de vecinas (Damerau, versión OSA). */
export const editDistance = (a: string, b: string): number => {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
      }
    }
  }
  return d[a.length]![b.length]!;
};

/** Cuántas erratas se perdonan en una palabra de la búsqueda. */
const allowedTypos = (word: string): number => (word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0);

/** ¿Casa esta palabra de la búsqueda con esta del título, perdonando erratas? */
const wordNear = (query: string, word: string): boolean => {
  if (word.includes(query)) return true;
  const k = allowedTypos(query);
  if (k === 0) return false;
  for (let length = query.length - k; length <= query.length + k; length += 1) {
    if (length < 1 || length > word.length) continue;
    if (editDistance(query, word.slice(0, length)) <= k) return true;
  }
  return false;
};

/** El casado tolerante: cada palabra de la búsqueda casa, con erratas, con alguna del título. */
export const nearTitleMatcher = (search: string): ((title: string) => boolean) => {
  const query = normalizeForSearch(search.trim());
  if (query === '') return () => false;
  const words = query.split(' ');
  return (title) => {
    const normalized = normalizeForSearch(title);
    const titleWords = [...normalized.split(' '), ...withRomanDigits(normalized).split(' ')];
    return words.every((word) => titleWords.some((titleWord) => wordNear(word, titleWord)));
  };
};

/**
 * Lo de Ctrl K: biblioteca y Plan tal cual y, si ninguno de los dos casa, los
 * cercanos de los dos (`near`), que la paleta presenta como «Did you mean».
 */
export const paletteTitleHits = <L extends { title: string }, P extends { title: string }>(
  library: L[],
  plan: P[],
  search: string,
): { library: L[]; plan: P[]; near: boolean } => {
  const exact = { library: filterByTitle(library, search), plan: filterByTitle(plan, search) };
  if (exact.library.length + exact.plan.length > 0 || search.trim() === '') {
    return { ...exact, near: false };
  }
  const near = nearTitleMatcher(search);
  const found = {
    library: library.filter((item) => near(item.title)),
    plan: plan.filter((item) => near(item.title)),
  };
  return { ...found, near: found.library.length + found.plan.length > 0 };
};

/**
 * Buscar con red: lo que casa tal cual y, solo si eso no encuentra nada, lo
 * que casa perdonando erratas, marcado (`near: true`) para que se diga «Did
 * you mean». Conserva el orden de la lista.
 */
export const findByTitle = <T extends { title: string }>(
  items: T[],
  search: string,
): { items: T[]; near: boolean } => {
  const exact = filterByTitle(items, search);
  if (exact.length > 0 || search.trim() === '') return { items: exact, near: false };
  const near = nearTitleMatcher(search);
  const found = items.filter((item) => near(item.title));
  return { items: found, near: found.length > 0 };
};

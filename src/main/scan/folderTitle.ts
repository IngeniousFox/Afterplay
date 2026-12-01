import { diceCoefficient, normalizeTitle } from '../lib/titleMatch';

// Del nombre de una CARPETA al título con el que buscar en el catálogo.
//
// Una carpeta de juego casi nunca se llama como el juego: lleva la edición
// pegada ("Horizon Forbidden West Complete Edition"), el nombre del repack,
// la versión, el idioma… IGDB busca por texto y con esa cola no encuentra
// nada — caso real: esa carpeta daba CERO resultados y el juego aparecía
// como "no encontrado" teniéndolo ya en la biblioteca.

// Sufijos de EDICIÓN: no cambian de qué juego se trata, así que quitarlos es
// seguro. Ojo con lo que NO está en esta lista y podría parecer que debería:
// "Remastered", "Remake", "Definitive" y "Enhanced" se quedan FUERA a
// propósito — ahí sí suele haber una ficha distinta en el catálogo (Horizon
// Zero Dawn vs Horizon Zero Dawn Remastered son dos juegos con años y notas
// propias), y quitarlos casaría con el juego equivocado.
const EDITION_WORDS = [
  'complete edition',
  'complete',
  'goty edition',
  'goty',
  'game of the year edition',
  'game of the year',
  'deluxe edition',
  'deluxe',
  'ultimate edition',
  'ultimate',
  'gold edition',
  'gold',
  'premium edition',
  'premium',
  'standard edition',
  'anniversary edition',
  'collectors edition',
  'collector s edition',
  'digital edition',
  'special edition',
  'legacy edition',
  'edition',
];

// Ruido de repacks y descargas: releases de scene, versiones, idiomas.
const NOISE_PATTERNS: RegExp[] = [
  /\[[^\]]*\]/g, // [FitGirl Repack], [MULTi12]
  /\([^)]*\)/g, // (v1.2.3), (GOG)
  /\bv?\d+(\.\d+)+[a-z]?\b/gi, // v1.2.3, 1.0.4b
  /\bbuild\s*\d+\b/gi,
  /\brepack\b/gi,
  /\bfitgirl\b/gi,
  /\bdodi\b/gi,
  /\bcodex\b/gi,
  /\bplaza\b/gi,
  /\bskidrow\b/gi,
  /\bempress\b/gi,
  /\brune\b/gi,
  /\btenoke\b/gi,
  /\brazor1911\b/gi,
  /\bmulti\d*\b/gi,
  /\bpc\s*game\b/gi,
  /\bwin(dows)?\s*(32|64)\b/gi,
  /\bgog\b/gi,
  /\bearly\s*access\b/gi,
];

// "BomberCrew" -> "Bomber Crew", "ForzaHorizon6" -> "Forza Horizon 6".
export const humanizeFolderName = (name: string): string =>
  name
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([a-zA-Z])(\d)/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();

const stripEdition = (value: string): string => {
  let result = ` ${normalizeTitle(value)} `;
  // De la más larga a la más corta: si no, "edition" se comería el "complete"
  // de "complete edition" y dejaría un "complete" suelto colgando.
  for (const word of EDITION_WORDS) {
    result = result.replace(new RegExp(`\\s${word}\\s`, 'g'), ' ');
  }
  return result.trim();
};

const stripNoise = (value: string): string => {
  let result = value;
  for (const pattern of NOISE_PATTERNS) result = result.replace(pattern, ' ');
  return result.replace(/\s+/g, ' ').trim();
};

// Las consultas a probar con el catálogo, de la más fiel a la más agresiva.
// El orden importa: se para en la primera que devuelva algo, así una carpeta
// limpia nunca paga el coste (ni el riesgo) de las variantes recortadas.
export const buildSearchQueries = (folderName: string): string[] => {
  const queries: string[] = [folderName];

  const push = (value: string): void => {
    const trimmed = value.trim();
    if (trimmed.length < 2) return;
    if (queries.some((existing) => existing.toLowerCase() === trimmed.toLowerCase())) return;
    queries.push(trimmed);
  };

  push(humanizeFolderName(folderName));

  // El ruido se quita ANTES de deshacer el camelCase, no después: al revés,
  // "v2.1" se convertía en "v 2.1" y el patrón de versión ya no lo
  // reconocía, dejando una "v" huérfana en la consulta.
  const withoutNoise = humanizeFolderName(stripNoise(folderName));
  push(withoutNoise);

  const withoutEdition = stripEdition(withoutNoise);
  push(withoutEdition);

  // Último recurso: ir soltando la última palabra. "Horizon Forbidden West
  // Complete Edition" ya habrá casado antes, pero esto rescata las colas que
  // no están en ninguna lista ("… Bundle Pack Remake Deluxe").
  const words = withoutEdition.split(' ');
  for (let count = words.length - 1; count >= 2 && queries.length < 6; count--) {
    push(words.slice(0, count).join(' '));
  }

  return queries;
};

// ¿Este candidato ya está en la biblioteca? Por SIMILITUD, no por igualdad.
//
// La comparación exacta fallaba justo en el caso que importa: con "Horizon
// Forbidden West" ya añadido, la carpeta "Horizon Forbidden West Complete
// Edition" se daba por nueva y salía a la lista pidiendo que la añadieras
// otra vez. Se compara el nombre YA limpio de edición y ruido, y se acepta
// desde 0,82 de similitud de Dice — suficiente para absorber una edición o
// un subtítulo suelto, y lejos de confundir dos juegos de la misma saga
// (Horizon Zero Dawn vs Horizon Forbidden West se quedan en 0,63).
const LIBRARY_MATCH_THRESHOLD = 0.82;

export const findInLibrary = (
  candidateTitles: string[],
  libraryTitles: string[],
): string | null => {
  const normalizedLibrary = libraryTitles.map((title) => ({
    title,
    normalized: normalizeTitle(title),
  }));

  for (const candidate of candidateTitles) {
    // Mismo orden que en buildSearchQueries: ruido primero, camelCase después.
    const normalized = stripEdition(humanizeFolderName(stripNoise(candidate)));
    if (!normalized) continue;

    for (const entry of normalizedLibrary) {
      const entryClean = stripEdition(entry.normalized);
      if (
        normalized === entryClean ||
        diceCoefficient(normalized, entryClean) >= LIBRARY_MATCH_THRESHOLD
      ) {
        return entry.title;
      }
    }
  }
  return null;
};

// ── ¿Se propone el primer resultado del catálogo? (ESC-H4) ──
//
// El escaneo proponía el primer resultado de IGDB sin mirar si se parecía a la
// carpeta: una carpeta «Tools» salía como un juego cualquiera llamado parecido,
// lista para añadir de un clic. Ahora se puntúa cada resultado contra el
// nombre LIMPIO de la carpeta (mismo limpiado que findInLibrary) y solo se
// propone el mejor si llega a PROPOSAL_THRESHOLD (Dice). Si ninguno llega, la
// carpeta va a «No match found» y los resultados se ofrecen como «Did you mean…».
//
// Dos reglas más, porque Dice solo no basta:
//   · Un nombre de carpeta corto que es el principio del título, palabra a
//     palabra («Sekiro» → «Sekiro: Shadows Die Twice»), es el juego: con Dice
//     solo quedaba en 0,36 y se habría dejado de proponer lo más corriente.
//   · Los números de la saga tienen que coincidir («Dark Souls III» no es «Dark
//     Souls II», aunque Dice les dé 0,96; «Portal 2» no es «Portal»). Los romanos
//     cuentan como su cifra: «Hitman 3» es «Hitman III».
export const PROPOSAL_THRESHOLD = 0.6;

const ROMAN: Record<string, string> = {
  ii: '2',
  iii: '3',
  iv: '4',
  v: '5',
  vi: '6',
  vii: '7',
  viii: '8',
  ix: '9',
  x: '10',
};

const sequelMarks = (clean: string): string =>
  clean
    .split(' ')
    .map((word) => ROMAN[word] ?? word)
    .filter((word) => /^\d+$/.test(word))
    .map((word) => String(Number(word)))
    .sort()
    .join(' ');

const cleanFolderName = (folderName: string): string =>
  stripEdition(humanizeFolderName(stripNoise(folderName)));

const startsWithWords = (long: string, short: string): boolean =>
  short.length >= 3 && (long === short || long.startsWith(`${short} `));

/** Lo que se parece un título del catálogo al nombre de una carpeta, de 0 a 1. */
export const proposalScore = (folderName: string, title: string): number => {
  const folder = cleanFolderName(folderName);
  const game = stripEdition(normalizeTitle(title));
  if (!folder || !game) return 0;
  if (sequelMarks(folder) !== sequelMarks(game)) return 0;
  if (startsWithWords(game, folder) || startsWithWords(folder, game)) return 1;
  return diceCoefficient(folder, game);
};

/**
 * Lo que la pantalla enseña de una carpeta: `matches` con el propuesto primero
 * (vacío si no se propone nada) y, si no, `suggestions` para «Did you mean…».
 * Una carpeta sin .exe y que no ocupa nada (lo que queda al desinstalar) no se
 * propone nunca: no hay juego que añadir ahí.
 */
export const splitProposal = <T extends { title: string }>(
  folder: { folderName: string; sizeBytes: number; executablePath: string | null },
  results: readonly T[],
): { matches: T[]; suggestions: T[] } => {
  if (results.length === 0) return { matches: [], suggestions: [] };
  if (folder.executablePath === null && folder.sizeBytes === 0)
    return { matches: [], suggestions: [] };
  let best = -1;
  let bestScore = 0;
  results.forEach((result, index) => {
    const score = proposalScore(folder.folderName, result.title);
    if (score > bestScore) {
      best = index;
      bestScore = score;
    }
  });
  if (best < 0 || bestScore < PROPOSAL_THRESHOLD) return { matches: [], suggestions: [...results] };
  return {
    matches: [results[best], ...results.filter((_, index) => index !== best)],
    suggestions: [],
  };
};

// ¿Alguno de los candidatos ES este título, y no solo se le parece? Igualdad
// exacta tras limpiar edición y ruido, sin la tolerancia de Dice de arriba.
//
// Lo usa la vinculación por escaneo (§11.2), que ESCRIBE una instalación: el
// 0,82 de `findInLibrary` basta para decir "ya lo tienes" en la lista, pero
// vincular "Portal 2" al "Portal" de la biblioteca porque se parecen mucho
// sería escribir una ruta equivocada que además se sincroniza.
export const isExactLibraryTitle = (candidateTitles: string[], libraryTitle: string): boolean => {
  const target = stripEdition(normalizeTitle(libraryTitle));
  if (!target) return false;
  return candidateTitles.some(
    (candidate) => stripEdition(humanizeFolderName(stripNoise(candidate))) === target,
  );
};

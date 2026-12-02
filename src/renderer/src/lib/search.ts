import { useEffect, useState } from 'react';

// Pliega acentos/diacríticos (é, ñ, ü...) a su letra base y quita la
// puntuación, para que buscar "pokemon" encuentre "Pokémon" y "portal 2"
// encuentre "Portal: 2" — sin esto, el usuario tenía que teclear la tilde
// exacta y el separador exacto del título, y ninguno de los dos es algo que
// se recuerde letra a letra. normalize('NFD') separa cada letra acentuada en
// base + marca combinante, y el replace se queda solo con la base; es la
// forma estándar de deshacer un acento sin mapear carácter a carácter (é->e,
// ñ->n, ü->u...). Apóstrofos fuera del todo (así "baldurs gate" encuentra
// "Baldur's Gate" sin más), separadores (: - – — /) a espacio (así "half
// life" encuentra "Half-Life"), el resto de puntuación también a espacio.
// Los números se dejan tal cual: en un título SÍ distinguen ("Fallout 4" de
// "Fallout"), a diferencia de la puntuación. Mismo problema, y misma forma de
// resolverlo, que normalizeTitle en main/lib/titleMatch.ts — pero un fichero
// aparte y no compartido: ese vive en el proceso main y no hace folding de
// acentos (una decisión ya afinada para el matching contra HLTB/SteamGridDB
// que no toca esta petición), así que reescribirlo aquí es más simple y más
// seguro que empezar a cruzar esa frontera por una función de seis líneas.
//
// Las letras y cifras de CUALQUIER alfabeto se quedan (ARM-H13): con solo
// `a-z0-9`, «夜明け» o «Ведьмак» se quedaban en nada. Las marcas que no son
// tildes latinas (el dakuten japonés…) también: son parte de la letra ahí.
//
// REC-H6: un título casa también con sus números romanos sueltos de II a IX
// como cifra («gate 3» encuentra «Baldur's Gate III», y «gate iii» sigue
// encontrándolo; ver withRomanDigits), y una cifra pegada a una palabra se
// separa, en los dos lados («celeste64» es «celeste 64»). La I y la X se
// quedan como letras: son palabras demasiado a menudo («I Am Bread»).
const ROMAN: Record<string, string> = {
  ii: '2',
  iii: '3',
  iv: '4',
  v: '5',
  vi: '6',
  vii: '7',
  viii: '8',
  ix: '9',
};

export const normalizeForSearch = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[:\-–—/]/g, ' ')
    .replace(/[^\p{L}\p{N}\p{M} ]/gu, ' ')
    .replace(/(\p{L})(\p{N})/gu, '$1 $2')
    .replace(/(\p{N})(\p{L})/gu, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * El título ya normalizado con sus romanos sueltos como cifras: la segunda
 * forma con la que casa una búsqueda. Solo del lado del título: escribir «v»
 * sigue siendo empezar «Vampire Survivors», no buscar un 5.
 */
export const withRomanDigits = (normalized: string): string =>
  normalized
    .split(' ')
    .map((word) => ROMAN[word] ?? word)
    .join(' ');

// La red para las erratas (REC-H6) vive en searchNear.ts, fuera del arranque.

// Si un título casa con lo escrito (decisión G, ALT-12): TODAS las palabras
// de la búsqueda tienen que estar en el título, en cualquier orden y como
// trozo de palabra («knight hollow» y «holl kni» encuentran «Hollow Knight»),
// sin acentos ni mayúsculas y en cualquier alfabeto. Antes era la búsqueda
// entera como un solo trozo, y «knight hollow» no encontraba nada.
//
// Vacío (o solo espacios) es «sin filtro»: casa con todo. Pero lo escrito
// que se queda en nada al normalizar («!!!», «???») NO es lo mismo que no
// escribir nada: antes listaba la biblioteca entera como si no hubiera
// consulta (ARM-H13). Ahora solo casa con un título que lleve esos mismos
// signos tal cual (por si un juego se llama así), y si no, con nada.
export const titleMatcher = (search: string): ((title: string) => boolean) => {
  const raw = search.trim();
  if (raw === '') return () => true;
  const query = normalizeForSearch(raw);
  if (query === '') {
    const literal = raw.toLowerCase();
    return (title) => title.toLowerCase().includes(literal);
  }
  const words = query.split(' ');
  return (title) => {
    const normalized = normalizeForSearch(title);
    const digits = withRomanDigits(normalized);
    return words.every((word) => normalized.includes(word) || digits.includes(word));
  };
};

// Filtro de texto compartido por la biblioteca, la paleta, el diario, el
// modal de asignar sesión, la biblioteca de la TV y lo que pide «Ask your
// library». Conserva el orden de la lista: quien llama ya la tiene ordenada
// como quiere (la biblioteca, por lo que elegiste) y no hay ranking que
// respetar.
export const filterByTitle = <T extends { title: string }>(items: T[], search: string): T[] => {
  if (search.trim() === '') return items;
  const matches = titleMatcher(search);
  return items.filter((item) => matches(item.title));
};

/**
 * Los títulos cercanos (con una errata, searchNear.ts) cuando `enabled`, o
 * null mientras no se sabe. La red se carga al hacer falta: Library va en el
 * arranque y casi nunca la necesita.
 */
export const useNearTitles = <T extends { title: string }>(
  items: T[],
  search: string,
  enabled: boolean,
): T[] | null => {
  const key = enabled ? search.trim() : '';
  const [found, setFound] = useState<{ key: string; items: T[]; from: T[] } | null>(null);
  useEffect(() => {
    if (key === '') return undefined;
    let alive = true;
    void import('./searchNear').then(({ findByTitle }) => {
      if (alive) setFound({ key, items: findByTitle(items, key).items, from: items });
    });
    return () => {
      alive = false;
    };
  }, [key, items]);
  return key !== '' && found?.key === key && found.from === items ? found.items : null;
};

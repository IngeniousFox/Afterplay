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
export const normalizeForSearch = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[:\-–—/]/g, ' ')
    .replace(/[^\p{L}\p{N}\p{M} ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Filtro de texto compartido por la biblioteca, la paleta, el diario, el
// modal de asignar sesión y lo que pide «Ask your library».
//
// Vacío (o solo espacios) es «sin filtro»: la lista entera. Pero lo escrito
// que se queda en nada al normalizar («!!!», «???») NO es lo mismo que no
// escribir nada: antes listaba la biblioteca entera como si no hubiera
// consulta (ARM-H13). Ahora solo casa con un título que lleve esos mismos
// signos tal cual (por si un juego se llama así), y si no, con nada.
export const filterByTitle = <T extends { title: string }>(items: T[], search: string): T[] => {
  const raw = search.trim();
  if (raw === '') return items;
  const query = normalizeForSearch(raw);
  if (query === '') {
    const literal = raw.toLowerCase();
    return items.filter((item) => item.title.toLowerCase().includes(literal));
  }
  return items.filter((item) => normalizeForSearch(item.title).includes(query));
};

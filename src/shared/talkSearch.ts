// La búsqueda de conversaciones de Talk: plegar texto (sin mayúsculas ni
// tildes), encontrar las palabras y recortar un trozo legible alrededor. Sin
// dependencias: lo usa el main para buscar y el renderer puede reutilizarlo.
//
// Los rangos SIEMPRE indexan el texto ORIGINAL (unidades UTF-16 de JS, `end`
// exclusivo): plegar puede cambiar la longitud (la ligadura «ﬁ» da «fi», una
// «é» descompuesta pierde su tilde), así que se lleva un mapa de cada unidad
// plegada al punto de código del que salió.

export type TextRange = { start: number; end: number };

/** El tope de un trozo de resultado, en caracteres. */
export const SNIPPET_LENGTH = 120;

/** Palabras de una búsqueda como mucho (las demás se ignoran). */
export const SEARCH_WORDS_MAX = 8;

const MARKS = /\p{M}/gu;

/** Un punto de código plegado: NFKD, sin marcas, en minúsculas. */
const foldCodePoint = (cp: string): string =>
  cp.normalize('NFKD').toLowerCase().normalize('NFKD').replace(MARKS, '');

/** El texto plegado, sin mapa: para descartar rápido lo que no casa. */
export function foldText(text: string): string {
  return text.normalize('NFKD').toLowerCase().normalize('NFKD').replace(MARKS, '');
}

/** Las palabras de una búsqueda, plegadas, sin repetir y sin vacías. */
export function queryWords(query: string): string[] {
  const words: string[] = [];
  for (const raw of query.trim().split(/\s+/u)) {
    const word = foldText(raw);
    if (word !== '' && !words.includes(word)) words.push(word);
    if (words.length >= SEARCH_WORDS_MAX) break;
  }
  return words;
}

interface Folded {
  readonly text: string;
  /** Por cada unidad plegada: dónde empieza su punto de código original. */
  readonly starts: number[];
  /** Por cada unidad plegada: dónde acaba (incluye las marcas que la siguen). */
  readonly ends: number[];
}

function foldWithMap(text: string): Folded {
  let folded = '';
  const starts: number[] = [];
  const ends: number[] = [];
  let offset = 0;
  for (const cp of text) {
    const next = offset + cp.length;
    const piece = foldCodePoint(cp);
    if (piece === '') {
      // Una marca suelta (tilde descompuesta) o algo que desaparece: se pega
      // a la unidad anterior para que un rango no la deje fuera.
      if (ends.length > 0) ends[ends.length - 1] = next;
    } else {
      for (let i = 0; i < piece.length; i++) {
        starts.push(offset);
        ends.push(next);
      }
      folded += piece;
    }
    offset = next;
  }
  return { text: folded, starts, ends };
}

/** Une rangos que se pisan o se tocan, en orden. */
export function mergeRanges(ranges: readonly TextRange[]): TextRange[] {
  const sorted = [...ranges].sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: TextRange[] = [];
  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else merged.push({ ...range });
  }
  return merged;
}

/**
 * Dónde aparece cada palabra (ya plegada, de `queryWords`) en el texto, en
 * rangos del texto ORIGINAL, unidos y en orden. Sin solapes por palabra.
 */
export function findRanges(text: string, words: readonly string[]): TextRange[] {
  if (words.length === 0 || text === '') return [];
  const folded = foldWithMap(text);
  const ranges: TextRange[] = [];
  for (const word of words) {
    let from = 0;
    for (;;) {
      const hit = folded.text.indexOf(word, from);
      if (hit < 0) break;
      const last = hit + word.length - 1;
      ranges.push({ start: folded.starts[hit]!, end: folded.ends[last]! });
      from = hit + word.length;
    }
  }
  return mergeRanges(ranges);
}

/** Cuántas de las palabras aparecen en el texto (ya plegado con `foldText`). */
export function countWords(foldedText: string, words: readonly string[]): number {
  let count = 0;
  for (const word of words) if (foldedText.includes(word)) count += 1;
  return count;
}

// ── Markdown fuera ──────────────────────────────────────────────────────────

/**
 * El texto plano de un mensaje en una línea: sin la sintaxis de Markdown que
 * escribe el modelo (títulos, listas, énfasis, código, enlaces, citas, tablas).
 * No pretende ser un parser: basta con que no asome ni `**` ni `#`.
 */
export function plainText(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  for (const raw of lines) {
    let line = raw;
    // Vallas de código y separadores de tabla o de sección: fuera enteras.
    if (/^\s*(```|~~~)/.test(line)) continue;
    if (/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line)) continue;
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) continue;
    line = line
      .replace(/^\s{0,3}#{1,6}\s+/, '')
      .replace(/\s+#+\s*$/, '')
      .replace(/^\s*(>\s?)+/, '')
      .replace(/^\s*([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/, '');
    out.push(line);
  }
  return (
    out
      .join(' ')
      // Imágenes y enlaces: su texto. Enlaces automáticos: la dirección.
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/<(https?:\/\/[^>\s]+)>/g, '$1')
      // Código en línea: sin las comillas invertidas.
      .replace(/`+([^`]*)`+/g, '$1')
      // Énfasis: negrita, cursiva y tachado.
      .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, '$2')
      .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '$1')
      .replace(/(^|[^\p{L}\p{N}*])\*(?=\S)([^*]*?\S)\*(?![\p{L}\p{N}*])/gu, '$1$2')
      .replace(/(^|[^\p{L}\p{N}_])_(?=\S)([^_]*?\S)_(?![\p{L}\p{N}_])/gu, '$1$2')
      // Lo que quede suelto (énfasis sin cerrar, celdas de tabla).
      .replace(/\*{2,}|_{2,}|~{2,}/g, '')
      .replace(/\s*\|\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

// ── El trozo ────────────────────────────────────────────────────────────────

/** Un punto de código que va pegado al anterior (marca, unión, variante, modificador). */
const MARK = /^\p{M}$/u;
const joinsPrevious = (cp: number): boolean =>
  cp === 0x200d || // unión (ZWJ)
  cp === 0xfe0e ||
  cp === 0xfe0f || // variantes de presentación
  (cp >= 0x1f3fb && cp <= 0x1f3ff) || // tonos de piel
  (cp >= 0xe0020 && cp <= 0xe007f) || // etiquetas (banderas de regiones)
  MARK.test(String.fromCodePoint(cp));

/** El corte más cercano en `at` o antes que no parte un carácter visible. */
function safeCutBefore(text: string, at: number): number {
  let cut = Math.max(0, Math.min(at, text.length));
  for (;;) {
    if (cut > 0 && cut < text.length) {
      const code = text.charCodeAt(cut);
      // No partir un par sustituto.
      if (code >= 0xdc00 && code <= 0xdfff) {
        cut -= 1;
        continue;
      }
      const next = text.codePointAt(cut)!;
      const prev = text.charCodeAt(cut - 1);
      // Ni separar una marca/unión de lo anterior, ni cortar justo tras una unión (ZWJ).
      if (joinsPrevious(next) || prev === 0x200d) {
        cut -= 1;
        continue;
      }
    }
    return cut;
  }
}

/** Lo mismo hacia delante. */
function safeCutAfter(text: string, at: number): number {
  let cut = Math.max(0, Math.min(at, text.length));
  for (;;) {
    if (cut > 0 && cut < text.length) {
      const code = text.charCodeAt(cut);
      if (code >= 0xdc00 && code <= 0xdfff) {
        cut += 1;
        continue;
      }
      const next = text.codePointAt(cut)!;
      const prev = text.charCodeAt(cut - 1);
      if (joinsPrevious(next) || prev === 0x200d) {
        cut += 1;
        continue;
      }
    }
    return cut;
  }
}

const isSpace = (ch: string | undefined): boolean => ch !== undefined && /\s/u.test(ch);

export interface Snippet {
  readonly text: string;
  /** Rangos de las coincidencias dentro de `text`. */
  readonly ranges: TextRange[];
}

/**
 * Un trozo de unos `max` caracteres de `text` (ya en texto plano) alrededor
 * de la primera coincidencia, cortado en límites de palabra cuando se puede y
 * con «…» donde se corta. Los rangos van dentro del trozo.
 */
export function buildSnippet(
  text: string,
  ranges: readonly TextRange[],
  max = SNIPPET_LENGTH,
): Snippet {
  const first = ranges[0];
  if (text.length <= max) return { text, ranges: ranges.map((r) => ({ ...r })) };
  // Un poco de contexto antes de la coincidencia; el resto, después.
  const lead = Math.min(40, Math.floor(max / 3));
  let start = first ? Math.max(0, first.start - lead) : 0;
  let end = Math.min(text.length, start + max);
  if (end - start < max) start = Math.max(0, end - max);

  // Bordes de palabra: el inicio avanza hasta después de un espacio (sin
  // pasar la coincidencia), el final retrocede hasta antes de uno (sin
  // comérsela). Si no hay espacio cerca (palabra larguísima), corte seguro.
  const keepFrom = first ? first.start : end;
  const keepTo = first ? Math.min(first.end, start + max) : start;
  if (start > 0 && !isSpace(text[start - 1])) {
    let s = start;
    while (s < keepFrom && !isSpace(text[s])) s += 1;
    if (s < keepFrom) start = s + 1;
  }
  if (end < text.length && !isSpace(text[end])) {
    let e = end;
    while (e > keepTo && !isSpace(text[e - 1])) e -= 1;
    if (e > keepTo) end = e - 1;
  }
  start = safeCutAfter(text, start);
  end = safeCutBefore(text, end);
  if (end <= start) end = safeCutAfter(text, Math.min(text.length, start + max));

  const body = text.slice(start, end).trim();
  const trimmedLead = text.slice(start, end).length - text.slice(start, end).trimStart().length;
  const from = start + trimmedLead;
  const to = from + body.length;
  const prefix = from > 0 ? '…' : '';
  const suffix = to < text.length ? '…' : '';
  const shift = prefix.length - from;
  const inside: TextRange[] = [];
  for (const range of ranges) {
    const s = Math.max(range.start, from);
    const e = Math.min(range.end, to);
    if (e > s) inside.push({ start: s + shift, end: e + shift });
  }
  return { text: `${prefix}${body}${suffix}`, ranges: inside };
}

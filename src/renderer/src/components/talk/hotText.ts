import type { Inline } from './markdown';

// LAS PALABRAS QUE SALEN CALIENTES (Talk «la hoguera en la orilla»). Lo que
// dice sale de la hoguera: lo último que se pinta sale caliente (color de
// fuego y un brillo) y se enfría al color normal en algo más de un segundo. La
// regla de escritura (pace.ts, useWrittenText, settleTail) no cambia: aquí
// solo se apunta qué tramo de lo pintado nació cuándo y se marca su principio
// en el texto con un carácter de uso privado (uno por tramo), que el
// markdown trata como una letra más y que se quita al pintar. Puro.

/** Un tramo caliente: lo pintado desde `from` (en el texto recibido), nacido en `born` (ms). */
export type HotStretch = { id: number; from: number; born: number };

/** Lo pintado en menos de esto tras el último tramo se junta con él (ms). */
export const HOT_JOIN_MS = 140;
/** Lo que tarda un tramo en enfriarse del todo; después ya es texto normal (ms). */
export const HOT_COOL_MS = 1_400;

const MARK_BASE = 0xe000;
const MARK_SPAN = 0x1800;

const markOf = (id: number): string => String.fromCharCode(MARK_BASE + (id % MARK_SPAN));

/** El texto sin las marcas de los tramos: lo que decide la forma de un bloque. */
export const withoutMarks = (text: string): string => text.replace(/[-]/g, '');
/** Solo las marcas del texto, en su orden. */
export const marksOf = (text: string): string => text.replace(/[^-]/g, '');
const idOf = (code: number): number | null =>
  code >= MARK_BASE && code < MARK_BASE + MARK_SPAN ? code - MARK_BASE : null;

/**
 * Lo pintado pasó de `before` a `after` caracteres en `now`: un tramo nuevo
 * (o el último, si nació hace nada, crece), y fuera los ya fríos.
 */
export function growHot(
  stretches: readonly HotStretch[],
  before: number,
  after: number,
  now: number,
  nextId: number,
): HotStretch[] {
  const alive = stretches.filter((stretch) => now - stretch.born < HOT_COOL_MS);
  if (after <= before) return alive;
  const last = alive.at(-1);
  if (last && now - last.born < HOT_JOIN_MS) return alive;
  return [...alive, { id: nextId, from: before, born: now }];
}

const LINE_PREFIX = /^[ \t]*(?:[-*•+][ \t]+|\d+[.)][ \t]+|#{1,6}[ \t]+)/;

/**
 * El texto con la marca de cada tramo en su principio. La marca va pegada a
 * la primera letra del tramo: tras los espacios y, a principio de línea, tras
 * la viñeta, el número o el título, que si no dejarían de serlo. Un tramo que
 * aún no tiene letras no se marca. Así el markdown no cambia de forma.
 */
export function markHot(text: string, stretches: readonly HotStretch[]): string {
  let out = '';
  let at = 0;
  for (const stretch of [...stretches].sort((a, b) => a.from - b.from)) {
    let position = Math.min(text.length, Math.max(at, stretch.from));
    while (position < text.length && /\s/.test(text[position] as string)) position++;
    // Dentro de la viñeta, el número o las almohadillas de su línea: tras ellos.
    const lineStart = position === 0 ? 0 : text.lastIndexOf('\n', position - 1) + 1;
    const prefix = LINE_PREFIX.exec(text.slice(lineStart))?.[0].length ?? 0;
    position = Math.max(position, lineStart + prefix);
    if (position >= text.length) break;
    out += text.slice(at, position) + markOf(stretch.id);
    at = position;
  }
  return out + text.slice(at);
}

/** Un trozo de texto pintado: `hot` es el tramo al que pertenece (null, ya frío). */
export type HotPart = { text: string; hot: number | null };

/** Por dónde va el recorrido del texto: el tramo en curso. */
export type HotCursor = { hot: number | null };

/**
 * Parte un trozo en sus tramos y quita las marcas. `cursor` lleva el tramo en
 * curso de un trozo al siguiente, en el orden del documento.
 */
export function splitHot(text: string, cursor: HotCursor): HotPart[] {
  const parts: HotPart[] = [];
  let current = '';
  for (let index = 0; index < text.length; index++) {
    const id = idOf(text.charCodeAt(index));
    if (id === null) {
      current += text[index];
      continue;
    }
    if (current !== '') parts.push({ text: current, hot: cursor.hot });
    current = '';
    cursor.hot = id;
  }
  if (current !== '') parts.push({ text: current, hot: cursor.hot });
  return parts;
}

/** Un trozo de markdown con sus tramos. */
export type HotInline = Inline & { parts: HotPart[] };

export const heatInline = (pieces: readonly Inline[], cursor: HotCursor): HotInline[] =>
  pieces.map((piece) => ({ ...piece, parts: splitHot(piece.text, cursor) }));

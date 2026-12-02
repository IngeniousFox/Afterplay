// El markdown mínimo del compañero (fase 3): párrafos, énfasis en línea y
// listas. Puro, sin React: lo pinta `assistantText.tsx`. Los enlaces e
// imágenes se quedan en su texto; nada de HTML.

import { marksOf, withoutMarks } from './hotText';

export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'strong'; text: string }
  | { kind: 'em'; text: string }
  | { kind: 'code'; text: string };

export type Block =
  | { kind: 'p'; lines: Inline[][] }
  | { kind: 'heading'; inline: Inline[] }
  | { kind: 'ul' | 'ol'; items: Inline[][] }
  /** Una tabla markdown: cabecera y filas, cada celda con su énfasis (TLK-H13). */
  | { kind: 'table'; header: Inline[][]; rows: Inline[][][] };

// La dirección de un enlace puede llevar paréntesis (una página de Wikipedia
// «Celeste_(video_game)»): uno de nivel dentro de la dirección. Sin eso, el
// enlace acababa en el primer «)» y el segundo se quedaba suelto (TLK-H13).
const INLINE =
  /(\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_|`[^`\n]+`|!?\[[^\]\n]*\]\((?:[^()\n]|\([^()\n]*\))*\))/g;

/** Una línea en trozos con su énfasis. Los enlaces e imágenes dejan solo su texto. */
export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const match of line.matchAll(INLINE)) {
    const token = match[0];
    const index = match.index ?? 0;
    if (index > last) out.push({ kind: 'text', text: line.slice(last, index) });
    if (token.startsWith('**') || token.startsWith('__')) {
      out.push({ kind: 'strong', text: token.slice(2, -2) });
    } else if (token.startsWith('`')) {
      out.push({ kind: 'code', text: token.slice(1, -1) });
    } else if (token.startsWith('[') || token.startsWith('![')) {
      const text = /\[([^\]]*)\]/.exec(token)?.[1] ?? '';
      if (text) out.push({ kind: 'text', text });
    } else {
      out.push({ kind: 'em', text: token.slice(1, -1) });
    }
    last = index + token.length;
  }
  if (last < line.length) out.push({ kind: 'text', text: line.slice(last) });
  // Juntar trozos de texto seguidos.
  return out.reduce<Inline[]>((acc, piece) => {
    const prev = acc[acc.length - 1];
    if (prev?.kind === 'text' && piece.kind === 'text') prev.text += piece.text;
    else acc.push({ ...piece });
    return acc;
  }, []);
}

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const HEADING = /^\s*#{1,6}\s+(.*)$/;

// ── Texto a medio escribir ──────────────────────────────────────────────────
//
// Mientras se escribe, la última línea puede quedar a medias: un `**` sin
// cerrar, una viñeta sola, medio enlace. Sin esto se vería la sintaxis cruda
// un instante y luego el párrafo cambiaría de forma. Solo toca la última
// línea: las anteriores ya están completas.

const MARKER_ONLY = /^\s*(?:[-*•+]|\d+[.)]?|#{1,6})\s*$/;
const LINE_PREFIX = /^\s*(?:[-*•+]\s+|\d+[.)]\s+|#{1,6}\s+)/;

/** Cierra o quita el énfasis que la línea deja abierto. */
function closeEmphasis(body: string): string {
  // Lo que va dentro de `código` no cuenta; un acento grave sin pareja, sí.
  const ticks = [...body.matchAll(/`/g)].map((m) => m.index ?? 0);
  if (ticks.length % 2 === 1) {
    const last = ticks[ticks.length - 1]!;
    return body.slice(last + 1).trim() === ''
      ? body.slice(0, last).trimEnd()
      : `${closeEmphasis(body.slice(0, last))}${body.slice(last)}\``;
  }
  const outside = body.replace(/`[^`]*`/g, (code) => ' '.repeat(code.length));
  const open: { at: number; marker: string }[] = [];
  for (const match of outside.matchAll(/\*\*|__|\*|_/g)) {
    const marker = match[0];
    const at = match.index ?? 0;
    const top = open[open.length - 1];
    if (top?.marker === marker) {
      open.pop();
      continue;
    }
    if (marker.startsWith('_')) {
      // Un guion bajo pegado a una palabra (snake_case) o suelto no abre nada.
      const before = outside[at - 1];
      const after = outside[at + marker.length];
      if (before !== undefined && /\w/.test(before)) continue;
      if (after !== undefined && /\s/.test(after)) continue;
    }
    open.push({ at, marker });
  }
  let out = body;
  // De la última abierta a la primera: quitar la que no tiene nada detrás,
  // cerrar la que sí.
  for (const { at, marker } of [...open].reverse()) {
    const after = out.slice(at + marker.length);
    if (after.trim() === '') out = out.slice(0, at).trimEnd();
    else out = `${out.trimEnd()}${marker}`;
  }
  return out;
}

/**
 * Lo pintado hasta ahora, sin sintaxis a medias en la última línea: la
 * viñeta o el título sin texto no salen, medio enlace se queda en su texto y
 * el énfasis sin cerrar se cierra (o se quita si aún no tiene letras).
 */
export function settleTail(text: string): string {
  const cut = text.lastIndexOf('\n') + 1;
  const head = text.slice(0, cut);
  let line = text.slice(cut);
  if (line.trim() === '') return holdTableStart(text);
  if (MARKER_ONLY.test(line)) return holdTableStart(head);
  const prefix = LINE_PREFIX.exec(line)?.[0] ?? '';
  let body = line.slice(prefix.length);
  // Medio enlace: «[texto](direcc» o «[texto]» al final, o un «[» sin cerrar.
  body = body.replace(/!?\[([^\]\n]*)\](?:\([^)\n]*)?$/, '$1');
  const bracket = body.lastIndexOf('[');
  if (bracket > body.lastIndexOf(']')) {
    const start = bracket > 0 && body[bracket - 1] === '!' ? bracket - 1 : bracket;
    body = body.slice(0, start) + body.slice(bracket + 1);
  }
  line = prefix + closeEmphasis(body);
  if (line.trim() === '' || MARKER_ONLY.test(line)) return holdTableStart(head);
  return holdTableStart(head + line);
}

// ── Tablas ──────────────────────────────────────────────────────────────────
//
// Mientras se escribe, y mientras la respuesta en vivo sigue en pantalla, el
// texto lleva las marcas de los tramos calientes (hotText.ts) pegadas a la
// primera letra de cada tramo, que a menudo es la «|» de una fila o de la
// línea «|---|». La forma de la tabla se decide sin ellas: con ellas, la línea
// separadora dejaba de serlo y la tabla salía como texto con barras (TLK-H13).

/** Una fila de tabla: `| a | b |` (los bordes son opcionales). Sin marcas. */
const TABLE_ROW = /^\s*\|?.*\|.*$/;
/** La línea que separa la cabecera: `|---|:--:|`, `|:-|-:|`. Sin marcas. */
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
/** Una línea separadora a medio llegar: `|`, `|--`, `| :-- |`. Sin marcas. */
const PARTIAL_RULE = /^\s*\|[\s|:-]*$/;
/** Una línea que empieza como fila de tabla. Sin marcas. */
const STARTS_ROW = /^\s*\|/;

const isRow = (line: string): boolean => TABLE_ROW.test(withoutMarks(line));
const isRule = (line: string): boolean => TABLE_RULE.test(withoutMarks(line));

/**
 * Las celdas de una fila, sin los bordes; `\|` es una barra dentro de una
 * celda. Las marcas de los bordes pasan a su celda; `carry`, las de la línea
 * separadora, a la primera.
 */
function tableCells(line: string, carry = ''): Inline[][] {
  const parts = line.trim().split(/(?<!\\)\|/);
  if (parts.length > 1 && withoutMarks(parts[0]!).trim() === '') {
    const lead = parts.shift()!;
    parts[0] = marksOf(lead) + parts[0];
  }
  if (parts.length > 1 && withoutMarks(parts[parts.length - 1]!).trim() === '') {
    const tail = parts.pop()!;
    parts[parts.length - 1] += marksOf(tail);
  }
  parts[0] = carry + parts[0];
  return parts.map((cell) => {
    // Los espacios de los bordes de la celda fuera; sus marcas se quedan.
    const lead = /^[\s-]*/.exec(cell)?.[0] ?? '';
    const rest = cell.slice(lead.length);
    const trail = /[\s-]*$/.exec(rest)?.[0] ?? '';
    const body = marksOf(lead) + rest.slice(0, rest.length - trail.length) + marksOf(trail);
    return parseInline(body.replace(/\\\|/g, '|'));
  });
}

/**
 * Mientras se escribe, la primera fila de una tabla no sale hasta que llega
 * su línea separadora: si no, se vería un instante como texto con barras y
 * luego cambiaría de forma. Lo que ya es tabla sigue creciendo fila a fila.
 */
function holdTableStart(text: string): string {
  const lines = text.split('\n');
  let last = lines.length - 1;
  while (last >= 0 && withoutMarks(lines[last]!).trim() === '') last--;
  if (last < 0) return text;
  /** La línea `at` empieza una tabla que aún no tiene separadora. */
  const opens = (at: number): boolean => {
    const line = withoutMarks(lines[at] ?? '');
    if (!STARTS_ROW.test(line) || TABLE_RULE.test(line)) return false;
    const before = at > 0 ? withoutMarks(lines[at - 1]!) : '';
    return before.trim() === '' || !TABLE_ROW.test(before);
  };
  let cut = -1;
  const tail = withoutMarks(lines[last]!);
  if (opens(last)) cut = last;
  else if (last > 0 && PARTIAL_RULE.test(tail) && !TABLE_RULE.test(tail) && opens(last - 1)) {
    cut = last - 1;
  } else if (/^\s*\|\s*$/.test(tail)) {
    // Una fila que aún es solo su «|» no sale vacía.
    cut = last;
  }
  if (cut < 0) return text;
  return lines.slice(0, cut).join('\n') + (cut > 0 ? '\n' : '');
}

/** El texto entero en bloques. */
export function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of text.replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const lines = chunk.split('\n').filter((line) => line.trim() !== '');
    if (lines.length === 0) continue;
    let paragraph: Inline[][] = [];
    const flush = (): void => {
      if (paragraph.length > 0) blocks.push({ kind: 'p', lines: paragraph });
      paragraph = [];
    };
    for (let at = 0; at < lines.length; at++) {
      const line = lines[at]!;
      // Una tabla: una fila, su separador y las filas que sigan.
      if (isRow(line) && isRule(lines[at + 1] ?? '') && !isRule(line)) {
        flush();
        const header = tableCells(line);
        const rows: Inline[][][] = [];
        // Las marcas de la separadora, a la primera celda que siga.
        let carry = marksOf(lines[at + 1]!);
        at += 2;
        while (at < lines.length && isRow(lines[at]!) && !isRule(lines[at]!)) {
          rows.push(tableCells(lines[at]!, carry));
          carry = '';
          at++;
        }
        // Sin filas aún: al final de la cabecera, para que el tramo siga en orden.
        if (carry !== '') header[header.length - 1]?.push({ kind: 'text', text: carry });
        at--;
        blocks.push({ kind: 'table', header, rows });
        continue;
      }
      const bullet = BULLET.exec(line);
      const numbered = bullet ? null : NUMBERED.exec(line);
      const heading = bullet || numbered ? null : HEADING.exec(line);
      if (bullet || numbered) {
        flush();
        const kind = bullet ? 'ul' : 'ol';
        const item = parseInline((bullet ?? numbered)![1]!);
        const last = blocks[blocks.length - 1];
        if (last && last.kind === kind) last.items.push(item);
        else blocks.push({ kind, items: [item] });
      } else if (heading) {
        flush();
        blocks.push({ kind: 'heading', inline: parseInline(heading[1]!) });
      } else {
        paragraph.push(parseInline(line.trim()));
      }
    }
    flush();
  }
  return blocks;
}

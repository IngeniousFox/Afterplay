// El markdown mínimo del compañero (fase 3): párrafos, énfasis en línea y
// listas. Puro, sin React: lo pinta `assistantText.tsx`. Los enlaces e
// imágenes se quedan en su texto; nada de HTML.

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
  if (line.trim() === '') return text;
  if (MARKER_ONLY.test(line)) return head;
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
  if (line.trim() === '' || MARKER_ONLY.test(line)) return head;
  return head + line;
}

/** Una fila de tabla: `| a | b |` (los bordes son opcionales). */
const TABLE_ROW = /^\s*\|?.*\|.*$/;
/** La línea que separa la cabecera: `|---|:--:|`. */
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/;

/** Las celdas de una fila, sin los bordes; `\|` es una barra dentro de una celda. */
function tableCells(line: string): Inline[][] {
  const body = line
    .trim()
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '');
  return body.split(/(?<!\\)\|/).map((cell) => parseInline(cell.trim().replace(/\\\|/g, '|')));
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
      if (TABLE_ROW.test(line) && TABLE_RULE.test(lines[at + 1] ?? '') && !TABLE_RULE.test(line)) {
        flush();
        const header = tableCells(line);
        const rows: Inline[][][] = [];
        at += 2;
        while (at < lines.length && TABLE_ROW.test(lines[at]!) && !TABLE_RULE.test(lines[at]!)) {
          rows.push(tableCells(lines[at]!));
          at++;
        }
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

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
  | { kind: 'ul' | 'ol'; items: Inline[][] };

const INLINE =
  /(\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_|`[^`\n]+`|!?\[[^\]\n]*\]\([^)\n]*\))/g;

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
    for (const line of lines) {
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

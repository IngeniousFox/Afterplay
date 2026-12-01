import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, it } from 'node:test';

// EL ARO DE FOCO SE PINTA (ARM-H3).
//
// En Tailwind v4, `outline-hidden` pone `--tw-outline-style: none` y
// `outline-style: none`, y `outline-2` solo pone el ancho y lee el estilo de
// esa variable: con los dos juntos el aro de `focus-visible` tenía color y
// ancho pero estilo `none`, así que no se veía en ningún control. Cada clase
// que da un ancho de contorno al foco tiene que dar también su estilo
// (`focus-visible:outline-solid`). Este test lo comprueba en todo el renderer,
// literal a literal.

const ROOT = join(process.cwd(), 'src', 'renderer', 'src');
const WIDTH = /focus-visible:-?outline-(?:\d|\[)/;
const STYLE = /focus-visible:outline-(?:solid|dashed|dotted|double)\b/;
const LITERAL = /'[^'\n]*'|"[^"\n]*"|`[^`]*`/g;

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });

export const literalsMissingStyle = (text: string): string[] =>
  (text.match(LITERAL) ?? []).filter((literal) => WIDTH.test(literal) && !STYLE.test(literal));

describe('el foco con teclado se ve (ARM-H3)', () => {
  it('toda clase con ancho de contorno al foco trae también su estilo', () => {
    const offenders = sources(ROOT).flatMap((file) =>
      literalsMissingStyle(readFileSync(file, 'utf8')).map(
        (literal) => `${relative(ROOT, file).split(sep).join('/')}: ${literal.slice(0, 120)}`,
      ),
    );
    assert.deepEqual(offenders, []);
  });

  it('detecta el caso roto y acepta el bueno', () => {
    assert.equal(literalsMissingStyle("'outline-hidden focus-visible:outline-2'").length, 1);
    assert.equal(
      literalsMissingStyle("'outline-hidden focus-visible:outline-[0.12em] x'").length,
      1,
    );
    assert.deepEqual(
      literalsMissingStyle("'outline-hidden focus-visible:outline-2 focus-visible:outline-solid'"),
      [],
    );
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  SEARCH_WORDS_MAX,
  buildSnippet,
  findRanges,
  foldText,
  mergeRanges,
  plainText,
  queryWords,
  type TextRange,
} from '../talkSearch';

// QUÉ BLINDA: plegar (mayúsculas y tildes fuera), encontrar palabras con
// rangos sobre el texto ORIGINAL aunque plegar cambie la longitud, quitar el
// Markdown y recortar un trozo sin partir palabras ni emojis. Datos inventados.

/** Lo que marcan los rangos, para leer los tests. */
const marked = (text: string, ranges: readonly TextRange[]): string[] =>
  ranges.map((r) => text.slice(r.start, r.end));

describe('plegar', () => {
  it('sin mayúsculas ni tildes', () => {
    assert.equal(foldText('Canción ÁRBOL Pingüino Ñandú'), 'cancion arbol pinguino nandu');
  });

  it('las palabras de la búsqueda: plegadas, sin repetir, sin vacías y con tope', () => {
    assert.deepEqual(queryWords('  Canción   cancion  LUZ '), ['cancion', 'luz']);
    assert.deepEqual(queryWords('   '), []);
    assert.deepEqual(queryWords('\u0301'), [], 'una tilde suelta no es una palabra');
    const many = Array.from({ length: 20 }, (_, i) => `w${i}`).join(' ');
    assert.equal(queryWords(many).length, SEARCH_WORDS_MAX);
  });
});

describe('encontrar', () => {
  it('sin tildes en la búsqueda encuentra con tildes en el texto, y al revés', () => {
    const text = 'La canción del Faro Inventado';
    assert.deepEqual(marked(text, findRanges(text, queryWords('cancion'))), ['canción']);
    assert.deepEqual(marked('una cancion', findRanges('una cancion', queryWords('CANCIÓN'))), [
      'cancion',
    ]);
  });

  it('al principio, al final y todas las veces', () => {
    const text = 'Faro, luego otro faro y al final FARO';
    assert.deepEqual(findRanges(text, ['faro']), [
      { start: 0, end: 4 },
      { start: 17, end: 21 },
      { start: 33, end: 37 },
    ]);
  });

  it('varias palabras: rangos unidos si se pisan', () => {
    const text = 'Cancionero';
    assert.deepEqual(marked(text, findRanges(text, ['cancion', 'cion', 'nero'])), ['Cancionero']);
    assert.deepEqual(
      mergeRanges([
        { start: 5, end: 8 },
        { start: 0, end: 2 },
        { start: 2, end: 4 },
      ]),
      [
        { start: 0, end: 4 },
        { start: 5, end: 8 },
      ],
    );
  });

  it('los rangos indexan el ORIGINAL aunque plegar cambie la longitud', () => {
    // «ﬁ» (una unidad) pliega a «fi» (dos); la «é» descompuesta (dos) a «e» (una).
    const text = 'Un ﬁn de cafe\u0301 y otro café';
    const ranges = findRanges(text, queryWords('fin cafe'));
    assert.deepEqual(marked(text, ranges), ['ﬁn', 'cafe\u0301', 'café']);
  });

  it('los emojis no se parten y no estorban los rangos', () => {
    const text = '🎮👩‍🚀 Canción 🎵 final';
    assert.deepEqual(marked(text, findRanges(text, ['cancion', 'final'])), ['Canción', 'final']);
  });
});

describe('Markdown fuera', () => {
  it('títulos, énfasis, listas, código, enlaces, citas y tablas', () => {
    const md = [
      '# Un título',
      '## Otro **título**',
      '',
      '- Un **juego** con _ritmo_ y *calma*',
      '1. Paso `uno`',
      '> Una cita',
      '```ts',
      'const x = 1;',
      '```',
      'Mira [la ficha](https://example.invalid/x) y ~~esto~~.',
      '| a | b |',
      '|---|---|',
      '| c | d |',
      '---',
      'snake_case_name sigue igual',
    ].join('\n');
    const plain = plainText(md);
    assert.equal(
      plain,
      'Un título Otro título Un juego con ritmo y calma Paso uno Una cita const x = 1; Mira la ficha y esto. a b c d snake_case_name sigue igual',
    );
    assert.doesNotMatch(plain, /\*\*|#|`/);
  });

  it('negrita sin cerrar tampoco asoma', () => {
    assert.equal(plainText('Algo **a medias'), 'Algo a medias');
  });
});

describe('el trozo', () => {
  const long = (words: number): string =>
    Array.from({ length: words }, (_, i) => `palabra${i}`).join(' ');

  it('un texto corto va entero, con sus rangos', () => {
    const text = 'La canción corta';
    const snippet = buildSnippet(text, findRanges(text, ['cancion']));
    assert.equal(snippet.text, text);
    assert.deepEqual(marked(snippet.text, snippet.ranges), ['canción']);
  });

  it('corta en palabras, con «…», y los rangos marcan lo mismo en el trozo', () => {
    const text = `${long(30)} la canción del faro ${long(30)}`;
    const snippet = buildSnippet(text, findRanges(text, ['cancion', 'faro']));
    assert.ok(snippet.text.length <= 122, `largo ${snippet.text.length}`);
    assert.ok(snippet.text.startsWith('…palabra'), snippet.text);
    assert.ok(snippet.text.endsWith('…'), snippet.text);
    assert.match(snippet.text, /^…palabra\d+ /, 'empieza en palabra entera');
    assert.match(snippet.text, / palabra\d+…$/, 'acaba en palabra entera');
    assert.deepEqual(marked(snippet.text, snippet.ranges), ['canción', 'faro']);
  });

  it('coincidencia al principio y al final del texto', () => {
    const start = `Canción ${long(40)}`;
    const atStart = buildSnippet(start, findRanges(start, ['cancion']));
    assert.ok(atStart.text.startsWith('Canción '));
    assert.deepEqual(marked(atStart.text, atStart.ranges), ['Canción']);

    const end = `${long(40)} canción`;
    const atEnd = buildSnippet(end, findRanges(end, ['cancion']));
    assert.ok(atEnd.text.endsWith(' canción'), atEnd.text);
    assert.ok(atEnd.text.startsWith('…'));
    assert.deepEqual(marked(atEnd.text, atEnd.ranges), ['canción']);
  });

  it('una palabra larguísima se corta sin romperse', () => {
    const text = `antes ${'a'.repeat(300)}faro${'b'.repeat(300)} después`;
    const snippet = buildSnippet(text, findRanges(text, ['faro']));
    assert.ok(snippet.text.length <= 122);
    assert.deepEqual(marked(snippet.text, snippet.ranges), ['faro']);
  });

  it('no parte emojis (pares sustitutos ni secuencias con ZWJ)', () => {
    const emoji = '👩‍🚀';
    const text = `${emoji.repeat(80)}faro${emoji.repeat(80)}`;
    const snippet = buildSnippet(text, findRanges(text, ['faro']));
    const body = snippet.text.replace(/^…|…$/g, '');
    assert.doesNotMatch(body, /^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/, 'sin sustitutos sueltos');
    assert.doesNotMatch(body, /^\u200D|\u200D$/, 'sin uniones sueltas');
    assert.ok(body.startsWith('👩'), 'empieza en un emoji entero');
    assert.ok(body.endsWith('🚀'), 'acaba en un emoji entero');
    assert.deepEqual(marked(snippet.text, snippet.ranges), ['faro']);
  });
});

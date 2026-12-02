// QUE BLINDA: el pliegue de acentos y puntuacion de normalizeForSearch, tal y
// como lo describe su propio comentario — "pokemon" encuentra "Pokemon" con
// tilde, los apostrofos se ignoran del todo, los separadores de titulo caen a
// espacio y los NUMEROS se quedan (a diferencia del resto de puntuacion,
// porque en un titulo si distinguen: "Fallout 4" no es "Fallout").
//
// QUE ES REAL Y QUE ES DOBLE: filterByTitle es pura, la lista de items es un
// array literal — no hace falta ningun doble.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { filterByTitle } from '../search';
import { editDistance, findByTitle, paletteTitleHits } from '../searchNear';

const items = (titles: string[]): { title: string }[] => titles.map((title) => ({ title }));

describe('filterByTitle', () => {
  it('pliega acentos: "pokemon" encuentra "Pokemon" con tilde', () => {
    const result = filterByTitle(items(['Pokémon Rojo', 'Otro juego']), 'pokemon');
    assert.deepEqual(
      result.map((i) => i.title),
      ['Pokémon Rojo'],
    );
  });

  it('ignora apostrofos del todo: "baldurs gate" encuentra "Baldur\'s Gate"', () => {
    const result = filterByTitle(items(["Baldur's Gate", 'Otro juego']), 'baldurs gate');
    assert.deepEqual(
      result.map((i) => i.title),
      ["Baldur's Gate"],
    );
  });

  it('los separadores de titulo (guion, dos puntos) pliegan a espacio', () => {
    const list = items(['Half-Life', 'Portal: 2']);
    assert.deepEqual(
      filterByTitle(list, 'half life').map((i) => i.title),
      ['Half-Life'],
    );
    assert.deepEqual(
      filterByTitle(list, 'portal 2').map((i) => i.title),
      ['Portal: 2'],
    );
  });

  it('los NUMEROS si distinguen: "fallout 4" no trae "Fallout" a secas', () => {
    const list = items(['Fallout', 'Fallout 4']);
    assert.deepEqual(
      filterByTitle(list, 'fallout 4').map((i) => i.title),
      ['Fallout 4'],
    );
    // pero "fallout" a secas SI trae los dos: es un prefijo valido de ambos.
    assert.deepEqual(
      filterByTitle(list, 'fallout')
        .map((i) => i.title)
        .sort(),
      ['Fallout', 'Fallout 4'],
    );
  });

  it('una busqueda vacia (o solo espacios) devuelve la lista intacta', () => {
    const list = items(['A', 'B']);
    assert.equal(filterByTitle(list, ''), list);
    assert.equal(filterByTitle(list, '   '), list);
  });
});

describe('filterByTitle con otros alfabetos y solo signos (ARM-H13)', () => {
  const list = items(['Hollow Knight', '夜明けの旅', 'Ведьмак 3', 'Pokémon Rojo']);

  it('una consulta solo de signos no lista la biblioteca entera', () => {
    assert.deepEqual(filterByTitle(list, '!!!'), []);
    assert.deepEqual(filterByTitle(list, '???'), []);
  });

  it('salvo un título que lleve esos mismos signos tal cual', () => {
    const odd = items(['!!!', 'Other']);
    assert.deepEqual(
      filterByTitle(odd, '!!!').map((i) => i.title),
      ['!!!'],
    );
  });

  it('encuentra títulos en otros alfabetos, y una consulta sin coincidencia no trae nada', () => {
    assert.deepEqual(
      filterByTitle(list, '夜明け').map((i) => i.title),
      ['夜明けの旅'],
    );
    assert.deepEqual(
      filterByTitle(list, 'ведьмак').map((i) => i.title),
      ['Ведьмак 3'],
    );
    assert.deepEqual(filterByTitle(list, '雪'), []);
  });

  it('sigue plegando acentos', () => {
    assert.deepEqual(
      filterByTitle(list, 'pokemon').map((i) => i.title),
      ['Pokémon Rojo'],
    );
  });
});

describe('filterByTitle: por palabras, en cualquier orden (decisión G, ALT-12)', () => {
  const list = items([
    'Hollow Knight',
    'Knightfall',
    'The Witcher 3: Wild Hunt',
    'Ведьмак 3',
    '夜明けの旅',
  ]);

  it('todas las palabras tienen que estar, en el orden que sea', () => {
    assert.deepEqual(
      filterByTitle(list, 'knight hollow').map((i) => i.title),
      ['Hollow Knight'],
    );
    assert.deepEqual(
      filterByTitle(list, 'wild witcher').map((i) => i.title),
      ['The Witcher 3: Wild Hunt'],
    );
    // Una palabra que no está deja fuera el título.
    assert.deepEqual(filterByTitle(list, 'hollow witcher'), []);
  });

  it('trozos de palabra, sin mayúsculas ni acentos, en cualquier alfabeto', () => {
    assert.deepEqual(
      filterByTitle(list, 'KNI holl').map((i) => i.title),
      ['Hollow Knight'],
    );
    assert.deepEqual(
      filterByTitle(list, '3 ведьмак').map((i) => i.title),
      ['Ведьмак 3'],
    );
    assert.deepEqual(
      filterByTitle(list, '夜明け').map((i) => i.title),
      ['夜明けの旅'],
    );
  });

  it('conserva el orden de la lista', () => {
    assert.deepEqual(
      filterByTitle(list, 'knight').map((i) => i.title),
      ['Hollow Knight', 'Knightfall'],
    );
  });
});

describe('REC-H6: números y erratas', () => {
  const library = items([
    "Baldur's Gate III",
    'Hollow Knight',
    'Stardew Valley',
    'Celeste 64: Fragments of the Mountain',
    'Tetris Effect: Connected',
    'Vampire Survivors',
  ]);
  const titles = (found: { title: string }[]): string[] => found.map((i) => i.title);

  it('«3» casa con «III», y lo pegado a una cifra se separa', () => {
    assert.deepEqual(titles(filterByTitle(library, 'gate 3')), ["Baldur's Gate III"]);
    assert.deepEqual(titles(filterByTitle(library, 'gate iii')), ["Baldur's Gate III"]);
    assert.deepEqual(titles(filterByTitle(library, 'celeste64')), [
      'Celeste 64: Fragments of the Mountain',
    ]);
    // Escribir «v» sigue siendo empezar un título, no buscar un 5.
    assert.deepEqual(titles(filterByTitle(library, 'v')), ['Stardew Valley', 'Vampire Survivors']);
  });

  it('con erratas, solo si tal cual no hay nada, y marcado', () => {
    for (const [typed, title] of [
      ['balder gate', "Baldur's Gate III"],
      ['hollw kn', 'Hollow Knight'],
      ['stardw', 'Stardew Valley'],
      ['tetris efect', 'Tetris Effect: Connected'],
      ['hlolow', 'Hollow Knight'],
    ] as const) {
      const found = findByTitle(library, typed);
      assert.deepEqual(titles(found.items), [title], typed);
      assert.equal(found.near, true, typed);
    }
    const exact = findByTitle(library, 'hollow');
    assert.deepEqual(titles(exact.items), ['Hollow Knight']);
    assert.equal(exact.near, false);
  });

  it('las palabras cortas no se perdonan, y dos erratas solo desde 8 letras', () => {
    assert.deepEqual(titles(findByTitle(library, 'hxl').items), []);
    assert.deepEqual(titles(findByTitle(library, 'hxllxw').items), []);
    assert.deepEqual(titles(findByTitle(library, 'vampyre survivers').items), [
      'Vampire Survivors',
    ]);
    assert.equal(editDistance('ab', 'ba'), 1);
    // Ctrl K: los dos grupos tal cual; los cercanos solo si ninguno casa.
    const plan = items(['Hollow Knight: Silksong']);
    const exactHit = paletteTitleHits(library, plan, 'stardew');
    assert.equal(exactHit.near, false);
    const nearHit = paletteTitleHits(library, plan, 'hollw');
    assert.equal(nearHit.near, true);
    assert.deepEqual(titles(nearHit.library), ['Hollow Knight']);
    assert.deepEqual(titles(nearHit.plan), ['Hollow Knight: Silksong']);
    assert.equal(editDistance('kitten', 'sitting'), 3);
  });
});

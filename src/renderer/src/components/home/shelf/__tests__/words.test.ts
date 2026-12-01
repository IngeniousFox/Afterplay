// QUÉ BLINDA: las frases de la estantería de Home salen con los textos de la
// maqueta (horas, tardes y semanas a tu ritmo, la probabilidad de la caja) y
// los lomos solo llevan el nombre cuando cabe entero. Puro, sin React.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { spineKind, spineWidth } from '../spineSize';
import { hm, longWord, oddsSentence, setDownSay, span, weeksWord } from '../words';

describe('estantería: las palabras', () => {
  it('horas en «1h 33m»', () => {
    assert.equal(hm(1.55), '1h 33m');
    assert.equal(hm(0.67), '40m');
    assert.equal(hm(12), '12h');
    assert.equal(hm(0), '0m');
    assert.equal(hm(0.004), 'under 1m');
  });

  it('tardes si es corto, semanas a tu ritmo si no, horas sin ritmo', () => {
    const pace = { eveningMin: 100, weekHours: 10.8 };
    assert.equal(span(1.5, pace), 'one evening');
    assert.equal(span(4, pace), 'three evenings');
    assert.equal(span(68, pace), 'six and a half weeks');
    assert.equal(span(198, pace), 'eighteen and a half weeks');
    assert.equal(span(68, { eveningMin: null, weekHours: null }), 'about 68 hours');
    assert.equal(span(3, { eveningMin: null, weekHours: 10 }), 'a week');
    assert.equal(weeksWord(16), 'sixteen weeks');
    assert.equal(longWord(730), 'fourteen years');
    assert.equal(longWord(30), 'seven months');
  });

  it('la probabilidad de la caja, por avance y por duración', () => {
    assert.equal(
      oddsSentence({ kind: 'reach', share: 0.75, percent: 87, started: 40, finished: 35 }),
      'You finish 87% of the games you take three quarters of the way.',
    );
    assert.equal(
      oddsSentence({ kind: 'length', from: 0, to: 10, percent: 73, started: 30, finished: 22 }),
      'You finish 73% of the games under 10 hours that you start.',
    );
    assert.equal(
      oddsSentence({ kind: 'length', from: 50, to: Infinity, percent: 0, started: 5, finished: 0 }),
      'You started five games over 50 hours and finished none of them.',
    );
  });

  it('un lomo lleva el nombre entero o ninguno', () => {
    assert.equal(spineWidth(55.8), 134);
    assert.equal(spineWidth(0.1), 2);
    assert.equal(spineKind('Horizon Zero Dawn', 134, 150), 'wide');
    assert.equal(spineKind('Cairn', 43, 150), 'vertical');
    assert.equal(spineKind('Cairn', 10, 150), 'art');
    // 16 px de ancho: un renglón de unas 22 letras; un nombre más largo no se corta.
    assert.equal(spineKind('Scritchy Scratchy', 16, 150), 'vertical');
    assert.equal(spineKind('Librarian: Tidy Up the Arcane Library!', 16, 150), 'art');
  });
});

describe('estantería: «Set it down» dice qué estado le quedó', () => {
  it('On Hold para un juego con final, Resting para un endless', () => {
    assert.match(setDownSay('Lantern Bay', 'on_hold'), /^Lantern Bay is On Hold\./);
    assert.match(setDownSay('Orbit Orchard', 'resting'), /^Orbit Orchard is Resting\./);
  });
});

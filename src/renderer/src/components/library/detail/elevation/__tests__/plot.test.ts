// QUÉ BLINDA: el solar de un juego del Plan. El contorno mide lo que tardarías
// tú, los vecinos para dar escala son los terminados más cercanos en horas
// (uno por juego, sin el propio, cuatro como mucho), y sin tiempos o sin salir
// solo hay un cartel. Y sus frases.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  atYourPace,
  buildPlot,
  nextToYours,
  onYourPlan,
  pickNeighbours,
  planHeadline,
  type PlotRelease,
} from '../lot';

const NOW = new Date(2026, 10, 20, 12).getTime();
const released: PlotRelease = { at: null, precision: null, year: 2018, unreleased: false };
const finished = [
  { gameId: 'a', title: 'Amber Coast', coverUrl: null, hours: 55.8 },
  { gameId: 'b', title: 'Brass Hollow', coverUrl: null, hours: 57.4 },
  { gameId: 'b', title: 'Brass Hollow', coverUrl: null, hours: 30 },
  { gameId: 'c', title: 'Cinder Sky', coverUrl: null, hours: 68 },
  { gameId: 'd', title: 'Dune Letters', coverUrl: null, hours: 81.7 },
  { gameId: 'e', title: 'Echo Fields', coverUrl: null, hours: 9 },
  { gameId: 'self', title: 'Itself', coverUrl: null, hours: 66 },
];

describe('ficha del Plan: el solar', () => {
  it('cuatro vecinos, los más cercanos, uno por juego y sin el propio', () => {
    const near = pickNeighbours(finished, 68, 'self');
    assert.deepEqual(
      near.map((n) => [n.gameId, n.hours, n.side]),
      [
        ['a', 55.8, 'left'],
        ['b', 57.4, 'left'],
        ['c', 68, 'left'],
        ['d', 81.7, 'right'],
      ],
    );
  });

  it('el contorno a tu ritmo, con sus líneas', () => {
    const plot = buildPlot({
      hltb: { main: 60, extras: 81, full: 104 },
      ratio: 1.13,
      release: released,
      neighbours: pickNeighbours(finished, 67.8, 'self'),
    });
    assert.equal(plot.kind, 'outline');
    if (plot.kind !== 'outline') return;
    assert.ok(Math.abs(plot.yours - 67.8) < 1e-9);
    assert.equal(plot.scale.height, 470);
    assert.equal(plot.furtherUp, 'Further up: everything, 104 h.');
    assert.ok(plot.marks.some((m) => m.you));
  });

  it('sin tiempos o sin salir: un cartel', () => {
    const none = buildPlot({
      hltb: { main: null, extras: null, full: null },
      ratio: 1,
      release: released,
      neighbours: [],
    });
    assert.deepEqual(none.kind === 'sign' && none.sign, 'Not timed yet');
    const out = buildPlot({
      hltb: { main: null, extras: null, full: null },
      ratio: 1,
      release: {
        at: new Date(2027, 0, 28).getTime(),
        precision: 'day',
        year: 2027,
        unreleased: true,
      },
      neighbours: [],
    });
    assert.deepEqual(out.kind === 'sign' && out.sign, 'Out on 28 January 2027');
    const month = buildPlot({
      hltb: { main: 30, extras: null, full: null },
      ratio: 1,
      release: {
        at: new Date(2027, 2, 1).getTime(),
        precision: 'month',
        year: 2027,
        unreleased: true,
      },
      neighbours: [],
    });
    assert.deepEqual(month.kind === 'sign' && month.sign, 'Out in March 2027');
  });
});

describe('ficha del Plan: lo que dice', () => {
  it('el titular', () => {
    assert.deepEqual(planHeadline({ now: NOW, main: 60, ratio: 1.13, release: released }), [
      '60 h for most people.',
      'About 68 h for you.',
    ]);
    assert.deepEqual(
      planHeadline({
        now: NOW,
        main: null,
        ratio: 1,
        release: {
          at: new Date(2027, 0, 28).getTime(),
          precision: 'day',
          year: 2027,
          unreleased: true,
        },
      }),
      ['Out on 28 January 2027.', '69 days to go.'],
    );
  });

  it('a tu ritmo: tardes si es corto, semanas si no', () => {
    assert.equal(atYourPace(3, { eveningMin: 100, weekHours: 11 }), 'About two evenings');
    assert.equal(
      atYourPace(68, { eveningMin: 100, weekHours: 10.6 }),
      'About six and a half weeks, at the 11 h a week you give the game you are on',
    );
    assert.equal(atYourPace(68, { eveningMin: null, weekHours: null }), 'About 68 h');
  });

  it('junto a los tuyos y en tu Plan', () => {
    assert.equal(
      nextToYours(finished, 60),
      'Three of your 6 finished games took you more than 60 h. The longest was Dune Letters, 81 h 42',
    );
    assert.equal(
      nextToYours(finished, 100),
      'None of your 6 finished games took you this long. The longest was Dune Letters, 81 h 42',
    );
    assert.equal(
      onYourPlan(new Date(2026, 6, 19).getTime(), true, NOW),
      'Since 19 July, four months ago. Pinned to Up next',
    );
  });
});

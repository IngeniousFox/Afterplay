// QUÉ BLINDA: el solar de un juego del Plan. El contorno mide lo que tardarías
// tú, los vecinos para dar escala son los terminados más cercanos en horas
// (uno por juego, sin el propio, cuatro como mucho), y sin tiempos o sin salir
// solo hay un cartel. Y sus frases.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  atYourPace,
  finishedNeighbours,
  nextToYours,
  planHeadline,
  plotSign,
  releaseLine,
  type PlotRelease,
} from '../lot';
import { planStanding } from '../head';
import { countdownLabel, releaseCountdown, releaseDaysAway } from '../../../../../lib/releaseDate';

// P3-H11: el día de la salida, la fila del Plan dice «Out today!» y la ficha
// decía «On your Plan, not out yet» y «1 day to go» (a las 00:03, por las horas
// que faltaban hasta el instante guardado). Una cuenta: días de calendario.
describe('release day on the Plan game page, as on its row', () => {
  const releaseDay = new Date(2027, 2, 17);
  const game = { releaseDate: releaseDay, releaseDatePrecision: 'day' as const, releaseYear: 2027 };
  const release: PlotRelease = {
    at: releaseDay.getTime(),
    precision: 'day',
    year: 2027,
    unreleased: true,
  };
  const late = new Date(2027, 2, 16, 23, 31).getTime();
  const justAfter = new Date(2027, 2, 17, 0, 3).getTime();

  it('the evening before: «Out tomorrow» and one day to go', () => {
    assert.equal(countdownLabel(releaseCountdown(game, new Date(late))!), 'Out tomorrow');
    assert.deepEqual(planHeadline({ now: late, main: null, ratio: 1, release }), [
      'Out on 17 Mar 2027.',
      'One day to go.',
    ]);
  });

  it('three minutes past midnight: «Out today!» everywhere', () => {
    assert.equal(countdownLabel(releaseCountdown(game, new Date(justAfter))!), 'Out today!');
    assert.equal(releaseDaysAway(game, new Date(justAfter)), 0);
    assert.deepEqual(planHeadline({ now: justAfter, main: null, ratio: 1, release }), [
      'Out on 17 Mar 2027.',
      'Out today!',
    ]);
    assert.equal(releaseLine(release, justAfter), 'Out on 17 Mar 2027, today');
    assert.equal(
      plotSign({ main: null, extras: null, full: null }, release, justAfter)?.sign,
      'Out today!',
    );
    assert.equal(
      planStanding({ now: justAfter, plannedAt: null, unreleased: true, daysAway: 0 }),
      'On your Plan, out today',
    );
  });
});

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
  it('dos vecinos: el terminado más cercano por debajo y el más cercano por encima', () => {
    const near = finishedNeighbours(finished, 60, 'self');
    assert.equal(near.below?.gameId, 'b');
    assert.equal(near.below?.hours, 57.4);
    assert.equal(near.above?.gameId, 'c');
    // Uno por juego (su partida más cercana) y nunca el propio.
    const mid = finishedNeighbours(finished, 66, 'self');
    assert.equal(mid.below?.gameId, 'b');
    assert.equal(mid.above?.gameId, 'c');
    // Más que ninguno: solo a la izquierda.
    assert.equal(finishedNeighbours(finished, 200, 'self').above, null);
    assert.equal(finishedNeighbours(finished, 200, 'self').below?.gameId, 'd');
    assert.deepEqual(finishedNeighbours([], 10, 'self'), { below: null, above: null });
  });

  it('con tiempos y ya salido: sin cartel, el contorno', () => {
    assert.equal(plotSign({ main: 60, extras: 81, full: 104 }, released), null);
  });

  it('sin tiempos o sin salir: un cartel', () => {
    assert.equal(
      plotSign({ main: null, extras: null, full: null }, released)?.sign,
      'Not timed yet',
    );
    const out = plotSign(
      { main: null, extras: null, full: null },
      { at: new Date(2027, 0, 28).getTime(), precision: 'day', year: 2027, unreleased: true },
    );
    assert.equal(out?.sign, 'Out on 28 Jan 2027');
    assert.match(out?.caption ?? '', /not out yet/);
    assert.equal(
      plotSign(
        { main: 30, extras: null, full: null },
        { at: new Date(2027, 2, 1).getTime(), precision: 'month', year: 2027, unreleased: true },
      )?.sign,
      'Out in Mar 2027',
    );
    assert.equal(
      plotSign(
        { main: null, extras: null, full: null },
        { at: null, precision: null, year: 2027, unreleased: true },
      )?.sign,
      'Out in 2027',
    );
    assert.equal(
      plotSign(
        { main: null, extras: null, full: null },
        { at: null, precision: null, year: null, unreleased: true },
      )?.sign,
      'Not out yet',
    );
  });
});

describe('ficha del Plan: lo que dice', () => {
  it('el titular', () => {
    assert.deepEqual(planHeadline({ now: NOW, main: 60, ratio: 1.13, release: released }), [
      '60h for most people.',
      'About 68h for you.',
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
      ['Out on 28 Jan 2027.', '69 days to go.'],
    );
  });

  it('a tu ritmo: tardes si es corto, semanas si no', () => {
    assert.equal(atYourPace(3, { eveningMin: 100, weekHours: 11 }), 'About two evenings');
    assert.equal(
      atYourPace(68, { eveningMin: 100, weekHours: 10.6 }),
      'About six and a half weeks, at the 11h a week you give the game you are on',
    );
    assert.equal(atYourPace(68, { eveningMin: null, weekHours: null }), 'About 68h');
  });

  it('a tu ritmo: nada absurdo (PLN-H11)', () => {
    // Un par de sesiones de segundos: el ritmo no llega a una hora a la semana
    // y antes daba «About 7303 and a half weeks, at the 1h a week».
    assert.equal(atYourPace(53, { eveningMin: null, weekHours: 0.0036 }), 'About 53h');
    assert.equal(atYourPace(53, { eveningMin: null, weekHours: 0.6 }), 'About 53h');
    // Más de un año a ese ritmo se dice así, sin contar semanas.
    assert.equal(
      atYourPace(200, { eveningMin: null, weekHours: 1.2 }),
      'More than a year, at the 1h a week you give the game you are on',
    );
    assert.equal(
      atYourPace(40, { eveningMin: null, weekHours: 1 }),
      'About 40 weeks, at the 1h a week you give the game you are on',
    );
  });

  it('junto a los tuyos y en tu Plan', () => {
    assert.equal(
      nextToYours(finished, 60),
      'Three of your 6 finished games took you more than 60h. The longest was Dune Letters, 81h 42m',
    );
    assert.equal(
      nextToYours(finished, 100),
      'None of your 6 finished games took you this long. The longest was Dune Letters, 81h 42m',
    );
  });
});

// QUÉ BLINDA: las cuentas de la rejilla de Library. Las doce semanas caen en
// su bloque de siete días de juego (la madrugada cuenta para el día anterior,
// lo de fuera de la ventana no entra), el «NN% of the way» sale solo mientras
// el juego va de camino, la barra de un Beaten va llena y la fila de torres se
// agrupa por estado. Todo real: funciones puras.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  progressBar,
  progressOf,
  skylineOf,
  towerHeight,
  wayWords,
  weeklyPlayByGame,
  weeksRange,
  WEEKS,
} from '../libraryLook';

const today = new Date(2026, 11, 3).getTime();

describe('weeklyPlayByGame', () => {
  it('puts each session in its week, the last bucket being this week', () => {
    const weeks = weeklyPlayByGame(
      [
        { gameId: 'a', startedAt: new Date(2026, 11, 3, 20), durationSec: 3600 },
        { gameId: 'a', startedAt: new Date(2026, 11, 4, 2), durationSec: 600 },
        { gameId: 'a', startedAt: new Date(2026, 10, 26, 20), durationSec: 1200 },
        { gameId: 'b', startedAt: new Date(2026, 8, 1, 20), durationSec: 9999 },
        { gameId: 'c', startedAt: new Date(2026, 11, 2, 20), durationSec: null },
      ],
      today,
    );
    const a = weeks.get('a');
    assert.ok(a);
    assert.equal(a.length, WEEKS);
    assert.equal(a[WEEKS - 1], 4200);
    assert.equal(a[WEEKS - 2], 1200);
    assert.equal(weeks.has('b'), false);
    assert.equal(weeks.has('c'), false);
  });

  it('asks for exactly the twelve weeks and the night after today', () => {
    const { from, to } = weeksRange(today);
    assert.equal(from.getTime(), new Date(2026, 8, 11).getTime());
    assert.equal(to.getTime(), new Date(2026, 11, 4, 6).getTime());
  });
});

describe('progress', () => {
  it('reads hours against the usual length, never for an endless game', () => {
    assert.equal(progressOf({ totalHours: 5, hltbMain: 10, endless: false }), 0.5);
    assert.equal(progressOf({ totalHours: 5, hltbMain: 10, endless: true }), null);
    assert.equal(progressOf({ totalHours: 5, hltbMain: null, endless: false }), null);
  });

  it('says how far only while the game is on its way', () => {
    assert.equal(wayWords('playing', 0.824), '82% of the way');
    assert.equal(wayWords('dropped', 0.001), '1% of the way');
    assert.equal(wayWords('playing', 0.999), '99% of the way');
    assert.equal(wayWords('beaten', 0.5), null);
    assert.equal(wayWords('playing', 1.2), null);
    assert.equal(wayWords('playing', null), null);
  });

  it('fills the bar for a beaten game and caps it otherwise', () => {
    assert.equal(progressBar('beaten', null), 1);
    assert.equal(progressBar('playing', 1.4), 1);
    assert.equal(progressBar('playing', 0.3), 0.3);
    assert.equal(progressBar('unplayed', 0.3), null);
    assert.equal(progressBar('resting', null), null);
  });
});

describe('skyline', () => {
  it('groups towers by status, the most played first', () => {
    const towers = skylineOf([
      { id: 'u', status: 'unplayed', hours: 0 },
      { id: 'b1', status: 'beaten', hours: 3 },
      { id: 'p', status: 'playing', hours: 1 },
      { id: 'b2', status: 'beaten', hours: 30 },
    ]);
    assert.deepEqual(
      towers.map((tower) => tower.id),
      ['p', 'b2', 'b1', 'u'],
    );
  });

  it('keeps every tower visible and the tallest at the top', () => {
    assert.equal(towerHeight(0, 100, 60), 2);
    assert.equal(towerHeight(100, 100, 60), 60);
    assert.ok(towerHeight(1, 100, 60) >= 3);
  });
});

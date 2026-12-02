// QUE BLINDA (TV-H3): la página de un mes del Journey de TV enseña una
// carátula por juego, no una por playthrough — Marsh con cinco vueltas ese
// mes sale una vez, con las horas de las cinco y el estado de la última.
//
// QUE ES REAL Y QUE ES DOBLE: todo real (función pura, entradas a mano).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { oneEntryPerGame } from '../journeyEntries';

type Entry = { key: string; gameId: string; hours: number; lastAt: Date; state: string };

const entry = (key: string, gameId: string, hours: number, day: number, state: string): Entry => ({
  key,
  gameId,
  hours,
  lastAt: new Date(2026, 11, day, 20),
  state,
});

describe('oneEntryPerGame', () => {
  it('keeps one cover per game, summing the hours and keeping the latest playthrough', () => {
    const marsh = [
      entry('m1', 'marsh', 2, 3, 'completed'),
      entry('m2', 'marsh', 11 / 60, 5, 'completed'),
      entry('m3', 'marsh', 6 / 60, 8, 'completed'),
      entry('m4', 'marsh', 3 / 60, 10, 'completed'),
      entry('m5', 'marsh', 0, 14, 'started'),
    ];
    const result = oneEntryPerGame([
      entry('c1', 'celeste', 3, 2, 'completed'),
      ...marsh,
      entry('c2', 'celeste', 1, 12, 'started'),
      entry('t1', 'twin', 4, 6, 'completed'),
    ]);

    assert.deepEqual(
      result.map((cover) => [cover.gameId, cover.key, cover.state]),
      [
        ['celeste', 'c2', 'started'],
        ['marsh', 'm5', 'started'],
        ['twin', 't1', 'completed'],
      ],
    );
    assert.equal(result.find((cover) => cover.gameId === 'celeste')?.hours, 4);
    assert.ok(
      Math.abs((result.find((cover) => cover.gameId === 'marsh')?.hours ?? 0) - 140 / 60) < 1e-9,
    );
  });

  it('leaves a list without repeats as it was', () => {
    const list = [entry('a', 'a', 1, 1, 'started'), entry('b', 'b', 2, 2, 'completed')];
    assert.deepEqual(oneEntryPerGame(list), list);
  });

  it('does not change the entries it was given', () => {
    const first = entry('m1', 'marsh', 2, 3, 'completed');
    oneEntryPerGame([first, entry('m2', 'marsh', 1, 4, 'started')]);
    assert.equal(first.hours, 2);
  });
});

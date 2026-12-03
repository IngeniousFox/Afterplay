import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sinceLastLines, type SinceLine } from '../sinceLast';

// «Since last time»: lo que ha pasado desde la última charla, solo con datos
// que la app ya tiene, y nada si no ha pasado nada.

const text = (line: SinceLine): string => line.parts.map((part) => part.text).join('');
const since = new Date(2026, 10, 30, 22, 0);
const at = (day: number, hour = 20): Date => new Date(2026, 11, day, hour);

describe('since last time', () => {
  it('sin nada nuevo, ninguna línea', () => {
    assert.deepEqual(sinceLastLines({ since, sessions: [], finished: [], planned: [] }), []);
  });

  it('las sesiones desde entonces, por juego y de más a menos tiempo', () => {
    const lines = sinceLastLines({
      since,
      sessions: [
        { gameId: 'a', gameTitle: 'Alpha', startedAt: at(1), durationSec: 3600 },
        { gameId: 'b', gameTitle: 'Beta', startedAt: at(1), durationSec: 7200 },
        { gameId: 'a', gameTitle: 'Alpha', startedAt: at(2), durationSec: 1800 },
        { gameId: 'b', gameTitle: 'Beta', startedAt: at(2), durationSec: 2400 },
        // Antes de la charla, y una abierta: no cuentan.
        { gameId: 'a', gameTitle: 'Alpha', startedAt: new Date(2026, 10, 30, 9), durationSec: 900 },
        { gameId: 'c', gameTitle: 'Gamma', startedAt: at(3), durationSec: null },
      ],
      finished: [],
      planned: [],
    });
    assert.deepEqual(lines.map(text), [
      '2 sessions of Beta, 2h 40m',
      '2 sessions of Alpha, 1h 30m',
    ]);
    assert.equal(lines[0]!.parts[1]!.strong, true, 'el título va destacado');
  });

  it('más de dos juegos jugados: los demás, en una línea', () => {
    const lines = sinceLastLines({
      since,
      sessions: ['a', 'b', 'c', 'd'].map((id, index) => ({
        gameId: id,
        gameTitle: id.toUpperCase(),
        startedAt: at(1),
        durationSec: 600 * (index + 1),
      })),
      finished: [],
      planned: [],
    });
    assert.deepEqual(lines.map(text), [
      '1 session of D, 40m',
      '1 session of C, 30m',
      'And 2 other games played',
    ]);
  });

  it('lo terminado, cada juego una vez, y lo que entró en el Plan', () => {
    const lines = sinceLastLines({
      since,
      sessions: [],
      finished: [
        { gameId: 'k', title: 'Kiln', at: at(2) },
        { gameId: 'k', title: 'Kiln', at: at(1) },
        { gameId: 'old', title: 'Old', at: new Date(2026, 9, 1) },
      ],
      planned: [
        { id: 'p', title: 'Harbor', addedAt: at(1) },
        { id: 'q', title: 'Before', addedAt: new Date(2026, 9, 1) },
      ],
    });
    assert.deepEqual(lines.map(text), ['You finished Kiln', 'Harbor went on your Plan']);
  });

  it('varios terminados y varios al Plan se cuentan', () => {
    const lines = sinceLastLines({
      since,
      sessions: [],
      finished: [
        { gameId: 'a', title: 'A', at: at(1) },
        { gameId: 'b', title: 'B', at: at(2) },
        { gameId: 'c', title: 'C', at: at(3) },
      ],
      planned: [
        { id: 'p', title: 'P', addedAt: at(1) },
        { id: 'q', title: 'Q', addedAt: at(2) },
      ],
    });
    assert.deepEqual(lines.map(text), [
      'You finished C and 2 more games',
      '2 games went on your Plan',
    ]);
  });

  it('como mucho cuatro líneas', () => {
    const lines = sinceLastLines({
      since,
      sessions: ['a', 'b', 'c'].map((id) => ({
        gameId: id,
        gameTitle: id,
        startedAt: at(1),
        durationSec: 600,
      })),
      finished: [{ gameId: 'k', title: 'Kiln', at: at(2) }],
      planned: [{ id: 'p', title: 'Harbor', addedAt: at(1) }],
    });
    assert.equal(lines.length, 4);
  });
});

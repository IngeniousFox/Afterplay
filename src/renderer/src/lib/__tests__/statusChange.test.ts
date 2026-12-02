// QUÉ BLINDA: la plataforma de un playthrough que se crea sin preguntar es la
// misma en todas las puertas: 'Emulated' para un emulado, si no la primera
// plataforma oficial y, sin ninguna, 'PC'. Empezar un juego del Plan desde
// Home ponía 'Steam' a todos (HOM-H8). Puro.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GameDetail } from '../../../../shared/types';
import { promoteInputOf } from '../../components/home/shelf/shelfMoves';
import { applyStatusChange, defaultPlatformOf, statedDay } from '../statusChange';

describe('defaultPlatformOf', () => {
  it('emulado, primera oficial o PC', () => {
    assert.equal(
      defaultPlatformOf({ isEmulated: true, officialPlatforms: ['Super Nintendo'] }),
      'Emulated',
    );
    assert.equal(
      defaultPlatformOf({ isEmulated: false, officialPlatforms: ['PlayStation 5', 'PC'] }),
      'PlayStation 5',
    );
    assert.equal(defaultPlatformOf({ isEmulated: false, officialPlatforms: null }), 'PC');
    assert.equal(defaultPlatformOf({ isEmulated: false, officialPlatforms: [] }), 'PC');
  });
});

describe('TLK-H18: el día que dijo la persona', () => {
  it('es la fecha de calendario de ese día, a medianoche local', () => {
    const day = statedDay('2026-12-01');
    assert.ok(day);
    assert.equal(day.getFullYear(), 2026);
    assert.equal(day.getMonth(), 11);
    assert.equal(day.getDate(), 1);
    assert.equal(day.getHours(), 0);
  });

  it('sin día, o uno que no existe, es ahora (null)', () => {
    assert.equal(statedDay(null), null);
    assert.equal(statedDay(undefined), null);
    assert.equal(statedDay('2026-02-30'), null);
    assert.equal(statedDay('yesterday'), null);
  });

  it('aceptar la propuesta guarda el evento con ese día y precisión de día', async () => {
    const calls: { occurredAt?: unknown; datePrecision?: unknown }[] = [];
    const game = {
      id: 'g1',
      endless: false,
      isEmulated: false,
      officialPlatforms: ['PC'],
      iterations: [
        { id: 'p1', currentState: 'started', stateHistory: [], sessions: [], endedAt: null },
      ],
    } as unknown as GameDetail;
    const mutations = {
      addIteration: { mutateAsync: async () => ({ id: 'p2' }) },
      addStateEvent: {
        mutateAsync: async (input: { occurredAt?: unknown; datePrecision?: unknown }) => {
          calls.push(input);
          return { id: `e${calls.length}` };
        },
      },
    } as unknown as Parameters<typeof applyStatusChange>[3];
    await applyStatusChange(game, 'beaten', null, mutations, statedDay('2026-12-01'));
    assert.equal(calls.length, 1);
    assert.equal((calls[0]!.occurredAt as Date).getDate(), 1);
    assert.equal(calls[0]!.datePrecision, 'day');
    await applyStatusChange(game, 'beaten', null, mutations);
    assert.equal(calls[1]!.occurredAt, 'now', 'sin día, ahora');
  });
});

describe('empezar desde Home (promoteInputOf)', () => {
  const planned = (patch: Partial<GameDetail>): GameDetail =>
    ({
      id: 'g1',
      endless: false,
      isEmulated: false,
      officialPlatforms: ['Nintendo Switch', 'PC'],
      iterations: [],
      executablePath: null,
      installDirectory: null,
      installSizeBytes: null,
      ...patch,
    }) as unknown as GameDetail;

  it('sin playthrough, la misma regla que la ficha, no «Steam»', () => {
    assert.equal(promoteInputOf(planned({})).iteration.playedPlatform, 'Nintendo Switch');
    assert.equal(
      promoteInputOf(planned({ officialPlatforms: null })).iteration.playedPlatform,
      'PC',
    );
  });

  it('con playthrough, la suya', () => {
    const iterations = [{ playedPlatform: 'Steam Deck', origin: 'Gift', format: 'digital' }];
    assert.equal(
      promoteInputOf(planned({ iterations } as unknown as Partial<GameDetail>)).iteration
        .playedPlatform,
      'Steam Deck',
    );
  });
});

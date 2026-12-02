// QUÉ BLINDA: la plataforma de un playthrough que se crea sin preguntar es la
// misma en todas las puertas: 'Emulated' para un emulado, si no la primera
// plataforma oficial y, sin ninguna, 'PC'. Empezar un juego del Plan desde
// Home ponía 'Steam' a todos (HOM-H8). Puro.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GameDetail } from '../../../../shared/types';
import { promoteInputOf } from '../../components/home/shelf/shelfMoves';
import { applyStatusChange, defaultPlatformOf, replayPlatformOf, statedDay } from '../statusChange';
import { offerStatusUndo } from '../statusUndo';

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

describe('REC-H4: volver a jugar tras un final', () => {
  it('el playthrough nuevo se juega donde el anterior, no en la primera oficial', async () => {
    const created: { playedPlatform?: string }[] = [];
    const game = {
      id: 'g1',
      endless: false,
      isEmulated: false,
      officialPlatforms: ['PlayStation 4', 'PC'],
      iterations: [
        {
          id: 'p1',
          playedPlatform: 'Steam',
          currentState: 'dropped',
          stateHistory: [],
          sessions: [],
        },
      ],
    } as unknown as GameDetail;
    const mutations = {
      addIteration: {
        mutateAsync: async (input: { playedPlatform?: string }) => {
          created.push(input);
          return { id: 'p2' };
        },
      },
      addStateEvent: { mutateAsync: async () => ({ id: 'e1' }) },
    } as unknown as Parameters<typeof applyStatusChange>[3];
    const result = await applyStatusChange(game, 'playing', null, mutations);
    assert.equal(result.createdIterationId, 'p2');
    assert.equal(created[0]!.playedPlatform, 'Steam');
  });

  it('un emulado sigue siendo Emulated; sin anterior, la regla de siempre', () => {
    const emulated = { isEmulated: true, officialPlatforms: ['Nintendo 64'] };
    assert.equal(replayPlatformOf(emulated, 'Steam'), 'Emulated');
    assert.equal(replayPlatformOf({ isEmulated: false, officialPlatforms: ['PC'] }, null), 'PC');
  });
});

describe('V19-6: un confirmar repetido no escribe dos veces', () => {
  const game = {
    id: 'g-repeat',
    endless: false,
    isEmulated: false,
    officialPlatforms: ['PC'],
    iterations: [],
  } as unknown as GameDetail;

  it('four presses on the same stale page write one change, not four playthroughs', async () => {
    let iterations = 0;
    let events = 0;
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const mutations = {
      addIteration: {
        mutateAsync: async () => {
          iterations += 1;
          await gate;
          return { id: `p${iterations}` };
        },
      },
      addStateEvent: {
        mutateAsync: async () => {
          events += 1;
          return { id: `e${events}` };
        },
      },
    } as unknown as Parameters<typeof applyStatusChange>[3];
    const presses = [1, 2, 3, 4].map(() => applyStatusChange(game, 'beaten', null, mutations));
    release();
    const results = await Promise.all(presses);
    assert.equal(iterations, 1);
    assert.equal(events, 2, 'one started + one completed');
    assert.equal(results.filter((result) => !result.unchanged).length, 1);
    // Ya libre: el siguiente cambio de verdad sí se escribe.
    await applyStatusChange(game, 'dropped', null, mutations);
    assert.equal(iterations, 2);
  });

  it('when the main says the status was already there, nothing is offered to undo', async () => {
    const started = {
      ...game,
      id: 'g-same',
      iterations: [{ id: 'p1', currentState: 'completed', stateHistory: [], sessions: [] }],
    } as unknown as GameDetail;
    const mutations = {
      addIteration: { mutateAsync: async () => ({ id: 'unused' }) },
      addStateEvent: { mutateAsync: async () => ({ id: 'e-old', unchanged: true }) },
    } as unknown as Parameters<typeof applyStatusChange>[3];
    const result = await applyStatusChange(started, 'dropped', null, mutations);
    assert.deepEqual(result.eventIds, []);
    assert.equal(result.unchanged, true);
    const toasts: string[] = [];
    offerStatusUndo(
      { title: 'Saltmarsh Tales', nowLabel: 'Beaten', wasLabel: 'Beaten', created: result },
      {
        toast: (message) => toasts.push(message),
        toastError: () => {},
        deleteStateEvent: async () => {},
        deleteIteration: async () => {},
      },
    );
    assert.deepEqual(toasts, [], 'no second «is marked as Beaten»');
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

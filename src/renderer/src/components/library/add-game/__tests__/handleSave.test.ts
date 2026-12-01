// QUE BLINDA: los arreglos del alta tras la prueba a fondo del capítulo 12.
//  - ALT-11: «Change» vacía todo lo que vino del juego anterior (también la
//    carpeta, el tamaño y el .exe del escaneo), y el guardado se niega a
//    llevar la carpeta del escaneo con otro juego elegido.
//  - ALT-7: la nota corta solo se ofrece donde se guarda, y escrita donde no
//    se guardaría, bloquea.
//  - ALT-15: un fin antes del inicio, a la vista, bloquea; lo oculto no.
//  - ALT-8: un solo guardado a la vez.
//  - ALT-14: un playthrough extra sin fechas se guarda sin fecha ('unknown').
//
// QUE ES REAL Y QUE ES DOBLE: funciones puras; las mutaciones de
// addManualPlaythrough son dobles que apuntan lo que reciben.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addManualPlaythrough,
  buildGameDetails,
  createSaveGuard,
  diskFromAnotherGame,
  noteHasAHome,
  noteWouldBeLost,
  playthroughDatesOutOfOrder,
  selectionDerivedValues,
  untouchedFormValues,
} from '../handleSave';
import type { PrecisionDateValue } from '../precisionDate';
import type { AddGameFormValues } from '../types';
import { EMPTY_MANUAL_PLAYTHROUGH } from '../types';
import type { GameId } from '../../../../../../shared/entityIds';

const form = (patch: Partial<AddGameFormValues> = {}): AddGameFormValues => ({
  ...untouchedFormValues(),
  ...patch,
});

describe('selectionDerivedValues (ALT-11)', () => {
  it('clears the scanned folder, its size and its executable along with the images and ids', () => {
    const fromGameA = form({
      executablePath: 'C:\\Games\\Saltmarsh Tales\\Saltmarsh.exe',
      installDirectory: 'C:\\Games\\Saltmarsh Tales',
      installSizeBytes: 9_216,
      coverUrl: 'cover-a',
      heroUrl: 'hero-a',
      steamGridDbId: '42',
      steamAppIdOverride: '123',
      note: 'kept',
      platform: 'GOG',
    });
    const afterChange = { ...fromGameA, ...selectionDerivedValues() };
    const details = buildGameDetails(afterChange, { notesOpen: false });
    assert.equal(details.executablePath, null);
    assert.equal(details.installDirectory, null);
    assert.equal(details.installSizeBytes, null);
    assert.equal(details.coverUrl, null);
    assert.equal(details.heroUrl, null);
    assert.equal(details.steamGridDbId, null);
    assert.equal(details.steamAppIdOverride, null);
    // Lo que escribiste tú no es del juego elegido: se queda.
    assert.equal(afterChange.note, 'kept');
    assert.equal(afterChange.platform, 'GOG');
  });
});

describe('diskFromAnotherGame (ALT-11)', () => {
  const gameA = { title: 'A' };
  const gameB = { title: 'B' };
  const pick = { selected: gameA, folderPath: 'C:\\Games\\Saltmarsh Tales' };

  it('refuses the scanned folder with another game chosen', () => {
    assert.equal(
      diskFromAnotherGame(pick, gameB, {
        installDirectory: 'C:\\Games\\Saltmarsh Tales',
        executablePath: '',
      }),
      true,
    );
  });

  it('refuses an executable inside that folder even with the folder cleared', () => {
    assert.equal(
      diskFromAnotherGame(pick, gameB, {
        installDirectory: '',
        executablePath: 'c:\\games\\saltmarsh tales\\Saltmarsh.exe',
      }),
      true,
    );
  });

  it('lets the folder through with the game it was matched to', () => {
    assert.equal(
      diskFromAnotherGame(pick, gameA, {
        installDirectory: 'C:\\Games\\Saltmarsh Tales',
        executablePath: 'C:\\Games\\Saltmarsh Tales\\Saltmarsh.exe',
      }),
      false,
    );
  });

  it('lets another folder through, and anything without a scan', () => {
    assert.equal(
      diskFromAnotherGame(pick, gameB, {
        installDirectory: 'C:\\Games\\Saltmarsh Tales 2',
        executablePath: 'C:\\Games\\Saltmarsh Tales 2\\Game.exe',
      }),
      false,
    );
    assert.equal(
      diskFromAnotherGame(null, gameB, {
        installDirectory: 'C:\\Games\\Saltmarsh Tales',
        executablePath: '',
      }),
      false,
    );
  });
});

describe('the short note (ALT-7)', () => {
  it('has a home on the Plan, with a status, and on an endless game', () => {
    assert.equal(noteHasAHome(form(), true), true);
    assert.equal(noteHasAHome(form({ playedBefore: true }), false), true);
    assert.equal(noteHasAHome(form({ endless: true }), false), true);
  });

  it('has none on an Unplayed game, so the field is not offered', () => {
    assert.equal(noteHasAHome(form(), false), false);
    // Vacía no se pierde nada: no bloquea.
    assert.equal(noteWouldBeLost(form(), false), false);
  });

  it('typed on an Unplayed game, it blocks instead of being dropped', () => {
    assert.equal(noteWouldBeLost(form({ note: 'Birthday gift' }), false), true);
    assert.equal(noteWouldBeLost(form({ note: '   ' }), false), false);
    assert.equal(
      noteWouldBeLost(form({ note: 'Birthday gift', playedBefore: true }), false),
      false,
    );
    assert.equal(noteWouldBeLost(form({ note: 'From a friend' }), true), false);
  });
});

describe('playthroughDatesOutOfOrder (ALT-15)', () => {
  const day = (isoDate: string): PrecisionDateValue => ({ precision: 'day', isoDate });

  it('blocks a finish before the start', () => {
    assert.equal(
      playthroughDatesOutOfOrder(
        form({ playedBefore: true, started: day('2023-06-01'), finished: day('2020-01-01') }),
      ),
      true,
    );
  });

  it('blocks it on an extra playthrough too', () => {
    const extra = {
      ...EMPTY_MANUAL_PLAYTHROUGH,
      started: day('2023-06-01'),
      finished: day('2020-01-01'),
    };
    assert.equal(
      playthroughDatesOutOfOrder(form({ playedBefore: true, extraPlaythroughs: [extra] })),
      true,
    );
  });

  it('allows the same day and a finish after the start', () => {
    assert.equal(
      playthroughDatesOutOfOrder(
        form({ playedBefore: true, started: day('2023-06-01'), finished: day('2023-06-01') }),
      ),
      false,
    );
  });

  it('ignores what is hidden: not played before, endless, or still playing', () => {
    const backwards = { started: day('2023-06-01'), finished: day('2020-01-01') };
    assert.equal(playthroughDatesOutOfOrder(form(backwards)), false);
    assert.equal(
      playthroughDatesOutOfOrder(form({ ...backwards, playedBefore: true, endless: true })),
      false,
    );
    assert.equal(
      playthroughDatesOutOfOrder(form({ ...backwards, playedBefore: true, pastStatus: 'playing' })),
      false,
    );
  });
});

describe('createSaveGuard (ALT-8)', () => {
  it('runs one save at a time: a second click while saving does nothing', async () => {
    const guard = createSaveGuard();
    let calls = 0;
    let finish: (closed: boolean) => void = () => {};
    const save = (): Promise<boolean> => {
      calls += 1;
      return new Promise((resolve) => {
        finish = resolve;
      });
    };
    const first = guard.run(save);
    await guard.run(save);
    assert.equal(calls, 1);
    finish(true);
    await first;
    // Cerró el diálogo: un clic tardío tampoco repite nada…
    await guard.run(async () => {
      calls += 1;
      return true;
    });
    assert.equal(calls, 1);
    // …hasta que se vuelve a abrir.
    guard.reopen();
    await guard.run(async () => {
      calls += 1;
      return true;
    });
    assert.equal(calls, 2);
  });

  it('lets you retry after a save that failed or threw', async () => {
    const guard = createSaveGuard();
    let calls = 0;
    await guard.run(async () => {
      calls += 1;
      return false;
    });
    await assert.rejects(
      guard.run(async () => {
        calls += 1;
        throw new Error('boom');
      }),
    );
    await guard.run(async () => {
      calls += 1;
      return true;
    });
    assert.equal(calls, 3);
  });
});

describe('addManualPlaythrough (ALT-14)', () => {
  const record = (): {
    events: { type: string; occurredAt: unknown; datePrecision: string }[];
    mutations: Parameters<typeof addManualPlaythrough>[2];
  } => {
    const events: { type: string; occurredAt: unknown; datePrecision: string }[] = [];
    const mutations = {
      addIteration: { mutateAsync: async () => ({ id: 'it-1' }) },
      addStateEvent: {
        mutateAsync: async (input: {
          type: string;
          occurredAt: unknown;
          datePrecision: string;
        }) => {
          events.push(input);
        },
      },
    } as unknown as Parameters<typeof addManualPlaythrough>[2];
    return { events, mutations };
  };

  it('saves a playthrough without dates as undated, not as today', async () => {
    const { events, mutations } = record();
    await addManualPlaythrough(
      'game-1' as GameId,
      { ...EMPTY_MANUAL_PLAYTHROUGH, status: 'dropped' },
      mutations,
    );
    assert.equal(events.length, 1);
    assert.equal(events[0].type, 'dropped');
    assert.equal(events[0].datePrecision, 'unknown');
  });

  it('keeps the precision of a date that was given', async () => {
    const { events, mutations } = record();
    await addManualPlaythrough(
      'game-1' as GameId,
      {
        ...EMPTY_MANUAL_PLAYTHROUGH,
        status: 'beaten',
        started: { precision: 'year', isoDate: '2019-01-01' },
        finished: { precision: 'month', isoDate: '2020-03-01' },
      },
      mutations,
    );
    assert.deepEqual(
      events.map((event) => [event.type, event.datePrecision]),
      [
        ['started', 'year'],
        ['completed', 'month'],
      ],
    );
  });
});

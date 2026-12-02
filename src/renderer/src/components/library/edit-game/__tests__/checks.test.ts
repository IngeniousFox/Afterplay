import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GameDetail } from '../../../../../../shared/types';
import {
  editHoursProblem,
  finishedInstant,
  finishedProblem,
  runningSessionNotice,
  titleProblem,
} from '../checks';
import { GAME_TITLE_MAX, titleLengthLine } from '../../../../../../shared/gameTitle';
import type { PrecisionDateValue } from '../../add-game/precisionDate';

// Lo que Edit game no deja guardar (BIB-H2, BIB-H3) y el instante con el que
// se guarda un «Finished / left» del mismo día que el inicio.

const day = (isoDate: string): PrecisionDateValue => ({ precision: 'day', isoDate });
const month = (isoDate: string): PrecisionDateValue => ({ precision: 'month', isoDate });

type EventLike = {
  id: string;
  iterationId: string;
  type: string;
  occurredAt: Date;
  datePrecision: string;
};

const gameWith = (
  events: EventLike[],
  iteration: { startedAt?: Date | null; endEventId?: string | null } = {},
): GameDetail =>
  ({
    stateHistory: events,
    iterations: [
      {
        id: 'pt1',
        startedAt: iteration.startedAt ?? null,
        endEvent: iteration.endEventId ? { id: iteration.endEventId } : null,
        sessions: [],
      },
    ],
  }) as unknown as GameDetail;

// Playing desde el 1 de diciembre a las 19:03, con la hora del reloj.
const STARTED_AT = new Date(2026, 11, 1, 19, 3);
const playing = gameWith(
  [
    {
      id: 'e1',
      iterationId: 'pt1',
      type: 'started',
      occurredAt: STARTED_AT,
      datePrecision: 'datetime',
    },
  ],
  { startedAt: STARTED_AT },
);

describe('titleProblem', () => {
  it('pide un título y acepta cualquiera que no sea solo espacios', () => {
    assert.equal(titleProblem(''), 'Give the game a title.');
    assert.equal(titleProblem('   '), 'Give the game a title.');
    assert.equal(titleProblem('夜明けの塔'), null);
  });

  it('DAT-H2: hasta 300 caracteres; uno más largo dice cuánto sobra', () => {
    assert.equal(titleProblem('a'.repeat(GAME_TITLE_MAX)), null);
    assert.equal(
      titleProblem('a'.repeat(5000)),
      'A title can have up to 300 characters. Remove 4700 to save.',
    );
  });

  it('DAT-H2: cerca del tope se ve cuánto queda', () => {
    assert.equal(titleLengthLine(20), null);
    assert.equal(titleLengthLine(290), '10 characters left.');
    assert.equal(titleLengthLine(299), '1 character left.');
    assert.equal(titleLengthLine(300), 'No characters left.');
  });
});

describe('finishedProblem (BIB-H3)', () => {
  type Values = Parameters<typeof finishedProblem>[1];
  const values = (finished: PrecisionDateValue | null, status = 'beaten' as const): Values => ({
    status,
    started: day('2026-12-01'),
    finished,
    selectedIterationId: 'pt1' as GameDetail['iterations'][number]['id'],
  });

  it('noviembre con un inicio el 1 de diciembre: no se guarda', () => {
    assert.equal(
      finishedProblem(playing, values(month('2026-11-01'))),
      '“Finished / left” can’t be before “Started”.',
    );
  });

  it('el mismo día o el mismo mes que el inicio sí vale', () => {
    assert.equal(finishedProblem(playing, values(day('2026-12-01'))), null);
    assert.equal(finishedProblem(playing, values(month('2026-12-01'))), null);
  });

  it('con el inicio medido por sesiones (fuera del formulario) también mira la fecha', () => {
    const fromSessions = { ...values(day('2026-11-20')), started: null };
    assert.equal(
      finishedProblem(playing, fromSessions),
      '“Finished / left” can’t be before “Started”.',
    );
  });

  it('no puede caer antes del último cambio de estado', () => {
    const resumed = gameWith([
      {
        id: 'e1',
        iterationId: 'pt1',
        type: 'started',
        occurredAt: new Date(2026, 0, 5),
        datePrecision: 'day',
      },
      {
        id: 'e2',
        iterationId: 'pt1',
        type: 'on_hold',
        occurredAt: new Date(2026, 1, 10),
        datePrecision: 'day',
      },
      {
        id: 'e3',
        iterationId: 'pt1',
        type: 'started',
        occurredAt: new Date(2026, 2, 3),
        datePrecision: 'day',
      },
    ]);
    const problem = finishedProblem(resumed, {
      status: 'beaten',
      started: day('2026-01-05'),
      finished: day('2026-02-20'),
      selectedIterationId: 'pt1' as GameDetail['iterations'][number]['id'],
    });
    assert.equal(
      problem,
      '“Finished / left” can’t be before the playthrough’s last status change.',
    );
  });

  it('V14-5: un started escrito por una sesión a las 00:27 del 2 deja terminar el 1, su día de juego', () => {
    const at = new Date(2026, 11, 2, 0, 27);
    const night = {
      stateHistory: [
        {
          id: 'e1',
          iterationId: 'pt1',
          type: 'started',
          occurredAt: at,
          datePrecision: 'datetime',
        },
      ],
      iterations: [
        {
          id: 'pt1',
          startedAt: at,
          endEvent: null,
          sessions: [{ startedAt: at, isManual: false }],
        },
      ],
    } as unknown as GameDetail;
    const shown = { ...values(day('2026-12-01')), started: day('2026-12-01') };
    assert.equal(finishedProblem(night, shown), null);
  });

  it('con un estado que no deja fecha de salida no hay nada que comprobar', () => {
    assert.equal(finishedProblem(playing, values(month('2026-11-01'), 'playing' as never)), null);
  });
});

describe('finishedInstant (BIB-H3)', () => {
  it('el día del inicio cae justo en su instante, no a las 00:00 de antes', () => {
    const at = finishedInstant(playing, 'pt1' as never, day('2026-12-01'));
    assert.equal(at.getTime(), STARTED_AT.getTime());
  });

  it('un día posterior se guarda tal cual', () => {
    const at = finishedInstant(playing, 'pt1' as never, day('2026-12-05'));
    assert.equal(at.getTime(), new Date(2026, 11, 5).getTime());
  });

  it('el fin que se corrige no se compara consigo mismo', () => {
    const beaten = gameWith(
      [
        {
          id: 'e1',
          iterationId: 'pt1',
          type: 'started',
          occurredAt: new Date(2026, 0, 5, 20),
          datePrecision: 'datetime',
        },
        {
          id: 'e2',
          iterationId: 'pt1',
          type: 'completed',
          occurredAt: new Date(2026, 5, 1),
          datePrecision: 'day',
        },
      ],
      { endEventId: 'e2' },
    );
    // Moverlo al día del inicio: justo detrás del started, nunca antes.
    const at = finishedInstant(beaten, 'pt1' as never, day('2026-01-05'));
    assert.equal(at.getTime(), new Date(2026, 0, 5, 20).getTime());
  });
});

describe('runningSessionNotice: un estado que cierra sesión sobre un juego en marcha', () => {
  type OpenLike = { endedAt: Date | null; deviceId: string };
  type Target = Parameters<typeof runningSessionNotice>[0];
  const open = (deviceId: string): OpenLike => ({ endedAt: null, deviceId });
  const closed = { endedAt: new Date(2026, 11, 1, 20), deviceId: 'pc-a' };
  const playingWith = (sessions: OpenLike[]): Target =>
    ({ currentState: 'started', sessions }) as unknown as Target;

  it('en este PC: avisa de que guardar cierra la sesión', () => {
    assert.deepEqual(runningSessionNotice(playingWith([open('pc-a')]), 'beaten', 'pc-a'), {
      where: 'here',
    });
    for (const status of ['dropped', 'on_hold', 'resting'] as const)
      assert.notEqual(runningSessionNotice(playingWith([open('pc-a')]), status, 'pc-a'), null);
  });

  it('en otro PC: avisa de que esa sesión no se cierra desde aquí', () => {
    assert.deepEqual(runningSessionNotice(playingWith([open('pc-b')]), 'dropped', 'pc-a'), {
      where: 'elsewhere',
      deviceId: 'pc-b',
    });
  });

  it('sin sesión en marcha, con Playing o sin cambio de estado, nada', () => {
    assert.equal(runningSessionNotice(playingWith([closed]), 'beaten', 'pc-a'), null);
    assert.equal(runningSessionNotice(playingWith([open('pc-a')]), 'playing', 'pc-a'), null);
    assert.equal(runningSessionNotice(null, 'beaten', 'pc-a'), null);
    const beaten = { currentState: 'completed', sessions: [open('pc-a')] } as unknown as Parameters<
      typeof runningSessionNotice
    >[0];
    assert.equal(runningSessionNotice(beaten, 'beaten', 'pc-a'), null);
  });
});

describe('editHoursProblem: unas horas guardadas por una versión anterior (V14-2)', () => {
  it('el -10 guardado se explica: de dónde sale y que cuenta 0 hasta cambiarlo', () => {
    assert.equal(
      editHoursProblem('-10', -10),
      'An earlier version of Afterplay saved -10 hours here. They count as 0 until you change them.',
    );
  });

  it('un negativo tecleado ahora, o uno distinto del guardado, es el aviso de siempre', () => {
    assert.equal(editHoursProblem('-5', -10), 'Hours can’t be negative.');
    assert.equal(editHoursProblem('-10', 3), 'Hours can’t be negative.');
    assert.equal(editHoursProblem('-10', null), 'Hours can’t be negative.');
  });

  it('unas horas válidas no dicen nada, guardadas o no', () => {
    assert.equal(editHoursProblem('12', 12), null);
    assert.equal(editHoursProblem('', -10), null);
    assert.equal(editHoursProblem('4', -10), null);
  });
});

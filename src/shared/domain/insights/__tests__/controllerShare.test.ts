import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CONTROLLER_MIN_SESSIONS,
  controllerShareOf,
  controllerVerdictOf,
  mostlyOnController,
  type ControllerSessionInput,
} from '../controllerShare';

const s = (
  year: number,
  durationSec: number | null,
  controllerSec: number | null,
  extra: Partial<ControllerSessionInput> = {},
): ControllerSessionInput => ({
  gameId: 'g1',
  startedAt: new Date(year, 5, 1, 20),
  durationSec,
  controllerSec,
  ...extra,
});

describe('controllerShareOf', () => {
  it('reparte solo sobre las sesiones con el dato', () => {
    const result = controllerShareOf(
      [
        s(2026, 3600, 2700),
        s(2026, 1800, 0, { gameId: 'g2' }),
        s(2026, 7200, null), // anterior al dato
        s(2026, null, null), // abierta
        s(2026, 3600, 3600, { isManual: true }), // importada: nunca cuenta
      ],
      null,
    );
    assert.equal(result.sessions, 2);
    assert.equal(result.measuredSec, 5400);
    assert.equal(result.controllerSec, 2700);
    assert.equal(result.share, 0.5);
    assert.equal(result.sample.enough, false);
    assert.equal(result.sample.min, CONTROLLER_MIN_SESSIONS);
    assert.deepEqual(result.byGame.get('g2'), { sessions: 1, measuredSec: 1800, controllerSec: 0 });
  });

  it('filtra por el año local del inicio', () => {
    const sessions = [s(2025, 3600, 3600), s(2026, 3600, 0), s(2026, 3600, 1800)];
    assert.equal(controllerShareOf(sessions, 2026).share, 0.25);
    assert.equal(controllerShareOf(sessions, 2025).sessions, 1);
    assert.equal(controllerShareOf(sessions, 2024).share, null);
  });

  it('acota un dato mayor que la duración', () => {
    assert.equal(controllerShareOf([s(2026, 600, 900)], null).controllerSec, 600);
  });
});

describe('mostlyOnController y controllerVerdictOf', () => {
  it('más de la mitad con mando', () => {
    assert.equal(mostlyOnController(s(2026, 3600, 1801)), true);
    assert.equal(mostlyOnController(s(2026, 3600, 1800)), false);
    assert.equal(mostlyOnController(s(2026, 3600, null)), false);
  });

  it('la ficha necesita tres sesiones con el dato', () => {
    assert.equal(controllerVerdictOf([s(2026, 3600, 3600), s(2026, 3600, 3600)]), null);
    assert.deepEqual(
      controllerVerdictOf([s(2026, 3600, 3600), s(2026, 3600, 3000), s(2026, 3600, 2256)]),
      { mostly: 'controller', share: 8856 / 10800, sessions: 3 },
    );
    assert.deepEqual(
      controllerVerdictOf([s(2026, 1000, 0), s(2026, 1000, 0), s(2026, 1000, 300)]),
      {
        mostly: 'keyboard',
        share: 0.9,
        sessions: 3,
      },
    );
  });
});

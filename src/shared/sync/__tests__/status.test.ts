import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  describePairError,
  describeSyncProblem,
  describeSyncView,
  pairAttemptsWarning,
  type SyncStatus,
} from '../status';

// Las frases que ve el usuario cuando el sync no va: tienen que decir QUÉ hacer.

describe('describeSyncProblem', () => {
  it('sin fallo guardado no hay problema', () => {
    assert.equal(describeSyncProblem(null, null), null);
  });

  it('reloj adelantado: dice que se arregla corrigiendo la hora', () => {
    const problem = describeSyncProblem('clock_ahead', 'el reloj de este PC está adelantado');
    assert.match(problem?.message ?? '', /clock is ahead/);
    assert.equal(problem?.retrying, true);
  });

  it('clock ahead names Windows only on Windows (Linux port)', () => {
    assert.equal(
      describeSyncProblem('clock_ahead', 'x', 'win32')?.message,
      "This PC's clock is ahead of the real time. Fix the date and time in Windows and Afterplay will sync again.",
    );
    assert.equal(
      describeSyncProblem('clock_ahead', 'x', 'linux')?.message,
      "This PC's clock is ahead of the real time. Fix this PC's date and time and Afterplay will sync again.",
    );
    assert.equal(describeSyncProblem('clock_ahead', 'x', 'linux')?.retrying, true);
  });

  it('esquema o protocolo viejos: pide actualizar y no reintenta', () => {
    for (const code of ['schema_too_old', 'protocol_mismatch']) {
      const problem = describeSyncProblem(code, 'x');
      assert.equal(problem?.message, 'Update Afterplay to keep syncing.');
      assert.equal(problem?.retrying, false);
    }
  });

  it('no autorizado: pide volver a emparejar', () => {
    const problem = describeSyncProblem('unauthorized', 'token revocado');
    assert.match(problem?.message ?? '', /no longer authorized/);
    assert.match(problem?.message ?? '', /pair it again/);
    assert.equal(problem?.retrying, false);
  });

  it('red, cupo y hub atrasado se reintentan solos', () => {
    for (const code of ['network', 'quota_exceeded', 'hub_behind']) {
      assert.equal(describeSyncProblem(code, 'x')?.retrying, true, code);
    }
  });

  it('un fallo desconocido dice su código pero no el texto crudo (puede venir en español)', () => {
    const problem = describeSyncProblem('internal', 'el hub cambió de identidad durante el ciclo');
    assert.equal(problem?.message, 'Sync failed (internal). Afterplay will try again.');
    assert.equal(problem?.retrying, true);
  });
});

describe('describePairError', () => {
  it('traduce los códigos del protocolo', () => {
    assert.match(describePairError('enroll_code_invalid'), /not valid or has expired/);
    assert.match(describePairError('network'), /reach the hub/);
    assert.match(describePairError('schema_too_old'), /too old/);
  });

  // SYN-H7
  it('el bloqueo por intentos, en inglés y con cuándo reintentar', () => {
    assert.equal(
      describePairError('rate_limited', { retryAfterSec: 900 }),
      'Too many wrong pairing codes, so the hub has paused pairing for safety. Try again in 15 minutes.',
    );
    assert.match(describePairError('rate_limited', { retryAfterSec: 30 }), /in 1 minute\.$/);
    assert.match(describePairError('rate_limited'), /in a few minutes\.$/);
  });

  // SYN-H6
  it('una dirección que contesta sin ser un hub no es un fallo de conexión', () => {
    assert.equal(
      describePairError('network', { httpStatus: 405 }),
      "That address doesn't look like an Afterplay hub.",
    );
    assert.equal(
      describePairError('network', { httpStatus: 200 }),
      "That address doesn't look like an Afterplay hub.",
    );
    assert.match(describePairError('network', { httpStatus: 503 }), /HTTP 503/);
    assert.match(describePairError('network', { httpStatus: null }), /Couldn't reach the hub/);
  });

  it('lo desconocido nunca enseña el texto crudo del hub', () => {
    assert.equal(describePairError(null), 'Pairing failed unexpectedly. Try again.');
    assert.match(describePairError('conflict'), /^Pairing failed \(conflict\)/);
  });
});

describe('pairAttemptsWarning (SYN-H7)', () => {
  it('avisa cuando quedan dos intentos o uno, no antes', () => {
    const lock = 15 * 60_000;
    assert.equal(pairAttemptsWarning(1, 5, lock), null);
    assert.equal(pairAttemptsWarning(2, 5, lock), null);
    assert.equal(
      pairAttemptsWarning(3, 5, lock),
      '2 tries left before the hub pauses pairing for 15 minutes.',
    );
    assert.equal(
      pairAttemptsWarning(4, 5, lock),
      '1 try left before the hub pauses pairing for 15 minutes.',
    );
    assert.equal(pairAttemptsWarning(6, 5, lock), null);
  });

  it('el 5.º fallo, el que dispara el bloqueo, dice que el emparejado ya está parado y cuánto', () => {
    assert.equal(
      pairAttemptsWarning(5, 5, 15 * 60_000),
      'That was the last try: the hub has paused pairing for 15 minutes.',
    );
  });
});

describe('describeSyncView (SYN-H2)', () => {
  const NOW = 1_000_000;
  const base: SyncStatus = {
    available: true,
    paired: true,
    hubUrl: 'https://hub.example',
    running: false,
    busy: false,
    pendingChanges: 0,
    nextAttemptAt: NOW + 60_000,
    lastPushAt: NOW,
    lastPullAt: NOW,
    problem: null,
    disabledReason: null,
  };

  it('«Synced» y «todo enviado» solo sin nada pendiente', () => {
    assert.deepEqual(describeSyncView(base, NOW), {
      tone: 'ok',
      label: 'Synced',
      heading: 'Up to date',
      sentence: 'Everything on this PC has been sent.',
    });
    const pending = describeSyncView({ ...base, pendingChanges: 20 }, NOW);
    assert.equal(pending.label, 'Syncing');
    assert.equal(pending.sentence, '20 changes on this PC not sent yet.');
  });

  it('un ciclo visible es «Syncing»', () => {
    const view = describeSyncView({ ...base, busy: true, running: true, pendingChanges: 1 }, NOW);
    assert.equal(view.tone, 'busy');
    assert.equal(view.label, 'Syncing');
    assert.equal(view.sentence, 'Sending and receiving changes now.');
  });

  it('sin conexión dice lo pendiente y cuándo es el siguiente intento (SYN-H5)', () => {
    const offline = describeSyncView(
      {
        ...base,
        pendingChanges: 2,
        nextAttemptAt: NOW + 4 * 60_000,
        problem: describeSyncProblem('network', 'x'),
      },
      NOW,
    );
    assert.equal(offline.label, 'Offline');
    assert.equal(
      offline.sentence,
      "Can't reach the hub. Afterplay will keep trying. 2 changes on this PC not sent yet. Next try in about 4 min.",
    );
  });

  it('lo que necesita de ti va en rojo y no promete un siguiente intento', () => {
    const view = describeSyncView(
      { ...base, nextAttemptAt: null, problem: describeSyncProblem('unauthorized', 'x') },
      NOW,
    );
    assert.equal(view.tone, 'error');
    assert.doesNotMatch(view.sentence, /Next try/);
  });
});

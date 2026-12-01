// QUE BLINDA: la segunda tanda de arreglos del alta (capítulo 12 de la prueba a
// fondo).
//  - ALT-20: el id de SteamGridDB solo vale entero y positivo; lo demás se dice
//    en inglés y no viaja.
//  - ALT-21 y ALT-31: horas y gasto, cifras sin signo ni exponente; solo lo que
//    está a la vista bloquea el alta.
//  - ALT-22: las notas ocultas al desmarcar «Add notes» no se guardan.
//  - El playthrough extra que pasa a «Playing» se queda en «Playing» (antes el
//    borrado de la fecha de fin pisaba el cambio de estado).
//
// QUE ES REAL Y QUE ES DOBLE: funciones puras; la mutación del Plan es un doble
// que apunta lo que recibe.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CreatePlannedGameInput, SelectedGame } from '../../../../../../shared/types';
import {
  hoursProblem,
  moneyProblem,
  parseDecimal,
  parseSteamAppId,
  parseSteamGridDbId,
  steamGridDbIdText,
  steamGridDbIdValue,
} from '../fieldChecks';
import {
  addFormNumbersInvalid,
  buildGameDetails,
  savePlannedGame,
  untouchedFormValues,
  withStatusChoice,
} from '../handleSave';
import type { AddGameFormValues } from '../types';
import { EMPTY_MANUAL_PLAYTHROUGH, parseOptionalNumber } from '../types';

const form = (patch: Partial<AddGameFormValues> = {}): AddGameFormValues => ({
  ...untouchedFormValues(),
  ...patch,
});

describe('parseSteamGridDbId (ALT-20)', () => {
  it('takes a whole number above 0, and an empty field as no id', () => {
    assert.deepEqual(parseSteamGridDbId('5219'), { ok: true, value: 5219 });
    assert.deepEqual(parseSteamGridDbId('  42 '), { ok: true, value: 42 });
    assert.deepEqual(parseSteamGridDbId(''), { ok: true, value: null });
    assert.deepEqual(parseSteamGridDbId('   '), { ok: true, value: null });
  });

  it('refuses negatives, zero, decimals, exponents and text, in English', () => {
    for (const raw of ['-3', '0', '2.5', '1e3', 'abc', '5219x', '99999999999999999999']) {
      const parsed = parseSteamGridDbId(raw);
      assert.equal(parsed.ok, false, raw);
      if (!parsed.ok) {
        assert.equal(parsed.problem, 'Enter the ID as a whole number above 0, like 5219.');
      }
    }
  });

  it('round-trips a saved id, and an invalid one never travels', () => {
    assert.equal(steamGridDbIdText(null), '');
    assert.equal(steamGridDbIdText(5219), '5219');
    assert.equal(steamGridDbIdValue('2.5'), null);
    assert.equal(steamGridDbIdValue('7'), 7);
  });

  // BIB-H32: «012» no es un App ID; vacío sí vale (quitarlo).
  it('parses a typed Steam App ID', () => {
    assert.deepEqual(parseSteamAppId(''), { ok: true, value: null });
    assert.deepEqual(parseSteamAppId(' 480 '), { ok: true, value: 480 });
    for (const bad of ['012', '0', '-5', '4.5', 'abc', '4294967296']) {
      assert.equal(parseSteamAppId(bad).ok, false, bad);
    }
  });

  // PLN-H13: un -3 guardado por una compilación anterior bloqueaba el guardado
  // del diálogo de carátula; al cargar se trata como vacío.
  it('loads an invalid stored id as empty', () => {
    assert.equal(steamGridDbIdText(-3), '');
    assert.equal(steamGridDbIdText(0), '');
    assert.equal(steamGridDbIdText(2.5), '');
    assert.equal(steamGridDbIdText(null), '');
    assert.equal(steamGridDbIdText(5219), '5219');
  });
});

describe('hoursProblem and moneyProblem (ALT-21, ALT-31)', () => {
  it('accepts plain decimal amounts and an empty field', () => {
    for (const raw of ['', '0', '42', '12.5', '.5', '12.', ' 7 ']) {
      assert.equal(hoursProblem(raw), null, raw);
    }
    for (const raw of ['', '0', '19.99', '5', '0.5']) {
      assert.equal(moneyProblem(raw), null, raw);
    }
  });

  it('says a negative is negative', () => {
    assert.equal(hoursProblem('-10'), 'Hours can’t be negative.');
    assert.equal(moneyProblem('-5'), 'The amount can’t be negative.');
  });

  it('refuses exponents and anything that is not a plain number', () => {
    // «1,5» ya no está aquí: la coma es separador decimal (decisión K, abajo).
    for (const raw of ['1e3', '1E3', '+5', '1,5,0', '0x10', 'Infinity', '--1', '1.2.3']) {
      assert.equal(hoursProblem(raw), 'Enter hours as a plain number, like 42 or 12.5.', raw);
      assert.equal(moneyProblem(raw), 'Enter the amount as a plain number, like 19.99.', raw);
    }
  });

  it('keeps money to two decimals', () => {
    assert.equal(moneyProblem('19.999'), 'Use at most two decimals, like 19.99.');
  });

  // ALT-33: con type="number" un «1e» llegaba como valor vacío y no avisaba.
  // El campo es de texto: lo a medio teclear llega tal cual y se dice.
  it('says a half-typed number is not a number (ALT-33)', () => {
    for (const raw of ['1e', '-', '.', ',', '1,5e', '-.', 'e']) {
      assert.notEqual(hoursProblem(raw), null, raw);
      assert.notEqual(moneyProblem(raw), null, raw);
    }
  });
});

describe('addFormNumbersInvalid (ALT-20, ALT-21, ALT-31)', () => {
  it('blocks a bad spend only while the spend is shown (Purchased)', () => {
    assert.equal(addFormNumbersInvalid(form({ moneySpent: '1e3' }), false), true);
    assert.equal(addFormNumbersInvalid(form({ moneySpent: '-5' }), false), true);
    assert.equal(addFormNumbersInvalid(form({ moneySpent: '-5', origin: 'Gift' }), false), false);
    // ALT-33: a medio teclear también bloquea (y el campo lo dice).
    assert.equal(addFormNumbersInvalid(form({ moneySpent: '1e' }), false), true);
    assert.equal(
      addFormNumbersInvalid(form({ hoursPlayed: '-', playedBefore: true }), false),
      true,
    );
  });

  it('blocks bad hours only with «I played this before» ticked', () => {
    assert.equal(addFormNumbersInvalid(form({ hoursPlayed: '-10' }), false), false);
    assert.equal(
      addFormNumbersInvalid(form({ hoursPlayed: '-10', playedBefore: true }), false),
      true,
    );
  });

  it('blocks bad hours on an extra playthrough, unless the game is endless', () => {
    const extra = { ...EMPTY_MANUAL_PLAYTHROUGH, hoursPlayed: '1e3' };
    const values = form({ playedBefore: true, extraPlaythroughs: [extra] });
    assert.equal(addFormNumbersInvalid(values, false), true);
    assert.equal(addFormNumbersInvalid({ ...values, endless: true }, false), false);
  });

  it('on the Plan, only the SteamGridDB id counts', () => {
    const values = form({ moneySpent: '-5', playedBefore: true, hoursPlayed: '-10' });
    assert.equal(addFormNumbersInvalid(values, true), false);
    assert.equal(addFormNumbersInvalid({ ...values, steamGridDbId: '-3' }, true), true);
    assert.equal(addFormNumbersInvalid(form({ steamGridDbId: '2.5' }), false), true);
  });

  it('a clean form saves', () => {
    assert.equal(addFormNumbersInvalid(form(), false), false);
    assert.equal(
      addFormNumbersInvalid(
        form({ moneySpent: '19.99', playedBefore: true, hoursPlayed: '42', steamGridDbId: '7' }),
        false,
      ),
      false,
    );
  });
});

describe('notes hidden by unticking «Add notes» (ALT-22)', () => {
  const written = form({ gameNotes: 'A note I took back' });

  it('are not part of the library add', () => {
    assert.equal(buildGameDetails(written, { notesOpen: false }).gameNotes, null);
    assert.equal(buildGameDetails(written, { notesOpen: true }).gameNotes, 'A note I took back');
  });

  it('are not part of the Plan add', async () => {
    const asked: CreatePlannedGameInput[] = [];
    const createPlanned = {
      mutateAsync: async (input: CreatePlannedGameInput) => {
        asked.push(input);
        return { id: 'planned-1' };
      },
    } as unknown as Parameters<typeof savePlannedGame>[2];
    const selected: SelectedGame = {
      source: { igdbId: 1 },
      title: 'Test',
      coverUrl: null,
      releaseYear: null,
      platforms: [],
      genres: [],
      summary: null,
    };
    await savePlannedGame(selected, written, createPlanned, { notesOpen: false });
    await savePlannedGame(selected, written, createPlanned, { notesOpen: true });
    assert.deepEqual(
      asked.map((input) => input.gameNotes),
      [null, 'A note I took back'],
    );
  });

  it('the SteamGridDB id travels as a number', () => {
    assert.equal(
      buildGameDetails(form({ steamGridDbId: '5219' }), { notesOpen: false }).steamGridDbId,
      5219,
    );
    assert.equal(buildGameDetails(form(), { notesOpen: false }).steamGridDbId, null);
  });
});

describe('withStatusChoice (an extra playthrough set to Playing)', () => {
  const beaten = {
    ...EMPTY_MANUAL_PLAYTHROUGH,
    pastStatus: 'beaten' as const,
    started: { precision: 'day' as const, isoDate: '2024-01-01' },
    finished: { precision: 'day' as const, isoDate: '2024-04-17' },
  };

  it('keeps Playing and drops the end date in the same change', () => {
    const next = withStatusChoice(beaten, 'playing');
    assert.equal(next.pastStatus, 'playing');
    assert.equal(next.finished, null);
    assert.deepEqual(next.started, beaten.started);
  });

  it('keeps the end date for a status that has one', () => {
    const next = withStatusChoice(beaten, 'dropped');
    assert.equal(next.pastStatus, 'dropped');
    assert.deepEqual(next.finished, beaten.finished);
  });
});

describe('números con coma decimal (decisión K)', () => {
  it('«12,5» son 12.5, igual que «12.5»', () => {
    assert.equal(parseDecimal('12,5'), 12.5);
    assert.equal(parseDecimal(' 12.5 '), 12.5);
    assert.equal(parseDecimal('19,99'), 19.99);
    assert.equal(parseDecimal(',5'), 0.5);
    assert.equal(parseDecimal(''), null);
    assert.equal(parseDecimal('abc'), null);
  });

  it('las comprobaciones aceptan la coma y siguen rechazando lo demás', () => {
    assert.equal(hoursProblem('12,5'), null);
    assert.equal(moneyProblem('19,99'), null);
    assert.equal(moneyProblem('19,999'), 'Use at most two decimals, like 19.99.');
    assert.equal(hoursProblem('-3,5'), 'Hours can’t be negative.');
    // Dos separadores no es una cifra: ni miles ni nada.
    assert.notEqual(moneyProblem('1.000,50'), null);
    assert.notEqual(hoursProblem('1,2,3'), null);
  });

  it('el alta y Edit leen igual (parseOptionalNumber)', () => {
    assert.equal(parseOptionalNumber('12,5'), 12.5);
    assert.equal(parseOptionalNumber('  '), null);
  });
});

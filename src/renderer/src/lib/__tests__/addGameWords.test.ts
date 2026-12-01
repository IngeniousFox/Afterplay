// QUE BLINDA: lo que el alta y la ficha DICEN (capítulo 12 de la prueba a fondo).
//  - ALT-20: un guardado que el main rechaza no enseña su texto interno (en
//    español, con el canal del IPC), sino una frase en inglés.
//  - ALT-24: un acceso directo que no se puede usar dice por qué.
//  - ALT-29: el selector de fechas y la página del juego dicen la misma fecha
//    de la misma manera («17 Apr 2024»).
//
// QUE ES REAL Y QUE ES DOBLE: funciones puras.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dayMonthShort } from '../../components/library/detail/elevation/words';
import {
  executableCheckProblem,
  executableCheckWarning,
  looksLikeShortcut,
  shortcutReplacedNote,
} from '../executableCheck';
import { formatPickedDate } from '../format';
import { saveErrorMessage } from '../saveError';

describe('saveErrorMessage (ALT-20)', () => {
  it('never shows the main process text or the IPC channel', () => {
    const raw = new Error(
      "Error invoking remote method 'games:createPlanned': StoreError: games.sgdbId: se esperaba un entero y llegó 2.5",
    );
    const said = saveErrorMessage(raw);
    assert.equal(said, 'one of the values wasn’t accepted. Check the fields above and try again.');
    assert.doesNotMatch(said, /games:|sgdbId|esperaba|Error invoking/);
  });

  it('says a rejected value for the IPC validation and the game rules', () => {
    for (const name of [
      'IpcValidationError: IPC "games:createWithDetails": invalid arguments (x)',
      'GameWriteError: Invalid Steam App ID.',
    ]) {
      assert.equal(
        saveErrorMessage(new Error(`Error invoking remote method 'games:x': ${name}`)),
        'one of the values wasn’t accepted. Check the fields above and try again.',
      );
    }
  });

  it('says when the game is already there', () => {
    assert.equal(
      saveErrorMessage(
        new Error(
          "Error invoking remote method 'games:createWithDetails': GameWriteError: El juego de IGDB 7 ya está en Afterplay (Test)",
        ),
      ),
      'this game is already in Afterplay.',
    );
  });

  it('anything else is a plain failure', () => {
    assert.equal(
      saveErrorMessage(new Error("Error invoking remote method 'games:x': Error: SQLITE_BUSY")),
      'something went wrong while saving. Try again.',
    );
    assert.equal(saveErrorMessage(null), 'something went wrong while saving. Try again.');
  });
});

describe('executableCheck words (ALT-24)', () => {
  it('only a .lnk is asked about', () => {
    assert.equal(looksLikeShortcut('C:\\Games\\Tide.lnk'), true);
    assert.equal(looksLikeShortcut('C:\\Games\\Tide.LNK '), true);
    assert.equal(looksLikeShortcut('C:\\Games\\Tide.exe'), false);
    assert.equal(looksLikeShortcut(''), false);
  });

  it('says why a shortcut cannot be used, and nothing otherwise', () => {
    assert.equal(executableCheckProblem(undefined), null);
    assert.equal(executableCheckProblem({ kind: 'ok' }), null);
    assert.equal(executableCheckProblem({ kind: 'shortcut', target: 'C:\\G\\g.exe' }), null);
    assert.match(
      executableCheckProblem({ kind: 'shortcut-unreadable' }) ?? '',
      /Windows shortcut.*Choose the game’s \.exe instead\./,
    );
    assert.equal(
      executableCheckProblem({ kind: 'shortcut-not-executable', target: 'C:\\Games\\Tide' }),
      'This shortcut opens C:\\Games\\Tide, which isn’t an .exe. Choose the game’s .exe instead.',
    );
    assert.equal(
      executableCheckProblem({ kind: 'shortcut-target-missing', target: 'D:\\Gone\\Gone.exe' }),
      'This shortcut opens D:\\Gone\\Gone.exe, which isn’t on this PC any more. Choose the game’s .exe instead.',
    );
    // Una ruta que no existe ahora mismo no es un problema que bloquee.
    assert.equal(executableCheckProblem({ kind: 'missing' }), null);
  });

  it('warns, without blocking, about a path that is not there right now', () => {
    assert.match(executableCheckWarning({ kind: 'missing' }) ?? '', /can still save it/);
    assert.equal(executableCheckWarning({ kind: 'ok' }), null);
    assert.equal(executableCheckWarning(undefined), null);
  });

  it('names the shortcut that was replaced', () => {
    assert.equal(
      shortcutReplacedNote('C:\\Users\\me\\Desktop\\Tidewater.lnk'),
      'Tidewater.lnk is a shortcut, so the game it opens is used instead — Afterplay can only recognize the .exe.',
    );
  });
});

describe('one way to write a full date (ALT-29)', () => {
  const april17 = new Date(2024, 3, 17);

  it('the picker says it like the game page', () => {
    assert.equal(formatPickedDate(april17, 'day'), '17 Apr 2024');
    // The game page, for a date of another year (its status line).
    assert.equal(dayMonthShort(april17.getTime(), new Date(2026, 11, 1).getTime()), '17 Apr 2024');
  });

  it('a month is the short month and the year, like everywhere else (decision F)', () => {
    assert.equal(formatPickedDate(april17, 'month'), 'Apr 2024');
    assert.equal(formatPickedDate(april17, 'year'), '2024');
  });

  it('September is Sep, like the other months', () => {
    assert.equal(formatPickedDate(new Date(2025, 8, 3), 'day'), '3 Sep 2025');
  });
});

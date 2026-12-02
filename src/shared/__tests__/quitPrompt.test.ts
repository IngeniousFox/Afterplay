// QUÉ BLINDA (TV-H16): salir con un juego cronometrándose en ESTE PC pregunta
// y dice lo que pasa (desde el relevo de sesiones, que la misma sesión sigue
// si el juego sigue abierto al volver); sin nada en marcha (o solo un cronómetro del móvil, o
// una sesión de otro PC) no hay pregunta y se sale en el acto.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { quitPromptFor, timedTitles, tvQuitConfirmText, updateRestartDetail } from '../quitPrompt';

const titles: Record<string, string> = { g1: 'Lantern', g2: 'Quill', g3: 'Marsh' };
const titleOf = (id: string): string | null => titles[id] ?? null;

describe('shared/quitPrompt', () => {
  it('lists only this device’s own sessions, without timers, once per game', () => {
    const result = timedTitles(
      [
        { gameId: 'g1', deviceId: 'pc', startedBy: 'watcher' },
        { gameId: 'g1', deviceId: 'pc', startedBy: 'manual' },
        { gameId: 'g2', deviceId: 'pc', startedBy: 'timer' },
        { gameId: 'g3', deviceId: 'other-pc', startedBy: 'watcher' },
        { gameId: null, deviceId: 'pc', startedBy: 'watcher' },
      ],
      'pc',
      titleOf,
    );
    assert.deepEqual(result, ['Lantern', 'An emulator game']);
  });

  it('asks nothing when nothing is timed', () => {
    assert.equal(quitPromptFor([]), null);
    assert.deepEqual(tvQuitConfirmText([]), { title: 'Quit Afterplay?', detail: null });
    assert.equal(
      updateRestartDetail([]),
      'It was downloaded in the background. Restart now to apply it?',
    );
  });

  it('names the game and what quitting loses, with Keep as the default', () => {
    const prompt = quitPromptFor(['Lantern']);
    assert.ok(prompt);
    assert.equal(prompt.message, 'Lantern is still being timed.');
    // The truth since the hand-off: the same session carries on if the game
    // is still running when Afterplay comes back (12 h cap, sleep excluded).
    assert.equal(
      prompt.detail,
      'If the game is still running when you start Afterplay again within 12 hours, its session carries on and the time in between counts, except while the PC sleeps. Otherwise the session ends at the moment you quit.',
    );
    assert.doesNotMatch(prompt.detail, /isn't counted until/);
    assert.deepEqual(prompt.buttons, ['Keep Afterplay open', 'Quit']);
    assert.equal(prompt.buttons[prompt.keepIndex], 'Keep Afterplay open');
    assert.equal(prompt.buttons[prompt.quitIndex], 'Quit');
  });

  it('joins several games and pluralises', () => {
    const prompt = quitPromptFor(['Lantern', 'Quill', 'Marsh']);
    assert.equal(prompt?.message, 'Lantern, Quill and Marsh are still being timed.');
    assert.match(
      prompt?.detail ?? '',
      /^If the games are still running .* their sessions carry on/,
    );
    assert.match(prompt?.detail ?? '', /Otherwise the sessions end at the moment you quit\.$/);
    assert.equal(
      quitPromptFor(['Lantern', 'Quill'])?.message,
      'Lantern and Quill are still being timed.',
    );
  });

  it('warns in the TV confirm and the update restart when a game is timed', () => {
    assert.deepEqual(tvQuitConfirmText(['Lantern']), {
      title: 'Lantern is still being timed.',
      detail:
        'If the game is still running when you start Afterplay again within 12 hours, its session carries on and the time in between counts, except while the PC sleeps. Otherwise the session ends at the moment you quit.',
    });
    assert.match(
      updateRestartDetail(['Lantern']),
      /Lantern is still being timed\. Its session carries on after the restart if the game is still running; otherwise it ends at the moment Afterplay closes\.$/,
    );
  });
});

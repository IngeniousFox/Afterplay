// QUE BLINDA: lo que dicen pantallas sueltas de la prueba a fondo.
//  - INT-H4: tras una pasada, las cifras de logros describen ESA pasada.
//  - EMU-H3: guardar un juego con el .exe de un emulador dice por qué no.
//
// QUE ES REAL Y QUE ES DOBLE: funciones puras, datos inventados.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { AchievementsStatus } from '../../../../shared/types';
import { achievementFigures } from '../achievementFigures';
import { saveErrorMessage } from '../saveError';

const status = (patch: Partial<AchievementsStatus>): AchievementsStatus => ({
  eligibleGames: 40,
  syncedGames: 33,
  totalAchievements: 900,
  unlockedAchievements: 190,
  running: false,
  hasApiKey: true,
  hasUserId: true,
  hasRaCredentials: false,
  failedGames: 39,
  bySource: {
    steam: { syncedGames: 33, totalAchievements: 900, unlockedAchievements: 190, perfectGames: 0 },
    ra: { syncedGames: 0, totalAchievements: 0, unlockedAchievements: 0, perfectGames: 0 },
  },
  ...patch,
});

describe('achievementFigures (INT-H4)', () => {
  it('after a run, synced and failed are that run’s and add up', () => {
    const figures = achievementFigures(status({ lastRun: { synced: 1, failed: 39 } }));
    assert.equal(figures[0].value, 1);
    assert.equal(figures[0].label, 'games synced in the last sync, of 40');
    assert.equal(figures[2].value, 39);
    assert.equal(figures[2].label, 'games failed in the last sync');
    assert.equal(figures[0].value + figures[2].value, 40);
  });

  it('before any run in this session, the library totals', () => {
    const figures = achievementFigures(status({ lastRun: null, failedGames: 0 }));
    assert.equal(figures[0].value, 33);
    assert.equal(figures[0].label, 'games synced of 40');
  });
});

describe('saveErrorMessage (EMU-H3)', () => {
  it('an .exe registered as an emulator says so, and what to do', () => {
    const said = saveErrorMessage(
      new Error(
        `Error invoking remote method 'games:update': GameWriteError: This .exe is registered as the emulator "EmuFalso". One program can't be both a game and an emulator: the same play time would count twice. Pick the game's own .exe, or remove the emulator in Settings → Emulators first.`,
      ),
    );
    assert.match(said, /^this \.exe is registered as the emulator "EmuFalso"/);
    assert.match(said, /Settings → Emulators/);
    assert.doesNotMatch(said, /GameWriteError|games:update/);
  });
});

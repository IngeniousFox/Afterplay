import type { ElectronApplication } from '@playwright/test';
import { expect, gameIdOf, goTo, launchAfterplay, test } from './fixtures';
import { FOR_YOU_GAME, richLibrary, thinLibrary } from './personalInsightsFixture';

// AVISO DE SESIÓN CERRADA › la línea notable: con un historial medido, una
// sesión de cinco horas es «la más larga de siempre»; con pocas sesiones no
// hay línea. El aviso se provoca como lo hace el main (`sessions:closed`), con
// un id de sesión inventado: no se escribe nada en la base.

const closeSession = async (
  app: ElectronApplication,
  payload: { gameId: string; gameTitle: string; durationSec: number },
): Promise<void> => {
  await app.evaluate(
    ({ BrowserWindow }, event) => {
      for (const w of BrowserWindow.getAllWindows())
        if (w.isVisible()) w.webContents.send('sessions:closed', event);
    },
    {
      sessionId: 'e2e-closed-session',
      iterationId: 'e2e-closed-iteration',
      endless: false,
      coverUrl: null,
      heroUrl: null,
      totalHours: 20,
      isLongest: false,
      ...payload,
    },
  );
};

test.describe('Aviso de sesión › línea notable', () => {
  test('con historial medido, la sesión más larga de siempre se dice', async () => {
    const launched = await launchAfterplay({ games: richLibrary() });
    try {
      const { app, window, sandbox } = launched;
      await window.emulateMedia({ reducedMotion: 'reduce' });
      await goTo(window, '/sessions');
      await closeSession(app, {
        gameId: gameIdOf(sandbox, FOR_YOU_GAME),
        gameTitle: FOR_YOU_GAME,
        durationSec: 5 * 3600,
      });
      const toast = window.locator('.afterplay-toast');
      await expect(toast).toBeVisible();
      await toast.hover();
      await expect(toast.locator('[data-session-notable="longest-ever"]')).toHaveText(
        'Your longest session ever.',
      );
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });

  test('sin muestra, no hay línea', async () => {
    const launched = await launchAfterplay({ games: thinLibrary() });
    try {
      const { app, window, sandbox } = launched;
      await window.emulateMedia({ reducedMotion: 'reduce' });
      await goTo(window, '/sessions');
      await closeSession(app, {
        gameId: gameIdOf(sandbox, 'Lonely Start'),
        gameTitle: 'Lonely Start',
        durationSec: 5 * 3600,
      });
      const toast = window.locator('.afterplay-toast');
      await expect(toast).toBeVisible();
      await toast.hover();
      await window.waitForTimeout(1500);
      await expect(toast.locator('[data-session-notable]')).toHaveCount(0);
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });
});

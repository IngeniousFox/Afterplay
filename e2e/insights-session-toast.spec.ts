import type { ElectronApplication } from '@playwright/test';
import { expect, gameIdOf, goTo, launchAfterplay, test } from './fixtures';
import { FOR_YOU_GAME, richLibrary, thinLibrary } from './personalInsightsFixture';

// AVISO DE SESIÓN CERRADA › la línea notable: con un historial medido, una
// sesión de cinco horas es «la más larga de siempre»; con pocas sesiones no
// hay línea. El aviso se provoca como lo hace el main (`sessions:closed`), con
// un id de sesión inventado: no se escribe nada en la base.

const closeSession = async (
  app: ElectronApplication,
  payload: { gameId: string; gameTitle: string; durationSec: number; iterationId?: string },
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

  test('escribiendo la nota el aviso no se va, y menos de un minuto no es «1m»', async () => {
    const launched = await launchAfterplay({ games: thinLibrary() });
    try {
      const { app, window, sandbox } = launched;
      await window.emulateMedia({ reducedMotion: 'reduce' });
      await goTo(window, '/sessions');
      await closeSession(app, {
        gameId: gameIdOf(sandbox, 'Lonely Start'),
        gameTitle: 'Lonely Start',
        durationSec: 9,
      });
      const toast = window.locator('.afterplay-toast');
      await expect(toast).toBeVisible();
      // Nueve segundos se dicen como lo que son (ARM-H5), y el total sin «0h» (ARM-H4).
      await expect(toast).toContainText('under');
      await expect(toast).not.toContainText(/\b0h\b/);

      // «Add note», el ratón fuera del aviso, y una letra de vez en cuando:
      // pasados los 15 s del aviso sigue ahí con lo escrito (ARM-H7).
      await toast.getByRole('button', { name: 'Add note' }).click();
      await window.mouse.move(5, 5);
      const field = toast.getByRole('textbox', { name: 'Session note' });
      await expect(field).toBeFocused();
      for (const letter of 'left at boss') {
        await window.keyboard.type(letter);
        await window.waitForTimeout(1_500);
      }
      await expect(toast).toBeVisible();
      await expect(field).toHaveValue('left at boss');
      await expect(toast).toHaveAttribute('data-held', 'true');

      // Escape lo cierra: es la persona quien decide.
      await window.keyboard.press('Escape');
      await expect(toast).toHaveCount(0);
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });

  test('Beaten desde el aviso ofrece Undo, y Undo deja el estado de antes', async () => {
    const launched = await launchAfterplay({ games: thinLibrary() });
    try {
      const { app, window, sandbox } = launched;
      await window.emulateMedia({ reducedMotion: 'reduce' });
      await goTo(window, '/sessions');
      const gameId = gameIdOf(sandbox, 'Lonely Start');
      const read = (): Promise<{ state: string | null; iterationId: string | null }> =>
        window.evaluate(async (id) => {
          const detail = await globalThis.api.games.getById(id as never);
          return {
            state: detail?.currentState ?? null,
            iterationId: detail?.iterations[0]?.id ?? null,
          };
        }, gameId);
      const before = await read();
      expect(before.iterationId).not.toBeNull();
      await closeSession(app, {
        gameId,
        gameTitle: 'Lonely Start',
        durationSec: 3600,
        iterationId: before.iterationId ?? undefined,
      });
      const toast = window.locator('.afterplay-toast');
      await expect(toast).toBeVisible();
      await toast.hover();
      await toast.getByRole('button', { name: 'Beaten' }).click();
      await expect(toast).toContainText('Marked as Beaten');
      await expect.poll(async () => (await read()).state).toBe('completed');

      await toast.getByRole('button', { name: 'Undo' }).click();
      await expect.poll(async () => (await read()).state).toBe(before.state);
      // Vuelven los desenlaces, por si era otro.
      await expect(toast.getByRole('button', { name: 'Dropped' })).toBeVisible();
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

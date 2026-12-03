import { chmodSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, launchAfterplay, test } from './fixtures';

// RESISTENCIA (capítulo 29 de la prueba a fondo): lo que la app hace cuando el
// mundo a su alrededor falla. Todo con el sandbox desechable de siempre.

test.describe('resistencia', () => {
  test('RES-H1: if the window’s renderer dies, the window reloads by itself', async () => {
    const { app, window, sandbox } = await launchAfterplay();
    try {
      const before = await window.evaluate(() =>
        globalThis.api.games.getAll().then((g) => g.length),
      );
      await app.evaluate(({ BrowserWindow }) => {
        const main = BrowserWindow.getAllWindows().find((w) =>
          w.webContents.getURL().includes('index.html'),
        );
        main?.webContents.forcefullyCrashRenderer();
      });
      // La recarga sola: la página vuelve con la barra y los datos. Se mira
      // desde el main: la Page de Playwright se queda marcada como «crashed»
      // para siempre aunque la ventana recargue.
      await expect
        .poll(
          () =>
            app.evaluate(async ({ BrowserWindow }) => {
              const main = BrowserWindow.getAllWindows().find((w) =>
                w.webContents.getURL().includes('index.html'),
              );
              if (!main || main.webContents.isCrashed()) return null;
              // La pregunta puede caer justo mientras la ventana recarga: el
              // marco viejo desaparece y la consulta se rechaza. Eso es «aún
              // no», no un fallo: se vuelve a preguntar.
              try {
                return (await main.webContents.executeJavaScript(
                  `(async () => {
                    const home = [...document.querySelectorAll('a')].some(
                      (a) => a.textContent.trim() === 'Home',
                    );
                    if (!home) return null;
                    return (await globalThis.api.games.getAll()).length;
                  })()`,
                )) as number | null;
              } catch {
                return null;
              }
            }),
          { timeout: 45_000 },
        )
        .toBe(before);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('RES-H3: a stray import marker next to a good database does not wipe it', async () => {
    const { app, window, sandbox } = await launchAfterplay({
      files: { 'Afterplay2.db.importing': '' },
    });
    try {
      const games = await window.evaluate(() =>
        globalThis.api.games.getAll().then((g) => g.length),
      );
      expect(games).toBeGreaterThan(0);
      expect(existsSync(join(sandbox.userDataDir, 'Afterplay2.db.importing'))).toBe(false);
      expect(
        readdirSync(sandbox.userDataDir).some((name) =>
          name.startsWith('Afterplay2.db.importing.stale-'),
        ),
      ).toBe(true);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('RES-H6: an unreadable settings file is kept aside and the person is told', async () => {
    const { app, window, sandbox } = await launchAfterplay({
      files: { 'config.json': '{ this is not json' },
    });
    try {
      await expect(window.getByText('Your settings file couldn’t be read')).toBeVisible();
      await expect(
        window.getByText(/The damaged file was kept as config\.json\.unreadable-/),
      ).toBeVisible();
      expect(
        readdirSync(sandbox.userDataDir).some((name) => name.startsWith('config.json.unreadable-')),
      ).toBe(true);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('RES-H7: a read-only settings file says so once, without a JavaScript error', async () => {
    // Off Windows a read-only FILE does not stop a save: the settings are
    // written to a new file that replaces it, which only needs the folder. The
    // save succeeds, so there is nothing to say (and nothing lost).
    test.skip(process.platform !== 'win32', 'a read-only file blocks a save only on Windows');
    const { app, window, sandbox } = await launchAfterplay({ config: { timeFormat: '24h' } });
    const configPath = join(sandbox.userDataDir, 'config.json');
    try {
      chmodSync(configPath, 0o444);
      await window.evaluate(() => globalThis.api.settings.setTimeFormat('12h'));
      await window.evaluate(() => globalThis.api.settings.setLibraryCoverSize(180));
      await expect(window.getByText('Your settings couldn’t be saved')).toHaveCount(1);
      await expect(window.getByText(/may be read-only/)).toBeVisible();
      // El ajuste vale en esta sesión aunque no se haya podido guardar.
      expect(await window.evaluate(() => globalThis.api.settings.getTimeFormat())).toBe('12h');
    } finally {
      try {
        chmodSync(configPath, 0o666);
      } catch {
        // ya no está
      }
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('TRA-H6: a saved window larger than the screen opens inside the work area', async () => {
    const { app, sandbox } = await launchAfterplay({
      config: { windowBounds: { x: 0, y: 0, width: 6000, height: 4000 }, windowMaximized: false },
    });
    try {
      const fit = await app.evaluate(({ BrowserWindow, screen }) => {
        const main = BrowserWindow.getAllWindows().find((w) =>
          w.webContents.getURL().includes('index.html'),
        );
        if (!main) return null;
        const bounds = main.getBounds();
        const area = screen.getDisplayMatching(bounds).workArea;
        const [minWidth, minHeight] = main.getMinimumSize();
        return {
          inside:
            bounds.x >= area.x &&
            bounds.y >= area.y &&
            bounds.x + bounds.width <= area.x + area.width &&
            bounds.y + bounds.height <= area.y + area.height,
          minFits: minWidth <= area.width && minHeight <= area.height,
        };
      });
      expect(fit).toEqual({ inside: true, minFits: true });
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

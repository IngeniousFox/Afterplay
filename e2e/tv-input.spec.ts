import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { _electron, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { quitPromptFor } from '../src/shared/quitPrompt';
import type { SessionClosedEvent } from '../src/shared/types';
import { UNSUPPORTED_PAD_MESSAGE } from '../src/renderer/src/tv/padMapping';
import { expect, gameIdOf, goTo, launchAfterplay, test, type LaunchedApp } from './fixtures';
import { createSandbox, DISPLAY_ARGS, type SeedGame } from './sandbox';

// LO QUE ESTA SUITE BLINDA: la entrada del modo TV (Big Picture) y lo que el
// sofá ve encima de las pantallas — la tanda de hallazgos TV-H1, H6, H9, H11,
// H12, H13, H14, H16 y H17 de la prueba a fondo.
//
// Sobre una biblioteca inventada y mínima (tres juegos con una sesión cada
// uno, fechas fijas): nada depende de la hora a la que corre. El teclado es el
// espejo del mando (BigPictureLayout), así que todo se conduce con teclas; el
// mando solo aparece simulado (navigator.getGamepads) donde lo que se prueba
// es un mando. El foco del motor TV se lee por su marca de DOM,
// `data-tv-fx-focus` (focusContext.ts), que es lo que pinta el resaltado.

const PLAYED_AT = new Date(2026, 10, 1, 20, 30);
const played = (title: string): SeedGame => ({
  title,
  playthroughs: [
    {
      events: [{ type: 'started', at: PLAYED_AT }],
      sessions: [{ at: PLAYED_AT, hours: 1 }],
    },
  ],
});
const LIBRARY: SeedGame[] = [played('Lantern'), played('Quill'), played('Marsh')];

const withTv = async (run: (launched: LaunchedApp) => Promise<void>): Promise<void> => {
  const launched = await launchAfterplay({ games: LIBRARY });
  try {
    await run(launched);
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
};

const startButton = (window: Page): Locator => window.locator('[data-tv-start-button]');
const focused = (window: Page): Locator => window.locator('[data-tv-fx-focus]');

const enterTv = async (window: Page): Promise<void> => {
  await window.evaluate(() => globalThis.api.window.bigPicture.enter());
  await expect(startButton(window)).toBeVisible({ timeout: 20_000 });
  await expect
    .poll(() => window.evaluate(() => globalThis.location.hash), { timeout: 5_000 })
    .toBe('#/tv');
};

// Pulsa `key` hasta que lo enfocado diga `text` (o se agoten los intentos).
const pressUntilFocused = async (
  window: Page,
  key: string,
  text: string,
  attempts = 8,
): Promise<void> => {
  for (let index = 0; index < attempts; index++) {
    const current = await focused(window)
      .first()
      .textContent()
      .catch(() => null);
    if (current?.includes(text)) return;
    await window.keyboard.press(key);
    await window.waitForTimeout(150);
  }
  await expect(focused(window)).toContainText(text);
};

const quitMenuItem = (window: Page): Locator =>
  window.getByRole('button', { name: 'Quit Afterplay' });

const sendSessionClosed = async (
  app: ElectronApplication,
  event: SessionClosedEvent,
): Promise<void> => {
  await app.evaluate(({ BrowserWindow }, payload) => {
    const main = BrowserWindow.getAllWindows().find((candidate) =>
      candidate.webContents.getURL().includes('index.html'),
    );
    main?.webContents.send('sessions:closed', payload);
  }, event);
};

const closedEventFor = async (
  launched: LaunchedApp,
  title: string,
): Promise<SessionClosedEvent> => {
  const gameId = gameIdOf(launched.sandbox, title);
  const [session] = await launched.window.evaluate(
    (id) => globalThis.api.sessions.getForGame(id as never),
    gameId,
  );
  return {
    sessionId: session.id,
    gameId: gameId as never,
    iterationId: session.iterationId,
    endless: false,
    gameTitle: title,
    coverUrl: null,
    heroUrl: null,
    durationSec: 25 * 60,
    totalHours: 2,
    isLongest: false,
  };
};

test.describe('TV — salir de Afterplay (TV-H16)', () => {
  test('Quit Afterplay asks first, says what is being timed, and Keep leaves everything running', async () => {
    test.setTimeout(120_000);
    await withTv(async (launched) => {
      const { app, window, sandbox } = launched;
      await enterTv(window);

      // Sin nada en marcha, también pregunta (está pegado a «Exit Big
      // Picture»); Esc es «Keep Afterplay open».
      await window.keyboard.press('m');
      await expect(quitMenuItem(window)).toBeVisible();
      await pressUntilFocused(window, 'ArrowDown', 'Quit Afterplay');
      await window.keyboard.press('Enter');
      const confirm = window.locator('[data-tv-quit-confirm]');
      await expect(confirm).toBeVisible();
      await expect(confirm).toContainText('Quit Afterplay?');
      await expect(focused(window)).toHaveText('Keep Afterplay open');
      await window.keyboard.press('Escape');
      await expect(confirm).toHaveCount(0);

      // Con Lantern cronometrándose: lo nombra y dice qué se pierde.
      const session = await window.evaluate(
        (id) => globalThis.api.sessions.startForGame(id as never),
        gameIdOf(sandbox, 'Lantern'),
      );
      expect(session).not.toBeNull();
      const prompt = quitPromptFor(['Lantern']);
      await window.keyboard.press('m');
      await expect(quitMenuItem(window)).toBeVisible();
      await pressUntilFocused(window, 'ArrowDown', 'Quit Afterplay');
      await window.keyboard.press('Enter');
      await expect(confirm).toContainText(prompt!.message);
      await expect(confirm).toContainText(prompt!.detail);
      // The truth since the session hand-off: timing carries on if the game is
      // still running when Afterplay comes back.
      await expect(confirm).toContainText('its session carries on');
      // El A distraído no cierra nada: el foco nace en «Keep Afterplay open».
      await expect(focused(window)).toHaveText('Keep Afterplay open');
      await window.keyboard.press('Enter');
      await expect(confirm).toHaveCount(0);

      // La app sigue viva y la sesión sigue abierta.
      expect(await app.evaluate(() => 'alive')).toBe('alive');
      const open = await window.evaluate(() => globalThis.api.sessions.getOpen());
      expect(open.map((entry) => entry.id)).toContain(session!.id);
      // Y algo tiene el foco al volver.
      await expect(focused(window)).toHaveCount(1);
      await window.evaluate(
        (id) => globalThis.api.sessions.close(id as never, new Date()),
        session!.id,
      );
    });
  });
});

test.describe('TV — el panel «Session ended» (TV-H9, H11, H14)', () => {
  test('Start does nothing under the panel, marking keeps focus, and the next session starts unmarked', async () => {
    test.setTimeout(120_000);
    await withTv(async (launched) => {
      const { app, window } = launched;
      await enterTv(window);

      await sendSessionClosed(app, await closedEventFor(launched, 'Lantern'));
      const panel = window.locator('[data-tv-session-panel]');
      await expect(panel).toContainText('Session ended');
      await expect(panel).toContainText('Lantern');
      await expect(focused(window)).toHaveText('Continue');

      // TV-H9: ni M ni Tab abren el menú Start detrás del panel, y el foco
      // sigue en el panel.
      await window.keyboard.press('m');
      await window.keyboard.press('Tab');
      await window.waitForTimeout(400);
      await expect(quitMenuItem(window)).toHaveCount(0);
      await expect(focused(window)).toHaveText('Continue');

      // TV-H14: marcar Beaten con el teclado deja «Continue» enfocado.
      await pressUntilFocused(window, 'ArrowLeft', 'Beaten');
      await window.keyboard.press('Enter');
      await expect(panel).toContainText('Marked as Beaten');
      await expect(focused(window)).toHaveCount(1);
      await expect(focused(window)).toHaveText('Continue');

      // TV-H11: otra sesión que se cierra con el panel abierto llega sin marcar.
      await sendSessionClosed(app, await closedEventFor(launched, 'Quill'));
      await expect(panel).toContainText('Quill');
      await expect(panel).not.toContainText('Marked as');
      await expect(panel.getByRole('button', { name: 'Beaten', exact: true })).toBeVisible();
      await expect(panel.getByRole('button', { name: 'Dropped', exact: true })).toBeVisible();

      // Con el panel cerrado, Start vuelve a abrir el menú.
      await window.keyboard.press('Escape');
      await expect(panel).toHaveCount(0);
      await window.keyboard.press('m');
      await expect(quitMenuItem(window)).toBeVisible();
    });
  });
});

test.describe('TV — la leyenda no anuncia teclas que escriben (TV-H1)', () => {
  test('Home shows M for the menu; Library, where letters type, shows Tab and Tab opens it', async () => {
    test.setTimeout(120_000);
    await withTv(async (launched) => {
      const { window } = launched;
      await enterTv(window);
      const startGlyph = startButton(window).locator('span').first();

      // En Home, M es el menú y la leyenda lo dice.
      await window.keyboard.press('ArrowRight');
      await expect(startGlyph).toHaveText('M');
      await window.keyboard.press('m');
      await expect(quitMenuItem(window)).toBeVisible();
      await window.keyboard.press('Escape');
      await expect(quitMenuItem(window)).toHaveCount(0);

      // En Library las letras escriben la búsqueda: la leyenda enseña Tab y
      // ninguna letra suelta.
      await window.evaluate(() => {
        globalThis.location.hash = '#/tv/library';
      });
      await expect(startGlyph).toHaveText('Tab');
      const footerGlyphs = await startButton(window)
        .locator('xpath=..')
        .evaluate((footer) =>
          Array.from(footer.querySelectorAll('span > span')).map((span) => span.textContent ?? ''),
        );
      for (const glyph of footerGlyphs) expect(glyph).not.toMatch(/(^|·)[A-Z](·|$)/);

      // La M se escribe (no abre el menú)...
      await window.keyboard.press('m');
      await window.waitForTimeout(300);
      await expect(quitMenuItem(window)).toHaveCount(0);
      // ...y Tab, lo que la leyenda promete, sí lo abre.
      await window.keyboard.press('Tab');
      await expect(quitMenuItem(window)).toBeVisible();
    });
  });
});

// V19-6: en la ventana normal se pulsa Ctrl K y se teclea una frase; en TV cada
// espacio era un «A» del mando — tres arranques con «Play» enfocado y cuatro
// «Beaten» con el selector de estado abierto. Nada se lanza de verdad: el
// lanzamiento se dobla en el main y se cuenta.
test.describe('TV — a typed sentence is not a string of button presses (V19-6)', () => {
  const SENTENCE = 'Which game did I play most this week? ';
  const countLaunches = async (app: ElectronApplication): Promise<void> => {
    await app.evaluate(({ ipcMain }) => {
      const scope = globalThis as unknown as { launchCount: number };
      scope.launchCount = 0;
      ipcMain.removeHandler('games:launchExecutable');
      ipcMain.handle('games:launchExecutable', () => {
        scope.launchCount += 1;
        return { ok: true };
      });
    });
  };
  const launches = (app: ElectronApplication): Promise<number> =>
    app.evaluate(() => (globalThis as unknown as { launchCount: number }).launchCount);
  const stateEventCount = (window: Page): Promise<number> =>
    window.evaluate(() => globalThis.api.stateEvents.getAll().then((events) => events.length));
  const openGame = async (window: Page, id: string): Promise<void> => {
    await window.evaluate((target) => {
      globalThis.location.hash = `#/tv/game/${target}`;
    }, id);
    await expect(focused(window)).toHaveCount(1, { timeout: 10_000 });
  };

  test('with Play or a status focused, typing launches nothing and marks nothing; Ctrl K types into the TV search', async () => {
    test.setTimeout(120_000);
    await withTv(async (launched) => {
      const { app, window, sandbox } = launched;
      const lantern = gameIdOf(sandbox, 'Lantern');
      const quill = gameIdOf(sandbox, 'Quill');
      await window.evaluate(
        (id) =>
          globalThis.api.games.update(id as never, {
            executablePath: 'C:\\Games\\Not Really\\Lantern.exe',
          }),
        lantern,
      );
      await countLaunches(app);
      await enterTv(window);

      // Un estado enfocado: el selector abierto con las teclas del mapa (Enter
      // sobre «Set status», que es lo enfocado en un juego sin ejecutable), con
      // «Beaten» delante. Con el mapa de antes el primer espacio de la frase lo
      // confirmaba y el recuento de abajo subía.
      await openGame(window, quill);
      await expect(focused(window)).toHaveText('Set status');
      await window.keyboard.press('Enter');
      await expect(focused(window)).toContainText('Beaten');
      const before = await stateEventCount(window);
      await window.keyboard.type(SENTENCE, { delay: 60 });
      await window.keyboard.press('Enter');
      await window.waitForTimeout(800);
      expect(await stateEventCount(window)).toBe(before);
      await expect(focused(window)).toContainText('Beaten');
      // Tras una pausa, Enter vuelve a ser confirmar (y lo enfocado era eso).
      await window.waitForTimeout(1_600);
      await window.keyboard.press('Enter');
      await expect.poll(() => stateEventCount(window)).toBe(before + 1);

      // Ctrl K, el gesto de la ventana normal: la búsqueda de TV, con el texto
      // dentro (el chip de búsqueda lo enseña en minúsculas, como se tecleó).
      await window.evaluate(() => {
        globalThis.location.hash = '#/tv';
      });
      await expect(focused(window)).toHaveCount(1, { timeout: 10_000 });
      await window.keyboard.press('Control+k');
      await window.keyboard.type('quill', { delay: 30 });
      await expect.poll(() => window.evaluate(() => globalThis.location.hash)).toBe('#/tv/library');
      await expect(window.getByText('quill', { exact: true })).toBeVisible();
      await expect(quitMenuItem(window)).toHaveCount(0);

      // «Play» enfocado: la frase no lanza nada.
      await window.waitForTimeout(1_600);
      await openGame(window, lantern);
      await expect(focused(window)).toContainText('Play');
      await window.keyboard.type(SENTENCE, { delay: 60 });
      await window.keyboard.press('Enter');
      await window.waitForTimeout(800);
      expect(await launches(app)).toBe(0);
      // Tras una pausa, Espacio confirma: un Play, una vez.
      await window.waitForTimeout(1_600);
      await window.keyboard.press('Space');
      await expect.poll(() => launches(app)).toBe(1);
      await window.waitForTimeout(500);
      expect(await launches(app)).toBe(1);
    });
  });
});

test.describe('TV — una nota de sesión larga se lee entera (TV-H6)', () => {
  test('arrow down scrolls a note taller than its panel until its end is visible', async () => {
    test.setTimeout(120_000);
    await withTv(async (launched) => {
      const { window, sandbox } = launched;
      const gameId = gameIdOf(sandbox, 'Marsh');
      const [session] = await window.evaluate(
        (id) => globalThis.api.sessions.getForGame(id as never),
        gameId,
      );
      const words = Array.from({ length: 1500 }, (_, index) => `word${index}`).join(' ');
      await window.evaluate(([id, note]) => globalThis.api.sessions.setNote(id as never, note), [
        session.id,
        `${words} THE-END`,
      ] as const);

      await enterTv(window);
      await window.evaluate((id) => {
        globalThis.location.hash = `#/tv/game/${id}`;
      }, gameId);
      // E cicla las pestañas de la ficha hasta Notes.
      const sessionNotes = window.getByText('Session notes', { exact: true });
      for (let index = 0; index < 8 && !(await sessionNotes.isVisible()); index++) {
        await window.keyboard.press('e');
        await window.waitForTimeout(250);
      }
      await expect(sessionNotes).toBeVisible();
      await pressUntilFocused(window, 'ArrowDown', 'word0 ');

      // La nota no cabe en su panel, y al enfocarla se ve su PRINCIPIO.
      const measure = (): Promise<{ taller: boolean; topHidden: number; bottomHidden: number }> =>
        focused(window).evaluate((row) => {
          const panel = row.parentElement as HTMLElement;
          const rowRect = row.getBoundingClientRect();
          const panelRect = panel.getBoundingClientRect();
          return {
            taller: rowRect.height > panel.clientHeight,
            topHidden: panelRect.top - rowRect.top,
            bottomHidden: rowRect.bottom - panelRect.bottom,
          };
        });
      await window.waitForTimeout(600);
      const first = await measure();
      expect(first.taller).toBe(true);
      expect(first.topHidden).toBeLessThanOrEqual(1);

      // Bajando se lee hasta el final, sin perder el foco de la nota.
      let last = first;
      for (let index = 0; index < 20 && last.bottomHidden > 1; index++) {
        await window.keyboard.press('ArrowDown');
        await window.waitForTimeout(450);
        last = await measure();
      }
      expect(last.bottomHidden).toBeLessThanOrEqual(1);
      await expect(focused(window)).toContainText('THE-END');
    });
  });
});

test.describe('TV — un mando no reconocido y los avisos de TV (TV-H13, H12)', () => {
  test('an unsupported controller is told on screen, readable and clear of the footer', async () => {
    test.setTimeout(120_000);
    await withTv(async (launched) => {
      const { window } = launched;
      await window.evaluate(() => {
        const odd = {
          id: 'Odd Pad (Vendor: 1234 Product: 5678)',
          index: 0,
          connected: true,
          mapping: '',
          buttons: [],
          axes: [],
          timestamp: 0,
        };
        Object.defineProperty(navigator, 'getGamepads', {
          configurable: true,
          value: () => [odd, null, null, null],
        });
      });
      await enterTv(window);

      const toast = window.locator('[data-sonner-toast]', { hasText: "isn't recognised" });
      await expect(toast).toBeVisible({ timeout: 10_000 });
      await expect(toast).toContainText(UNSUPPORTED_PAD_MESSAGE);

      // TV-H12: no tapa el botón «Start menu» del pie...
      const [toastBox, buttonBox] = await Promise.all([
        toast.boundingBox(),
        startButton(window).boundingBox(),
      ]);
      expect(toastBox && buttonBox).toBeTruthy();
      const overlaps =
        toastBox!.x < buttonBox!.x + buttonBox!.width &&
        buttonBox!.x < toastBox!.x + toastBox!.width &&
        toastBox!.y < buttonBox!.y + buttonBox!.height &&
        buttonBox!.y < toastBox!.y + toastBox!.height;
      expect(overlaps).toBe(false);

      // ...y su letra, como se ve (escalado incluido), llega a la letra base
      // de la tele.
      const sizes = await window.evaluate(() => {
        const title = document.querySelector('[data-sonner-toast] [data-title]') as HTMLElement;
        const tvRoot = document
          .querySelector('[data-tv-start-button]')
          ?.closest('[style*="font-size"]') as HTMLElement;
        const scale = title.getBoundingClientRect().width / title.offsetWidth;
        return {
          rendered: parseFloat(getComputedStyle(title).fontSize) * scale,
          tvBase: parseFloat(getComputedStyle(tvRoot).fontSize),
        };
      });
      expect(sizes.rendered).toBeGreaterThanOrEqual(sizes.tvBase - 0.5);
      expect(sizes.rendered).toBeGreaterThanOrEqual(18);
    });
  });
});

test.describe('TV — los sonidos se pueden apagar (TV-H17)', () => {
  test('the Start menu toggles TV sounds and the choice is saved', async () => {
    test.setTimeout(120_000);
    await withTv(async (launched) => {
      const { window, sandbox } = launched;
      await enterTv(window);
      expect(await window.evaluate(() => globalThis.api.settings.getTvSounds())).toBe(true);

      await window.keyboard.press('m');
      await expect(quitMenuItem(window)).toBeVisible();
      await pressUntilFocused(window, 'ArrowDown', 'Sounds: On');
      await window.keyboard.press('Enter');
      // Es un interruptor: el menú sigue abierto y la etiqueta dice el estado.
      await expect(window.getByRole('button', { name: 'Sounds: Off' })).toBeVisible();
      await expect(quitMenuItem(window)).toBeVisible();
      await expect
        .poll(() => window.evaluate(() => globalThis.api.settings.getTvSounds()))
        .toBe(false);
      const config = JSON.parse(readFileSync(join(sandbox.userDataDir, 'config.json'), 'utf8'));
      expect(config.tvSoundsOn).toBe(false);

      await window.keyboard.press('Enter');
      await expect(window.getByRole('button', { name: 'Sounds: On' })).toBeVisible();
      await expect
        .poll(() => window.evaluate(() => globalThis.api.settings.getTvSounds()))
        .toBe(true);
    });
  });
});

test.describe('TV — leaving it without keys (SCK-H2)', () => {
  test('F11 out goes back to the screen you were on, not to Integrations', async () => {
    test.setTimeout(120_000);
    const launched = await launchAfterplay({
      games: LIBRARY,
      credentials: { twitchClientId: '', twitchClientSecret: '' },
    });
    try {
      const { window } = launched;
      // Without keys the first start opens Integrations, once.
      await expect
        .poll(() => window.evaluate(() => globalThis.location.hash), { timeout: 20_000 })
        .toBe('#/settings/integrations');
      await goTo(window, '/plan');
      await enterTv(window);
      await window.evaluate(() => globalThis.api.window.bigPicture.exit());
      await expect(startButton(window)).toHaveCount(0, { timeout: 20_000 });
      await expect
        .poll(() => window.evaluate(() => globalThis.location.hash), { timeout: 5_000 })
        .toBe('#/plan');
      // And it stays there: the once-only visit does not come back late.
      await window.waitForTimeout(1_000);
      expect(await window.evaluate(() => globalThis.location.hash)).toBe('#/plan');
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });
});

// P2-H16: started with --bigpicture, the window never shows the desktop. The
// page loads straight at /tv (with the boot mark), so the desktop bar is never
// painted while the renderer asks the main process for the mode.
test.describe('TV — a cold start with --bigpicture (P2-H16)', () => {
  test('the page is born in TV mode: no desktop bar on the way', async () => {
    test.setTimeout(120_000);
    const sandbox = await createSandbox({ games: LIBRARY });
    const app = await _electron.launch({
      args: [join(process.cwd(), 'out', 'main', 'index.js'), '--bigpicture', ...DISPLAY_ARGS],
      cwd: process.cwd(),
      env: {
        ...process.env,
        AFTERPLAY_E2E_USER_DATA: sandbox.userDataDir,
        DATABASE_URL: '',
        DATABASE_AUTH_TOKEN: '',
      },
    });
    try {
      let window = app.windows().find((page) => page.url().includes('index.html'));
      while (!window) {
        const page = await app.waitForEvent('window', { timeout: 60_000 });
        if (page.url().includes('index.html')) window = page;
      }
      // Loaded at /tv with the boot mark, not at the desktop's index.
      expect(window.url()).toContain('bigpicture=1');
      expect(window.url()).toContain('#/tv');
      // Until the TV start button is there, sample the page: the desktop bar
      // (its Home link) never shows up.
      // V19-M2-2: nor the empty-library text while the library is being read.
      let desktopSeen = false;
      let emptySeen = false;
      const deadline = Date.now() + 30_000;
      while (Date.now() < deadline) {
        const state = await window
          .evaluate(() => ({
            desktop: document.querySelector('a[href="#/home"]') !== null,
            empty: (document.body?.innerText ?? '').includes('Your shelves are waiting'),
            tv: document.querySelector('[data-tv-start-button]') !== null,
          }))
          .catch(() => ({ desktop: false, empty: false, tv: false }));
        if (state.desktop) desktopSeen = true;
        if (state.empty) emptySeen = true;
        if (state.tv) break;
        await window.waitForTimeout(20);
      }
      expect(desktopSeen).toBe(false);
      expect(emptySeen).toBe(false);
      await expect(startButton(window)).toBeVisible({ timeout: 20_000 });
      expect(await window.evaluate(() => globalThis.location.hash)).toMatch(/^#\/tv/);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

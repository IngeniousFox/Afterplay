import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { launchAfterplay, type LaunchedApp } from '../fixtures';
import {
  FINISHED,
  giveOverviewArt,
  overviewExtras,
  overviewLibrary,
  PLANNED,
  PLAYING,
  REPLAYED,
  UNTIMED,
} from '../overviewFixture';

// CAPTURAS DEL REPASO DEL PANEL DE TRABAJO: arriba y bajando a 2000, 1440 y
// 1000 px, un terminado, uno con dos playthroughs, uno del Plan con y sin
// duración, y el formulario de estado cerrado, con otro estado elegido y
// después de guardar. No es un test. Guarda los PNG FUERA del repo:
//
//   npm run build
//   $env:POLISH_SHOTS_DIR='<carpeta>'; npx playwright test -c playwright.shots.config.ts polish-shots

const OUT = process.env.POLISH_SHOTS_DIR ?? join(tmpdir(), 'afterplay-polish-shots');
const SIZES = [
  { name: '2000', width: 2000, height: 1100 },
  { name: '1440', width: 1440, height: 900 },
  { name: '1000', width: 1000, height: 760 },
] as const;

const resize = async (launched: LaunchedApp, width: number, height: number): Promise<void> => {
  await launched.app.evaluate(
    ({ BrowserWindow }, size) => {
      for (const w of BrowserWindow.getAllWindows())
        if (w.isVisible()) w.setContentSize(size.width, size.height);
    },
    { width, height },
  );
  await launched.window.waitForFunction((w) => globalThis.innerWidth === w, width);
  await launched.window.waitForTimeout(300);
};

const go = async (page: Page, hash: string): Promise<void> => {
  await page.evaluate((target) => {
    globalThis.location.hash = `#${target}`;
  }, hash);
  await page.waitForFunction((target) => globalThis.location.hash === `#${target}`, hash);
};

const shot = async (page: Page, name: string, settle = 900): Promise<void> => {
  await page.mouse.move(2, 2);
  await page.waitForTimeout(settle);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
};

const scrollPage = (page: Page, y: number): Promise<void> =>
  page.evaluate((top) => {
    document.querySelector('[role="tabpanel"]')?.parentElement?.scrollTo({ top });
  }, y);

test('polish shots', async () => {
  test.setTimeout(1_200_000);
  mkdirSync(OUT, { recursive: true });
  const launched = await launchAfterplay({ games: overviewLibrary(), afterSeed: overviewExtras });
  try {
    const { app, window, sandbox } = launched;
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await giveOverviewArt(app, window, sandbox);
    const idOf = (title: string): string => sandbox.gameIds.get(title) as string;
    const open = async (title: string, planned = false): Promise<void> => {
      await go(window, '/home');
      await go(window, `/${planned ? 'plan' : 'games'}/${idOf(title)}`);
      await window.getByRole('heading', { level: 1, name: title }).waitFor();
      await window.locator('[data-working-panel]').waitFor();
      await window.waitForTimeout(1500);
    };
    // El bloque Playthrough arriba del todo, sin fiarse de dónde dejó la
    // página el foco.
    const toBlock = async (): Promise<void> => {
      await window.evaluate(() => {
        // scroll-mt deja sitio a la cabecera fija que tapa lo alto.
        document
          .querySelector('#status-form')
          ?.scrollIntoView({ block: 'start', behavior: 'instant' });
      });
      await window.waitForTimeout(300);
    };
    // El formulario de estado: cerrado, con otro estado elegido, guardado.
    const statusShots = async (title: string, name: string, save: boolean): Promise<void> => {
      await open(title);
      const block = window.locator('#status-form');
      await toBlock();
      await shot(window, `b3-status-closed-${name}`);
      await block.getByRole('button', { name: /^Mark as / }).click();
      await window.getByText('Put on Hold', { exact: true }).click();
      await block.getByPlaceholder('Add a note (e.g. Chapter 3)…').fill('Waiting for a patch');
      await toBlock();
      await shot(window, `b3-status-picked-${name}`, 500);
      if (!save) {
        await block.getByRole('button', { name: 'Cancel' }).click();
        return;
      }
      await block.getByRole('button', { name: 'Save status' }).click();
      await window.waitForTimeout(1200);
      await toBlock();
      await shot(window, `b3-status-saved-${name}`);
    };

    await go(window, '/home');
    await window.waitForTimeout(2500);

    for (const size of SIZES) {
      await resize(launched, size.width, size.height);
      await open(PLAYING);
      await shot(window, `b3-playing-top-${size.name}`);
      await scrollPage(window, size.height - 200);
      await shot(window, `b3-playing-scroll-${size.name}`);
      await open(PLANNED, true);
      await window
        .locator('[data-plot-neighbour]')
        .first()
        .waitFor({ timeout: 15_000 })
        .catch(() => {});
      await shot(window, `b3-plan-top-${size.name}`);
      // Un juego sin logros: cinco cifras, que tampoco dejan una sola debajo.
      await open(REPLAYED);
      await shot(window, `b3-five-figures-${size.name}`);
      if (size.name === '1000') await statusShots(PLAYING, size.name, false);
      if (size.name !== '2000') continue;
      await open(FINISHED);
      await shot(window, `b3-finished-${size.name}`);
      await open(REPLAYED);
      await shot(window, `b3-two-playthroughs-${size.name}`);
      await open(UNTIMED, true);
      await shot(window, `b3-plan-untimed-${size.name}`);

      await statusShots(REPLAYED, size.name, true);
    }
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
});

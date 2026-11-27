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
} from '../overviewFixture';

// CAPTURAS DE LA COSTURA (Parte C): el Overview con las luces del juego bajo
// el pliegue, un terminado, uno del Plan, la pestaña Sessions de un juego bajo
// la cabecera nueva (arriba y con la banda compacta) y el salto de una frase a
// su piso. No es un test. Guarda los PNG FUERA del repo:
//
//   npm run build
//   $env:STITCH_SHOTS_DIR='<carpeta>'; npx playwright test -c playwright.shots.config.ts stitch-shots

const OUT = process.env.STITCH_SHOTS_DIR ?? join(tmpdir(), 'afterplay-stitch-shots');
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

const scroller = (page: Page, y: number): Promise<void> =>
  page.evaluate((top) => {
    document.querySelector('[role="tabpanel"]')?.parentElement?.scrollTo({ top });
  }, y);

test('stitch shots', async () => {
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
      await window.locator('[data-elevation-says]').waitFor();
      await window.waitForTimeout(1500);
    };
    await go(window, '/home');
    await window.waitForTimeout(2500);

    for (const size of SIZES) {
      await resize(launched, size.width, size.height);
      await open(PLAYING);
      await shot(window, `c-playing-top-${size.name}`);
      await window.evaluate(() =>
        document
          .querySelector('[data-overview-slot]')
          ?.scrollIntoView({ block: 'start', behavior: 'instant' }),
      );
      await window.evaluate(() => {
        const panel = document.querySelector('[role="tabpanel"]')?.parentElement;
        if (panel) panel.scrollBy({ top: -140 });
      });
      await shot(window, `c-playing-lights-${size.name}`);
      if (size.name === '1440') continue;

      // La pestaña Sessions del juego bajo la cabecera nueva: arriba y bajando.
      await open(PLAYING);
      await window.getByRole('tab', { name: /^Sessions/ }).click();
      await window.locator('[data-game-lights]').waitFor();
      await shot(window, `c-sessions-tab-top-${size.name}`);
      await scroller(window, 520);
      await shot(window, `c-sessions-tab-scrolled-${size.name}`);

      // El salto: «Last sat down» lleva a su piso; «Started on…» acerca su temporada.
      await open(PLAYING);
      await window.locator('[data-fact="last"] button').click();
      await window.waitForTimeout(800);
      await shot(window, `c-jump-last-${size.name}`);
      await open(PLAYING);
      await window.locator('[data-elevation-note="started"]').click();
      await window.waitForTimeout(800);
      await shot(window, `c-jump-far-${size.name}`);

      if (size.name !== '2000') continue;
      await open(FINISHED);
      await shot(window, `c-finished-${size.name}`);
      await window.evaluate(() =>
        document.querySelector('[data-overview-slot]')?.scrollIntoView({ block: 'center' }),
      );
      await shot(window, `c-finished-lights-${size.name}`);
      await open(PLANNED, true);
      await window
        .locator('[data-plot-neighbour]')
        .first()
        .waitFor({ timeout: 15_000 })
        .catch(() => {});
      await shot(window, `c-plan-${size.name}`);
      await scroller(window, 760);
      await shot(window, `c-plan-b-${size.name}`);
    }
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
});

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
  UNPLAYED,
  UNTIMED,
} from '../overviewFixture';

// CAPTURAS DE LA SEGUNDA PASADA (el panel de trabajo del Overview): arriba y
// bajando a 1000, 1280, 1440 y 2000 px, las acciones de una fila bajo el
// puntero y con el foco, un juego con dos playthroughs, uno sin sesiones y los
// del Plan. No es un test. Guarda los PNG FUERA del repo:
//
//   npm run build
//   $env:PANEL_SHOTS_DIR='<carpeta>'; npx playwright test -c playwright.shots.config.ts working-panel-shots

const OUT = process.env.PANEL_SHOTS_DIR ?? join(tmpdir(), 'afterplay-panel-shots');
const SIZES = [
  { name: '2000', width: 2000, height: 1100 },
  { name: '1440', width: 1440, height: 900 },
  { name: '1280', width: 1280, height: 800 },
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

test('working panel shots', async () => {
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
    await go(window, '/home');
    await window.waitForTimeout(2500);

    for (const size of SIZES) {
      await resize(launched, size.width, size.height);
      await open(PLAYING);
      await shot(window, `b2-playing-top-${size.name}`);
      await scrollPage(window, size.height - 200);
      await shot(window, `b2-playing-scroll-${size.name}`);
      await window.evaluate(() =>
        document.querySelector('[data-overview-slot]')?.scrollIntoView({ block: 'start' }),
      );
      await window.evaluate(() =>
        document.querySelector('[role="tabpanel"]')?.parentElement?.scrollBy({ top: -150 }),
      );
      await shot(window, `b2-playing-lights-${size.name}`);
      await open(PLANNED, true);
      await window
        .locator('[data-plot-neighbour]')
        .first()
        .waitFor({ timeout: 15_000 })
        .catch(() => {});
      await shot(window, `b2-plan-top-${size.name}`);
      await scrollPage(window, size.height - 200);
      await shot(window, `b2-plan-scroll-${size.name}`);
      if (size.name !== '2000' && size.name !== '1000') continue;

      // Las acciones de una fila: bajo el puntero y con el foco del teclado.
      await open(PLAYING);
      const row = window.locator('[data-recent-session]').first();
      await row.scrollIntoViewIfNeeded();
      await window.evaluate(() =>
        document.querySelector('[role="tabpanel"]')?.parentElement?.scrollBy({ top: 200 }),
      );
      await row.getByRole('button', { name: 'Delete session' }).hover();
      await window.waitForTimeout(600);
      await window.screenshot({ path: join(OUT, `b2-row-hover-${size.name}.png`) });
      await row.getByRole('button', { name: /note/i }).focus();
      await window.keyboard.press('Shift+Tab');
      await window.keyboard.press('Tab');
      await window.waitForTimeout(600);
      await window.screenshot({ path: join(OUT, `b2-row-focus-${size.name}.png`) });

      await open(REPLAYED);
      await shot(window, `b2-two-playthroughs-${size.name}`);
      await open(UNPLAYED);
      await shot(window, `b2-no-sessions-${size.name}`);
      await open(FINISHED);
      await shot(window, `b2-finished-${size.name}`);
      await open(UNTIMED, true);
      await shot(window, `b2-plan-untimed-${size.name}`);
    }
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
});

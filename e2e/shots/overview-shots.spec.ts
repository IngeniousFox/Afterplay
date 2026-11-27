import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { launchAfterplay, type LaunchedApp } from '../fixtures';
import {
  BARE,
  DROPPED,
  ENDLESS,
  FINISHED,
  giveOverviewArt,
  overviewExtras,
  overviewLibrary,
  PLANNED,
  PLAYING,
  REPLAYED,
  SHORT,
  UNPLAYED,
  UNRELEASED,
  UNTIMED,
} from '../overviewFixture';

// CAPTURAS DEL OVERVIEW DE UN JUEGO (el edificio en alzado y el solar del
// Plan). No es un test: recorre cada estado con la biblioteca inventada de
// e2e/overviewFixture.ts a 1000, 1280, 1440 y 2000 px y guarda los PNG FUERA
// del repo (por defecto, en la carpeta temporal):
//
//   npm run build
//   $env:OVERVIEW_SHOTS_DIR='<carpeta>'; npx playwright test -c playwright.shots.config.ts overview-shots
//
// OVERVIEW_SHOTS_SIZES='2000' y OVERVIEW_SHOTS_SCENES='playing,plan' acotan la vuelta.

const OUT = process.env.OVERVIEW_SHOTS_DIR ?? join(tmpdir(), 'afterplay-overview-shots');
const ALL_SIZES = [
  { name: '2000', width: 2000, height: 1100 },
  { name: '1440', width: 1440, height: 900 },
  { name: '1280', width: 1280, height: 800 },
  { name: '1000', width: 1000, height: 760 },
] as const;
const onlySizes = process.env.OVERVIEW_SHOTS_SIZES?.split(',');
const SIZES = ALL_SIZES.filter((size) => !onlySizes || onlySizes.includes(size.name));
const onlyScenes = process.env.OVERVIEW_SHOTS_SCENES?.split(',');
const scene = (name: string): boolean => !onlyScenes || onlyScenes.includes(name);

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

/** Baja el scroller de la ficha hasta `y` px. */
const scrollTo = async (page: Page, y: number): Promise<void> => {
  await page.evaluate((top) => {
    const scroller = document.querySelector('[role="tabpanel"]')?.parentElement;
    scroller?.scrollTo({ top });
  }, y);
  await page.waitForTimeout(500);
};

test('overview shots', async () => {
  test.setTimeout(1_200_000);
  mkdirSync(OUT, { recursive: true });
  const launched = await launchAfterplay({ games: overviewLibrary(), afterSeed: overviewExtras });
  try {
    const { app, window, sandbox } = launched;
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await giveOverviewArt(app, window, sandbox);
    const idOf = (title: string): string => sandbox.gameIds.get(title) as string;
    const open = async (title: string, planned = false): Promise<void> => {
      await go(window, `/${planned ? 'plan' : 'games'}/${idOf(title)}`);
      await window.getByRole('heading', { level: 1, name: title }).waitFor();
      await window.locator('[data-elevation-says]').waitFor();
      await window.waitForTimeout(1500);
    };

    // Primero se abre Home para que la estantería (el ritmo) ya esté en caché.
    await go(window, '/home');
    await window.waitForTimeout(2500);

    for (const size of SIZES) {
      await resize(launched, size.width, size.height);
      if (scene('playing')) {
        await open(PLAYING);
        await shot(window, `ov-playing-a-${size.name}`);
        await scrollTo(window, 760);
        await shot(window, `ov-playing-b-${size.name}`);
        await scrollTo(window, 1500);
        await shot(window, `ov-playing-c-${size.name}`);
      }
      if (scene('plan')) {
        await open(PLANNED, true);
        await window
          .locator('[data-plot-neighbour]')
          .first()
          .waitFor({ timeout: 15_000 })
          .catch(() => {});
        await window.waitForTimeout(600);
        await shot(window, `ov-plan-a-${size.name}`);
        await scrollTo(window, 760);
        await shot(window, `ov-plan-b-${size.name}`);
      }
      if (size.name !== '2000' && size.name !== '1000') continue;
      if (scene('finished')) {
        await open(FINISHED);
        await shot(window, `ov-finished-a-${size.name}`);
      }
      if (scene('endless')) {
        await open(ENDLESS);
        await shot(window, `ov-endless-a-${size.name}`);
      }
      if (size.name !== '2000') continue;
      if (scene('short')) {
        await open(SHORT);
        await shot(window, `ov-short-a-${size.name}`);
      }
      if (scene('dropped')) {
        await open(DROPPED);
        await shot(window, `ov-dropped-a-${size.name}`);
      }
      if (scene('bare')) {
        await open(BARE);
        await shot(window, `ov-bare-a-${size.name}`);
      }
      if (scene('replayed')) {
        await open(REPLAYED);
        await shot(window, `ov-replayed-a-${size.name}`);
      }
      if (scene('unplayed')) {
        await open(UNPLAYED);
        await shot(window, `ov-unplayed-a-${size.name}`);
      }
      if (scene('unreleased')) {
        await open(UNRELEASED, true);
        await shot(window, `ov-unreleased-a-${size.name}`);
      }
      if (scene('untimed')) {
        await open(UNTIMED, true);
        await shot(window, `ov-untimed-a-${size.name}`);
        await scrollTo(window, 700);
        await shot(window, `ov-untimed-b-${size.name}`);
      }
      if (scene('extras')) {
        await open(PLAYING);
        await window.locator('[data-elevation-band]').nth(4).hover();
        await window.waitForTimeout(500);
        await window.screenshot({ path: join(OUT, `ov-band-tip-${size.name}.png`) });
        await window.getByRole('button', { name: 'Change status' }).first().click();
        await window.waitForTimeout(500);
        await window.screenshot({ path: join(OUT, `ov-change-status-${size.name}.png`) });
        await window.keyboard.press('Escape');
        await scrollTo(window, 420);
        await shot(window, `ov-compact-${size.name}`);
      }
    }
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
});

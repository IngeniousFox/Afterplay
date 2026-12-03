import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { launchAfterplay, type LaunchedApp } from '../fixtures';
import {
  DROPPED,
  ENDLESS,
  FINISHED,
  giveOverviewArt,
  NO_LENGTHS,
  overviewExtras,
  overviewLibrary,
  PLAN_TIMED,
  PLANNED,
  PLAYING,
  REPLAYED,
  UNPLAYED,
  UNRELEASED,
  UNTIMED,
} from '../overviewFixture';

// CAPTURAS DEL OVERVIEW DE ESCRITORIO (cabecera de una línea y tres zonas):
// un juego en marcha de 1000 a 2560 px; a 1920, una franja señalada, la
// duración más larga elegida, el estado abierto desde la cabecera y la segunda
// pantalla; terminado, con dos playthroughs y sin empezar a 1920; sin final y
// sin duraciones a 1440; y la ficha del Plan a 1440 (no cambia). Mide dónde
// acaban las tres zonas. No es un test. Guarda los PNG FUERA del repo:
//
//   npm run build
//   $env:OV_DESK_SHOTS_DIR='<carpeta>'; npx playwright test -c playwright.shots.config.ts overview-desk-shots

const OUT = process.env.OV_DESK_SHOTS_DIR ?? join(tmpdir(), 'afterplay-ov-desk-shots');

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

const shot = async (page: Page, name: string, settle = 900, mouse = true): Promise<void> => {
  if (mouse) await page.mouse.move(2, 2);
  await page.waitForTimeout(settle);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
};

/** Dónde acaba cada zona del primer pantallazo (px desde arriba de la ventana). */
const bottoms = (page: Page): Promise<Record<string, number>> =>
  page.evaluate(() => {
    const out: Record<string, number> = { viewport: globalThis.innerHeight };
    for (const [key, selector] of [
      ['street', '[data-overview-street]'],
      ['centre', '[data-overview-centre]'],
      ['panel', '[data-working-panel]'],
    ] as const) {
      const rect = document.querySelector(selector)?.getBoundingClientRect();
      if (rect) out[key] = Math.round(rect.bottom);
    }
    return out;
  });

test('overview desktop shots', async () => {
  test.setTimeout(1_200_000);
  mkdirSync(OUT, { recursive: true });
  const measured: Record<string, Record<string, number>> = {};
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
      const top = await window.evaluate(
        () => document.querySelector('[data-detail-scroller]')?.scrollTop ?? 0,
      );
      if (top !== 0) console.log(`note: ${title} opened scrolled to ${top}`);
    };
    await go(window, '/home');
    await window.waitForTimeout(2500);

    for (const [width, height] of [
      [1000, 800],
      [1280, 800],
      [1440, 900],
      [1920, 1080],
      [2560, 1300],
    ] as const) {
      await resize(launched, width, height);
      await open(PLAYING);
      await shot(window, `playing-${width}x${height}`);
      measured[`playing-${width}x${height}`] = await bottoms(window);
    }

    await resize(launched, 1920, 1080);
    await open(PLAYING);
    await window.locator('[data-elevation-band]').nth(4).hover();
    await shot(window, 'playing-1920-band-pointed', 900, false);

    await open(PLAYING);
    await window.locator('[data-length="full"]').click();
    await shot(window, 'playing-1920-everything');

    await open(PLAYING);
    await window.locator('[data-status-control="header"]').click();
    await window.locator('[data-status-form]').waitFor();
    await shot(window, 'playing-1920-status-header', 700, false);
    await window.keyboard.press('Escape');

    await open(PLAYING);
    await window.evaluate(() => {
      const scroller = document.querySelector('[data-detail-scroller]');
      const second =
        document.querySelector('#game-section-sessions')?.getBoundingClientRect().top ?? 0;
      scroller?.scrollBy({ top: second - 200 });
    });
    await shot(window, 'playing-1920-second-screen');

    for (const [title, name] of [
      [FINISHED, 'finished'],
      [REPLAYED, 'two-playthroughs'],
      [UNPLAYED, 'not-started'],
    ] as const) {
      await open(title);
      await shot(window, `${name}-1920x1080`);
      measured[`${name}-1920x1080`] = await bottoms(window);
    }

    // La sección History sola, con seis entradas o más (Paper Ferry).
    for (const [width, height] of [
      [1920, 1080],
      [1280, 800],
    ] as const) {
      await resize(launched, width, height);
      await open(DROPPED);
      const history = window.locator('[data-history-section]');
      await history.scrollIntoViewIfNeeded();
      await window.mouse.move(2, 2);
      await window.waitForTimeout(700);
      await history.screenshot({ path: join(OUT, `history-${width}.png`) });
    }

    await resize(launched, 1440, 900);
    await open(ENDLESS);
    await shot(window, 'endless-1440x900');
    await open(NO_LENGTHS);
    await shot(window, 'no-lengths-1440x900');
  } finally {
    writeFileSync(join(OUT, 'bottoms.json'), JSON.stringify(measured, null, 2));
    console.log(JSON.stringify(measured, null, 2));
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
});

// LA FICHA DE UN JUEGO DEL PLAN, con el mismo tratamiento: a 1920 × 1080 y a
// 1366 × 768 (salido con tiempos y vecinos; fijado con notas, gasto y saga;
// sin salir; sin tiempos; sus partes Achievements y About), y una a
// 2560 × 1440. Mide dónde acaba cada zona a 1920. Prefijo `plan-`.
//
//   $env:OV_DESK_SHOTS_DIR='<carpeta>'; npx playwright test -c playwright.shots.config.ts overview-desk-shots -g "plan page"
test('plan page desktop shots', async () => {
  test.setTimeout(1_200_000);
  mkdirSync(OUT, { recursive: true });
  const measured: Record<string, Record<string, number>> = {};
  const launched = await launchAfterplay({ games: overviewLibrary(), afterSeed: overviewExtras });
  try {
    const { app, window, sandbox } = launched;
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await giveOverviewArt(app, window, sandbox);
    const idOf = (title: string): string => sandbox.gameIds.get(title) as string;
    const open = async (title: string): Promise<void> => {
      await go(window, '/home');
      await go(window, `/plan/${idOf(title)}`);
      await window.getByRole('heading', { level: 1, name: title }).waitFor();
      await window.locator('[data-elevation-says]').waitFor();
      // Los vecinos llegan cuando el navegador queda libre.
      await window.waitForTimeout(2500);
    };
    await go(window, '/home');
    await window.waitForTimeout(2500);

    const cases = [
      [PLAN_TIMED, 'timed'],
      [PLANNED, 'pinned'],
      [UNRELEASED, 'unreleased'],
      [UNTIMED, 'untimed'],
    ] as const;
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
    ] as const) {
      await resize(launched, width, height);
      for (const [title, name] of cases) {
        await open(title);
        await shot(window, `plan-${name}-${width}x${height}`);
        if (width === 1920) measured[`plan-${name}-${width}x${height}`] = await bottoms(window);
      }
      await open(PLANNED);
      await window.evaluate(() => {
        const scroller = document.querySelector('[data-detail-scroller]');
        scroller?.scrollTo({ top: scroller.scrollHeight });
      });
      await shot(window, `plan-pinned-bottom-${width}x${height}`);
      await window.locator('[data-detail-anchors] [data-anchor="achievements"]').click();
      await shot(window, `plan-achievements-section-${width}x${height}`);
      await window.locator('[data-detail-anchors] [data-anchor="about"]').click();
      await shot(window, `plan-about-section-${width}x${height}`);
    }

    await resize(launched, 2560, 1440);
    await open(PLAN_TIMED);
    await shot(window, 'plan-timed-2560x1440');
    measured['plan-timed-2560x1440'] = await bottoms(window);
  } finally {
    writeFileSync(join(OUT, 'plan-bottoms.json'), JSON.stringify(measured, null, 2));
    console.log(JSON.stringify(measured, null, 2));
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
});

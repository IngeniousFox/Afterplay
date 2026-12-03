import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { giveCovers } from '../covers';
import { gameIdOf, goTo, type Route } from '../fixtures';
import {
  launchTower,
  ONE_SPELL_GAME,
  resizeTower,
  seedTowerLibrary,
  TOWER_GAMES,
  TWICE_GAME,
  UNTOUCHED_GAME,
  YEARS_GAME,
} from '../towerFixture';

// CAPTURAS DEL EDIFICIO DE SESIONES (la pestaña Sessions y «Its lights» de un
// juego), sobre la biblioteca inventada de towerFixture.ts. Fuera del repo:
//
//   npm run build
//   $env:SHOTS_DIR='<carpeta>'; npx playwright test -c playwright.shots.config.ts sessions-tower

const OUT = process.env.SHOTS_DIR ?? join(process.cwd(), 'docs', 'redesign', 'screens', 'tower');

const scroller = (window: Page, selector: string, top: number): Promise<void> =>
  window.evaluate(
    ({ selector: css, y }) => {
      let node: HTMLElement | null = document.querySelector(css);
      while (
        node &&
        !(node.scrollHeight > node.clientHeight && getComputedStyle(node).overflowY === 'auto')
      ) {
        node = node.parentElement;
      }
      node?.scrollTo({ top: y });
    },
    { selector, y: top },
  );

test('capturas del edificio de Sesiones', async () => {
  test.setTimeout(420_000);
  mkdirSync(OUT, { recursive: true });
  const { sandbox } = await seedTowerLibrary();
  const { app, window } = await launchTower(sandbox);
  try {
    await giveCovers(app, window, sandbox, [...TOWER_GAMES, YEARS_GAME]);
    await window.reload();
    await window.getByRole('link', { name: 'Home', exact: true }).waitFor({ state: 'visible' });

    const shot = async (name: string): Promise<void> => {
      await window.waitForTimeout(1200);
      await window.screenshot({ path: join(OUT, `${name}.png`) });
    };

    for (const [width, height] of [
      [2000, 1100],
      [1440, 900],
      [1280, 800],
      [1000, 760],
    ] as [number, number][]) {
      await resizeTower(app, window, width, height);
      await goTo(window, '/home');
      await goTo(window, '/sessions');
      await window.locator('[data-floor]').first().waitFor();
      await window.mouse.move(2, 2);
      await shot(`tab-top-${width}`);
      await scroller(window, '[data-tower]', 900);
      await shot(`tab-down-${width}`);
    }

    // Las acciones de una fila del diario: bajo el puntero y con el foco del teclado.
    await resizeTower(app, window, 2000, 1100);
    await goTo(window, '/sessions');
    const firstRow = window.locator('[data-diary] [data-session]').nth(1);
    await firstRow.waitFor();
    await firstRow.hover();
    await shot('tab-row-hover-2000');
    await window.mouse.move(2, 2);
    await firstRow.getByRole('button', { name: 'Delete session' }).focus();
    await window.keyboard.press('Shift+Tab');
    await window.keyboard.press('Tab');
    await shot('tab-row-focus-2000');

    // La pantalla bajada (un solo desplazamiento): el día que se lee se marca en el edificio.
    await window
      .locator('[data-sessions-building]')
      .evaluate((element) => element.scrollTo({ top: 2600 }));
    await shot('tab-diary-scrolled-2000');

    // De lejos: los meses viejos, y uno que se acerca.
    await resizeTower(app, window, 2000, 1100);
    await goTo(window, '/sessions');
    await window.locator('[data-floor]').first().waitFor();
    const far = window.locator('[data-far-month]').first();
    await far.evaluate((element) => element.scrollIntoView({ block: 'start' }));
    await shot('tab-far-2000');
    await far.click();
    await shot('tab-far-closer-2000');

    // El tooltip de una luz.
    await scroller(window, '[data-tower]', 0);
    const light = window.locator('[data-light]').nth(6);
    await light.hover();
    await shot('tab-tip-2000');

    // Solo las luces de un juego.
    await goTo(window, `/sessions?game=${gameIdOf(sandbox, 'Night Ferry')}` as Route);
    await window.mouse.move(2, 2);
    await shot('tab-only-game-2000');

    // Una frase que lleva a su piso.
    await goTo(window, '/sessions');
    await window.locator('[data-jump-menu]').click();
    await window.locator('[data-say="Brightest day"]').click();
    await window.mouse.move(2, 2);
    await shot('tab-fact-to-floor-2000');

    // Una sesión en marcha y las pendientes: hoy elegido.
    const live = await window.evaluate(
      (id) => globalThis.api.sessions.startForGame(id as never),
      gameIdOf(sandbox, 'Lantern Quarry'),
    );
    for (const [width, height] of [
      [1440, 900],
      [2000, 1100],
    ] as [number, number][]) {
      await resizeTower(app, window, width, height);
      await goTo(window, '/home');
      await goTo(window, '/sessions');
      await window.locator('[data-floor]').first().waitFor();
      await window.locator('[data-floor-button]').first().click();
      await window.mouse.move(2, 2);
      await shot(`tab-live-and-pending-${width}`);
    }
    if (live) await window.evaluate((id) => globalThis.api.sessions.close(id, new Date()), live.id);

    // Sin pendientes: el edificio y el diario suben al primer pantallazo.
    const pendingIds = await window.evaluate(async () =>
      (await globalThis.api.sessions.getPending()).map((session) => session.id),
    );
    for (const id of pendingIds) {
      await window.evaluate((sessionId) => globalThis.api.sessions.deletePending(sessionId), id);
    }
    for (const [width, height] of [
      [2000, 1100],
      [1440, 900],
      [1000, 760],
    ] as [number, number][]) {
      await resizeTower(app, window, width, height);
      await goTo(window, '/home');
      await goTo(window, '/sessions');
      await window.locator('[data-floor]').first().waitFor();
      await window.mouse.move(2, 2);
      await shot(`tab-top-no-pending-${width}`);
    }
    await resizeTower(app, window, 1440, 900);
    await goTo(window, `/sessions?game=${gameIdOf(sandbox, 'Night Ferry')}` as Route);
    await window.mouse.move(2, 2);
    await shot('tab-only-game-1440');

    // Un juego de años, en su ficha.
    for (const [width, height] of [
      [2000, 1100],
      [1440, 900],
      [1000, 760],
    ] as [number, number][]) {
      await resizeTower(app, window, width, height);
      await goTo(window, `/games/${gameIdOf(sandbox, YEARS_GAME)}` as Route);
      await window.locator('[data-detail-anchors] [data-anchor="sessions"]').click();
      await window.locator('[data-game-lights] [data-floor]').first().waitFor();
      await window.mouse.move(2, 2);
      await shot(`game-years-top-${width}`);
      if (width === 2000) {
        await scroller(window, '[data-game-lights]', 900);
        await shot('game-years-further-2000');
        await window.locator('[data-spell="far"]').nth(1).click();
        await window.waitForTimeout(300);
        await window.locator('[data-spell="near"]').scrollIntoViewIfNeeded();
        await shot('game-years-closer-2000');
      }
    }

    // Una sola temporada, de un juego sin carátula ni arte.
    for (const [width, height] of [
      [2000, 1100],
      [1280, 800],
    ] as [number, number][]) {
      await resizeTower(app, window, width, height);
      await goTo(window, `/games/${gameIdOf(sandbox, ONE_SPELL_GAME)}` as Route);
      await window.locator('[data-detail-anchors] [data-anchor="sessions"]').click();
      await window.locator('[data-game-lights] [data-floor]').first().waitFor();
      await window.mouse.move(2, 2);
      await shot(`game-one-spell-${width}`);
    }

    // Un juego con dos playthroughs.
    for (const [width, height] of [
      [2000, 1100],
      [1440, 900],
      [1000, 760],
    ] as [number, number][]) {
      await resizeTower(app, window, width, height);
      await goTo(window, `/games/${gameIdOf(sandbox, TWICE_GAME)}` as Route);
      await window.locator('[data-detail-anchors] [data-anchor="sessions"]').click();
      await window.locator('[data-game-lights] [data-floor]').first().waitFor();
      await window.mouse.move(2, 2);
      await shot(`game-two-playthroughs-${width}`);
    }

    // Un juego sin sesiones.
    await resizeTower(app, window, 1440, 900);
    await goTo(window, `/games/${gameIdOf(sandbox, UNTOUCHED_GAME)}` as Route);
    // Sin sesiones no hay parte «Sessions»: lo dice la tarjeta de arriba.
    await window.locator('[data-overview-empty]').waitFor();
    await shot('game-no-sessions-1440');
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

test('captura del edificio de Sesiones vacío', async () => {
  test.setTimeout(120_000);
  mkdirSync(OUT, { recursive: true });
  const { sandbox } = await seedTowerLibrary({ history: false });
  const { app, window } = await launchTower(sandbox);
  try {
    for (const [width, height] of [
      [1440, 900],
      [1000, 760],
    ] as [number, number][]) {
      await resizeTower(app, window, width, height);
      await goTo(window, '/sessions');
      await window.waitForTimeout(1500);
      await window.screenshot({ path: join(OUT, `tab-empty-${width}.png`) });
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

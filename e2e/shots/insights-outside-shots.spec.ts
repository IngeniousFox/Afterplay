import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test, type ElectronApplication } from '@playwright/test';
import { gameIdOf, goTo, launchAfterplay } from '../fixtures';
import { FOR_YOU_GAME, PLAN_GAME, richLibrary, seedRichExtras } from '../personalInsightsFixture';
import type { GameId } from '../../src/shared/entityIds';

// CAPTURAS DE LOS DATOS DE STATS FUERA DE STATS: «For you» en la ficha, la
// línea notable del aviso de sesión, «About you» en Home y «About Nh for you»
// en el Plan, a 1600 y a 1000 px, con una biblioteca SINTÉTICA. Nada personal.
//
//   npm run build
//   $env:SHOTS_SET='insights-outside'; npx playwright test -c playwright.shots.config.ts insights-outside

const SET = process.env.SHOTS_SET ?? 'insights-outside';
const OUT = join(process.cwd(), 'docs', 'redesign', 'screens', SET);

const setWidth = async (app: ElectronApplication, width: number): Promise<void> => {
  await app.evaluate(({ BrowserWindow }, size) => {
    for (const w of BrowserWindow.getAllWindows()) if (w.isVisible()) w.setContentSize(size, 1000);
  }, width);
};

test('insights outside Stats', async () => {
  mkdirSync(OUT, { recursive: true });
  const launched = await launchAfterplay({ games: richLibrary(), afterSeed: seedRichExtras });
  const { app, window, sandbox } = launched;
  try {
    await window.emulateMedia({ reducedMotion: 'reduce' });
    for (const width of [1600, 1000]) {
      await setWidth(app, width);
      await window.waitForTimeout(400);

      // 1. Ficha del juego.
      await goTo(window, `/games/${gameIdOf(sandbox, FOR_YOU_GAME) as GameId}`);
      const panel = window.locator('[data-for-you="game"]');
      await panel.waitFor();
      await panel.scrollIntoViewIfNeeded();
      await window.waitForTimeout(500);
      await window.screenshot({ path: join(OUT, `game-${width}.png`) });
      await panel.screenshot({ path: join(OUT, `game-panel-${width}.png`) });

      // 2. Home.
      await goTo(window, '/home');
      const strip = window.locator('[data-about-you]');
      await strip.waitFor();
      await strip.scrollIntoViewIfNeeded();
      await window.waitForTimeout(500);
      await window.screenshot({ path: join(OUT, `home-${width}.png`) });

      // 3. Plan: la lista y la ficha.
      await goTo(window, '/plan');
      await window.locator('[data-plan-for-you]').first().waitFor();
      await window.waitForTimeout(500);
      await window.screenshot({ path: join(OUT, `plan-${width}.png`) });
      await goTo(window, `/plan/${gameIdOf(sandbox, PLAN_GAME) as GameId}`);
      const planPanel = window.locator('[data-for-you="plan"]');
      await planPanel.waitFor();
      await planPanel.scrollIntoViewIfNeeded();
      await window.waitForTimeout(400);
      await window.screenshot({ path: join(OUT, `plan-detail-${width}.png`) });
    }

    // 4. El aviso de sesión cerrada con la línea notable.
    await setWidth(app, 1600);
    await goTo(window, '/sessions');
    await window.waitForTimeout(800);
    await app.evaluate(
      ({ BrowserWindow }, event) => {
        for (const w of BrowserWindow.getAllWindows())
          if (w.isVisible()) w.webContents.send('sessions:closed', event);
      },
      {
        sessionId: 'shot-closed-session',
        iterationId: 'shot-closed-iteration',
        gameId: gameIdOf(sandbox, FOR_YOU_GAME),
        endless: false,
        gameTitle: FOR_YOU_GAME,
        coverUrl: null,
        heroUrl: null,
        durationSec: 5 * 3600 + 12 * 60,
        totalHours: 17.4,
        isLongest: true,
      },
    );
    const toast = window.locator('.afterplay-toast');
    await toast.waitFor();
    await toast.hover();
    await window.locator('[data-session-notable]').waitFor();
    await window.waitForTimeout(1200);
    await toast.screenshot({ path: join(OUT, 'toast.png') });
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

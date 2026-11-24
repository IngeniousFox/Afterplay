import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from '@playwright/test';
import { gameIdOf, goTo, launchAfterplay, type Route } from '../fixtures';
import type { SeedGame } from '../sandbox';
import type { GameId } from '../../src/shared/entityIds';

// CAPTURAS DEL TIEMPO CON MANDO (§10.9): la pieza «Controller or keyboard» de
// When you played, la fila de Compare, la línea de la ficha y el icono del
// diario, con una biblioteca SINTÉTICA. Nada personal.
//
//   npm run build
//   $env:SHOTS_SET='stats-controller'; npx playwright test -c playwright.shots.config.ts stats-controller

const SET = process.env.SHOTS_SET ?? 'stats-controller';
const OUT = join(process.cwd(), 'docs', 'redesign', 'screens', SET);

const now = new Date();
const thisYear = now.getFullYear();
const daysAgo = (days: number, hour = 20): Date =>
  new Date(thisYear, now.getMonth(), now.getDate() - days, hour);

const library = (): SeedGame[] => [
  {
    title: 'Hollow Pad',
    playthroughs: [
      {
        events: [{ type: 'started', at: new Date(thisYear - 1, 4, 1), precision: 'day' }],
        sessions: [
          ...[2, 6, 10, 14, 18, 22].map((day) => ({
            at: new Date(thisYear - 1, 5, day, 21),
            hours: 1.5,
            controllerShare: 0.15,
          })),
          ...[2, 4, 6, 9, 12].map((d, n) => ({
            at: daysAgo(d),
            hours: 1 + n * 0.4,
            controllerShare: [0.92, 0.85, 0.7, 0.95, 0.88][n],
          })),
          { at: daysAgo(40), hours: 2 },
        ],
      },
    ],
  },
  {
    title: 'Desk Tactics',
    playthroughs: [
      {
        sessions: [3, 5, 8].map((d) => ({ at: daysAgo(d, 22), hours: 2, controllerShare: 0.05 })),
      },
    ],
  },
];

test('capturas del tiempo con mando', async () => {
  test.setTimeout(240_000);
  mkdirSync(OUT, { recursive: true });
  const launched = await launchAfterplay({ games: library() });
  try {
    const { app, window, sandbox } = launched;
    await window.emulateMedia({ reducedMotion: 'reduce' });
    for (const width of [1600, 1000]) {
      await app.evaluate(({ BrowserWindow }, size) => {
        for (const w of BrowserWindow.getAllWindows())
          if (w.isVisible()) w.setContentSize(size, 1000);
      }, width);

      await goTo(window, '/stats');
      const card = window.locator('[data-insight="when-you-played.controller"]');
      await card.scrollIntoViewIfNeeded();
      await window.waitForTimeout(500);
      await card.screenshot({ path: join(OUT, `${width}-overview-card.png`) });

      await goTo(window, '/stats?tab=compare');
      const metrics = window.locator('[data-insight="compare.metrics"]');
      await metrics.scrollIntoViewIfNeeded();
      await window.waitForTimeout(500);
      await metrics.screenshot({ path: join(OUT, `${width}-compare.png`) });

      const pad = gameIdOf(sandbox, 'Hollow Pad') as GameId;
      await goTo(window, `/games/${pad}`);
      await window.locator('.afterplay-detail-controller').waitFor();
      await window.waitForTimeout(800);
      await window.screenshot({ path: join(OUT, `${width}-game.png`) });
      const desk = gameIdOf(sandbox, 'Desk Tactics') as GameId;
      await goTo(window, `/games/${desk}`);
      await window.waitForTimeout(1500);
      await window.screenshot({ path: join(OUT, `${width}-game-keyboard.png`) });

      await goTo(window, '/sessions' as Route);
      await window.locator('.afterplay-session-controller').first().waitFor();
      await window.waitForTimeout(500);
      await window.screenshot({ path: join(OUT, `${width}-sessions.png`) });
    }
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
});

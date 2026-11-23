import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { _electron, test } from '@playwright/test';
import { openLocalDatabase } from '../../src/main/db/v2/connection';
import { createQueryContext } from '../../src/main/db/v2/queries/common/context';
import { seedSpendEvent } from '../../src/main/db/v2/queries/common/__tests__/fixtures';
import { goTo } from '../fixtures';
import { createSandbox, type SeedGame } from '../sandbox';
import { seedShotCover } from './statsShotCovers';

// CAPTURAS DE YOU › «YOUR HISTORY» (capítulo 3) a 1600 y a 1000 px, con una
// biblioteca SINTÉTICA de la forma de la real: doce años de estados fechados
// y horas a mano, compras desde 2012, juegos infinitos con muchas horas y
// solo unos meses de sesiones medidas. Nada personal.
//
//   npm run build
//   $env:SHOTS_SET='stats-history'; npx playwright test -c playwright.shots.config.ts stats-history

const SET = process.env.SHOTS_SET ?? 'stats-history';
const OUT = join(process.cwd(), 'docs', 'redesign', 'screens', SET);
const DAY_MS = 24 * 60 * 60 * 1000;

const NAMES = [
  'Moss Kingdom',
  'Iron Nest',
  'Cinder Vale',
  'Tidebreaker',
  'Hollow Pines',
  'Glass Harbor',
  'Ember Road',
  'Salt Choir',
  'Quiet Orbit',
  'Paper Lanterns',
  'Rust Meridian',
  'Velvet Signal',
];

const library = (): SeedGame[] => {
  const now = Date.now();
  const games: SeedGame[] = [];
  // Partidas largas y fechadas, una tras otra: forman eras.
  let cursor = new Date(2014, 1, 1);
  for (let index = 0; index < 34; index++) {
    const long = index % 4 === 0;
    const months = long ? 3 + (index % 5) : 1;
    const start = new Date(cursor);
    const end = new Date(start.getFullYear(), start.getMonth() + months, 20);
    cursor = new Date(end.getFullYear(), end.getMonth() + (index % 3 === 2 ? 2 : 1), 2);
    games.push({
      title: `${NAMES[index % NAMES.length]}${index >= NAMES.length ? ` ${Math.floor(index / NAMES.length) + 1}` : ''}`,
      releaseYear: start.getFullYear() - (index % 6),
      playthroughs: [
        {
          manualHours: long ? 60 + (index % 7) * 15 : 6 + (index % 9) * 2,
          events: [
            { type: 'started', at: start, precision: 'day' },
            {
              type: index % 5 === 3 ? 'dropped' : index % 7 === 6 ? 'resting' : 'completed',
              at: end,
              precision: 'day',
            },
          ],
        },
      ],
    });
  }
  // Juegos infinitos con muchas horas y estados por años.
  ['Cinder Arena', 'Tidebreaker Online', 'Rally Dust', 'Hex Colony'].forEach((title, index) => {
    games.push({
      title,
      endless: true,
      playthroughs: [
        {
          manualHours: 410 - index * 90,
          events: [
            { type: 'started', at: new Date(2016 + index * 2, 3, 1), precision: 'day' },
            { type: 'resting', at: new Date(2019 + index, 8, 1), precision: 'day' },
            { type: 'started', at: new Date(2023 + (index % 2), 1, 10), precision: 'day' },
          ],
        },
      ],
    });
  });
  // Unos pocos en curso.
  for (let index = 0; index < 4; index++) {
    games.push({
      title: `Open Thread ${index + 1}`,
      playthroughs: [
        {
          manualHours: 4 + index,
          events: [{ type: 'started', at: new Date(2025, 2 + index * 2, 5), precision: 'day' }],
        },
      ],
    });
  }
  // Medidos en los últimos meses, con récords que se baten.
  for (let index = 0; index < 4; index++) {
    games.push({
      title: `Measured ${NAMES[(index + 5) % NAMES.length]}`,
      playthroughs: [
        {
          events: [{ type: 'started', at: new Date(now - 130 * DAY_MS), precision: 'day' }],
          sessions: Array.from({ length: 9 }, (_, n) => ({
            // Dos juegos por día: el día más grande no coincide con la sesión más larga.
            at: new Date(
              now -
                (125 - n * 13 - Math.floor(index / 2) * 4) * DAY_MS +
                (15 + index * 2) * 3_600_000,
            ),
            hours: 0.6 + ((n * (index + 2)) % 7) * 0.45 + n * 0.08,
          })),
        },
      ],
    });
  }
  return games;
};

test('capturas de You › Your history', async () => {
  test.setTimeout(240_000);
  mkdirSync(OUT, { recursive: true });
  const sandbox = await createSandbox({ games: library() });
  const { machineId } = JSON.parse(
    readFileSync(join(sandbox.userDataDir, 'machine-saves.json'), 'utf-8'),
  ) as { machineId: string };
  const local = openLocalDatabase({
    path: sandbox.dbPath,
    deviceId: machineId,
    migrationsFolder: join(process.cwd(), 'drizzle-v2'),
  });
  try {
    const ctx = createQueryContext(local);
    const games = local.db.$client
      .prepare(`SELECT id, title FROM games WHERE syncDeleted IS NULL`)
      .all() as { id: string; title: string }[];
    // Portadas sintéticas (sin red) para las piezas que enseñan carátulas.
    const setCover = local.db.$client.prepare(
      `UPDATE game_metadata SET coverUrl = ? WHERE gameId = ?`,
    );
    games.forEach((game, index) => {
      setCover.run(seedShotCover(sandbox.userDataDir, game.title, index), game.id);
      seedSpendEvent(ctx, {
        gameId: game.id,
        amount: 9.99 + ((index * 13) % 50),
        occurredAt: new Date(2012 + (index % 14), (index * 5) % 12, 12),
      });
    });
  } finally {
    local.close();
  }

  const app = await _electron.launch({
    args: [join(process.cwd(), 'out', 'main', 'index.js')],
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
    await window.getByRole('link', { name: 'Home', exact: true }).waitFor({ state: 'visible' });
    await window.emulateMedia({ reducedMotion: 'reduce' });

    for (const width of [1600, 1000]) {
      await app.evaluate(({ BrowserWindow }, size) => {
        for (const w of BrowserWindow.getAllWindows()) {
          if (w.isVisible()) w.setContentSize(size, 1000);
        }
      }, width);
      await goTo(window, '/stats?tab=you');
      const chapter = window.locator('[data-stats-chapter="your-history"]');
      await chapter.waitFor();
      await window.waitForTimeout(900);
      const cards = ['eras', 'activity-years', 'shelf', 'endless', 'typical-year', 'records'];
      for (const id of cards) {
        const card = chapter.locator(`[data-insight="your-history.${id}"]`);
        await card.scrollIntoViewIfNeeded();
        await window.waitForTimeout(250);
        await card.screenshot({ path: join(OUT, `${width}-${id}.png`) });
      }
      const heading = chapter.locator('.afterplay-stats-chapter-heading');
      await heading.evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await window.waitForTimeout(300);
      await window.screenshot({ path: join(OUT, `${width}-chapter-1.png`) });
      await window
        .locator('.afterplay-stats-screen')
        .first()
        .evaluate((el) => el.scrollBy({ top: 850, behavior: 'instant' as ScrollBehavior }));
      await window.waitForTimeout(400);
      await window.screenshot({ path: join(OUT, `${width}-chapter-2.png`) });

      // Una era inspeccionada y su desglose.
      if (width === 1600) {
        const eras = chapter.locator('[data-insight="your-history.eras"]');
        await eras.scrollIntoViewIfNeeded();
        await eras.locator('[data-era-kind="game"]').nth(2).hover();
        await window.waitForTimeout(200);
        await eras.screenshot({ path: join(OUT, `${width}-eras-hover.png`) });
        await eras.getByRole('button', { name: 'See the eras' }).click();
        await window.waitForTimeout(500);
        await window.screenshot({ path: join(OUT, `${width}-eras-drilldown.png`) });
        await window.keyboard.press('Escape');
      }
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

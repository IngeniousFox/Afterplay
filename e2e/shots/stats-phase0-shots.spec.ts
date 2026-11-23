import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { _electron, test } from '@playwright/test';
import { openLocalDatabase } from '../../src/main/db/v2/connection';
import { createQueryContext } from '../../src/main/db/v2/queries/common/context';
import {
  asOtherDevice,
  seedSpendEvent,
} from '../../src/main/db/v2/queries/common/__tests__/fixtures';
import { goTo } from '../fixtures';
import { createSandbox, type SeedGame } from '../sandbox';

// CAPTURAS DE LA NUEVA STATS (fase 0): Overview y You a 1600 y a 1000 px con
// una biblioteca SINTÉTICA de la forma de la real: muchos años de horas
// tecleadas a mano y eventos fechados, y solo unos meses de sesiones medidas
// (desde julio de 2026), compras desde 2012 y un segundo PC con sesiones
// (para que aparezca el filtro Device). Nada personal.
//
//   npm run build
//   $env:SHOTS_SET='stats-phase0'; npx playwright test -c playwright.shots.config.ts stats-phase0

const SET = process.env.SHOTS_SET ?? 'stats-phase0';
const OUT = join(process.cwd(), 'docs', 'redesign', 'screens', SET);

const GENRES = ['Role-playing (RPG)', 'Adventure', 'Platform', 'Shooter', 'Strategy', 'Indie'];

const library = (): SeedGame[] => {
  const games: SeedGame[] = [];
  // 36 juegos de antes del tracking: horas a mano y estados con fecha de día.
  for (let index = 0; index < 36; index++) {
    const year = 2014 + (index % 12);
    const finished = index % 3 !== 0;
    games.push({
      title: `Archive Game ${String(index + 1).padStart(2, '0')}`,
      releaseYear: year - (index % 7),
      genres: [GENRES[index % GENRES.length]],
      hltb: { main: 8 + (index % 9) * 4, extras: 14 + (index % 9) * 5, completionist: 30 + index },
      endless: index % 11 === 5,
      playthroughs: [
        {
          manualHours: 6 + ((index * 7) % 60),
          origin: index % 5 === 0 ? 'Gift' : 'Purchased',
          platform: index % 6 === 0 ? 'Emulated' : 'Steam',
          events: [
            { type: 'started', at: new Date(year, index % 12, 3), precision: 'day' },
            {
              type: finished ? 'completed' : 'dropped',
              at: new Date(year, (index % 12) + 2, 18),
              precision: 'day',
            },
          ],
        },
      ],
    });
  }
  // 6 juegos medidos desde julio de 2026, con sesiones de varias duraciones.
  for (let index = 0; index < 6; index++) {
    const sessions = Array.from({ length: 10 + index * 3 }, (_, n) => ({
      at: new Date(2026, 6 + (n % 5), 1 + ((n * 3 + index) % 27), 18 + (n % 5)),
      hours: 0.4 + ((n * (index + 2)) % 9) * 0.35,
    }));
    games.push({
      title: `Measured Game ${index + 1}`,
      releaseYear: 2018 + index,
      genres: [GENRES[(index + 2) % GENRES.length]],
      hltb: { main: 12 + index * 6 },
      playthroughs: [
        {
          manualHours: index === 0 ? 14 : null,
          events: [
            { type: 'started', at: new Date(2026, 6, 1 + index), precision: 'day' },
            ...(index < 2
              ? [
                  {
                    type: 'completed' as const,
                    at: new Date(2026, 9, 10 + index),
                    precision: 'day' as const,
                  },
                ]
              : []),
          ],
          sessions,
        },
      ],
    });
  }
  // Algunos planeados con HLTB para la previsión.
  for (let index = 0; index < 8; index++) {
    games.push({
      title: `Planned Game ${index + 1}`,
      planned: true,
      hltb: { main: 10 + index * 5 },
    });
  }
  return games;
};

test('capturas de la nueva Stats (Overview y You)', async () => {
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
    const archive = games.filter((game) => game.title.startsWith('Archive'));
    archive.forEach((game, index) => {
      seedSpendEvent(ctx, {
        gameId: game.id,
        amount: 9.99 + ((index * 13) % 50),
        occurredAt: new Date(2012 + (index % 15), (index * 5) % 12, 12),
      });
    });
    // Un segundo PC con unas sesiones medidas (filtro Device).
    const measured = games.find((game) => game.title === 'Measured Game 3')!;
    const playthroughId = (
      local.db.$client
        .prepare(`SELECT id FROM playthroughs WHERE gameId = ? AND syncDeleted IS NULL`)
        .get(measured.id) as { id: string }
    ).id;
    const laptop = asOtherDevice(ctx, { name: 'Laptop' });
    for (let n = 0; n < 6; n++) {
      const startedAt = new Date(2026, 9, 2 + n * 3, 21);
      laptop.seedSession({
        playthroughId,
        startedAt,
        endedAt: new Date(startedAt.getTime() + (1 + n * 0.4) * 3_600_000),
      });
    }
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

    const scrollShots = async (prefix: string): Promise<void> => {
      const scroller = window.locator('.afterplay-stats-screen').first();
      await scroller.waitFor();
      await window.waitForTimeout(1200);
      const { height, client } = await scroller.evaluate((el) => ({
        height: el.scrollHeight,
        client: el.clientHeight,
      }));
      const steps = Math.min(10, Math.ceil(height / (client * 0.85)));
      for (let index = 0; index < steps; index++) {
        await scroller.evaluate(
          (el, top) => el.scrollTo({ top, behavior: 'instant' as ScrollBehavior }),
          Math.round(index * client * 0.85),
        );
        await window.waitForTimeout(400);
        await window.screenshot({ path: join(OUT, `${prefix}-${index + 1}.png`) });
      }
    };

    for (const width of [1600, 1000]) {
      await app.evaluate(({ BrowserWindow }, size) => {
        for (const w of BrowserWindow.getAllWindows()) {
          if (w.isVisible()) w.setContentSize(size, 1000);
        }
      }, width);
      await goTo(window, '/stats');
      await scrollShots(`overview-all-${width}`);
      await window.getByRole('button', { name: '2026', exact: true }).first().click();
      await scrollShots(`overview-2026-${width}`);
      await goTo(window, '/stats?tab=you');
      await scrollShots(`you-${width}`);
      await goTo(window, '/stats?tab=compare');
      await window.waitForTimeout(600);
      await window.screenshot({ path: join(OUT, `compare-${width}.png`) });
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

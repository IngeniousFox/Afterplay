import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { _electron, test } from '@playwright/test';
import { openLocalDatabase } from '../../src/main/db/v2/connection';
import { createQueryContext } from '../../src/main/db/v2/queries/common/context';
import { asOtherDevice, seedUnlock } from '../../src/main/db/v2/queries/common/__tests__/fixtures';
import { goTo } from '../fixtures';
import { createSandbox, type SeedGame } from '../sandbox';
import { seedStatsCovers } from './statsOverviewCoverArt';

// CAPTURAS DE OVERVIEW › «WHEN YOU PLAYED» (A8, A1, A5, A3, H5) con una
// biblioteca SINTÉTICA de la forma de la real: logros con fecha fiable desde
// 2012 (tardes y fines de semana), sesiones medidas solo desde julio de 2026
// y un segundo PC (filtro Device). Nada personal.
//
//   npm run build
//   $env:SHOTS_SET='stats-when'; npx playwright test -c playwright.shots.config.ts stats-when

const SET = process.env.SHOTS_SET ?? 'stats-when';
const OUT = join(process.cwd(), 'docs', 'redesign', 'screens', SET);

const library = (): SeedGame[] => {
  const games: SeedGame[] = [];
  for (let index = 0; index < 12; index++) {
    games.push({
      title: `Archive Game ${String(index + 1).padStart(2, '0')}`,
      releaseYear: 2010 + index,
      playthroughs: [
        {
          manualHours: 20 + index * 3,
          events: [
            { type: 'started', at: new Date(2013 + index, 2, 3), precision: 'day' },
            { type: 'completed', at: new Date(2013 + index, 5, 18), precision: 'day' },
          ],
        },
      ],
    });
  }
  // Seis juegos medidos desde julio de 2026: noches entre semana, tardes de
  // fin de semana y algún maratón de sábado.
  for (let index = 0; index < 6; index++) {
    const sessions = Array.from({ length: 12 + index * 2 }, (_, n) => {
      const day = new Date(2026, 6, 4 + ((n * 5 + index * 3) % 130));
      const weekend = day.getDay() === 0 || day.getDay() === 6;
      const hour = weekend ? 15 + (n % 4) : 20 + (n % 3);
      return {
        at: new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, (n * 13) % 60),
        hours: weekend && n % 5 === 0 ? 4.5 : 0.6 + ((n * (index + 2)) % 7) * 0.3,
      };
    });
    games.push({
      title: `Measured Game ${index + 1}`,
      releaseYear: 2018 + index,
      playthroughs: [
        {
          events: [{ type: 'started', at: new Date(2026, 6, 4 + index), precision: 'day' }],
          sessions,
        },
      ],
    });
  }
  return games;
};

test('capturas de When you played', async () => {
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
    // Logros con fecha fiable desde 2012: sobre todo tardes de sábado y
    // noches entre semana, y unos pocos rescates sin fecha fiable.
    let position = 0;
    games.forEach((game, gameIndex) => {
      const year = 2012 + (gameIndex % 15);
      for (let n = 0; n < 40; n++) {
        const day = new Date(year, (n * 7 + gameIndex) % 12, 1 + ((n * 11) % 27));
        const weekend = day.getDay() === 6 || day.getDay() === 0;
        const hour = weekend ? 16 + (n % 4) : n % 6 === 0 ? 12 : 19 + (n % 4);
        seedUnlock(ctx, {
          gameId: game.id,
          apiName: `SHOT_${position++}`,
          unlockedAt: new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, n % 60),
          dateReliable: n % 13 !== 0,
        });
      }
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
    await seedStatsCovers(window, sandbox.userDataDir);
    await window.emulateMedia({ reducedMotion: 'reduce' });

    // De la cabecera del capítulo al enlace final, en pantallazos.
    const chapterShots = async (prefix: string): Promise<void> => {
      const scroller = window.locator('.afterplay-stats-screen').first();
      await scroller.waitFor();
      await window.locator('[data-insight="when-you-played.achievement-clock"]').waitFor();
      await window.waitForTimeout(800);
      const { start, end, client } = await scroller.evaluate((el) => {
        const heading = document.getElementById('stats-when-you-played')!;
        const link = document.querySelector('.afterplay-stats-sessions-link')!;
        const box = el.getBoundingClientRect();
        return {
          start: heading.getBoundingClientRect().top - box.top + el.scrollTop - 16,
          end: link.getBoundingClientRect().bottom - box.top + el.scrollTop + 24,
          client: el.clientHeight,
        };
      });
      const steps = Math.max(1, Math.ceil((end - start) / (client * 0.9)));
      for (let index = 0; index < steps; index++) {
        await scroller.evaluate(
          (el, top) => el.scrollTo({ top, behavior: 'instant' as ScrollBehavior }),
          Math.round(start + index * client * 0.9),
        );
        await window.waitForTimeout(350);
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
      // El año elegido sobrevive a la navegación: volver a «All time».
      await window.getByRole('button', { name: 'All time', exact: true }).first().click();
      await chapterShots(`when-all-${width}`);
      await window.getByRole('button', { name: '2026', exact: true }).first().click();
      await chapterShots(`when-2026-${width}`);
      // 2019 vive en «More years» (solo hay pestañas para los más recientes).
      const year2019 = window.getByRole('button', { name: '2019', exact: true }).first();
      if (!(await year2019.isVisible()))
        await window.getByRole('button', { name: /More years/ }).click();
      await year2019.click();
      await chapterShots(`when-2019-${width}`);
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

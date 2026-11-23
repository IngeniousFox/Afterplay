import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { _electron, test } from '@playwright/test';
import { cabinetLibrary, costsLibrary, seedFeats, seedPurchases } from '../costsCabinetFixture';
import { goTo } from '../fixtures';
import { createSandbox } from '../sandbox';
import { seedStatsCovers } from './statsCoverArt';

// CAPTURAS DE «WHAT IT COSTS» Y «THE CABINET» (Stats → You) a 1600 y a 1000 px,
// con la biblioteca sintética de costsCabinetFixture. Nada personal.
//
//   npm run build
//   $env:SHOTS_SET='stats-costs-cabinet'; npx playwright test -c playwright.shots.config.ts stats-costs-cabinet

const SET = process.env.SHOTS_SET ?? 'stats-costs-cabinet';
const OUT = join(process.cwd(), 'docs', 'redesign', 'screens', SET);

test('capturas de What it costs y The cabinet', async () => {
  test.setTimeout(240_000);
  mkdirSync(OUT, { recursive: true });
  const sandbox = await createSandbox({
    games: [...costsLibrary(), ...cabinetLibrary()],
    afterSeed: (ctx, gameIds) => {
      seedPurchases(ctx, gameIds);
      seedFeats(ctx, gameIds);
    },
  });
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
    await seedStatsCovers(sandbox, window);
    await window.emulateMedia({ reducedMotion: 'reduce' });

    for (const width of [1600, 1000]) {
      await app.evaluate(({ BrowserWindow }, size) => {
        for (const w of BrowserWindow.getAllWindows()) {
          if (w.isVisible()) w.setContentSize(size, 1000);
        }
      }, width);
      await goTo(window, '/stats?tab=you');
      for (const chapter of ['what-it-costs', 'cabinet']) {
        const heading = window.locator(`#stats-${chapter}`);
        await heading.waitFor();
        await heading.evaluate((el) => el.scrollIntoView({ block: 'start' }));
        await window.waitForTimeout(900);
        await window.screenshot({ path: join(OUT, `${chapter}-${width}-1.png`) });
        // La segunda mitad: en la vitrina, desde la primera tarjeta nueva (E3).
        if (chapter === 'cabinet') {
          await window
            .locator('[data-insight="cabinet.rarest-per-year"][data-insight-state="ready"]')
            .waitFor();
          await window
            .locator('[data-insight="cabinet.rarest-per-year"]')
            .evaluate((el) => el.scrollIntoView({ block: 'start' }));
        } else {
          await window
            .locator('.afterplay-stats-screen')
            .first()
            .evaluate((el) => el.scrollBy({ top: el.clientHeight * 0.8 }));
        }
        await window.waitForTimeout(900);
        await window.screenshot({ path: join(OUT, `${chapter}-${width}-2.png`) });
        // La última fila de la vitrina: E2 y E1, enteras.
        if (chapter === 'cabinet') {
          await window
            .locator('[data-insight="cabinet.achievement-rate"]')
            .evaluate((el) => el.scrollIntoView({ block: 'center' }));
          await window.waitForTimeout(900);
          await window.screenshot({ path: join(OUT, `${chapter}-${width}-3.png`) });
        }
      }
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

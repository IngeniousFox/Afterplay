import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { _electron, test, type Page } from '@playwright/test';
import { goTo } from '../fixtures';
import { createSandbox } from '../sandbox';
import { whatYouPlayedAfterSeed, whatYouPlayedLibrary } from '../whatYouPlayedFixture';

// CAPTURAS DE OVERVIEW › «WHAT YOU PLAYED» Y SU HERO (B1, F2, D3, G1 y H4 en
// los titulares) con una biblioteca SINTÉTICA de la forma de la real. Nada
// personal.
//
//   npm run build
//   $env:SHOTS_SET='stats-what'; npx playwright test -c playwright.shots.config.ts stats-what

const SET = process.env.SHOTS_SET ?? 'stats-what';
const OUT = join(process.cwd(), 'docs', 'redesign', 'screens', SET);

const CARDS = ['tag-fingerprint', 'platforms', 'in-game-spend', 'devices'];

test('capturas de What you played y del hero', async () => {
  test.setTimeout(240_000);
  mkdirSync(OUT, { recursive: true });
  const sandbox = await createSandbox({
    games: whatYouPlayedLibrary(),
    afterSeed: whatYouPlayedAfterSeed,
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
    let window: Page | undefined = app.windows().find((page) => page.url().includes('index.html'));
    while (!window) {
      const page = await app.waitForEvent('window', { timeout: 60_000 });
      if (page.url().includes('index.html')) window = page;
    }
    const page = window;
    await page.getByRole('link', { name: 'Home', exact: true }).waitFor({ state: 'visible' });
    await page.emulateMedia({ reducedMotion: 'reduce' });

    const shoot = async (prefix: string): Promise<void> => {
      const hero = page.locator('.afterplay-stats-hero');
      await hero.waitFor();
      await page.waitForTimeout(900);
      await hero.screenshot({ path: join(OUT, `${prefix}-hero.png`) });
      const heading = page.locator('#stats-what-you-played');
      await heading.evaluate((element) => element.scrollIntoView({ block: 'start' }));
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(OUT, `${prefix}-chapter.png`) });
      for (const id of CARDS) {
        const card = page.locator(`[data-insight="what-you-played.${id}"]`);
        if ((await card.count()) === 0) continue;
        await card.scrollIntoViewIfNeeded();
        await page.waitForTimeout(250);
        await card.screenshot({ path: join(OUT, `${prefix}-${id}.png`) });
      }
    };

    for (const width of [1600, 1000]) {
      await app.evaluate(({ BrowserWindow }, size) => {
        for (const w of BrowserWindow.getAllWindows()) {
          if (w.isVisible()) w.setContentSize(size, 1000);
        }
      }, width);
      await goTo(page, '/stats');
      await page.getByRole('button', { name: 'All time', exact: true }).first().click();
      await shoot(`all-${width}`);
      await page.getByRole('button', { name: '2026', exact: true }).first().click();
      await shoot(`2026-${width}`);
      const other = page.getByRole('button', { name: '2025', exact: true }).first();
      if ((await other.count()) > 0) {
        await other.click();
        await shoot(`2025-${width}`);
      }
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

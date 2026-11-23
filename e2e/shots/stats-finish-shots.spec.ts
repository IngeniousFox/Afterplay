import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { _electron, test, type ElectronApplication, type Page } from '@playwright/test';
import { openLocalDatabase } from '../../src/main/db/v2/connection';
import { createQueryContext } from '../../src/main/db/v2/queries/common/context';
import { seedSpendEvent } from '../../src/main/db/v2/queries/common/__tests__/fixtures';
import { goTo } from '../fixtures';
import { howYouFinishLibrary } from '../howYouFinishFixture';
import { createSandbox, type SandboxOptions } from '../sandbox';
import { DEFAULT_SEED } from '../seed';

// CAPTURAS DE «HOW YOU FINISH» (Stats › You, capítulo 5) con una biblioteca
// SINTÉTICA (e2e/howYouFinishFixture.ts) más compras inventadas para C10, a
// 1600 y a 1000 px, el desglose y el «How it's calculated» abiertos, y el
// capítulo sin muestra (el seed mínimo). Nada personal.
//
//   npm run build
//   $env:SHOTS_SET='stats-finish'; npx playwright test -c playwright.shots.config.ts stats-finish

const SET = process.env.SHOTS_SET ?? 'stats-finish';
const OUT = join(process.cwd(), 'docs', 'redesign', 'screens', SET);

const launch = async (
  options: SandboxOptions,
  seed?: (sandbox: Awaited<ReturnType<typeof createSandbox>>) => void,
): Promise<{ app: ElectronApplication; window: Page; cleanup: () => void }> => {
  const sandbox = await createSandbox(options);
  seed?.(sandbox);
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
  let window = app.windows().find((page) => page.url().includes('index.html'));
  while (!window) {
    const page = await app.waitForEvent('window', { timeout: 60_000 });
    if (page.url().includes('index.html')) window = page;
  }
  await window.getByRole('link', { name: 'Home', exact: true }).waitFor({ state: 'visible' });
  await window.emulateMedia({ reducedMotion: 'reduce' });
  return { app, window, cleanup: () => sandbox.cleanup() };
};

const setWidth = async (app: ElectronApplication, width: number): Promise<void> => {
  await app.evaluate(({ BrowserWindow }, size) => {
    for (const w of BrowserWindow.getAllWindows()) {
      if (w.isVisible()) w.setContentSize(size, 1000);
    }
  }, width);
};

/** Recorre el capítulo de arriba abajo, una captura por pantalla. */
const chapterShots = async (window: Page, prefix: string): Promise<void> => {
  const scroller = window.locator('.afterplay-stats-screen').first();
  const chapter = window.locator('[data-stats-chapter="how-you-finish"]');
  await chapter.waitFor();
  await window.waitForTimeout(800);
  const { top, height, client } = await scroller.evaluate((el) => {
    const section = el.querySelector('[data-stats-chapter="how-you-finish"]')!;
    const offset =
      section.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
    return { top: offset - 80, height: section.scrollHeight, client: el.clientHeight };
  });
  const steps = Math.min(8, Math.ceil(height / (client * 0.85)));
  for (let index = 0; index < steps; index++) {
    await scroller.evaluate(
      (el, y) => el.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior }),
      Math.round(top + index * client * 0.85),
    );
    await window.waitForTimeout(400);
    await window.screenshot({ path: join(OUT, `${prefix}-${index + 1}.png`) });
  }
};

test('capturas de How you finish', async () => {
  test.setTimeout(240_000);
  mkdirSync(OUT, { recursive: true });

  const full = await launch({ games: howYouFinishLibrary() }, (sandbox) => {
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
        .prepare(`SELECT id, title FROM games WHERE syncDeleted IS NULL ORDER BY title`)
        .all() as { id: string; title: string }[];
      // Compras inventadas: los largos, más caros (C10).
      games
        .filter((game) => game.title.startsWith('Archive Run'))
        .forEach((game, index) => {
          seedSpendEvent(ctx, {
            gameId: game.id,
            amount: [3.99, 9.99, 19.99, 39.99][index % 4]! + (index % 3),
            occurredAt: new Date(2013 + (index % 12), (index * 5) % 12, 12),
          });
        });
    } finally {
      local.close();
    }
  });
  try {
    const { app, window } = full;
    for (const width of [1600, 1000]) {
      await setWidth(app, width);
      await goTo(window, '/stats?tab=you');
      await chapterShots(window, `finish-${width}`);
    }
    // El «How it's calculated» de C1 y el desglose de C2, a 1600.
    await setWidth(app, 1600);
    await goTo(window, '/stats?tab=you');
    const c1 = window.locator('[data-insight="how-you-finish.survival"]');
    await c1.scrollIntoViewIfNeeded();
    await c1.locator('.afterplay-insight-how').click();
    await window.waitForTimeout(400);
    await window.screenshot({ path: join(OUT, 'finish-how-calculated.png') });
    await window.keyboard.press('Escape');
    const c2 = window.locator('[data-insight="how-you-finish.pace"]');
    await c2.scrollIntoViewIfNeeded();
    await c2.locator('.afterplay-insight-drilldown').click();
    await window.waitForTimeout(600);
    await window.screenshot({ path: join(OUT, 'finish-drilldown.png') });
  } finally {
    await full.app.close().catch(() => {});
    full.cleanup();
  }

  const empty = await launch({ games: DEFAULT_SEED });
  try {
    await setWidth(empty.app, 1600);
    await goTo(empty.window, '/stats?tab=you');
    await chapterShots(empty.window, 'finish-empty-1600');
  } finally {
    await empty.app.close().catch(() => {});
    empty.cleanup();
  }
});

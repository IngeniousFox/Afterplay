import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
// SINTÉTICA (e2e/howYouFinishFixture.ts) más compras inventadas para C10 y
// carátulas SVG generadas aquí (C1, C2, C6), a
// 1600 y a 1000 px, el desglose y el «How it's calculated» abiertos, y el
// capítulo sin muestra (el seed mínimo). Nada personal.
//
//   npm run build
//   $env:SHOTS_SET='stats-finish'; npx playwright test -c playwright.shots.config.ts stats-finish

const SET = process.env.SHOTS_SET ?? 'stats-finish';
const OUT = join(process.cwd(), 'docs', 'redesign', 'screens', SET);

// Carátulas sintéticas (SVG en la caché de imágenes del sandbox, sin red):
// las tarjetas con portadas se juzgan con algo más que el icono genérico.
const PALETTE: [string, string][] = [
  ['#3a1f14', '#120806'],
  ['#14303a', '#061015'],
  ['#2d3a1d', '#0e140a'],
  ['#3a1d33', '#140a12'],
  ['#1d243a', '#0a0c14'],
  ['#3a2f1d', '#14100a'],
];

const coverSvg = (label: string, colors: [string, string]): string =>
  [
    '<svg xmlns="http://www.w3.org/2000/svg" width="264" height="374" viewBox="0 0 264 374">',
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1]}"/></linearGradient></defs>`,
    '<rect width="264" height="374" fill="url(#g)"/>',
    '<circle cx="170" cy="150" r="80" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="3"/>',
    '<path d="M48 374 L128 0 L142 0 L62 374 Z" fill="rgba(255,240,220,.4)"/>',
    `<text x="20" y="336" font-family="Impact, 'Arial Narrow', sans-serif" font-size="64" fill="rgba(255,240,220,.94)">${label}</text>`,
    '</svg>',
  ].join('');

type Sqlite = ReturnType<typeof openLocalDatabase>['db']['$client'];

const seedCovers = (userDataDir: string, sqlite: Sqlite): void => {
  const dir = join(userDataDir, 'covers');
  mkdirSync(dir, { recursive: true });
  const games = sqlite
    .prepare(`SELECT id, title FROM games WHERE syncDeleted IS NULL ORDER BY title`)
    .all() as { id: string; title: string }[];
  games.forEach((game, index) => {
    const slug = game.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const url = `https://images.example.invalid/shots/covers/${slug}.svg`;
    const label = game.title.replace(/^(Archive|Measured) Run /, '#').slice(0, 7);
    writeFileSync(
      join(dir, `${createHash('sha256').update(url).digest('hex')}.svg`),
      coverSvg(label, PALETTE[index % PALETTE.length]!),
    );
    sqlite.prepare('UPDATE game_metadata SET coverUrl = ? WHERE gameId = ?').run(url, game.id);
  });
};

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
      seedCovers(sandbox.userDataDir, local.db.$client);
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

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { openLocalDatabase } from '../../src/main/db/v2/connection';
import { createQueryContext } from '../../src/main/db/v2/queries/common/context';
import {
  seedCatalog,
  seedEmulator,
  seedSession,
  seedStateEvent,
  seedUnlock,
} from '../../src/main/db/v2/queries/common/__tests__/fixtures';
import { gameIdOf, goTo, type Route } from '../fixtures';
import { createSandbox, type Sandbox, type SeedGame } from '../sandbox';

// CAPTURAS DEL DIARIO DE SESIONES (la pestaña Sessions).
//
// Biblioteca desechable con meses de historial (varios juegos, arte pintado,
// notas, logros colgados de sesiones, un juego terminado, el recap de un mes y
// sesiones de emulador pendientes), y otra vacía. Captura la pantalla a 1600,
// 2000 y 1000 px, con y sin sesión en marcha, filtrada por juego y por día.
//
//   npm run build
//   $env:SHOTS_SET='sessions'; npx playwright test -c playwright.shots.config.ts sessions-diary

const SET = process.env.SHOTS_SET ?? 'sessions';
const OUT = join(process.cwd(), 'docs', 'redesign', 'screens', SET);

const svgArt = (title: string, width: number, height: number, colors: [string, string]): string =>
  [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1]}"/></linearGradient></defs>`,
    `<rect width="${width}" height="${height}" fill="url(#g)"/>`,
    ...Array.from(
      { length: 9 },
      (_, ring) =>
        `<circle cx="${width * 0.62}" cy="${height * 0.42}" r="${18 + ring * Math.min(width, height) * 0.07}" fill="none" stroke="rgba(255,255,255,.13)" stroke-width="2"/>`,
    ),
    title
      ? `<text x="${width * 0.08}" y="${height * 0.9}" font-family="Impact, 'Arial Narrow', sans-serif" font-size="${Math.round(Math.min(width / 7, height / 4))}" fill="rgba(255,240,220,.94)">${title}</text>`
      : '',
    '</svg>',
  ].join('');

const slugOf = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '-');

const seedArt = (
  sandbox: Sandbox,
  kind: 'covers' | 'heroes',
  slug: string,
  svg: string,
): string => {
  const url = `https://images.example.invalid/shots/${kind}/${slug}.svg`;
  const dir = join(sandbox.userDataDir, kind);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${createHash('sha256').update(url).digest('hex')}.svg`), svg);
  return url;
};

const launch = async (sandbox: Sandbox): Promise<{ app: ElectronApplication; window: Page }> => {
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
  // La ventana nace oculta: hasta que se revela, setContentSize no la alcanza.
  await expect
    .poll(() =>
      app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.isVisible())),
    )
    .toBe(true);
  return { app, window };
};

const resizeTo = async (
  app: ElectronApplication,
  window: Page,
  width: number,
  height: number,
): Promise<void> => {
  // Se reintenta: recién revelada, la ventana a veces ignora el primer cambio.
  for (let attempt = 0; attempt < 5; attempt++) {
    await app.evaluate(
      ({ BrowserWindow }, size) => {
        for (const w of BrowserWindow.getAllWindows()) {
          if (!w.isVisible()) continue;
          if (w.isMaximized()) w.unmaximize();
          w.setContentSize(size.width, size.height);
        }
      },
      { width, height },
    );
    const done = await window
      .waitForFunction((w) => globalThis.innerWidth === w, width, { timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (done) return;
  }
  throw new Error(`The window never reached ${width}px`);
};

// El scroller de Sessions: el antepasado con scroll del h1.
const scrollSessions = (window: Page, top: number): Promise<void> =>
  window.evaluate((y) => {
    let node: HTMLElement | null = document.querySelector('h1');
    while (
      node &&
      !(node.scrollHeight > node.clientHeight && getComputedStyle(node).overflowY === 'auto')
    ) {
      node = node.parentElement;
    }
    node?.scrollTo({ top: y });
  }, top);

const GAMES: [string, [string, string]][] = [
  ['Hollow Knight', ['#1d2a3a', '#0b0f16']],
  ['Clair Obscur', ['#3a1a1a', '#120708']],
  ['Terraria', ['#1f3a22', '#0a140c']],
  ['Celeste', ['#3a1d33', '#140a12']],
  ['Outer Wilds', ['#3a2f1d', '#14100a']],
  ['Balatro', ['#1d3a35', '#0a1412']],
];

test('capturas del diario de Sesiones', async () => {
  test.setTimeout(300_000);
  mkdirSync(OUT, { recursive: true });

  const now = new Date();
  const at = (days: number, hour: number, minute = 0): Date =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, hour, minute, 0);

  const games: SeedGame[] = GAMES.map(([title]) => ({
    title,
    releaseYear: 2020,
    playthroughs: [{ events: [{ type: 'started', at: at(160, 12), precision: 'day' }] }],
  }));
  games.push({ title: 'Shot Super Metroid', isEmulated: true, steamAppId: null });
  const sandbox = await createSandbox({ games });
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
    const sqlite = ctx.db.$client;
    const playthroughOf = (title: string): string =>
      (
        sqlite
          .prepare('SELECT id FROM playthroughs WHERE gameId = ? LIMIT 1')
          .get(gameIdOf(sandbox, title)) as { id: string }
      ).id;

    // Cinco meses de historial: casi cada día una o varias sesiones, con un
    // reparto que cambia de juego con las semanas y horas de tarde y noche.
    // Determinista: una semilla fija, no Math.random.
    let state = 7;
    const rand = (): number => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return state / 2147483648;
    };
    const sessionIds: { id: string; title: string; days: number }[] = [];
    for (let days = 150; days >= 1; days--) {
      if (rand() < 0.28) continue;
      const count = 1 + Math.floor(rand() * 2.4);
      let hour = 10 + Math.floor(rand() * 9);
      for (let index = 0; index < count && hour < 24; index++) {
        const weekly = Math.floor(days / 21) % GAMES.length;
        const pick = rand() < 0.6 ? weekly : Math.floor(rand() * GAMES.length);
        const title = GAMES[pick][0];
        const minutes = 20 + Math.floor(rand() * 200);
        const startedAt = at(days, hour, Math.floor(rand() * 50));
        const id = seedSession(ctx, {
          playthroughId: playthroughOf(title),
          startedAt,
          endedAt: new Date(startedAt.getTime() + minutes * 60_000),
        });
        sessionIds.push({ id, title, days });
        hour += Math.ceil(minutes / 60) + 1;
      }
    }

    // Notas en algunas sesiones recientes.
    const notes = [
      'Beat the Mantis Lords on the third try. Next: the Soul Sanctum.',
      'Reached the flooded cliffs. Need to upgrade the Lumière blade first.',
      'Built the hellevator. Hardmode tomorrow.',
    ];
    for (const [index, note] of notes.entries()) {
      const target = sessionIds.at(-1 - index * 2);
      if (target) sqlite.prepare('UPDATE sessions SET note = ? WHERE id = ?').run(note, target.id);
    }

    // Logros colgados de tres sesiones recientes.
    for (const target of sessionIds.slice(-6, -3)) {
      const gameId = gameIdOf(sandbox, target.title);
      const existing = sqlite
        .prepare("SELECT id FROM achievement_catalogs WHERE gameId = ? AND source = 'steam'")
        .get(gameId) as { id: string } | undefined;
      if (!existing) {
        seedCatalog(ctx, {
          gameId,
          items: [
            { apiName: 'SHOT_1', displayName: 'Sample feat one', globalPercent: 12 },
            { apiName: 'SHOT_2', displayName: 'Sample feat two', globalPercent: 3.1 },
          ],
        });
      }
      for (const apiName of ['SHOT_1', 'SHOT_2']) {
        seedUnlock(ctx, {
          gameId,
          apiName,
          sessionId: target.id,
          playthroughId: playthroughOf(target.title),
          unlockedAt: at(target.days, 23),
        });
      }
    }

    // Un juego terminado hace unos días.
    const beaten = sessionIds.findLast((entry) => entry.days >= 3 && entry.title === 'Celeste');
    if (beaten) {
      seedStateEvent(ctx, {
        playthroughId: playthroughOf('Celeste'),
        type: 'completed',
        occurredAt: at(beaten.days, 23, 30),
        datePrecision: 'day',
      });
    }

    // El recap del mes pasado: "Your <month> story is ready".
    const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const scopeKey = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}`;
    ctx.store.create('generated_memories', {
      id: `month:${scopeKey}`,
      scopeType: 'month',
      scopeKey,
      payload: {
        headline: 'A month of short evenings and one very long weekend',
        narrative: 'Sample recap for the screenshots.',
        highlights: [],
        closingLine: 'Sample closing line.',
      },
      sourceHash: 'shots',
      model: 'shots',
      promptVersion: 1,
      createdAt: now,
    });

    // Dos sesiones de emulador sin asignar (la bandeja de pendientes).
    const retroArch = seedEmulator(ctx, { name: 'RetroArch' });
    const ago = (minutes: number): Date => new Date(Date.now() - minutes * 60_000);
    seedSession(ctx, {
      emulatorId: retroArch,
      startedAt: ago(26 * 60),
      endedAt: ago(26 * 60 - 65),
    });
    seedSession(ctx, {
      emulatorId: retroArch,
      startedAt: ago(50 * 60),
      endedAt: ago(50 * 60 - 38),
    });
  } finally {
    local.close();
  }

  const art = GAMES.map(([title, colors]) => ({
    title,
    coverUrl: seedArt(
      sandbox,
      'covers',
      slugOf(title),
      svgArt(title.split(' ')[0], 264, 374, colors),
    ),
    heroUrl: seedArt(sandbox, 'heroes', slugOf(title), svgArt('', 960, 310, colors)),
  }));

  const { app, window } = await launch(sandbox);
  try {
    for (const { title, coverUrl, heroUrl } of art) {
      await window.evaluate(({ id, patch }) => globalThis.api.games.update(id as never, patch), {
        id: gameIdOf(sandbox, title),
        patch: { coverUrl, heroUrl },
      });
    }
    await window.reload();
    await window.getByRole('link', { name: 'Home', exact: true }).waitFor({ state: 'visible' });

    const shot = async (name: string): Promise<void> => {
      await window.mouse.move(2, 2);
      await window.waitForTimeout(1600);
      await window.screenshot({ path: join(OUT, `${name}.png`) });
    };

    for (const [width, height] of [
      [1600, 1000],
      [2000, 1100],
      [1000, 700],
    ] as [number, number][]) {
      await resizeTo(app, window, width, height);
      await goTo(window, '/home');
      await goTo(window, '/sessions');
      await shot(`sessions-${width}`);
      await scrollSessions(window, height - 120);
      await shot(`sessions-${width}-2`);
      await scrollSessions(window, 2 * (height - 120));
      await shot(`sessions-${width}-3`);
      await scrollSessions(window, 0);
    }

    // Una sesión en marcha: la cabecera viva con cronómetro y VU.
    await resizeTo(app, window, 1600, 1000);
    const live = await window.evaluate(
      (id) => globalThis.api.sessions.startForGame(id as never),
      gameIdOf(sandbox, 'Hollow Knight'),
    );
    for (const [width, height] of [
      [1600, 1000],
      [2000, 1100],
      [1000, 700],
    ] as [number, number][]) {
      await resizeTo(app, window, width, height);
      await goTo(window, '/home');
      await goTo(window, '/sessions');
      await shot(`sessions-live-${width}`);
    }
    if (live) {
      await window.evaluate((id) => globalThis.api.sessions.close(id, new Date()), live.id);
    }

    // Filtrada por un juego y por el mes, y luego un día del calendario.
    await resizeTo(app, window, 1600, 1000);
    await goTo(window, `/sessions?game=${gameIdOf(sandbox, 'Clair Obscur')}&period=month` as Route);
    await shot('sessions-filtered-game');
    await goTo(window, '/sessions');
    await window.waitForTimeout(800);
    // Un día jugado que no sea hoy (hoy solo tiene la sesión de un segundo).
    const played = window
      .getByRole('region', { name: 'Activity calendar' })
      .getByRole('button', { name: /session/ });
    await played.nth(Math.max(0, (await played.count()) - 2)).click();
    await shot('sessions-filtered-day');
    await window.getByRole('button', { name: /All games/ }).click();
    await window.keyboard.type('cel');
    await shot('sessions-game-picker');
    await window.keyboard.press('Escape');
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

test('captura del diario de Sesiones vacío', async () => {
  test.setTimeout(120_000);
  mkdirSync(OUT, { recursive: true });
  const sandbox = await createSandbox({ games: [{ title: 'Shot Untouched', releaseYear: 2024 }] });
  const { app, window } = await launch(sandbox);
  try {
    for (const [width, height] of [
      [1600, 1000],
      [1000, 700],
    ] as [number, number][]) {
      await resizeTo(app, window, width, height);
      await goTo(window, '/sessions');
      await window.waitForTimeout(1500);
      await window.screenshot({ path: join(OUT, `sessions-empty-${width}.png`) });
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

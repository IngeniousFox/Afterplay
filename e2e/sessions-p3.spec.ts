import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { goTo } from './fixtures';
import { createSandbox, DISPLAY_ARGS, type Sandbox } from './sandbox';
import type { GameId } from '../src/shared/entityIds';

// LA BIBLIOTECA DE CASOS LÍMITE (P3 de la prueba a fondo: 29 juegos, 928
// sesiones, una sesión abierta en OTRO-PC que nunca dio señal, horas apuntadas
// a mano con día, mes y año, una sesión de emulador sin asignar, una medida de
// 0 s y un juego con dos partidas en curso). La escribe una vez el generador de
// personas con «hoy» = ayer (nada cae en el futuro, sea la hora que sea) y se
// presenta con el PC del sandbox como «este PC». Blinda P3-H2, H3, H4, H8, H9
// (45-p3-hallazgos.md). Las fechas de P3 son absolutas salvo la sesión abierta.

test.describe.configure({ mode: 'serial' });

const MACHINE_ID = '7c0ffee0-2e2e-4a11-9a2a-000000000003';

let generated: { dir: string; db: string } | null = null;

const keyOfToday = (offset: number): string => {
  const day = new Date();
  day.setDate(day.getDate() + offset);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
};

const p3Database = (): string => {
  if (generated) return generated.db;
  const dir = mkdtempSync(join(tmpdir(), 'afterplay-e2e-'));
  const out = join(dir, 'p3');
  const result = spawnSync(
    process.execPath,
    [
      join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs'),
      join('scripts', 'playtest', 'generador', 'generar.ts'),
      'p3',
      '--hoy',
      keyOfToday(-1),
      '--zona',
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      '--equipo',
      MACHINE_ID,
      '--nombre-equipo',
      'E2E-PC',
      '--sin-oraculo',
      '--salida',
      out,
    ],
    { cwd: process.cwd(), encoding: 'utf8', timeout: 120_000 },
  );
  const db = join(out, 'Afterplay2.db');
  if (!existsSync(db)) {
    throw new Error(`the P3 generator wrote no database:\n${result.stdout}\n${result.stderr}`);
  }
  generated = { dir, db };
  return db;
};

test.afterAll(() => {
  if (generated) rmSync(generated.dir, { recursive: true, force: true });
});

const p3Sandbox = async (): Promise<Sandbox> => {
  const sandbox = await createSandbox({ games: [] });
  const machineFile = join(sandbox.userDataDir, 'machine-saves.json');
  const machine = JSON.parse(readFileSync(machineFile, 'utf-8')) as { machineId: string };
  machine.machineId = MACHINE_ID;
  writeFileSync(machineFile, `${JSON.stringify(machine, null, 2)}\n`);
  const db = p3Database();
  for (const suffix of ['-wal', '-shm']) rmSync(`${sandbox.dbPath}${suffix}`, { force: true });
  copyFileSync(db, sandbox.dbPath);
  return sandbox;
};

const launch = async (sandbox: Sandbox): Promise<{ app: ElectronApplication; window: Page }> => {
  const app = await _electron.launch({
    args: [join(process.cwd(), 'out', 'main', 'index.js'), ...DISPLAY_ARGS],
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
  return { app, window };
};

const gameId = (window: Page, title: string): Promise<GameId> =>
  window.evaluate(async (wanted) => {
    const games = await globalThis.api.games.getAll();
    const found = games.find((game) => game.title === wanted);
    if (!found) throw new Error(`no game ${wanted}`);
    return found.id;
  }, title);

test('Sessions on the edge-case library: the open session of another PC, hand hours and the pending session (P3-H2, H3, H4)', async () => {
  test.setTimeout(300_000);
  const sandbox = await p3Sandbox();
  const { app, window } = await launch(sandbox);
  try {
    await goTo(window, '/sessions');
    await window.getByRole('radio', { name: 'All time' }).click();
    const played = window.locator('[data-figure="Played"]');
    // P3-H3/H4: what is inside «Played» besides sessions, said whole.
    await expect(played.locator('[data-figure-detail]')).toHaveText(
      'incl. 197h logged by hand and 45m not linked to a game yet',
    );
    // P3-H2: the open session of OTRO-PC never beat, so it adds nothing:
    // 7,486,319 s of sessions + 197h by hand + 45m pending = 2,277h 16m 59s.
    await expect(played.locator('[data-value]')).toHaveAttribute('data-value', '2,277h 17m');
    // P3-H3: the brightest day is a day of play, not a day with 150h typed on it.
    // (Sessions 2.0: the days worth a look live in «Jump to a day».)
    await window.locator('[data-jump-menu]').click();
    await expect(window.locator('[data-say="Brightest day"]').first()).toContainText('42h 13m');
    await window.keyboard.press('Escape');
    // P3-H3: March 2024 counts its sessions, as Stats does, and says the rest.
    await expect(window.locator('[data-far-month="2024-03"]')).toContainText(
      '71h 53m across 31 days; plus 150h logged by hand',
    );
    // P3-H4: July 2025 and «Played» count the emulator session alike, said.
    await expect(window.locator('[data-far-month="2025-07"]')).toContainText(
      '72h 8m across 31 days, incl. 45m not linked to a game yet',
    );
    // P3-H2: in the diary it is still open on OTRO-PC, seen last when it started.
    const open = window.locator('[data-diary] [data-session][data-live]', {
      hasText: 'Still open on OTRO-PC',
    });
    await expect(open).toHaveCount(1);
    // It started yesterday at 10:00 and never beat: seen last then.
    await expect(open).toContainText(/last seen on \d{1,2} \w{3} \d{4} at 10:00/);
    await expect(open).toContainText('0m');
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

test('game pages on the edge-case library: a 0 s session and two playthroughs in progress (P3-H8, H9)', async () => {
  test.setTimeout(240_000);
  const sandbox = await p3Sandbox();
  const { app, window } = await launch(sandbox);
  try {
    // P3-H8: a measured session of 0 s was not written down by hand.
    await goTo(window, `/games/${await gameId(window, 'Q')}`);
    const slot = window.locator('[data-overview-slot="when-you-played-it"]');
    await expect(slot).toContainText('Its timed sessions add up to less than a second');
    await expect(slot).not.toContainText('written down by hand');

    // P3-H9: the current playthrough is the one created later, for the label,
    // its dates and the merge alike.
    await goTo(window, `/games/${await gameId(window, 'Two Fronts')}`);
    await expect(window.getByRole('button', { name: /^Merge into Playthrough 2/ })).toBeVisible();
    const second = window.getByRole('button', { name: /^#2/ });
    await expect(second).toHaveAttribute('aria-pressed', 'true');
    await expect(window.locator('[data-status-static]')).toHaveCount(0);
    await window.getByRole('button', { name: /^#1/ }).click();
    await expect(window.locator('[data-status-static]')).toContainText(
      'A status change goes to the current playthrough, #2.',
    );
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

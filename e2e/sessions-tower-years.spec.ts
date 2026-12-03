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
import {
  _electron,
  expect,
  test,
  type ElectronApplication,
  type Locator,
  type Page,
} from '@playwright/test';
import { createSandbox, DISPLAY_ARGS, type Sandbox } from './sandbox';

// UNA BIBLIOTECA DE AÑOS (P2 de la prueba a fondo: 420 juegos, 60 en el Plan,
// ~5.300 sesiones, tres equipos, 11 pendientes de emulador) sobre la que se
// blindan los hallazgos de 44-varios-anos-hallazgos.md que son de Sessions,
// Home, el Plan y el arranque. La base la escribe UNA vez el generador de
// personas (scripts/playtest/generador, ~4 s) con «hoy» = ayer, así nada de
// lo que siembra cae en el futuro sea la hora que sea, y presentando al PC del
// sandbox como «este PC»; cada prueba la copia a su sandbox.
//
// Las cifras de rendimiento que mide (nodos, días cargados, tiempos de
// arranque) salen en la consola del informe: son de la máquina que lo corre.

test.describe.configure({ mode: 'serial' });

let generated: { dir: string; db: string } | null = null;

const keyOfToday = (offset: number): string => {
  const day = new Date();
  day.setDate(day.getDate() + offset);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
};

/** La base de P2 para el id de máquina `deviceId` (una vez por pasada). */
const p2Database = (deviceId: string): string => {
  if (generated) return generated.db;
  // The sandbox's own prefix: the pretest cleanup sweeps it if a run dies.
  const dir = mkdtempSync(join(tmpdir(), 'afterplay-e2e-'));
  const out = join(dir, 'p2');
  const result = spawnSync(
    process.execPath,
    [
      join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs'),
      join('scripts', 'playtest', 'generador', 'generar.ts'),
      'p2',
      '--hoy',
      keyOfToday(-1),
      '--zona',
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      '--equipo',
      deviceId,
      '--nombre-equipo',
      'E2E-PC',
      '--salida',
      out,
    ],
    { cwd: process.cwd(), encoding: 'utf8', timeout: 120_000 },
  );
  const db = join(out, 'Afterplay2.db');
  if (!existsSync(db)) {
    throw new Error(`the P2 generator wrote no database:\n${result.stdout}\n${result.stderr}`);
  }
  generated = { dir, db };
  return db;
};

test.afterAll(() => {
  if (generated) rmSync(generated.dir, { recursive: true, force: true });
});

type Years = { sandbox: Sandbox; deviceId: string };

/** «This PC» of the multi-year library, in every sandbox of this file. */
const YEARS_MACHINE_ID = '7c0ffee0-2e2e-4a11-9a2a-000000000002';

/** Un sandbox con la base de P2 dentro, presentado como su «este PC». */
const yearsSandbox = async (): Promise<Years> => {
  const sandbox = await createSandbox({ games: [] });
  // The base is written once for one machine id: every sandbox takes that id
  // (each sandbox invents its own, and a different one would see an empty PC).
  const machineFile = join(sandbox.userDataDir, 'machine-saves.json');
  const machine = JSON.parse(readFileSync(machineFile, 'utf-8')) as { machineId: string };
  machine.machineId = YEARS_MACHINE_ID;
  writeFileSync(machineFile, `${JSON.stringify(machine, null, 2)}\n`);
  const db = p2Database(YEARS_MACHINE_ID);
  for (const suffix of ['-wal', '-shm']) rmSync(`${sandbox.dbPath}${suffix}`, { force: true });
  copyFileSync(db, sandbox.dbPath);
  return { sandbox, deviceId: YEARS_MACHINE_ID };
};

const launch = async (
  sandbox: Sandbox,
  onStdout?: (line: string) => void,
): Promise<{ app: ElectronApplication; window: Page }> => {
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
  if (onStdout) {
    app.process().stdout?.on('data', (chunk: Buffer) => {
      for (const line of chunk.toString().split(/\r?\n/)) if (line.trim()) onStdout(line);
    });
  }
  let window = app.windows().find((page) => page.url().includes('index.html'));
  while (!window) {
    const page = await app.waitForEvent('window', { timeout: 60_000 });
    if (page.url().includes('index.html')) window = page;
  }
  await window.getByRole('link', { name: 'Home', exact: true }).waitFor({ state: 'visible' });
  await window.emulateMedia({ reducedMotion: 'reduce' });
  return { app, window };
};

/** Una pestaña de la barra de arriba (un clic de verdad: navegación nueva, no «atrás»). */
const navLink = (window: Page, name: string): Locator =>
  // «Sessions» lleva al lado la cuenta de pendientes («Sessions 11»).
  window.getByRole('link', { name: new RegExp(`^${name}(\\s|$)`) }).first();

type DiaryLoad = {
  nodes: number;
  days: number;
  sessions: number;
  oldestDay: string | null;
  rendered: number;
};

/** Lo que hay montado en el diario de Sessions y en el documento entero. */
const diaryLoad = (window: Page): Promise<DiaryLoad> =>
  window.evaluate(() => {
    const diary = document.querySelector('[data-diary]');
    const days = [...(diary?.querySelectorAll<HTMLElement>('[data-diary-day]') ?? [])];
    return {
      nodes: document.querySelectorAll('*').length,
      days: days.length,
      sessions: diary?.querySelectorAll('[data-session]').length ?? 0,
      oldestDay: days.at(-1)?.dataset.diaryDay ?? null,
      // Los días que de verdad se maquetan y pintan (content-visibility).
      // (lo que se salta es lo de DENTRO del día, no la caja del día).
      rendered: days.filter(
        (day) =>
          day
            .querySelector('header')
            ?.checkVisibility({ contentVisibilityAuto: true } as CheckVisibilityOptions) ?? false,
      ).length,
    };
  });

const openSessions = async (window: Page): Promise<void> => {
  await navLink(window, 'Sessions').click();
  await expect(window.locator('[data-diary] [data-diary-day]').first()).toBeVisible({
    timeout: 30_000,
  });
  // Lo que pida el diario por sí solo ya ha llegado.
  await window.waitForTimeout(800);
};

test('Sessions starts every visit with the same diary, and lets go of what it loaded (P2-H2, P2-H17)', async () => {
  test.setTimeout(300_000);
  const { sandbox } = await yearsSandbox();
  const { app, window } = await launch(sandbox);
  try {
    await openSessions(window);
    const first = await diaryLoad(window);
    console.log(`[P2-H2] first visit: ${JSON.stringify(first)}`);
    expect(first.days).toBeGreaterThan(0);

    // Settings and back, again and again: before the fix each visit added one
    // more stretch of the diary (8,808 → 115,324 nodes in 25 visits).
    const visits: DiaryLoad[] = [];
    for (let visit = 0; visit < 6; visit++) {
      await navLink(window, 'Library').click();
      await expect(window.locator('[data-diary]')).toHaveCount(0);
      await openSessions(window);
      visits.push(await diaryLoad(window));
    }
    console.log(`[P2-H2] next visits: ${JSON.stringify(visits)}`);
    for (const visit of visits) {
      expect(visit.days).toBe(first.days);
      expect(visit.sessions).toBe(first.sessions);
      expect(visit.oldestDay).toBe(first.oldestDay);
      expect(visit.nodes).toBeLessThan(first.nodes * 1.1);
    }

    // Asking for more in THIS visit loads more… (Sessions 2.0: one scroll for
    // the whole screen, the diary has none of its own).
    const page = window.locator('[data-sessions-building]');
    for (let step = 0; step < 4; step++) {
      await page.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));
      await window.waitForTimeout(700);
    }
    const scrolled = await diaryLoad(window);
    console.log(`[P2-H2] after scrolling the diary: ${JSON.stringify(scrolled)}`);
    expect(scrolled.days).toBeGreaterThan(first.days);
    // …and only the days near the view are laid out and painted (P2-H17).
    expect(scrolled.rendered).toBeLessThan(scrolled.days);

    // …and the next visit starts again from the first stretch.
    await navLink(window, 'Library').click();
    await expect(window.locator('[data-diary]')).toHaveCount(0);
    await openSessions(window);
    const again = await diaryLoad(window);
    console.log(`[P2-H2] visit after scrolling: ${JSON.stringify(again)}`);
    expect(again.days).toBe(first.days);
    expect(again.oldestDay).toBe(first.oldestDay);
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// V19-M2-5 and V19-M2-B: scrolling the diary marks the building's floor only
// when the top day changes, and «Back» from a game page puts the diary on the
// same day at the same offset (not six days lower).
test('the diary scrolls with few updates and «Back» returns to the same day (V19-M2-5, V19-M2-B)', async () => {
  test.setTimeout(300_000);
  const { sandbox } = await yearsSandbox();
  const { app, window } = await launch(sandbox);
  try {
    await openSessions(window);
    const diary = window.locator('[data-diary]');
    // Sessions 2.0: the screen scrolls once; the diary has no scroll of its own.
    const page = window.locator('[data-sessions-building]');
    // Load a few stretches so there is a long diary to scroll.
    for (let step = 0; step < 3; step++) {
      await page.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));
      await window.waitForTimeout(700);
    }
    await page.evaluate((element) => element.scrollTo({ top: 0 }));
    await window.waitForTimeout(300);

    // A scripted scroll: count the floor marks that move and the frames.
    const result = await window.evaluate(async () => {
      const list = document.querySelector<HTMLElement>('[data-sessions-building]')!;
      let markChanges = 0;
      const observer = new MutationObserver((records) => {
        for (const record of records) if (record.attributeName === 'data-marked') markChanges += 1;
      });
      observer.observe(document.body, {
        subtree: true,
        attributes: true,
        attributeFilter: ['data-marked'],
      });
      const tops = new Set<string>();
      const frames: number[] = [];
      let last = performance.now();
      for (let step = 0; step < 120; step++) {
        list.scrollTop += 60;
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const now = performance.now();
        frames.push(now - last);
        last = now;
        const marked = document.querySelector<HTMLElement>('[data-floor][data-marked]');
        if (marked?.dataset.floor) tops.add(marked.dataset.floor);
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
      observer.disconnect();
      frames.sort((a, b) => a - b);
      return {
        markChanges,
        distinctTops: tops.size,
        p95: frames[Math.floor(frames.length * 0.95)] ?? 0,
      };
    });
    console.log(`[V19-M2-B] scripted scroll: ${JSON.stringify(result)}`);
    // Each new top day moves the mark off one floor and onto another: two
    // attribute changes per day at most, never one per scroll event.
    expect(result.markChanges).toBeLessThanOrEqual(result.distinctTops * 2 + 2);
    expect(result.markChanges).toBeLessThan(120);

    // Where the diary is: the day at the top of the screen and how far into it.
    const whereIs = (): Promise<{ key: string; offset: number }> =>
      page.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const days = [...element.querySelectorAll<HTMLElement>('[data-diary] [data-diary-day]')];
        const day = days.find((entry) => entry.getBoundingClientRect().bottom > box.top + 4)!;
        return { key: day.dataset.diaryDay!, offset: box.top - day.getBoundingClientRect().top };
      });
    await window.waitForTimeout(300);
    const before = await whereIs();

    // Open a game from a row in view and come back with «Back».
    const rowId = await page.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const rows = [...element.querySelectorAll<HTMLElement>('[data-diary] [data-session]')];
      const inView = rows.find((row) => {
        const rect = row.getBoundingClientRect();
        return rect.top >= box.top && rect.bottom <= box.bottom && row.querySelector('button');
      });
      return inView?.dataset.session ?? null;
    });
    expect(rowId).not.toBeNull();
    await diary.locator(`[data-session="${rowId}"] button`).first().click();
    await expect(window.locator('[data-diary]')).toHaveCount(0);
    await window.goBack();
    await expect(diary.locator(`[data-diary-day="${before.key}"]`)).toBeAttached({
      timeout: 30_000,
    });
    await window.waitForTimeout(1_000);
    const after = await whereIs();
    console.log(`[V19-M2-5] before ${JSON.stringify(before)} after ${JSON.stringify(after)}`);
    expect(after.key).toBe(before.key);
    expect(Math.abs(after.offset - before.offset)).toBeLessThan(40);
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

test('the pending tray stays with this PC and keeps to a few rows (P2-H3, P2-H11)', async () => {
  test.setTimeout(240_000);
  const { sandbox, deviceId } = await yearsSandbox();
  const { app, window } = await launch(sandbox);
  try {
    await openSessions(window);
    const tray = window.getByRole('region', { name: 'Pending sessions' });
    await expect(tray).toBeVisible();
    // A few rows, the count, and «Show all» in sight.
    await expect(tray.locator('[data-pending-row]')).toHaveCount(3);
    const more = tray.locator('[data-pending-more]');
    await expect(more).toHaveText('Show all 11');
    const height = await tray.evaluate((element) => element.getBoundingClientRect().height);
    expect(height).toBeLessThan(320);
    await more.click();
    await expect(tray.locator('[data-pending-row]')).toHaveCount(11);
    await expect(more).toHaveAttribute('aria-expanded', 'true');

    // «This PC»: the eleven were recorded here, so they stay, tray and all.
    await window.evaluate((id) => {
      globalThis.location.hash = `#/sessions?device=${id}`;
    }, deviceId);
    await expect.poll(() => window.evaluate(() => globalThis.location.hash)).toContain('device=');
    await expect(tray).toBeVisible();
    await expect(tray.locator('[data-pending-more]')).toHaveText(/Show (all 11|fewer)/);
    // And their lights stay in the building (the two of this week are near).
    expect(await window.locator('[data-light][data-game^="pending:"]').count()).toBeGreaterThan(0);
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

test('Home when full: the «+N» list fits the window and finds by name; the counts say what is left out (P2-H9, P2-I1, P2-H10, P2-H8)', async () => {
  test.setTimeout(240_000);
  const { sandbox } = await yearsSandbox();
  const { app, window } = await launch(sandbox);
  try {
    await navLink(window, 'Home').click();
    const hands = window.locator('[data-zone="hands"]:not([data-window])');
    await expect(hands).toBeVisible({ timeout: 30_000 });
    // P2-I1: the endless games in Playing are said, so Home adds up to Library.
    await expect(hands).toContainText(/on the go, plus \S+ endless plugged in/);
    // Games with no catalogue data: the initials plate, not an empty dark box.
    await expect(hands.locator('[data-hero-case] [data-case-initials]')).toBeVisible();
    // A short title is not offered a «Full title» it does not need.
    const heroTitle = (await hands.locator('[data-hero-title]').innerText()).trim();
    if (heroTitle.length < 40) {
      await window.waitForTimeout(500);
      await expect(hands.getByRole('button', { name: 'Full title' })).toHaveCount(0);
    }

    // P2-H9: the «+N» list is a panel inside the window, with a filter.
    const more = window.locator('[data-hands-more]');
    await more.click();
    const panel = window.locator('[data-slot="popover-content"]');
    await expect(panel).toBeVisible();
    const box = await panel.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, inner: globalThis.innerHeight };
    });
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeLessThanOrEqual(box.inner);
    await expect(panel.getByText('Also in your hands')).toBeVisible();
    const find = panel.getByRole('searchbox', { name: 'Find a game in your hands' });
    const total = await panel.locator('[data-piece-list] li').count();
    const firstTitle = (await panel.locator('[data-piece-list] li').first().innerText()).trim();
    await find.fill(firstTitle.slice(0, 8));
    await expect.poll(() => panel.locator('[data-piece-list] li').count()).toBeLessThan(total);
    await expect(panel.locator('[data-piece-list] li').first()).toContainText(
      firstTitle.slice(0, 8),
    );
    await window.keyboard.press('Escape');

    // P2-H10: more releases in the next 90 days than the street holds (seven
    // or eight, as «today» moves one day), four in the street, and it says so.
    const scene = window.locator('[data-shelf]');
    await expect(scene).toContainText(/the nearest 4 of \d+ on their way/);
    const said = /the nearest 4 of (\d+)/.exec((await scene.innerText()) ?? '')?.[1];
    expect(Number(said)).toBeGreaterThan(4);
    await expect(window.locator('[data-order-all]')).toHaveText(`See all ${said}`);

    // The pile's names keep off the floor.
    const gap = await window.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('[data-pile-column]')].map((column) => {
        const bottom = column.getBoundingClientRect().bottom;
        const labels = [...column.querySelectorAll<HTMLElement>('[data-label-for]')];
        return Math.min(...labels.map((label) => bottom - label.getBoundingClientRect().bottom));
      }),
    );
    for (const air of gap.filter(Number.isFinite)) expect(air).toBeGreaterThanOrEqual(3);
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

test('a 300-letter title keeps to a few lines, whole a click away (P2-H8), and the Plan header adds up (P2-H10)', async () => {
  test.setTimeout(240_000);
  const { sandbox } = await yearsSandbox();
  const { app, window } = await launch(sandbox);
  try {
    // The longest title of the library.
    const longest = await window.evaluate(async () => {
      const games = await globalThis.api.games.getAll();
      return [...games].sort((a, b) => b.title.length - a.title.length)[0] ?? null;
    });
    expect(longest).not.toBeNull();
    expect(longest!.title.length).toBeGreaterThanOrEqual(200);

    // Library card: three lines at most.
    await navLink(window, 'Library').click();
    await window.getByLabel('Filter the library by title').fill(longest!.title.slice(0, 24));
    const card = window
      .locator('[data-card-title]')
      .filter({ hasText: longest!.title.slice(0, 24) });
    await expect(card.first()).toBeVisible({ timeout: 20_000 });
    const cardLines = await card.first().evaluate((element) => {
      const style = getComputedStyle(element);
      return element.getBoundingClientRect().height / parseFloat(style.lineHeight);
    });
    expect(cardLines).toBeLessThanOrEqual(3.2);

    // The game page: three lines, «Full title» opens it whole.
    await window.evaluate((id) => {
      globalThis.location.hash = `#/games/${id}`;
    }, longest!.id);
    const heading = window.locator('[data-detail-title]');
    await expect(heading).toHaveAttribute('data-detail-title', 'clamped');
    const full = window.getByRole('button', { name: 'Full title' });
    await expect(full).toBeVisible();
    const closedHeight = await heading.evaluate(
      (element) => element.getBoundingClientRect().height,
    );
    await full.click();
    await expect(heading).toHaveAttribute('data-detail-title', 'open');
    const openHeight = await heading.evaluate((element) => element.getBoundingClientRect().height);
    expect(openHeight).toBeGreaterThan(closedHeight);

    // P2-H10: Up next + Ready + Not out yet = the games on the Plan.
    await navLink(window, 'Plan').click();
    const header = window.getByRole('region', { name: 'Plan debt' });
    await expect(header).toBeVisible({ timeout: 20_000 });
    // The figures count up (Ticker): their settled value is in [data-value].
    const readHeader = (): Promise<{ total: number; parts: number[] }> =>
      header.evaluate((element) => ({
        total: Number(/across (\d+) games?/.exec(element.textContent ?? '')?.[1] ?? 0),
        parts: ['Up next', 'Ready', 'Not out yet'].map((label) =>
          Number(
            element
              .querySelector(`[data-debt-figure="${label}"] [data-value]`)
              ?.getAttribute('data-value')
              ?.replace(/\D/g, '') ?? 0,
          ),
        ),
      }));
    await expect
      .poll(async () => {
        const { total, parts } = await readHeader();
        return total > 0 && parts.reduce((a, b) => a + b, 0) === total;
      })
      .toBe(true);
    console.log(`[P2-H10] plan header: ${JSON.stringify(await readHeader())}`);
    await expect(header.locator('[data-debt-note]')).toContainText(/in Up next, counted there/);
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

test('a start after the app was killed shows the window without the safety net (P2-H4)', async () => {
  test.setTimeout(300_000);
  const { sandbox } = await yearsSandbox();
  const runs: { label: string; lines: string[] }[] = [];
  const startOnce = async (label: string): Promise<{ app: ElectronApplication; window: Page }> => {
    const lines: string[] = [];
    runs.push({ label, lines });
    const launched = await launch(sandbox, (line) => {
      if (line.includes('[startup]')) lines.push(line.trim());
    });
    // Until the window is on show (the line comes from the main process).
    await expect
      .poll(() => lines.some((line) => line.includes('VENTANA A LA VISTA')), { timeout: 30_000 })
      .toBe(true);
    return launched;
  };
  try {
    const first = await startOnce('first start');
    await navLink(first.window, 'Sessions').click();
    await expect(first.window.locator('[data-diary]')).toBeVisible({ timeout: 30_000 });
    await first.window.waitForTimeout(1500);
    // Like Windows ending it: no quit, no closing the database, the WAL left
    // behind. (Not a SIGKILL of the main process: its helper processes then
    // keep the single-instance lock and the next start bows out to them.)
    await first.app
      .evaluate(() => {
        process.exit(9);
      })
      .catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // What the killed process leaves behind (its helper processes) can keep
    // the single-instance lock a moment: a start that bows out to it is
    // retried, as a person would double-click again.
    let afterKill: { app: ElectronApplication; window: Page } | null = null;
    for (let attempt = 0; attempt < 5 && !afterKill; attempt++) {
      try {
        afterKill = await startOnce(
          attempt === 0 ? 'after a kill' : `after a kill, try ${attempt + 1}`,
        );
      } catch {
        runs.pop();
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    }
    if (!afterKill) throw new Error('Afterplay did not start again after being killed');
    await afterKill.window.waitForTimeout(500);
    await afterKill.app.close().catch(() => {});

    console.log(
      `[P2-H4] startup lines:\n${runs.map((run) => `${run.label}\n${run.lines.join('\n')}`).join('\n---\n')}`,
    );
    for (const run of runs) {
      // The window came with its content, not at the 12 s safety net.
      expect(
        run.lines.some((line) => line.includes('red de seguridad')),
        run.label,
      ).toBe(false);
    }
  } finally {
    sandbox.cleanup();
  }
});

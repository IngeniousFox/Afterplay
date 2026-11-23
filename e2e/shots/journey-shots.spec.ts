import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { expect, test, type Page } from '@playwright/test';
import { goTo, launchAfterplay } from '../fixtures';
import {
  JOURNEY_GAMES,
  journeyAfterSeed,
  seedJourneyArt,
  startFakeRecapApi,
} from '../journeyFixture';

// CAPTURAS DEL JOURNEY NUEVO (J1-J9), con la API de mensajes sustituida por
// un servidor local que contesta recaps v6 hechos con los ids del prompt.
//
//   npm run build
//   $env:SHOTS_SET='journey'; npx playwright test -c playwright.shots.config.ts journey-shots

const SET = process.env.SHOTS_SET ?? 'journey';
const OUT = join(process.cwd(), 'docs', 'redesign', 'screens', SET);

const resize = async (
  app: Awaited<ReturnType<typeof launchAfterplay>>['app'],
  width: number,
  height: number,
): Promise<void> => {
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w.isVisible()) w.setContentSize(size.width, size.height);
      }
    },
    { width, height },
  );
};

const scrollTo = async (page: Page, selector: string, offset = 0): Promise<void> => {
  await page
    .locator(selector)
    .first()
    .evaluate((element, y) => {
      element.scrollIntoView({ block: 'start', behavior: 'instant' });
      const scroller = document.querySelector('.afterplay-stats-screen');
      if (y) scroller?.scrollBy({ top: y, behavior: 'instant' });
    }, offset);
  await page.waitForTimeout(900);
};

test('capturas del Journey', async () => {
  test.setTimeout(300_000);
  mkdirSync(OUT, { recursive: true });
  const api = await startFakeRecapApi();
  const previousBase = process.env.ANTHROPIC_BASE_URL;
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(api.server.address() as AddressInfo).port}`;
  const { app, window, sandbox } = await launchAfterplay({
    games: JOURNEY_GAMES,
    afterSeed: journeyAfterSeed,
    credentials: { anthropicApiKey: 'e2e-fake-anthropic-key' },
  });
  const shot = (name: string): Promise<Buffer> =>
    window.screenshot({ path: join(OUT, `${name}.png`) });
  try {
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await seedJourneyArt(window, sandbox.userDataDir, sandbox.gameIds);
    await resize(app, 1600, 1000);

    // 1. La vista de reescritura antes de escribir nada.
    await window.evaluate(() => {
      globalThis.location.hash = '#/settings/achievements';
    });
    const rewrite = window.getByRole('region', { name: 'Rewrite stories' });
    await rewrite.waitFor();
    await rewrite.evaluate((element) =>
      element.scrollIntoView({ block: 'center', behavior: 'instant' }),
    );
    await window.waitForTimeout(800);
    await shot('settings-rewrite-1600');

    // 2. Escribir 2026 y 2025 (meses, el año 2025 y el mes tranquilo de
    //    febrero), y el año 2024. El mes de junio de 2024 se queda en v5 y el
    //    tranquilo de mayo de 2024 sin línea, para verlos así.
    // La primera llamada rechaza la salida estructurada (400): la app la
    // repite en texto plano y valida igual.
    api.state.rejectFormat = true;
    api.state.delayMs = 1500;
    await rewrite.getByRole('button', { name: 'Write 2026' }).click();
    await expect(rewrite.getByText(/Writing \d of \d/)).toBeVisible({ timeout: 10_000 });
    await window.waitForTimeout(300);
    await shot('settings-rewrite-progress-1600');
    api.state.rejectFormat = false;
    api.state.delayMs = 0;
    await expect.poll(() => api.calls.length, { timeout: 30_000 }).toBeGreaterThanOrEqual(3);
    expect(api.calls.some((call) => !call.structured && call.kind === 'month')).toBe(true);
    await expect(rewrite.getByRole('button', { name: 'Write 2025' })).toBeEnabled({
      timeout: 30_000,
    });
    await rewrite.getByRole('button', { name: 'Write 2025' }).click();
    await expect(rewrite.getByRole('button', { name: 'Write 2024' })).toBeEnabled({
      timeout: 30_000,
    });
    await window.evaluate(() =>
      globalThis.api.memories.rewrite({ kind: 'scope', scope: 'year', key: '2024' }),
    );
    await expect
      .poll(() => api.calls.filter((call) => call.kind === 'year').length, { timeout: 30_000 })
      .toBeGreaterThanOrEqual(2);
    await window.waitForTimeout(1500);
    await rewrite.evaluate((element) =>
      element.scrollIntoView({ block: 'center', behavior: 'instant' }),
    );
    await window.waitForTimeout(800);
    await shot('settings-rewrite-after-1600');

    // 3. Journey a 1600 y a 1000.
    for (const width of [1600, 1000]) {
      await resize(app, width, 1000);
      await goTo(window, '/stats');
      await window.getByRole('button', { name: 'Journey', exact: true }).click();
      await window.locator('[data-month-key]').first().waitFor();
      await window.waitForTimeout(1200);
      await shot(`journey-live-month-${width}`);
      await scrollTo(window, '[data-month-key="2026-7"]', -24);
      await shot(`journey-month-v6-${width}`);
      await scrollTo(window, '[data-month-key="2026-7"]', 520);
      await shot(`journey-month-v6-lower-${width}`);
      await scrollTo(window, '[data-year="2024"]', -8);
      await shot(`journey-year-cover-${width}`);
      await scrollTo(window, '[data-year="2024"]', 620);
      await shot(`journey-year-cover-lower-${width}`);
      await scrollTo(window, '[data-month-key="2024-5"]', -24);
      await shot(`journey-month-v5-${width}`);
      const quietMay = window.locator('[data-quiet-key="2024-4"] summary');
      await quietMay.evaluate((summary) => {
        (summary.parentElement as HTMLDetailsElement).open = true;
      });
      await scrollTo(window, '[data-quiet-key="2024-4"]', -200);
      await shot(`journey-quiet-month-${width}`);
      await scrollTo(window, '[data-quiet-key="2025-1"]', -160);
      await shot(`journey-quiet-line-${width}`);
      const nav = window.getByRole('navigation', { name: 'Journey date navigation' });
      await nav.screenshot({ path: join(OUT, `journey-index-${width}.png`) });
    }

    // 4. Seguir a un juego.
    await resize(app, 1600, 1000);
    const pines = sandbox.gameIds.get('Hollow Pines')!;
    await window.evaluate((id) => {
      globalThis.location.hash = `#/stats?view=journey&follow=${id}`;
    }, pines);
    await window.getByText('Following', { exact: false }).first().waitFor();
    await window.waitForTimeout(1200);
    await shot('journey-follow-game-1600');
    await resize(app, 1000, 1000);
    await window.waitForTimeout(800);
    await shot('journey-follow-game-1000');

    // 5. Compartir un mes como imagen (J9): el PNG queda en userData/exports.
    await resize(app, 1600, 1000);
    await goTo(window, '/stats');
    await window.getByRole('button', { name: 'Journey', exact: true }).click();
    await scrollTo(window, '[data-month-key="2026-7"]', -24);
    await window
      .locator('[data-month-key="2026-7"]')
      .getByRole('button', { name: 'Share as image' })
      .click();
    const exported = join(sandbox.userDataDir, 'exports', 'Afterplay August 2026.png');
    await expect.poll(() => existsSync(exported), { timeout: 15_000 }).toBe(true);
    // Copia visible junto a las capturas para mirarla.
    const { copyFileSync } = await import('node:fs');
    copyFileSync(exported, join(OUT, 'journey-share-card.png'));
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
    api.server.close();
    if (previousBase === undefined) delete process.env.ANTHROPIC_BASE_URL;
    else process.env.ANTHROPIC_BASE_URL = previousBase;
  }
});

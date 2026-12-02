import type { Locator, Page } from '@playwright/test';
import { expect, goTo, launchAfterplay, test } from './fixtures';
import type { SeedGame } from './sandbox';
import {
  MISSING_KEYS_STATUS,
  buildUpcomingFeed,
  readyStatus,
  seedUpcoming,
} from './upcomingFixture';
import { EMPTY_UPCOMING_FEED } from '../src/shared/upcoming';

// PLAN > UPCOMING — el calendario de lanzamientos.
//
// LO QUE BLINDA: que la pestaña vive en la URL (`/plan?tab=upcoming`) sin
// tocar la cola de `/plan`; que los filtros de plataforma quitan y ponen lo que
// toca y no dejan apagar la última; que el carril salta a un mes pasado; que el
// detalle cruza el lanzamiento con tu Plan y tu biblioteca por appid de Steam;
// y que sin claves de IGDB se dice y se lleva a Ajustes.
//
// QUÉ ES DOBLE: el main contesta un feed sembrado (e2e/upcomingFixture.ts, un
// recorte de una carga real con las fechas corridas a hoy). Nada sale a la red.

const cover = (page: Page, title: string): Locator =>
  page.locator('[data-upcoming-release]').filter({ hasText: title });

test.describe('Plan > Upcoming', () => {
  test('la pestaña va por la URL y la cola sigue igual', async ({ afterplay }) => {
    const { window } = afterplay;
    await goTo(window, '/plan');
    const tabs = window.getByRole('radiogroup', { name: 'Plan view' });
    await expect(tabs.getByRole('radio', { name: 'Your queue' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    // «Refresh data» es de la cola; el alta es la de la barra (sin botón propio aquí).
    await expect(window.getByRole('button', { name: 'Refresh data' })).toBeVisible();
    await expect(window.getByRole('button', { name: 'Plan a game' })).toHaveCount(0);

    await tabs.getByRole('radio', { name: 'Upcoming' }).click();
    await window.waitForFunction(() => globalThis.location.hash === '#/plan?tab=upcoming');
    // El main de la rama devuelve el feed vacío: sin caché todavía.
    await expect(window.getByText('No releases loaded yet')).toBeVisible();
    await expect(window.getByRole('button', { name: 'Refresh data' })).toHaveCount(0);

    await tabs.getByRole('radio', { name: 'Your queue' }).click();
    await window.waitForFunction(() => globalThis.location.hash === '#/plan');
    await expect(window.getByText('Octopath Traveler', { exact: true }).first()).toBeVisible();
  });

  test('filtros, salto a un mes y detalle con lo que ya tienes', async () => {
    const seed: SeedGame[] = [
      { title: 'E2E Planned Release', planned: true, steamAppId: 4084710, releaseYear: 2026 },
      { title: 'E2E Owned Release', steamAppId: 2272360, releaseYear: 2026 },
    ];
    const { app, window, sandbox } = await launchAfterplay({ games: seed });
    try {
      const feed = buildUpcomingFeed();
      await seedUpcoming(app, window, { feed, status: readyStatus() });
      await goTo(window, '/plan?tab=upcoming');

      await expect(window.getByRole('heading', { name: 'These weeks' })).toBeVisible();
      await expect(window.locator('[data-upcoming-day="0"]')).toBeVisible();
      await expect(window.locator('[data-upcoming-day="0"]')).toContainText('Today');
      await expect(window.getByText(/^8 of \d+ with interest$/).first()).toBeVisible();
      await expect(window.getByText('1 upcoming on your Plan')).toBeVisible();

      // Lo que sale solo en PC desaparece al apagar PC, y vuelve al encenderlo.
      const filters = window.getByRole('group', { name: 'Filters' });
      const pc = filters.getByRole('button', { name: 'PC', exact: true });
      await expect(pc).toHaveAttribute('aria-pressed', 'true');
      await expect(cover(window, 'Rec Room: A New Semester')).toHaveCount(1);
      await pc.click();
      await expect(pc).toHaveAttribute('aria-pressed', 'false');
      await expect(cover(window, 'Rec Room: A New Semester')).toHaveCount(0);
      await expect(cover(window, 'Luma Island').first()).toBeVisible();
      await pc.click();
      await expect(cover(window, 'Rec Room: A New Semester')).toHaveCount(1);

      // La última plataforma encendida no se apaga.
      for (const name of ['PC', 'Switch', 'Switch 2', 'PS5'])
        await filters.getByRole('button', { name, exact: true }).click();
      const xbox = filters.getByRole('button', { name: 'Xbox', exact: true });
      await expect(xbox).toHaveAttribute('aria-disabled', 'true');
      // PLN-H5: why, on screen (not hover-only).
      await expect(filters.getByText('At least one platform stays on')).toBeVisible();
      // Una apagada bajo el ratón no se parece a la encendida: sin relleno y
      // sin la marca ✓ (20-plan-plataformas).
      const off = filters.getByRole('button', { name: 'PC', exact: true });
      await off.hover();
      const look = (chip: Locator): Promise<{ fill: string; marks: number }> =>
        chip.evaluate((el) => ({
          fill: getComputedStyle(el).backgroundColor,
          marks: el.querySelectorAll('svg').length,
        }));
      const [hovered, chosen] = await Promise.all([look(off), look(xbox)]);
      expect(hovered.fill).not.toBe(chosen.fill);
      expect([hovered.marks, chosen.marks]).toEqual([0, 1]);
      await filters.screenshot({ path: test.info().outputPath('plan-chips-hover.png') });
      await xbox.click({ force: true });
      await expect(xbox).toHaveAttribute('aria-pressed', 'true');
      for (const name of ['PC', 'Switch', 'Switch 2', 'PS5'])
        await filters.getByRole('button', { name, exact: true }).click();

      // El detalle abre de serie el más esperado, que ya está en tu Plan.
      const detail = window.locator('[data-upcoming-detail]');
      await expect(detail.getByRole('heading', { name: 'Rayman Legends Retold' })).toBeVisible();
      await expect(detail.getByText('In your Plan')).toBeVisible();
      // INT-H2: the app's one date format, «1 Dec 2026», never «Dec 1, 2026».
      const MONTHS = '(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)';
      await expect(
        detail.getByText(new RegExp(`^\\d{1,2} ${MONTHS} \\d{4} on `)).first(),
      ).toBeVisible();
      await expect(detail).not.toContainText(new RegExp(`${MONTHS} \\d{1,2}, \\d{4}`));
      // A day heading may keep its weekday: «Tue 1 Dec».
      await expect(window.locator('[data-upcoming-day="0"] h3')).toHaveText(
        new RegExp(`^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \\d{1,2} ${MONTHS}$`),
      );
      await expect(detail.getByRole('button', { name: 'Watch trailer' })).toBeVisible();
      await expect(filters.getByText('At least one platform stays on')).toHaveCount(0);
      // PLN-H6 / BIB-H33: the viewer takes the focus, and Esc closes it and
      // gives the focus back.
      await detail.getByRole('button', { name: 'Watch trailer' }).click();
      const viewer = window.getByRole('dialog', { name: 'Screenshots' });
      await expect(viewer).toBeVisible();
      await expect(viewer.getByRole('button', { name: 'Close' })).toBeFocused();
      await window.keyboard.press('Escape');
      await expect(viewer).toHaveCount(0);
      await expect(detail.getByRole('button', { name: 'Watch trailer' })).toBeFocused();
      await expect(cover(window, 'Rayman Legends Retold').first()).toContainText('In your Plan');

      await cover(window, 'Warhammer 40,000: Dawn of War IV').first().click();
      await expect(
        detail.getByRole('heading', { name: 'Warhammer 40,000: Dawn of War IV' }),
      ).toBeVisible();
      await expect(detail.getByText('In your library')).toBeVisible();

      await cover(window, 'Rec Room: A New Semester').click();
      await expect(detail.getByRole('button', { name: 'Add to Plan' })).toBeEnabled();
      await expect(detail.getByText('From the Steam store only')).toBeVisible();

      // Saltar al mes pasado más reciente del carril.
      const rail = window.getByRole('navigation', { name: 'Jump to' });
      const lastMonth = feed.months.at(-1)!.month;
      const monthLabel = new Date(lastMonth).toLocaleString('en-US', {
        month: 'long',
        timeZone: 'UTC',
      });
      await rail.getByRole('button', { name: monthLabel, exact: true }).click();
      await expect(
        window.getByRole('heading', {
          name: `${monthLabel} ${new Date(lastMonth).getUTCFullYear()}`,
        }),
      ).toBeVisible();
      await expect(cover(window, 'Enshrouded')).toBeVisible();
      await expect(cover(window, 'Enshrouded')).toContainText('79 ratings');

      await rail.getByRole('button', { name: 'Further out' }).click();
      await expect(window.getByRole('heading', { name: 'Further out' })).toBeVisible();
      await expect(cover(window, 'The Elder Scrolls VI: Sentinel')).toContainText(
        'To be announced',
      );
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  // INT-H5: a failed refresh says once that it shows what was saved.
  test('a failed refresh says what failed and shows the saved feed, once', async () => {
    const { app, window, sandbox } = await launchAfterplay();
    try {
      await seedUpcoming(app, window, {
        feed: buildUpcomingFeed(),
        status: {
          ...readyStatus(),
          state: 'error',
          error: "Couldn't reach IGDB or the Steam store.",
        },
      });
      await goTo(window, '/plan?tab=upcoming');
      const notice = window.getByText(/^The last refresh failed:/);
      await expect(notice).toContainText("Couldn't reach IGDB or the Steam store.");
      await expect(notice).toContainText('Showing what was saved');
      expect(((await notice.textContent()) ?? '').match(/Showing what/g)?.length).toBe(1);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('sin claves de IGDB lo dice y lleva a Ajustes', async ({ afterplay }) => {
    const { app, window } = afterplay;
    await seedUpcoming(app, window, { feed: EMPTY_UPCOMING_FEED, status: MISSING_KEYS_STATUS });
    await goTo(window, '/plan?tab=upcoming');
    await expect(window.getByText('Upcoming needs your IGDB keys to load releases.')).toBeVisible();
    await expect(window.getByText('No releases loaded yet')).toHaveCount(0);
    await window.getByRole('button', { name: 'Add them in Settings → Integrations' }).click();
    await window.waitForFunction(() => globalThis.location.hash === '#/settings/integrations');
  });
});

// REL-H1: the Plan left open across midnight moves its countdowns on. The
// renderer's clock is fixed by hand (Playwright clock; timers stay real), so
// nothing depends on the hour the suite runs at.
test.describe('Plan left open across midnight (REL-H1)', () => {
  const TODAY_OUT = 'Midnight Release Today';
  const LATER_OUT = 'Midnight Release Later';
  const pinnedRelease = (title: string, day: number, pinnedDay: number): SeedGame => ({
    title,
    planned: true,
    pinnedAt: new Date(2026, 10, pinnedDay, 12),
    releaseDate: new Date(2026, 11, day, 12),
    playthroughs: [
      { events: [{ type: 'plan_to_play', at: new Date(2026, 10, 1, 12), precision: 'day' }] },
    ],
  });

  test('«Out today!» becomes «OUT NOW» and «Out in 5 days» «Out in 4 days»', async () => {
    // The later one is Next up (its card shows the countdown while unreleased);
    // the one out today is a row of Up next, which keeps «OUT NOW» once out.
    const { app, window, sandbox } = await launchAfterplay({
      games: [pinnedRelease(LATER_OUT, 8, 1), pinnedRelease(TODAY_OUT, 3, 2)],
    });
    try {
      await window.clock.setFixedTime(new Date(2026, 11, 3, 23, 59, 58));
      await goTo(window, '/plan');
      const todayRow = window.locator('.group', { hasText: TODAY_OUT }).first();
      await expect(todayRow.getByText('Out today!')).toBeVisible();
      await expect(window.getByText('Out in 5 days').first()).toBeVisible();

      // Midnight passes with the Plan open, nothing touched.
      await window.clock.setFixedTime(new Date(2026, 11, 4, 0, 0, 5));
      await expect(todayRow.getByText('OUT NOW')).toBeVisible({ timeout: 10_000 });
      await expect(window.getByText('Out in 4 days').first()).toBeVisible();
      await expect(window.getByText('Out today!')).toHaveCount(0);
      await expect(window.getByText('Out in 5 days')).toHaveCount(0);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

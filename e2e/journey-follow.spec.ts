import { expect, goTo, launchAfterplay, test } from './fixtures';
import type { SeedGame } from './sandbox';

// J6, seguir a un juego: `?follow=<id>` deja en el Journey solo los meses de
// ese juego, con un chip para quitar el filtro, y la ficha enlaza aquí con
// «See in Journey».

const games: SeedGame[] = [
  {
    title: 'Hollow Pines',
    playthroughs: [
      {
        manualHours: 9,
        events: [
          { type: 'started', at: new Date(2024, 2, 3) },
          { type: 'completed', at: new Date(2024, 5, 9) },
        ],
      },
    ],
  },
  {
    title: 'Iron Nest',
    playthroughs: [
      {
        manualHours: 4,
        events: [{ type: 'completed', at: new Date(2023, 8, 2) }],
      },
    ],
  },
  {
    title: 'Moss Kingdom',
    playthroughs: [
      {
        manualHours: 2,
        events: [{ type: 'completed', at: new Date(2022, 0, 20) }],
      },
    ],
  },
];

test('following a game filters Journey to its months and the chip clears it', async () => {
  const { app, window: page, sandbox } = await launchAfterplay({ games });
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await goTo(page, '/stats');
    await page.getByRole('button', { name: 'Journey', exact: true }).click();
    await expect(page.locator('[data-month-key]')).toHaveCount(4);

    // Desde la ficha: «See in Journey».
    const pines = sandbox.gameIds.get('Hollow Pines')!;
    await page.evaluate((id) => {
      globalThis.location.hash = `#/games/${id}`;
    }, pines);
    await page.getByRole('button', { name: 'See in Journey' }).click();

    const clear = page.getByRole('button', { name: 'Stop following Hollow Pines' });
    await expect(clear).toBeVisible();
    await expect(page.getByText('2 months with this game')).toBeVisible();
    // Marzo (empezado) y junio (terminado) de 2024; nada de 2023 ni 2022.
    await expect(page.locator('[data-month-key]')).toHaveCount(2);
    await expect(page.locator('[data-month-key="2024-2"]')).toHaveCount(1);
    await expect(page.locator('[data-month-key="2024-5"]')).toHaveCount(1);
    // V19-4: a game without a cover shows its initials in the month band, not
    // a controller icon.
    await expect(
      page
        .getByRole('button', { name: 'Open Hollow Pines' })
        .first()
        .locator('[data-initials-plate]'),
    ).toHaveText('HP');
    const nav = page.getByRole('navigation', { name: 'Journey date navigation' });
    await expect(nav.getByRole('button', { name: '2023', exact: true })).toHaveCount(0);

    await clear.click();
    await expect(clear).toHaveCount(0);
    await expect(page.locator('[data-month-key]')).toHaveCount(4);
    await expect(nav.getByRole('button', { name: '2022', exact: true })).toBeVisible();
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// Decision of 2026-12-02 (V14-2 bis): a finish dated only by its year, stored
// on a July day by the old picker, is shown under its year, not in July.
test('a finish dated only by its year sits under the year, in no month', async () => {
  const {
    app,
    window: page,
    sandbox,
  } = await launchAfterplay({
    games: [
      {
        title: 'Celeste Witch',
        playthroughs: [
          {
            manualHours: 5,
            events: [{ type: 'completed', at: new Date(2024, 6, 14), precision: 'year' }],
          },
        ],
      },
    ],
  });
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await goTo(page, '/stats');
    await page.getByRole('button', { name: 'Journey', exact: true }).click();
    const year = page.locator('[data-year-only="2024"]');
    await expect(year).toContainText('Sometime in 2024');
    await expect(year).toContainText('Celeste Witch');
    // No phantom July (nor any month) for it.
    await expect(page.locator('[data-month-key]')).toHaveCount(0);
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

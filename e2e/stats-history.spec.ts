import { expect, goTo, launchAfterplay, test } from './fixtures';
import type { SeedGame } from './sandbox';

// You › «Your history» (capítulo 3): sus seis tarjetas salen listas con una
// biblioteca SINTÉTICA de la forma de la real (años de estados fechados y
// horas a mano, unos meses de sesiones medidas, algunos juegos infinitos) y
// se reducen a una línea con una biblioteca casi vacía.

const DAY_MS = 24 * 60 * 60 * 1000;
const CARDS = [
  'your-history.eras',
  'your-history.activity-years',
  'your-history.shelf',
  'your-history.endless',
  'your-history.typical-year',
  'your-history.records',
];

const history = (): SeedGame[] => {
  const now = Date.now();
  const games: SeedGame[] = [];
  for (let index = 0; index < 30; index++) {
    const year = 2014 + (index % 11);
    games.push({
      title: `History Archive ${index + 1}`,
      endless: index % 10 === 4,
      playthroughs: [
        {
          manualHours: 8 + ((index * 7) % 50),
          events: [
            { type: 'started', at: new Date(year, index % 12, 3), precision: 'day' },
            {
              type: index % 3 === 0 ? 'dropped' : 'completed',
              at: new Date(year, (index % 12) + 2, 18),
              precision: 'day',
            },
          ],
        },
      ],
    });
  }
  for (let index = 0; index < 3; index++) {
    games.push({
      title: `History Measured ${index + 1}`,
      playthroughs: [
        {
          events: [{ type: 'started', at: new Date(now - 100 * DAY_MS), precision: 'day' }],
          sessions: Array.from({ length: 6 }, (_, n) => ({
            at: new Date(now - (90 - n * 12 - index * 3) * DAY_MS),
            hours: 0.5 + ((n + index) % 5) * 0.6,
          })),
        },
      ],
    });
  }
  return games;
};

test.describe('Stats › Your history', () => {
  test('las seis tarjetas salen listas con historia suficiente', async ({}, testInfo) => {
    const launched = await launchAfterplay({ games: history() });
    try {
      const { window } = launched;
      await window.emulateMedia({ reducedMotion: 'reduce' });
      await goTo(window, '/stats?tab=you');
      const chapter = window.locator('[data-stats-chapter="your-history"]');
      await expect(chapter.getByRole('heading', { name: 'Your history' })).toBeVisible();
      for (const id of CARDS) {
        await expect(chapter.locator(`[data-insight="${id}"]`)).toHaveAttribute(
          'data-insight-state',
          'ready',
        );
      }
      // El Backlog flow ya no vive aquí: lo sustituye la estantería (F1).
      await expect(window.locator('.afterplay-backlog-flow-card')).toHaveCount(0);

      // Las eras: la tira y el desglose de la más larga.
      const eras = chapter.locator('[data-insight="your-history.eras"]');
      await eras.scrollIntoViewIfNeeded();
      await expect(eras.locator('[data-era-kind="game"]').first()).toBeVisible();
      await eras.getByRole('button', { name: 'See the eras' }).click();
      await expect(window.getByRole('dialog')).toContainText('Your eras');
      await window.keyboard.press('Escape');

      await window.screenshot({ path: testInfo.outputPath('stats-history.png') });
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });

  test('sin historia, cada tarjeta es una línea', async () => {
    const launched = await launchAfterplay({ games: [{ title: 'Lonely Game' }] });
    try {
      const { window } = launched;
      await goTo(window, '/stats?tab=you');
      const chapter = window.locator('[data-stats-chapter="your-history"]');
      await expect(chapter.getByRole('heading', { name: 'Your history' })).toBeVisible();
      for (const id of CARDS) {
        const card = chapter.locator(`[data-insight="${id}"]`);
        await expect(card).toHaveAttribute('data-insight-state', 'insufficient');
        await expect(card).toContainText(/to show this\.$/);
      }
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });
});

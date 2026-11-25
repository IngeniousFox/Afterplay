import { expect, goTo, launchAfterplay, test } from './fixtures';
import { YOUR_HISTORY_CARDS as CARDS, yourHistoryLibrary as history } from './yourHistoryFixture';

// You › «Your history» (capítulo 3): sus seis tarjetas salen listas con una
// biblioteca SINTÉTICA de la forma de la real (años de estados fechados y
// horas a mano, unos meses de sesiones medidas, algunos juegos infinitos) y
// se reducen a una línea con una biblioteca casi vacía.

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

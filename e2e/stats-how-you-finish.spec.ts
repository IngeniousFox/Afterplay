import { expect, goTo, launchAfterplay, test } from './fixtures';
import { HOW_YOU_FINISH_CARDS, howYouFinishLibrary } from './howYouFinishFixture';

// STATS › YOU › «HOW YOU FINISH»: con años de partidas cerradas y unos meses
// de sesiones medidas, las once tarjetas salen enteras; con la biblioteca
// mínima del seed, cada una se queda en una línea (nunca un cero ni una
// gráfica vacía), salvo las rejugadas, que el seed sí cubre.

test.describe('Stats › How you finish', () => {
  test('con historial suficiente, todas las tarjetas tienen datos', async () => {
    const launched = await launchAfterplay({ games: howYouFinishLibrary() });
    try {
      const { window } = launched;
      await window.emulateMedia({ reducedMotion: 'reduce' });
      await goTo(window, '/stats?tab=you');
      const chapter = window.locator('[data-stats-chapter="how-you-finish"]');
      await expect(chapter).toBeVisible();
      for (const id of HOW_YOU_FINISH_CARDS) {
        await expect(chapter.locator(`[data-insight="${id}"]`), id).toHaveAttribute(
          'data-insight-state',
          'ready',
        );
      }
      // La vieja lista «You vs HowLongToBeat» ya no está: la sustituye C3.
      await expect(window.locator('.afterplay-hltb-card')).toHaveCount(0);

      // Las tarjetas de sesiones dicen qué cubren.
      await expect(
        chapter.locator('[data-insight="how-you-finish.hook-curve"] .afterplay-insight-coverage'),
      ).toHaveText(/^Measured sessions only, since /);

      // El desglose de C7 lista las partidas cerradas con HLTB.
      const c7 = chapter.locator('[data-insight="how-you-finish.finish-by-length"]');
      await c7.scrollIntoViewIfNeeded();
      await c7.getByRole('button', { name: 'See the games' }).click();
      await expect(window.getByRole('dialog')).toContainText('Archive Run');
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });

  test('sin muestra, cada tarjeta es una línea', async ({ afterplay }) => {
    const { window } = afterplay;
    await goTo(window, '/stats?tab=you');
    const chapter = window.locator('[data-stats-chapter="how-you-finish"]');
    await expect(chapter).toBeVisible();
    for (const id of HOW_YOU_FINISH_CARDS) {
      const card = chapter.locator(`[data-insight="${id}"]`);
      // El seed trae dos juegos rejugados: justo la muestra de las rejugadas.
      if (id === 'how-you-finish.replays') {
        await expect(card, id).toHaveAttribute('data-insight-state', 'ready');
        continue;
      }
      await expect(card, id).toHaveAttribute('data-insight-state', 'insufficient');
      await expect(card.locator('svg')).toHaveCount(0);
    }
  });
});

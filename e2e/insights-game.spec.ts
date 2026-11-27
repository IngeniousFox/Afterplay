import { expect, gameIdOf, goTo, launchAfterplay, test } from './fixtures';
import { FOR_YOU_GAME, richLibrary, seedRichExtras, thinLibrary } from './personalInsightsFixture';
import type { GameId } from '../src/shared/entityIds';

// FICHA DEL JUEGO › «FOR YOU»: con historial suficiente, el bloque sale con
// 2 a 4 frases sobre ese juego y su enlace a Stats; sin muestra no existe
// (ni el panel ni una línea de «faltan datos»).

test.describe('Ficha › For you', () => {
  test('con historial, frases sobre el juego y enlace a Stats', async () => {
    const launched = await launchAfterplay({ games: richLibrary(), afterSeed: seedRichExtras });
    try {
      const { window, sandbox } = launched;
      await window.emulateMedia({ reducedMotion: 'reduce' });
      const id = gameIdOf(sandbox, FOR_YOU_GAME) as GameId;
      await goTo(window, `/games/${id}`);
      const panel = window.locator('[data-for-you="game"]');
      await expect(panel).toBeVisible();
      const lines = panel.locator('[data-for-you-line]');
      await expect(lines.first()).toBeVisible();
      const count = await lines.count();
      expect(count).toBeGreaterThanOrEqual(1);
      expect(count).toBeLessThanOrEqual(4);
      // Lo está jugando y no ha llegado al final: el titular ya dice cuánto le
      // queda a su ritmo, así que «For you» no repite la estimación.
      await expect(window.locator('[data-elevation-second]')).toContainText('at your pace');
      await expect(panel.locator('[data-for-you-line="estimate"]')).toHaveCount(0);

      await panel.getByRole('button', { name: 'See it in Stats' }).click();
      await window.waitForFunction(() => globalThis.location.hash.startsWith('#/stats?tab=you'));
      await expect(window.locator('#stats-how-you-finish')).toBeInViewport();
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });

  test('sin muestra, no hay bloque', async () => {
    const launched = await launchAfterplay({ games: thinLibrary() });
    try {
      const { window, sandbox } = launched;
      const id = gameIdOf(sandbox, 'Lonely Start') as GameId;
      await goTo(window, `/games/${id}`);
      await expect(window.getByRole('tab', { name: 'Overview' })).toBeVisible();
      // Los hechos de Stats llegan después que la ficha: dales tiempo.
      await window.waitForTimeout(2500);
      await expect(window.locator('[data-for-you]')).toHaveCount(0);
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });
});

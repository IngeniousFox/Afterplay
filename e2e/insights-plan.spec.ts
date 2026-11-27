import { expect, gameIdOf, goTo, launchAfterplay, test } from './fixtures';
import { PLAN_GAME, richLibrary, thinLibrary } from './personalInsightsFixture';
import type { GameId } from '../src/shared/entityIds';

// PLAN › tu tiempo: con historial, cada juego con HLTB lleva «About Nh for
// you» (tu ratio por género) y su ficha lo explica; sin muestra, nada.

test.describe('Plan › About Nh for you', () => {
  test('con historial, la estimación en la fila y en la ficha', async () => {
    const launched = await launchAfterplay({ games: richLibrary() });
    try {
      const { window, sandbox } = launched;
      await window.emulateMedia({ reducedMotion: 'reduce' });
      await goTo(window, '/plan');
      const row = window.locator('.group', { hasText: PLAN_GAME }).first();
      // RPG: 30 h de HLTB × tu 1.6 en el género.
      await expect(row.locator('[data-plan-for-you]')).toHaveText('About 48h for you');

      const id = gameIdOf(sandbox, PLAN_GAME) as GameId;
      await goTo(window, `/plan/${id}`);
      const panel = window.locator('[data-for-you="plan"]');
      await expect(panel).toBeVisible();
      // La estimación la dice el titular de la ficha (con el ritmo de Home):
      // «For you» no la repite y se queda con lo demás.
      await expect(panel.locator('[data-for-you-line="estimate"]')).toHaveCount(0);
      await expect(panel.locator('[data-for-you-line="finish-rate"]')).toContainText(
        'games 25–50h long',
      );
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });

  test('sin muestra, ninguna estimación', async () => {
    const launched = await launchAfterplay({ games: thinLibrary() });
    try {
      const { window } = launched;
      await goTo(window, '/plan');
      await expect(window.getByRole('button', { name: 'Lonely Plan' })).toBeVisible();
      await window.waitForTimeout(2500);
      await expect(window.locator('[data-plan-for-you]')).toHaveCount(0);
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });
});

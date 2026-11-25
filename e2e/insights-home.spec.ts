import { expect, goTo, launchAfterplay, test } from './fixtures';
import { richLibrary, seedRichExtras, thinLibrary } from './personalInsightsFixture';

// HOME › «ABOUT YOU»: con historial, el canal Rerun enseña un dato sobre ti (el
// del día, por fecha) que enlaza a Stats; sin muestra, ese canal no existe.
// En estas bibliotecas no hay recaps ni curiosidades: el dato es el único
// candidato del Rerun, así que la rotación diaria siempre cae en él.

test.describe('Home › About you', () => {
  test('con historial, un dato del día con enlace a Stats', async () => {
    const launched = await launchAfterplay({ games: richLibrary(), afterSeed: seedRichExtras });
    try {
      const { window } = launched;
      await window.emulateMedia({ reducedMotion: 'reduce' });
      await goTo(window, '/home');
      await window.locator('[data-guide-row]', { hasText: 'Rerun, about you' }).click();
      const strip = window.locator('[data-about-you]');
      await expect(strip).toBeVisible();
      const first = await strip.getAttribute('data-about-you');
      // Determinista por fecha, y Home recuerda el canal: volver enseña el mismo dato.
      await goTo(window, '/games');
      await goTo(window, '/home');
      await expect(window.locator('[data-about-you]')).toHaveAttribute(
        'data-about-you',
        first ?? '',
      );
      await strip.getByRole('button', { name: 'See it in Stats' }).click();
      await window.waitForFunction(() => globalThis.location.hash.startsWith('#/stats'));
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });

  test('sin muestra, no hay franja', async () => {
    const launched = await launchAfterplay({ games: thinLibrary() });
    try {
      const { window } = launched;
      await expect(window.getByRole('region', { name: 'Tonight', exact: true })).toBeVisible();
      await window.waitForTimeout(2500);
      await expect(window.locator('[data-about-you]')).toHaveCount(0);
      await expect(window.locator('[data-guide-row]', { hasText: 'Rerun, about you' })).toHaveCount(
        0,
      );
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });
});

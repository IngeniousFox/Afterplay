import type { Locator, Page } from '@playwright/test';
import { expect, gameIdOf, goTo, launchAfterplay, test, type Route } from './fixtures';
import { answerRadar, USABILITY_SEED as SEED } from './usabilityFixture';

// EL REPASO DE USABILIDAD (primera tanda).
//
// LO QUE BLINDA:
//  - A. Nada que exista solo al pasar el ratón: las acciones de las filas del
//    Plan, de Up next y del radar están a la vista con el ratón fuera. La
//    página de un juego dice a dónde vuelve y vuelve por el historial.
//
// QUÉ ES REAL Y QUÉ ES DOBLE: la app entera es real; la biblioteca es
// inventada (títulos de mentira) y el radar se contesta desde el main.

const hash = (page: Page): Promise<string> => page.evaluate(() => globalThis.location.hash);

// toBeVisible da por visible un elemento con opacidad 0: aquí se pregunta lo
// que ve una persona, con el ratón lejos.
const expectShown = async (page: Page, locator: Locator): Promise<void> => {
  await page.mouse.move(2, 2);
  await expect(locator).toBeVisible();
  await expect
    .poll(() => locator.evaluate((element) => getComputedStyle(element).opacity))
    .toBe('1');
};

test.describe('A. Direct fixes', () => {
  test('row actions are in sight without hovering', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerRadar(app);
      await goTo(window, '/plan');
      const queueRow = window.locator('.group', { hasText: 'Usability Harbour' }).first();
      await expectShown(window, queueRow.getByRole('button', { name: 'Pin to Up next' }));
      // El refresco de un juego suelto ya no vive en la fila.
      await expect(
        queueRow.getByRole('button', { name: 'Refresh everything for this game' }),
      ).toHaveCount(0);

      const upNext = window.getByRole('region', { name: 'Up next' });
      const second = upNext.locator('.group', { hasText: 'Usability Second Pick' });
      await expectShown(
        window,
        second.getByRole('button', {
          name: 'Reorder Usability Second Pick. Use the arrow keys to move it.',
        }),
      );
      await expectShown(
        window,
        second.getByRole('button', { name: 'Move Usability Second Pick up' }),
      );

      await window.getByRole('button', { name: /On the horizon/ }).click();
      const radar = window.getByRole('button', { name: 'Not interested', exact: true });
      await expectShown(window, radar);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('a game page says where it goes back to, and goes back there', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      const lanternId = gameIdOf(sandbox, 'Usability Lantern');
      const harbourId = gameIdOf(sandbox, 'Usability Harbour');

      // Opened from Sessions: back to Sessions, through history.
      await goTo(window, '/sessions');
      await window.getByRole('button', { name: 'Open Usability Lantern' }).click();
      await expect.poll(() => hash(window)).toBe(`#/games/${lanternId}`);
      const back = window.getByRole('button', { name: 'Back to Sessions' });
      await expect(back).toBeVisible();
      await expect(back).toHaveText('Sessions');
      await back.click();
      await expect.poll(() => hash(window)).toBe('#/sessions');

      // Opened directly: its own list.
      await goTo(window, `/games/${lanternId}` as Route);
      await window.getByRole('button', { name: 'Back to Library' }).click();
      await expect.poll(() => hash(window)).toBe('#/games');

      await goTo(window, `/plan/${harbourId}` as Route);
      await window.getByRole('button', { name: 'Back to Plan' }).click();
      await expect.poll(() => hash(window)).toBe('#/plan');
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

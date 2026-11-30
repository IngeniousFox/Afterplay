import type { Locator, Page } from '@playwright/test';
import { expect, gameIdOf, goTo, launchAfterplay, test, type Route } from './fixtures';
import {
  answerCatalog,
  answerRadar,
  CATALOG_TITLE,
  giveSaga,
  planAsked,
  RADAR_TITLE,
  SAGA_NEXT_TITLE,
  stubPlanCreation,
  USABILITY_SEED as SEED,
} from './usabilityFixture';

// EL REPASO DE USABILIDAD (primera tanda).
//
// LO QUE BLINDA:
//  - A. Nada que exista solo al pasar el ratón: las acciones de las filas del
//    Plan, de Up next y del radar están a la vista con el ratón fuera. La
//    página de un juego dice a dónde vuelve y vuelve por el historial.
//  - B. Una sola puerta para añadir: el alta pregunta a la vista a dónde va
//    el juego, con el destino de serie de cada sitio; se apunta un juego en el
//    Plan sin pasar por la pantalla del Plan; cambiar de destino no pierde el
//    juego elegido; el radar y la saga abren la misma alta.
//  - C. Ctrl K encuentra todo: juegos, sitios («Go to») y acciones, con
//    palabras clave y en grupos con su título; «plan» ofrece primero «Plan a
//    game»; Journey, Upcoming y una sección de Settings se alcanzan escribiendo.
//
// QUÉ ES REAL Y QUÉ ES DOBLE: la app entera es real; la biblioteca es
// inventada (títulos de mentira); el radar, el catálogo y la saga se
// contestan desde el main.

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

      await window.getByRole('button', { name: /Not out yet/ }).click();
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

const destination = (page: Page): Locator =>
  page.getByRole('dialog').getByRole('radiogroup', { name: 'Where does it go?' });
const expectDestination = async (page: Page, label: string): Promise<void> => {
  await expect(
    destination(page).getByRole('radio', { name: new RegExp(`^${label}`) }),
  ).toHaveAttribute('aria-checked', 'true');
};

test.describe('B. One door for adding a game', () => {
  test('plan a game from the top bar without visiting the Plan', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerCatalog(app);
      await stubPlanCreation(app, 'Usability Orchard');
      await window.getByRole('button', { name: 'Add game' }).first().click();
      const dialog = window.getByRole('dialog');
      // The question is in sight before typing anything; outside the Plan, "I have it".
      await expectDestination(window, 'I have it');
      await destination(window)
        .getByRole('radio', { name: /^I want to play it/ })
        .click();
      await expectDestination(window, 'I want to play it');
      // Scanning the disk is for games you have.
      await expect(dialog.getByRole('button', { name: 'Scan your folders' })).toHaveCount(0);
      await dialog.getByRole('textbox', { name: 'Search a game' }).fill('Candidate');
      await dialog.getByRole('button', { name: new RegExp(CATALOG_TITLE) }).click();
      await dialog.getByRole('button', { name: 'Add to Plan' }).click();
      await expect(dialog).toHaveCount(0);
      const orchard = gameIdOf(sandbox, 'Usability Orchard');
      await expect.poll(() => hash(window)).toBe(`#/plan/${orchard}`);
      expect(await planAsked(app)).toEqual([{ igdbId: 991_050 }]);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('the destination changes with a game already chosen, and follows the screen', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerCatalog(app);
      await window.getByRole('button', { name: 'Add game' }).first().click();
      const dialog = window.getByRole('dialog');
      await dialog.getByRole('textbox', { name: 'Search a game' }).fill('Candidate');
      await dialog.getByRole('button', { name: new RegExp(CATALOG_TITLE) }).click();
      await expect(dialog.getByRole('button', { name: 'Add to library' })).toBeVisible();
      await expect(dialog.getByText('Your playthrough')).toBeVisible();

      await destination(window)
        .getByRole('radio', { name: /^I want to play it/ })
        .click();
      await expect(dialog.getByRole('button', { name: 'Add to Plan' })).toBeVisible();
      await expect(dialog.getByText('Your playthrough')).toHaveCount(0);
      // The game is still the chosen one.
      await expect(dialog.getByText(CATALOG_TITLE, { exact: true })).toBeVisible();

      // Arrow keys move the choice, like any radio group.
      await destination(window)
        .getByRole('radio', { name: /^I want to play it/ })
        .press('ArrowLeft');
      await expectDestination(window, 'I have it');
      await expect(dialog.getByRole('button', { name: 'Add to library' })).toBeVisible();
      await window.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);

      // On the Plan screens the same top-bar button opens on "I want to play it"; the
      // Plan header has no second add button of its own.
      await goTo(window, '/plan');
      await expect(window.getByRole('button', { name: 'Refresh data' })).toBeVisible();
      await expect(window.getByRole('button', { name: 'Plan a game' })).toHaveCount(0);
      await window.getByRole('button', { name: 'Add game' }).first().click();
      await expectDestination(window, 'I want to play it');
      await window.keyboard.press('Escape');
      // Not remembered between openings.
      await goTo(window, '/home');
      await window.getByRole('button', { name: 'Add game' }).first().click();
      await expectDestination(window, 'I have it');
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('the radar and the saga open the same dialog with the game chosen', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerRadar(app);
      await answerCatalog(app);
      await goTo(window, '/plan');
      await window.getByRole('button', { name: /Not out yet/ }).click();
      await window.getByRole('button', { name: RADAR_TITLE, exact: true }).click();
      const dialog = window.getByRole('dialog');
      await expectDestination(window, 'I want to play it');
      await expect(dialog.getByText(RADAR_TITLE, { exact: true })).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Add to Plan' })).toBeVisible();
      await destination(window)
        .getByRole('radio', { name: /^I have it/ })
        .click();
      await expect(dialog.getByRole('button', { name: 'Add to library' })).toBeVisible();
      await window.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);

      const lanternId = gameIdOf(sandbox, 'Usability Lantern');
      await giveSaga(app, lanternId);
      await stubPlanCreation(app, 'Usability Harbour');
      await goTo(window, `/games/${lanternId}` as Route);
      await window
        .getByRole('button', { name: new RegExp(SAGA_NEXT_TITLE) })
        .first()
        .click();
      await expectDestination(window, 'I want to play it');
      await expect(dialog.getByText(SAGA_NEXT_TITLE, { exact: true })).toBeVisible();
      await dialog.getByRole('button', { name: 'Add to Plan' }).click();
      await expect(dialog).toHaveCount(0);
      await expect
        .poll(() => hash(window))
        .toBe(`#/plan/${gameIdOf(sandbox, 'Usability Harbour')}`);
      expect(await planAsked(app)).toEqual([{ igdbId: 991_101 }]);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

const openPalette = async (page: Page): Promise<Locator> => {
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog', { name: 'Search games, screens and actions' });
  await expect(palette).toBeVisible();
  return palette;
};

test.describe('C. Ctrl K finds everything', () => {
  test('games, places and actions, grouped, and reached by keywords', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      // Without typing: recently played, the actions, and the places with no tab.
      let palette = await openPalette(window);
      for (const group of ['Recently played', 'Actions', 'Go to']) {
        await expect(palette.getByRole('group', { name: group })).toBeVisible();
      }
      await expect(
        palette.getByRole('group', { name: 'Go to' }).getByRole('option', {
          name: 'Go to Plan › Upcoming',
        }),
      ).toBeVisible();
      await expect(palette.getByRole('option', { name: 'Go to Library' })).toHaveCount(0);

      // "plan": Plan a game first, and Enter opens the dialog on "I want to play it".
      const input = palette.getByRole('combobox');
      await input.fill('plan');
      const first = palette.getByRole('option').first();
      await expect(first).toHaveAccessibleName('Plan a game, To your Plan');
      await expect(first).toHaveAttribute('aria-selected', 'true');
      await input.press('Enter');
      await expectDestination(window, 'I want to play it');
      await window.keyboard.press('Escape');
      await expect(window.getByRole('dialog')).toHaveCount(0);

      // Keywords take you to places: story → Journey, calendar → Upcoming, igdb → Integrations.
      for (const [word, name, target] of [
        ['story', 'Go to Stats › Journey', '#/stats?tab=journey'],
        ['calendar', 'Go to Plan › Upcoming', '#/plan?tab=upcoming'],
        ['igdb', 'Go to Settings › Integrations', '#/settings/integrations'],
      ] as const) {
        palette = await openPalette(window);
        await palette.getByRole('combobox').fill(word);
        await palette.getByRole('option', { name }).click();
        await expect.poll(() => hash(window)).toBe(target);
      }

      // A title: the games come first, with a Plan game said as such.
      palette = await openPalette(window);
      await palette.getByRole('combobox').fill('usability');
      const groups = palette.getByRole('listbox').getByRole('group');
      await expect(groups.first()).toHaveAccessibleName('Games');
      await expect(palette.getByRole('option', { name: /Usability Harbour/ })).toContainText(
        'On your Plan',
      );
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ElectronApplication, Locator, Page } from '@playwright/test';
import { IGDB_KEYS_NEEDED } from '../src/renderer/src/lib/addGame';
import { simulateAskLibrary } from './askLibrary';
import { giveCovers } from './covers';
import {
  expect,
  gameIdOf,
  goTo,
  launchAfterplay,
  offlineCatalog,
  test,
  type Route,
} from './fixtures';
import {
  answerCatalog,
  answerCatalogImages,
  answerPaletteCatalog,
  answerPickDirectory,
  answerRadar,
  answerScan,
  CATALOG_TITLE,
  catalogCalls,
  giveSaga,
  libraryAsked,
  planAsked,
  planInputs,
  RADAR_TITLE,
  SAGA_NEXT_TITLE,
  SCANNED_EXE,
  SCANNED_FOLDER,
  SCANNED_MATCH_TITLE,
  steamStoreDown,
  stubLibraryCreation,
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
//  - D. Ctrl K también encuentra juegos que aún no tienes («Not in Afterplay
//    yet»): Enter abre el alta con el juego elegido; Ctrl+Enter o su botón lo
//    apunta en el Plan con Undo; lo tuyo no sale como nuevo; una frase sigue
//    preguntando a la biblioteca; lo que llega tarde no mueve la selección;
//    sin claves no se pregunta; con el catálogo caído, el resto sigue.
//
// QUÉ ES REAL Y QUÉ ES DOBLE: la app entera es real; la biblioteca es
// inventada (títulos de mentira); el radar, el catálogo, la saga y el alta en
// el Plan se contestan desde el main, sin red.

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
      await expect(dialog.getByRole('tab', { name: 'Scan your folders' })).toHaveCount(0);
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
      await offlineCatalog(app);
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

const catalogGroup = (palette: Locator): Locator =>
  palette.getByRole('group', { name: 'Not in Afterplay yet' });

const ownedGroup = (palette: Locator): Locator =>
  palette.getByRole('group', { name: 'Already in Afterplay' });

const plannedTitles = (page: Page): Promise<string[]> =>
  page.evaluate(async () => (await globalThis.api.games.getPlanned()).map((game) => game.title));

test.describe('C2. Words in any order', () => {
  test('Ctrl K finds a game of yours by its words in any order (ALT-12)', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await offlineCatalog(app);
      const palette = await openPalette(window);
      await palette.getByRole('combobox').fill('lantern usab');
      await expect(
        palette.getByRole('option', { name: /^Usability Lantern/ }).first(),
      ).toBeVisible();
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

test.describe('D. Ctrl K finds games you do not have yet', () => {
  test('a title you do not have: Enter opens Add game with it chosen', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerPaletteCatalog(app);
      await stubPlanCreation(app, 'Usability Orchard');
      const palette = await openPalette(window);
      const input = palette.getByRole('combobox');
      await expect(input).toHaveAttribute(
        'placeholder',
        'Find a game, yours or new, a screen or an action…',
      );
      await input.fill('quillmoor');
      const group = catalogGroup(palette);
      await expect(group).toBeVisible();
      // Five new ones, in the catalog's order, and a quiet row for the rest.
      await expect(group.getByRole('option')).toHaveCount(6);
      const first = group.getByRole('option').first();
      await expect(first).toHaveAccessibleName('Quillmoor Odyssey');
      await expect(first).toHaveAccessibleDescription(
        '2025 · Adventure · Puzzle. Not in Afterplay yet. Enter opens it in Add game; Control Enter adds it to your Plan.',
      );
      await expect(first).toHaveAttribute('aria-selected', 'true');
      await expect(
        group.getByRole('option', { name: 'See all results for “quillmoor”' }),
      ).toBeVisible();
      await expect(
        palette.getByText('Enter to open it in Add game', { exact: true }),
      ).toBeVisible();

      await input.press('Enter');
      await expect(palette).toHaveCount(0);
      const dialog = window.getByRole('dialog');
      await expect(dialog.getByText('Quillmoor Odyssey', { exact: true })).toBeVisible();
      await expectDestination(window, 'I have it');
      await destination(window)
        .getByRole('radio', { name: /^I want to play it/ })
        .click();
      await dialog.getByRole('button', { name: 'Add to Plan' }).click();
      await expect(dialog).toHaveCount(0);
      await expect
        .poll(() => hash(window))
        .toBe(`#/plan/${gameIdOf(sandbox, 'Usability Orchard')}`);
      expect(await planAsked(app)).toEqual([{ igdbId: 991_301 }]);

      // "See all results" opens Add game on its search, with the text.
      const again = await openPalette(window);
      await again.getByRole('combobox').fill('quillmoor');
      await again.getByRole('option', { name: 'See all results for “quillmoor”' }).click();
      await expect(
        window.getByRole('dialog').getByRole('textbox', { name: 'Search a game' }),
      ).toHaveValue('quillmoor');
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('Ctrl Enter and the row button add it to the Plan, and Undo takes it off', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerPaletteCatalog(app);
      // The made-up add answers with a seeded Plan game: Undo takes that one off.
      await stubPlanCreation(app, 'Usability Orchard');
      let palette = await openPalette(window);
      await palette.getByRole('combobox').fill('quillmoor');
      await expect(catalogGroup(palette)).toBeVisible();
      await expect(
        palette.getByText('Ctrl Enter to add it to your Plan', { exact: true }),
      ).toBeVisible();
      await palette.getByRole('combobox').press('Control+Enter');
      await expect(palette).toHaveCount(0);
      await expect(window.getByRole('dialog')).toHaveCount(0);
      await expect(window.getByText('Quillmoor Odyssey is on your Plan')).toBeVisible();
      expect(await planAsked(app)).toEqual([{ igdbId: 991_301 }]);
      expect(await plannedTitles(window)).toContain('Usability Orchard');
      await window.getByRole('button', { name: 'Undo' }).click();
      await expect(window.getByText('Quillmoor Odyssey is off your Plan again.')).toBeVisible();
      await expect.poll(() => plannedTitles(window)).not.toContain('Usability Orchard');

      // The button on the row, always in sight.
      await stubPlanCreation(app, 'Usability Second Pick');
      palette = await openPalette(window);
      await palette.getByRole('combobox').fill('tidewater');
      const row = catalogGroup(palette).getByRole('option', { name: /Tidewater/ });
      const button = row.getByRole('button', { name: 'Add to Plan' });
      await expectShown(window, button);
      await button.click();
      await expect(palette).toHaveCount(0);
      await expect(
        window.getByText(
          'Quillmoor Odyssey: The Tidewater Chapters of the Long Night Archive is on your Plan',
        ),
      ).toBeVisible();
      expect(await planAsked(app)).toEqual([{ igdbId: 991_302 }]);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('a game you already have does not come out as new', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerPaletteCatalog(app);
      const palette = await openPalette(window);
      const input = palette.getByRole('combobox');
      // Listed above by its own name: the catalog's copy goes away.
      await input.fill('harbour');
      await expect(
        catalogGroup(palette).getByRole('option', { name: 'Harbourlight' }),
      ).toBeVisible();
      await expect(palette.getByRole('option', { name: /The Harbour Keeper/ })).toHaveCount(0);
      await expect(
        palette
          .getByRole('group', { name: 'Games' })
          .getByRole('option', { name: /Usability Harbour/ }),
      ).toBeVisible();

      // Found by another name: in its own group, as yours, with its status;
      // Games does not change when the catalog answers.
      await input.fill('harbour keeper');
      const mine = ownedGroup(palette);
      await expect(mine.getByRole('option', { name: /Usability Harbour/ })).toContainText(
        'On your Plan',
      );
      await expect(palette.getByRole('group', { name: 'Games' })).toHaveCount(0);
      await expect(palette.getByRole('option', { name: /The Harbour Keeper/ })).toHaveCount(0);
      // No ask row here: yours goes before the new ones, and Enter opens its page.
      const groups = palette.getByRole('listbox').getByRole('group');
      await expect(groups).toHaveCount(2);
      await expect(groups.nth(0)).toHaveAccessibleName('Already in Afterplay');
      await expect(groups.nth(1)).toHaveAccessibleName('Not in Afterplay yet');
      await input.press('Enter');
      await expect
        .poll(() => hash(window))
        .toBe(`#/plan/${gameIdOf(sandbox, 'Usability Harbour')}`);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('a phrase still asks the library; a title opens Add game', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerPaletteCatalog(app);
      await simulateAskLibrary(app, { result: { ok: false, error: 'network' } });
      let palette = await openPalette(window);
      let input = palette.getByRole('combobox');
      await input.fill('games I beat this year');
      // The catalog answers with something loose: it goes after the ask row.
      await expect(
        catalogGroup(palette).getByRole('option', { name: 'Beatbox Parade' }),
      ).toBeVisible();
      await expect(palette.getByRole('option').first()).toHaveAccessibleName(/Ask your library/);
      await input.press('Enter');
      await expect(palette.getByRole('alert')).toContainText('Couldn’t reach Anthropic.');
      await window.keyboard.press('Escape');
      await expect(palette).toHaveCount(0);

      // ARM-H14: more than 300 characters is said to be too long, not a network failure.
      palette = await openPalette(window);
      input = palette.getByRole('combobox');
      await input.fill('games I beat this year and loved a lot '.repeat(9));
      await palette.getByRole('option', { name: /Ask your library/ }).click();
      await expect(palette.getByRole('alert')).toContainText(
        'That’s too long to ask — keep it under 300 characters.',
      );
      await window.keyboard.press('Escape');
      await expect(palette).toHaveCount(0);

      // A phrase whose catalog answer is a game you have, by another name: it
      // shows right under the ask row, and Enter still asks.
      palette = await openPalette(window);
      input = palette.getByRole('combobox');
      await input.fill('games like the keeper');
      await expect(
        ownedGroup(palette).getByRole('option', { name: /Usability Harbour/ }),
      ).toBeVisible();
      await expect(palette.getByRole('group', { name: 'Games' })).toHaveCount(0);
      const rows = palette.getByRole('option');
      await expect(rows.first()).toHaveAccessibleName(/Ask your library/);
      await expect(rows.first()).toHaveAttribute('aria-selected', 'true');
      await expect(rows.nth(1)).toContainText('Usability Harbour');
      await input.press('Enter');
      await expect(palette.getByRole('alert')).toContainText('Couldn’t reach Anthropic.');
      await window.keyboard.press('Escape');
      await expect(palette).toHaveCount(0);

      palette = await openPalette(window);
      input = palette.getByRole('combobox');
      await input.fill('quillmoor odyssey');
      await expect(catalogGroup(palette)).toBeVisible();
      // A title: the catalog goes before the ask row and takes Enter.
      await expect(palette.getByRole('option').first()).toHaveAccessibleName('Quillmoor Odyssey');
      await expect(palette.getByRole('option', { name: /Ask your library/ })).toBeVisible();
      await input.press('Enter');
      await expect(
        window.getByRole('dialog').getByText('Quillmoor Odyssey', { exact: true }),
      ).toBeVisible();
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('a selection moved by hand stays when the catalog arrives', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerPaletteCatalog(app, { delayMs: 1_500 });
      await simulateAskLibrary(app, { result: { ok: false, error: 'network' } });
      await window.mouse.move(2, 2);
      const palette = await openPalette(window);
      const input = palette.getByRole('combobox');
      // Two words, nothing of yours: only the ask row while the catalog looks.
      await input.fill('usability tales');
      const ask = palette.getByRole('option', { name: /Ask your library/ });
      await expect(ask).toHaveAttribute('aria-selected', 'true');
      await expect(palette.getByText('Looking in the catalog…')).toBeVisible();
      // Moved by hand (the only row, so it stays on it).
      await input.press('ArrowDown');
      // The catalog arrives with a title that goes first…
      await expect(catalogGroup(palette)).toBeVisible();
      await expect(palette.getByRole('option').first()).toHaveAccessibleName('Usability Tales');
      // …and Enter still does what it was going to do.
      await expect(ask).toHaveAttribute('aria-selected', 'true');
      await input.press('Enter');
      await expect(palette.getByRole('alert')).toContainText('Couldn’t reach Anthropic.');
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('without IGDB keys the catalog is not asked, and the empty list says why', async () => {
    const { app, window, sandbox } = await launchAfterplay({
      games: SEED,
      credentials: { twitchClientId: '', twitchClientSecret: '' },
    });
    try {
      await answerPaletteCatalog(app);
      // Without keys the app opens on Settings › Integrations the first time.
      await goTo(window, '/home');
      let palette = await openPalette(window);
      await palette.getByRole('combobox').fill('quillmoor');
      // SCK-H3: what the person can act on comes first, in one block: the keys,
      // then the way to put them. Since 2026-12-02 «Add game» adds by hand
      // without the keys, so it is offered too, after them.
      const title = palette.getByRole('paragraph').filter({ hasText: IGDB_KEYS_NEEDED });
      await expect(title).toBeVisible();
      await expect(palette.getByText('Nothing matches “quillmoor”.')).toHaveCount(0);
      await expect(palette.getByText(/Your library is empty/)).toHaveCount(0);
      await expect(palette.getByRole('button', { name: 'Add game' })).toHaveCount(1);
      await expect(palette).toContainText('Add game takes it by hand');
      const why = (): Locator =>
        palette.getByRole('paragraph').filter({ hasText: 'Add your IGDB keys in' });
      await expect(why()).toBeVisible();
      const [titleBox, whyBox] = await Promise.all([title.boundingBox(), why().boundingBox()]);
      expect(titleBox!.y).toBeLessThan(whyBox!.y);
      // Longer than the catalog's wait: still nothing asked.
      await window.waitForTimeout(800);
      expect(await catalogCalls(app)).toEqual([]);
      await window.keyboard.press('Escape');
      await expect(palette).toHaveCount(0);

      // Add game offers the game by hand, says what the keys would bring, and
      // has the one door to them.
      await window.getByRole('button', { name: 'Add game', exact: true }).first().click();
      const addGame = window
        .getByRole('dialog')
        .filter({ has: window.getByRole('radiogroup', { name: 'Where does it go?' }) });
      await expect(addGame.locator('[data-by-hand-step]')).toBeVisible();
      await expect(addGame.locator('[data-by-hand-line]')).toContainText(
        'Its cover and catalog details come once the keys are added',
      );
      await addGame.getByRole('button', { name: 'Open Integrations' }).click();
      await expect(addGame).toHaveCount(0);
      await expect.poll(() => hash(window)).toBe('#/settings/integrations');
      await expect(window.getByText('Welcome!')).toBeVisible();
      await expect(window.getByText(/everything else already works/i)).toHaveCount(0);

      await goTo(window, '/home');
      palette = await openPalette(window);
      await palette.getByRole('combobox').fill('quillmoor');
      await why().getByRole('button', { name: 'Settings → Integrations' }).click();
      await expect(palette).toHaveCount(0);
      await expect.poll(() => hash(window)).toBe('#/settings/integrations');
      expect(await catalogCalls(app)).toEqual([]);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  // Decision of 2026-12-02: without the IGDB keys a game is added by hand,
  // and every screen takes a game with no cover and no catalog data.
  test('without IGDB keys a game is added by hand, and every screen takes it', async () => {
    const { app, window, sandbox } = await launchAfterplay({
      games: SEED,
      credentials: { twitchClientId: '', twitchClientSecret: '' },
    });
    const pageErrors: string[] = [];
    window.on('pageerror', (error) => pageErrors.push(error.message));
    try {
      await answerPaletteCatalog(app);
      await goTo(window, '/home');
      // From Ctrl K: what was typed is the title.
      const palette = await openPalette(window);
      await palette.getByRole('combobox').fill('Lantern Of Hands');
      await palette.getByRole('button', { name: 'Add game' }).click();
      const addGame = window
        .getByRole('dialog')
        .filter({ has: window.getByRole('radiogroup', { name: 'Where does it go?' }) });
      const step = addGame.locator('[data-by-hand-step]');
      await expect(step.getByRole('textbox', { name: 'Title' })).toHaveValue('Lantern Of Hands');
      await step.getByRole('button', { name: 'Continue' }).click();
      await expect(addGame.locator('[data-by-hand-summary]')).toContainText(
        'Added by hand: no cover and no catalog details.',
      );
      // No cover to pick, no Steam app id to override: nothing from a catalog.
      await expect(addGame.getByText('Override Steam app ID')).toHaveCount(0);
      // The rest of the form, as usual: a past playthrough with its hours.
      await addGame.getByText('I played this before, outside the app').click();
      await addGame.getByRole('button', { name: 'Add to library' }).click();
      await expect(addGame).toHaveCount(0);

      // It is in the library with no catalog link, and its page says so,
      // with the one door to the keys.
      const added = await window.evaluate(() =>
        globalThis.api.games
          .getAll()
          .then((games) => games.find((game) => game.title === 'Lantern Of Hands') ?? null),
      );
      expect(added).not.toBeNull();
      expect(added?.igdbId ?? null).toBeNull();
      expect(added?.steamAppId ?? null).toBeNull();
      await goTo(window, `/games/${added!.id}`);
      const notice = window.locator('[data-catalog-link-notice]');
      await expect(notice).toContainText('Added without the catalog');
      await expect(notice.getByRole('button', { name: 'Open Integrations' })).toBeVisible();

      // Every screen takes it: no page error anywhere.
      for (const route of ['/home', '/games', '/plan', '/sessions', '/stats', '/stats?tab=journey'])
        await goTo(window, route as never);
      await goTo(window, '/games');
      await expect(window.locator('main').getByText('Lantern Of Hands').first()).toBeVisible();
      expect(pageErrors).toEqual([]);
      // Nothing was asked of the catalog on the way.
      expect(await catalogCalls(app)).toEqual([]);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  // With the keys, when neither IGDB nor Steam has the game it can still be
  // added by hand; its page then offers «Find it in the catalog».
  test('with the keys, a game no catalog has is added by hand and can be found later', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await app.evaluate(({ ipcMain }) => {
        ipcMain.removeHandler('igdb:search');
        ipcMain.handle('igdb:search', (_event, query: string) =>
          query.toLowerCase().includes('kiln')
            ? [
                {
                  igdbId: 4242001,
                  title: 'Kiln Of Echoes',
                  coverUrl: null,
                  releaseYear: 2025,
                  platforms: ['PC (Microsoft Windows)'],
                  genres: [],
                  summary: null,
                },
              ]
            : [],
        );
        ipcMain.removeHandler('igdb:searchSteam');
        ipcMain.handle('igdb:searchSteam', () => []);
      });
      await window.getByRole('button', { name: 'Add game', exact: true }).first().click();
      const addGame = window
        .getByRole('dialog')
        .filter({ has: window.getByRole('radiogroup', { name: 'Where does it go?' }) });
      await addGame.getByRole('radio', { name: /I want to play it/ }).click();
      await addGame.getByRole('textbox', { name: 'Search a game' }).fill('Homebrew Pottery Demo');
      await expect(addGame).toContainText('Nothing found in IGDB or on Steam');
      await addGame.getByRole('button', { name: 'Add it by hand' }).click();
      const step = addGame.locator('[data-by-hand-step]');
      await expect(step.getByRole('textbox', { name: 'Title' })).toHaveValue(
        'Homebrew Pottery Demo',
      );
      await expect(step.locator('[data-by-hand-line]')).toContainText(
        'without a cover or catalog details',
      );
      await step.getByRole('button', { name: 'Continue' }).click();
      await addGame.getByRole('button', { name: 'Add to Plan' }).click();
      await expect(addGame).toHaveCount(0);

      const planned = await window.evaluate(() =>
        globalThis.api.games
          .getPlanned()
          .then((games) => games.find((game) => game.title === 'Homebrew Pottery Demo') ?? null),
      );
      expect(planned?.igdbId ?? null).toBeNull();
      await goTo(window, `/plan/${planned!.id}`);
      const notice = window.locator('[data-catalog-link-notice]');
      await notice.getByRole('button', { name: 'Find it in the catalog' }).click();
      const find = window.getByRole('dialog').filter({ hasText: 'Pick its entry' });
      await find.getByRole('textbox', { name: 'Search the catalog' }).fill('Kiln');
      await find.getByRole('radio', { name: /Kiln Of Echoes/ }).click();
      await expect(find.getByRole('button', { name: 'Use Kiln Of Echoes' })).toBeEnabled();
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('with the catalog down, a quiet line and the rest works', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerPaletteCatalog(app, { down: true });
      const palette = await openPalette(window);
      const input = palette.getByRole('combobox');
      await input.fill('usability');
      // La misma frase que «Add game» (TRA-H5).
      await expect(
        palette.getByText('Couldn’t reach the catalog — check your connection and try again.'),
      ).toBeVisible();
      await expect(catalogGroup(palette)).toHaveCount(0);
      const first = palette.getByRole('option').first();
      await expect(first).toHaveAttribute('aria-selected', 'true');
      await expect(first).toContainText('Usability');
      await input.press('Enter');
      await expect(palette).toHaveCount(0);
      await expect.poll(() => hash(window)).toMatch(/^#\/(games|plan)\//);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  // BIB-H29: sin red, la búsqueda de «Add game» no puede quedarse en blanco.
  test('with the catalog down, Add game says it cannot reach it', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerPaletteCatalog(app, { down: true });
      await window.getByRole('button', { name: 'Add game' }).first().click();
      const dialog = window.getByRole('dialog');
      await dialog.getByRole('textbox', { name: 'Search a game' }).fill('Lantern');
      await expect(
        dialog.getByText('Couldn’t reach the catalog — check your connection and try again.'),
      ).toBeVisible({ timeout: 20_000 });
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

// LO QUE BLINDA (E, la prueba a fondo del alta, capítulo 12): «Change» no deja
// la carpeta ni el .exe del juego anterior (ALT-11) y el formulario dice qué
// trajo el escaneo (ALT-18); Esc en un desplegable cierra solo el desplegable
// (ALT-9); un doble clic guarda una vez (ALT-8); un fin antes del inicio se
// dice y bloquea, según la precisión de cada fecha (ALT-15); un App ID oculto
// no bloquea el Plan (ALT-17).
const pickCatalogGame = async (page: Page): Promise<Locator> => {
  await page.getByRole('button', { name: 'Add game' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Search a game' }).fill('Candidate');
  await dialog.getByRole('button', { name: new RegExp(CATALOG_TITLE) }).click();
  await expect(dialog.getByRole('button', { name: 'Add to library' })).toBeVisible();
  return dialog;
};

test.describe('E. Add game keeps what you chose, and nothing else', () => {
  test('Change after a scanned folder leaves no folder or executable on the next game', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerCatalog(app);
      await answerScan(app);
      await stubLibraryCreation(app, 'Usability Lantern');
      await window.getByRole('button', { name: 'Add game' }).first().click();
      const dialog = window.getByRole('dialog');
      await dialog.getByRole('tab', { name: 'Scan your folders' }).click();
      await dialog.getByRole('button', { name: new RegExp(SCANNED_MATCH_TITLE) }).click();
      // Game A, from its folder: the form says where it came from.
      await expect(dialog.getByRole('textbox', { name: 'Executable path' })).toHaveValue(
        SCANNED_EXE,
      );
      await expect(dialog.getByRole('textbox', { name: 'Install folder' })).toHaveValue(
        SCANNED_FOLDER,
      );
      await expect(dialog.getByText('Saltmarsh Tales', { exact: true })).toBeVisible();

      // Change, back to the scan list, then the catalog: game B.
      await dialog.getByRole('button', { name: 'Change game', exact: true }).click();
      await dialog.getByRole('tab', { name: 'Search the catalog' }).click();
      await dialog.getByRole('textbox', { name: 'Search a game' }).fill('Candidate');
      await dialog.getByRole('button', { name: new RegExp(CATALOG_TITLE) }).click();
      await expect(dialog.getByRole('textbox', { name: 'Executable path' })).toHaveValue('');
      await expect(dialog.getByRole('textbox', { name: 'Install folder' })).toHaveValue('');
      await expect(dialog.getByText(/on disk$/)).toHaveCount(0);

      await dialog.getByRole('button', { name: 'Add to library' }).click();
      await expect(dialog).toHaveCount(0);
      const asked = await libraryAsked(app);
      expect(asked).toHaveLength(1);
      expect(asked[0].source).toEqual({ igdbId: 991_050 });
      expect(asked[0].executablePath).toBeNull();
      expect(asked[0].installDirectory).toBeNull();
      expect(asked[0].installSizeBytes).toBeNull();
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('closing Add game or Edit game keeps what you wrote, and Start over clears it', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerCatalog(app);
      // Add game: a chosen game and a note, then Escape. Reopened, it is all there.
      let dialog = await pickCatalogGame(window);
      await expect(dialog.getByRole('button', { name: 'Start over' })).toBeVisible();
      // Written now, not kept from before: no «Draft kept» (TRA-H4).
      await expect(dialog.getByText('Draft kept', { exact: true })).toHaveCount(0);
      await dialog.getByRole('checkbox', { name: /^I played this before/ }).click();
      await window.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await window.getByRole('button', { name: 'Add game' }).first().click();
      dialog = window.getByRole('dialog');
      await expect(dialog.getByText(CATALOG_TITLE, { exact: true })).toBeVisible();
      await expect(dialog.getByRole('checkbox', { name: /^I played this before/ })).toHaveAttribute(
        'aria-checked',
        'true',
      );
      // Reopened with what was left: it says so, next to Start over (TRA-H4).
      await expect(dialog.getByText('Draft kept', { exact: true })).toBeVisible();
      // Start over: back to an empty search, and nothing left to clear.
      await dialog.getByRole('button', { name: 'Start over' }).click();
      await expect(dialog.getByRole('textbox', { name: 'Search a game' })).toHaveValue('');
      await expect(dialog.getByRole('button', { name: 'Start over' })).toHaveCount(0);
      await expect(dialog.getByText('Draft kept', { exact: true })).toHaveCount(0);
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await window.getByRole('button', { name: 'Add game' }).first().click();
      await expect(dialog.getByRole('textbox', { name: 'Search a game' })).toHaveValue('');
      await window.keyboard.press('Escape');

      // Edit game: a changed title survives Escape; Start over brings the saved one back.
      const lanternId = gameIdOf(sandbox, 'Usability Lantern');
      await goTo(window, `/games/${lanternId}` as Route);
      await window.getByRole('button', { name: 'Edit', exact: true }).click();
      const title = dialog.getByRole('textbox', { name: 'Title' });
      await expect(title).toHaveValue('Usability Lantern');
      await expect(dialog.getByRole('button', { name: 'Start over' })).toHaveCount(0);
      await title.fill('Usability Lantern (draft)');
      await expect(dialog.getByText('Draft kept', { exact: true })).toHaveCount(0);
      await window.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await window.getByRole('button', { name: 'Edit', exact: true }).click();
      await expect(title).toHaveValue('Usability Lantern (draft)');
      // TRA-H4: Escape keeps the draft on purpose; reopened, the dialog says so.
      await expect(dialog.getByText('Draft kept', { exact: true })).toBeVisible();
      await dialog.getByRole('button', { name: 'Start over' }).click();
      await expect(title).toHaveValue('Usability Lantern');
      await expect(dialog.getByText('Draft kept', { exact: true })).toHaveCount(0);
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await window.getByRole('button', { name: 'Edit', exact: true }).click();
      await expect(title).toHaveValue('Usability Lantern');
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('a scanned folder with no executable says so in the form', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerScan(app, { withExecutable: false });
      await window.getByRole('button', { name: 'Add game' }).first().click();
      const dialog = window.getByRole('dialog');
      await dialog.getByRole('tab', { name: 'Scan your folders' }).click();
      await dialog.getByRole('button', { name: new RegExp(SCANNED_MATCH_TITLE) }).click();
      await expect(dialog.getByRole('textbox', { name: 'Install folder' })).toHaveValue(
        SCANNED_FOLDER,
      );
      await expect(dialog.getByRole('textbox', { name: 'Executable path' })).toHaveValue('');
      await expect(
        dialog.getByText('No executable found — set it later if you want the watcher.'),
      ).toBeVisible();
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('Escape in a dropdown closes the dropdown, not the dialog', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerCatalog(app);
      const dialog = await pickCatalogGame(window);
      await dialog.getByRole('checkbox', { name: /^I played this before/ }).click();

      // Platform: the searchable one, its filter has the focus.
      await dialog.getByRole('button', { name: 'Steam', exact: true }).first().click();
      const filter = dialog.getByRole('textbox', { name: 'Filter options' });
      await expect(filter).toBeFocused();
      await window.keyboard.press('Escape');
      await expect(filter).toHaveCount(0);
      await expect(dialog).toBeVisible();

      // Status: a plain list, the focus on its button.
      await dialog.getByRole('button', { name: 'Beaten', exact: true }).click();
      await expect(dialog.getByRole('button', { name: 'Dropped', exact: true })).toBeVisible();
      await window.keyboard.press('Escape');
      await expect(dialog.getByRole('button', { name: 'Dropped', exact: true })).toHaveCount(0);
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('checkbox', { name: /^I played this before/ })).toHaveAttribute(
        'aria-checked',
        'true',
      );

      // With nothing open, Escape still closes the dialog.
      await window.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('a double click on Add to library saves once', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerCatalog(app);
      await stubLibraryCreation(app, 'Usability Lantern', { delayMs: 400 });
      const dialog = await pickCatalogGame(window);
      await dialog.getByRole('button', { name: 'Add to library' }).dblclick();
      await expect(dialog).toHaveCount(0);
      await expect
        .poll(() => hash(window))
        .toBe(`#/games/${gameIdOf(sandbox, 'Usability Lantern')}`);
      expect(await libraryAsked(app)).toHaveLength(1);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('a finish before the start is said and blocks the add, by precision', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerCatalog(app);
      const dialog = await pickCatalogGame(window);
      await dialog.getByRole('checkbox', { name: /^I played this before/ }).click();
      const add = dialog.getByRole('button', { name: 'Add to library' });
      const warning = dialog.getByRole('alert').filter({ hasText: 'before “Started”' });

      // Playthrough 1 only («Purchased on» has its own Day/Month/Year above).
      const panel = dialog.locator('div.flex-col.gap-3', { hasText: 'Finished / left' }).last();
      // The picker's own popover (the previous one may still be fading out).
      const popovers = window.locator('[data-slot="popover-content"]');
      // A picker set to Year: its field ("Not set"), then the year (today's page
      // of twelve years holds both).
      const chooseYear = async (nth: number, year: string): Promise<void> => {
        await expect(popovers).toHaveCount(0);
        await panel.getByRole('button', { name: 'Year', exact: true }).nth(nth).click();
        await panel.getByRole('button', { name: 'Not set' }).first().click();
        await popovers.getByRole('button', { name: year, exact: true }).click();
      };

      await chooseYear(0, '2023');
      await chooseYear(1, '2020');
      await expect(warning).toBeVisible();
      await expect(add).toBeDisabled();
      // El campo que no vale se marca como un número que no vale, y apunta al aviso.
      const finished = panel.locator('[data-date-field="Finished / left"]');
      await expect(finished).toHaveAttribute('aria-invalid', 'true');
      await expect(panel.locator('[data-date-field="Started"]')).not.toHaveAttribute(
        'aria-invalid',
        'true',
      );
      await window.screenshot({ path: test.info().outputPath('add-game-invalid-date.png') });

      // "Started 2023" with "Finished March 2023" is fine.
      await panel.getByRole('button', { name: 'Clear finished / left' }).click();
      await panel.getByRole('button', { name: 'Month', exact: true }).nth(1).click();
      await expect(popovers).toHaveCount(0);
      await panel.getByRole('button', { name: 'Not set' }).click();
      // The month grid opens on the start's year (2023).
      await popovers.getByRole('button', { name: 'Mar', exact: true }).click();
      await expect(warning).toHaveCount(0);
      await expect(add).toBeEnabled();
      await expect(panel.locator('[data-date-field="Finished / left"]')).not.toHaveAttribute(
        'aria-invalid',
        'true',
      );
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('a Steam App ID typed before switching to the Plan does not block it', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerCatalog(app);
      const dialog = await pickCatalogGame(window);
      await dialog.getByRole('textbox', { name: 'OVERRIDE STEAM APP ID' }).fill('abc');
      await expect(dialog.getByText('Enter a valid numeric App ID.')).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Add to library' })).toBeDisabled();
      await destination(window)
        .getByRole('radio', { name: /^I want to play it/ })
        .click();
      await expect(dialog.getByRole('button', { name: 'Add to Plan' })).toBeEnabled();
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

// Las dos carpetas de ALT-26: la elegida con Browse (con su tamaño) y otra escrita a mano.
const PICKED_FOLDER = 'C:\\Usability Games\\Picked';
const TYPED_FOLDER = 'C:\\Usability Games\\Typed';

// LO QUE BLINDA (F, la segunda tanda del capítulo 12): un número que no vale
// se dice junto a su campo, en inglés, y no se guarda nada (ALT-20, ALT-21,
// ALT-31); lo que se oculta no viaja (ALT-22); un día nuevo cruzado con el
// diálogo abierto se puede elegir (ALT-25); el tamaño de una carpeta escrita a
// mano no es el de la elegida (ALT-26); Cancel y la X se apagan mientras guarda
// (ALT-27); las candidatas de imagen tienen nombre (ALT-30); Steam caído no es
// «Nothing found» (ALT-23); un acceso directo se cambia por su .exe (ALT-24);
// un playthrough extra en «Playing» se queda en «Playing».
test.describe('F. Add game says what is wrong, and saves only what it shows', () => {
  test('numbers that are not plain amounts are said in English and nothing is saved', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    const pageErrors: string[] = [];
    window.on('pageerror', (error) => pageErrors.push(String(error)));
    try {
      await answerCatalog(app);
      await stubLibraryCreation(app, 'Usability Lantern');
      await stubPlanCreation(app, 'Usability Orchard');
      const dialog = await pickCatalogGame(window);
      const add = dialog.getByRole('button', { name: 'Add to library' });

      // ALT-21 and ALT-31: the spend.
      const money = dialog.getByRole('textbox', { name: 'Money spent (€)' });
      await money.fill('-5');
      await expect(dialog.getByText('The amount can’t be negative.')).toBeVisible();
      await expect(money).toHaveAttribute('aria-invalid', 'true');
      await expect(add).toBeDisabled();
      await money.fill('1e3');
      await expect(
        dialog.getByText('Enter the amount as a plain number, like 19.99.'),
      ).toBeVisible();
      await expect(add).toBeDisabled();
      // ALT-33: a half-typed number is said too, not read as empty.
      for (const half of ['1e', '-', '.']) {
        await money.fill(half);
        await expect(
          dialog.getByText('Enter the amount as a plain number, like 19.99.'),
        ).toBeVisible();
        await expect(add).toBeDisabled();
      }
      await money.fill('19.99');
      await expect(add).toBeEnabled();

      // ALT-21: the hours played before.
      await dialog.getByRole('checkbox', { name: /^I played this before/ }).click();
      const hours = dialog.getByRole('textbox', { name: 'Hours played outside the app' });
      await hours.fill('-10');
      await expect(dialog.getByText('Hours can’t be negative.')).toBeVisible();
      await expect(add).toBeDisabled();
      await hours.fill('1e');
      await expect(
        dialog.getByText('Enter hours as a plain number, like 42 or 12.5.'),
      ).toBeVisible();
      await expect(add).toBeDisabled();
      // A comma is a decimal separator too (decision K): «12,5» is 12.5 hours.
      await hours.fill('12,5');
      await expect(add).toBeEnabled();

      // ALT-20: the SteamGridDB id, also on the Plan.
      await dialog.getByRole('button', { name: 'SteamGridDB ID' }).click();
      const sgdb = dialog.getByRole('textbox', { name: 'SteamGridDB game ID' });
      const sgdbProblem = dialog.getByText('Enter the ID as a whole number above 0, like 5219.');
      await sgdb.fill('2.5');
      await expect(sgdbProblem).toBeVisible();
      await expect(add).toBeDisabled();
      await destination(window)
        .getByRole('radio', { name: /^I want to play it/ })
        .click();
      const addToPlan = dialog.getByRole('button', { name: 'Add to Plan' });
      await expect(addToPlan).toBeDisabled();
      await sgdb.fill('-3');
      await expect(sgdbProblem).toBeVisible();
      await expect(addToPlan).toBeDisabled();
      // Folded, the warning stays in sight.
      await dialog.getByRole('button', { name: /^SteamGridDB ID/ }).click();
      await expect(sgdbProblem).toBeVisible();
      await addToPlan.click({ force: true });
      expect(await planAsked(app)).toEqual([]);

      // Fixed, it goes as a number, with the rest as written.
      await destination(window)
        .getByRole('radio', { name: /^I have it/ })
        .click();
      await dialog.getByRole('button', { name: /^SteamGridDB ID/ }).click();
      await sgdb.fill('5219');
      await add.click();
      await expect(dialog).toHaveCount(0);
      const asked = await libraryAsked(app);
      expect(asked).toHaveLength(1);
      expect(asked[0].steamGridDbId).toBe(5219);
      expect(asked[0].moneySpent).toBe(19.99);
      expect(asked[0].hoursPlayed).toBe(12.5);
      // No raw IPC error and no uncaught exception on the way.
      expect(pageErrors).toEqual([]);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('notes hidden by unticking «Add notes» are not saved', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerCatalog(app);
      await stubLibraryCreation(app, 'Usability Lantern');
      await stubPlanCreation(app, 'Usability Orchard');
      let dialog = await pickCatalogGame(window);
      const addNotes = dialog.getByRole('checkbox', { name: /^Add notes/ });
      await addNotes.click();
      await dialog.getByRole('textbox', { name: 'Game notes' }).fill('A note I took back.');
      await addNotes.click();
      await expect(dialog.getByRole('textbox', { name: 'Game notes' })).toHaveCount(0);
      await dialog.getByRole('button', { name: 'Add to library' }).click();
      await expect(dialog).toHaveCount(0);
      expect((await libraryAsked(app))[0].gameNotes).toBeNull();

      // The same dialog on the Plan: a note in sight still travels.
      await goTo(window, '/home');
      dialog = await pickCatalogGame(window);
      await destination(window)
        .getByRole('radio', { name: /^I want to play it/ })
        .click();
      await dialog.getByRole('checkbox', { name: /^Add notes/ }).click();
      await dialog.getByRole('textbox', { name: 'Game notes' }).fill('Kept, it is in sight.');
      await dialog.getByRole('button', { name: 'Add to Plan' }).click();
      await expect(dialog).toHaveCount(0);
      expect((await planInputs(app)).map((input) => input.gameNotes)).toEqual([
        'Kept, it is in sight.',
      ]);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('a day that begins with the dialog open can be picked', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerCatalog(app);
      // Fixed Date with ordinary timers: half a minute before midnight.
      await window.clock.setFixedTime(new Date(2026, 2, 10, 23, 59, 30));
      const dialog = await pickCatalogGame(window);
      const popover = window.locator('[data-slot="popover-content"]');
      const purchasedOn = dialog.getByRole('button', { name: '10 Mar 2026' });
      await purchasedOn.click();
      await expect(popover.locator('[data-day="2026-03-10"]')).not.toHaveAttribute('data-disabled');
      await expect(popover.locator('[data-day="2026-03-11"]')).toHaveAttribute(
        'data-disabled',
        'true',
      );
      await purchasedOn.click();
      await expect(popover).toHaveCount(0);

      // Midnight passes with the dialog open; the picker opens again.
      await window.clock.setFixedTime(new Date(2026, 2, 11, 0, 0, 30));
      await purchasedOn.click();
      const newDay = popover.locator('[data-day="2026-03-11"]');
      await expect(newDay).not.toHaveAttribute('data-disabled');
      await expect(newDay.getByRole('button')).toHaveAccessibleName(/^Today, /);
      await newDay.getByRole('button').click();
      await expect(dialog.getByRole('button', { name: '11 Mar 2026' })).toBeVisible();
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('an extra playthrough set to Playing stays on Playing', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerCatalog(app);
      const dialog = await pickCatalogGame(window);
      await dialog.getByRole('checkbox', { name: /^I played this before/ }).click();
      await dialog.getByRole('button', { name: 'Add another playthrough' }).click();
      await expect(dialog.getByText('Finished / left', { exact: true })).toHaveCount(2);
      // Playthrough 2's status: the second «Beaten».
      await dialog.getByRole('button', { name: 'Beaten', exact: true }).nth(1).click();
      await dialog.getByRole('button', { name: 'Playing', exact: true }).click();
      await expect(dialog.getByRole('button', { name: 'Playing', exact: true })).toHaveCount(1);
      await expect(dialog.getByRole('button', { name: 'Beaten', exact: true })).toHaveCount(1);
      // Still playing: no end to note.
      await expect(dialog.getByText('Finished / left', { exact: true })).toHaveCount(1);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('a typed folder has no size; Cancel and Close wait while it adds', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerCatalog(app);
      await answerPickDirectory(app, { path: PICKED_FOLDER, sizeBytes: 9_245 });
      await stubLibraryCreation(app, 'Usability Lantern', { delayMs: 800 });
      const dialog = await pickCatalogGame(window);
      await dialog.getByRole('button', { name: 'Browse' }).last().click();
      const folder = dialog.getByRole('textbox', { name: 'Install folder' });
      await expect(folder).toHaveValue(PICKED_FOLDER);
      await expect(dialog.getByText('9 KB on disk')).toBeVisible();
      await folder.fill(TYPED_FOLDER);
      await expect(dialog.getByText(/on disk$/)).toHaveCount(0);

      await dialog.getByRole('button', { name: 'Add to library' }).click();
      await expect(dialog.getByRole('button', { name: 'Adding…' })).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled();
      await expect(dialog.getByRole('button', { name: 'Close' })).toBeDisabled();
      await expect(dialog).toHaveCount(0);
      const asked = await libraryAsked(app);
      expect(asked[0].installDirectory).toBe(TYPED_FOLDER);
      expect(asked[0].installSizeBytes).toBeNull();
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('image candidates have names, and Steam down is not «Nothing found»', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerCatalog(app);
      await answerCatalogImages(app);
      const dialog = await pickCatalogGame(window);
      await dialog.getByRole('button', { name: 'Change cover' }).click();
      await expect(dialog.getByRole('button', { name: 'Use cover 1 of 3' })).toBeVisible();
      await expect(
        dialog.getByRole('button', { name: 'Use cover 3 of 3, from SteamGridDB' }),
      ).toBeVisible();
      await dialog.getByRole('button', { name: 'Back' }).click();
      await window.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);

      // A Steam store result says where it comes from, not its store number
      // (INT-H2, «de paso»).
      await app.evaluate(({ ipcMain }) => {
        ipcMain.removeHandler('igdb:search');
        ipcMain.handle('igdb:search', () => []);
        ipcMain.removeHandler('igdb:searchSteam');
        ipcMain.handle('igdb:searchSteam', () => [
          { appId: 4815162, title: 'Steam only title', thumbnailUrl: null },
        ]);
      });
      await window.getByRole('button', { name: 'Add game' }).first().click();
      await dialog.getByRole('button', { name: 'Start over' }).click();
      await dialog.getByRole('textbox', { name: 'Search a game' }).fill('Steam only title');
      await expect(dialog.getByTestId('steam-fallback-source')).toHaveText('From the Steam store');
      await expect(dialog.getByText(/4815162/)).toHaveCount(0);
      await window.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);

      await steamStoreDown(app);
      await window.getByRole('button', { name: 'Add game' }).first().click();
      // The chosen game came back as a draft (decision E): start over.
      await dialog
        .getByRole('button', { name: 'Start over' })
        .click({ timeout: 2000 })
        .catch(() => undefined);
      // Another title: the one above is already answered and kept by the dialog.
      await dialog.getByRole('textbox', { name: 'Search a game' }).fill('Steam only sequel');
      await expect(dialog.getByText(/Steam couldn't be reached to look there/)).toBeVisible();
      await expect(dialog.getByText(/Nothing found in IGDB or on Steam/)).toHaveCount(0);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('a Windows shortcut is swapped for the game it opens, or refused', async () => {
    test.skip(process.platform !== 'win32', 'Windows shortcuts only exist on Windows.');
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerCatalog(app);
      await stubLibraryCreation(app, 'Usability Lantern');
      // Two real shortcuts: one to an .exe (Electron's own), one to a folder.
      const links = await app.evaluate(({ shell }, dir) => {
        const toExe = `${dir}\\Usability Game.lnk`;
        const toFolder = `${dir}\\Usability Folder.lnk`;
        shell.writeShortcutLink(toExe, { target: process.execPath });
        shell.writeShortcutLink(toFolder, { target: dir });
        return { toExe, toFolder, exe: process.execPath, dir };
      }, sandbox.userDataDir);
      const dialog = await pickCatalogGame(window);
      const executable = dialog.getByRole('textbox', { name: 'Executable path' });
      const add = dialog.getByRole('button', { name: 'Add to library' });

      await executable.fill(links.toFolder);
      await expect(
        dialog.getByText(/^This shortcut opens .+, which isn’t an \.exe\./),
      ).toBeVisible();
      await expect(add).toBeDisabled();

      await executable.fill(links.toExe);
      await expect(executable).toHaveValue(links.exe);
      await expect(
        dialog.getByText('Usability Game.lnk is a shortcut, so the game it opens is used instead'),
      ).toBeVisible();
      await expect(add).toBeEnabled();
      await add.click();
      await expect(dialog).toHaveCount(0);
      expect((await libraryAsked(app))[0].executablePath).toBe(links.exe);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

// ── G. EL ARMAZÓN (capítulo 11 de la prueba a fondo) ────────────────────────
//
// LO QUE BLINDA: el aro de foco se pinta con el teclado (ARM-H3); una ruta que
// no existe se pinta dentro del armazón, con la barra y una salida (ARM-H2);
// Ctrl K no se abre encima de una confirmación (ARM-H12) y con solo signos no
// lista la biblioteca, mientras «Add game» sigue a mano aunque haya una fila
// de preguntar (ARM-H13, H15); el modo ambiente no entra encima de un diálogo
// y la tecla que lo despierta no pulsa el botón enfocado (ARM-H10, H9); con
// tres juegos en marcha, el tercero se alcanza y se para (ARM-H6).

type FocusInfo = { name: string; style: string; width: string };

/** El control enfocado y su contorno calculado. */
const focused = (page: Page): Promise<FocusInfo | null> =>
  page.evaluate(() => {
    const element = document.activeElement as HTMLElement | null;
    if (!element || element === document.body) return null;
    const style = getComputedStyle(element);
    return {
      name: (element.getAttribute('aria-label') ?? element.textContent ?? '').trim(),
      style: style.outlineStyle,
      width: style.outlineWidth,
    };
  });

/** Tab hasta el control con ese nombre; devuelve su contorno. */
const tabTo = async (page: Page, name: string, limit = 25): Promise<FocusInfo> => {
  for (let step = 0; step < limit; step++) {
    await page.keyboard.press('Tab');
    const info = await focused(page);
    if (info?.name === name) return info;
  }
  throw new Error(`Tab did not reach «${name}»`);
};

const goToHash = async (page: Page, target: string): Promise<void> => {
  await page.evaluate((next) => {
    globalThis.location.hash = next;
  }, target);
};

test.describe('G. The shell', () => {
  test('keyboard focus draws a ring on links, buttons and the search', async ({ afterplay }) => {
    const { window } = afterplay;
    await goTo(window, '/games');
    await window.mouse.move(2, 2);
    await window.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    for (const name of [
      'Afterplay',
      'Library',
      'Search games, screens and actions',
      'Add game',
      'Settings',
    ]) {
      const ring = await tabTo(window, name);
      expect(ring, name).toEqual({ name, style: 'solid', width: '2px' });
    }
    // Con el ratón no hay aro: es solo para el teclado.
    await window.getByRole('link', { name: 'Library' }).click();
    expect((await focused(window))?.style).toBe('none');
  });

  // ARM-H3 (una de tres pasadas): un Tab dentro de «Add game» salió a «Big
  // Picture mode». La vuelta de Base UI espera a un fotograma; sin fotogramas
  // (dos Tabs seguidos, o una ventana tapada) el foco se escapaba. Ahora la
  // vuelta es en el mismo keydown.
  test('Tab stays inside Add game even with no animation frames', async ({ afterplay }) => {
    const { window } = afterplay;
    await goTo(window, '/games');
    await window.getByRole('button', { name: 'Add game' }).first().click();
    const dialog = window.getByRole('dialog');
    await expect(dialog.getByPlaceholder('Search a game by its title…')).toBeVisible();
    await window.waitForTimeout(300);
    await window.evaluate(() => {
      globalThis.requestAnimationFrame = (): number => 0;
    });
    const inside = (): Promise<boolean> =>
      window.evaluate(() => document.activeElement?.closest('[data-modal-shell]') !== null);
    // Al último control, y Tab tres veces: siempre dentro.
    await window.evaluate(() => {
      const shell = document.querySelector<HTMLElement>('[data-modal-shell]');
      const controls = [
        ...(shell?.querySelectorAll<HTMLElement>('button, input, [tabindex]') ?? []),
      ].filter(
        (el) => el.tabIndex >= 0 && !el.hasAttribute('disabled') && el.getClientRects().length > 0,
      );
      controls.at(-1)?.focus();
    });
    for (let step = 0; step < 3; step++) {
      await window.keyboard.press('Tab');
      expect(await inside(), `Tab ${step + 1}`).toBe(true);
    }
    // Y hacia atrás desde el primero.
    await dialog.getByRole('button', { name: 'Close', exact: true }).focus();
    for (let step = 0; step < 3; step++) {
      await window.keyboard.press('Shift+Tab');
      expect(await inside(), `Shift+Tab ${step + 1}`).toBe(true);
    }
    await window.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });

  test('an unknown route keeps the top bar and a way back', async ({ afterplay }) => {
    const { window } = afterplay;
    const routerErrors: string[] = [];
    window.on('console', (message) => {
      if (message.text().includes('React Router default ErrorBoundary')) {
        routerErrors.push(message.text());
      }
    });
    await goToHash(window, '#/ruta-que-no-existe');
    const notFound = window.getByTestId('route-not-found');
    await expect(notFound).toBeVisible();
    await expect(notFound).toContainText('This page doesn’t exist');
    await expect(window.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await expect(window.getByText('Unexpected Application Error')).toHaveCount(0);

    // Ctrl K sigue funcionando desde ahí.
    const palette = await openPalette(window);
    await window.keyboard.press('Escape');
    await expect(palette).toHaveCount(0);

    // Los botones de ui/button también llevan su aro con el teclado.
    await notFound.getByRole('button', { name: 'Go to Home' }).focus();
    const ring = await tabTo(window, 'Open Library', 5);
    expect(ring).toEqual({ name: 'Open Library', style: 'solid', width: '2px' });

    await notFound.getByRole('button', { name: 'Go to Home' }).click();
    await expect.poll(() => hash(window)).toBe('#/home');
    expect(routerErrors).toEqual([]);
  });

  test('Ctrl K: symbols list nothing, Add game stays, and never over a confirmation', async ({
    afterplay,
  }) => {
    const { app, window, sandbox } = afterplay;
    await offlineCatalog(app);

    // Solo signos: ni la biblioteca entera ni la fila de preguntar.
    let palette = await openPalette(window);
    let input = palette.getByRole('combobox');
    await input.fill('!!!');
    await expect(palette.getByText('Nothing matches “!!!”.')).toBeVisible();
    await expect(palette.getByRole('group', { name: 'Games' })).toHaveCount(0);
    await expect(palette.getByRole('option')).toHaveCount(0);
    await window.keyboard.press('Escape');
    await expect(palette).toHaveCount(0);

    // Con «Ask your library» disponible, lo que no casa con nada tuyo sigue
    // ofreciendo «Add game» con lo escrito.
    await simulateAskLibrary(app, { result: { ok: false, error: 'network' } });
    palette = await openPalette(window);
    input = palette.getByRole('combobox');
    await input.fill('!!!');
    await expect(palette.getByText('Nothing matches “!!!”.')).toBeVisible();
    await expect(palette.getByRole('option', { name: /Ask your library/ })).toHaveCount(0);
    await input.fill('zzzzqx');
    await expect(palette.getByRole('option', { name: /Ask your library/ })).toBeVisible();
    const add = palette.getByTestId('palette-add-game');
    await expect(add).toBeVisible();
    await expect(add).toContainText('nothing of yours matches “zzzzqx”');
    await add.click();
    await expect(palette).toHaveCount(0);
    await expect(
      window.getByRole('dialog').getByPlaceholder('Search a game by its title…'),
    ).toHaveValue('zzzzqx');
    await window.keyboard.press('Escape');
    await expect(window.getByRole('dialog')).toHaveCount(0);

    // Encima de «Delete game», Ctrl K no hace nada.
    await goTo(window, `/games/${gameIdOf(sandbox, '112 Operator')}` as Route);
    await window.getByRole('button', { name: 'Delete game' }).click();
    const confirm = window.getByRole('alertdialog');
    await expect(confirm).toBeVisible();
    await window.keyboard.press('Control+k');
    await window.waitForTimeout(300);
    await expect(
      window.getByRole('dialog', { name: 'Search games, screens and actions' }),
    ).toHaveCount(0);
    await window.keyboard.press('Escape');
    await expect(confirm).toHaveCount(0);
  });

  test('ambient mode: never over a confirmation, and the waking key does nothing else', async () => {
    const { app, window, sandbox } = await launchAfterplay();
    try {
      await giveCovers(app, window, sandbox, ['Terraria', 'Alan Wake', '112 Operator']);
      // Tres segundos de espera en vez de tres minutos.
      await app.evaluate(({ ipcMain }) => {
        ipcMain.removeHandler('settings:getAmbientIdleMinutes');
        ipcMain.handle('settings:getAmbientIdleMinutes', () => 0.05);
      });
      await window.reload();
      await window.waitForLoadState('domcontentloaded');
      const ambient = window.locator('[data-afterplay-ambient]');

      // Con «Delete game» abierto no entra (ARM-H10).
      await goTo(window, `/games/${gameIdOf(sandbox, '112 Operator')}` as Route);
      await window.getByRole('button', { name: 'Delete game' }).click();
      const confirm = window.getByRole('alertdialog');
      await expect(confirm).toBeVisible();
      await window.waitForTimeout(6_000);
      await expect(ambient).toHaveCount(0);
      await window.keyboard.press('Escape');
      await expect(confirm).toHaveCount(0);

      // Con el foco en «Add game», el Intro que lo despierta no abre el alta (ARM-H9).
      await goTo(window, '/home');
      await window.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await tabTo(window, 'Add game');
      await ambient.waitFor({ timeout: 20_000 });
      await window.keyboard.press('Enter');
      await expect(ambient).toHaveCount(0);
      await window.waitForTimeout(800);
      await expect(window.getByRole('dialog')).toHaveCount(0);
      // Y la siguiente pulsación ya actúa.
      await window.keyboard.press('Enter');
      await expect(window.getByRole('dialog')).toBeVisible();
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('with three games running, the third is reached and stopped', async ({ afterplay }) => {
    const { window, sandbox } = afterplay;
    for (const title of ['Terraria', 'Alan Wake', '112 Operator']) {
      await window.evaluate(
        (id) => globalThis.api.sessions.startForGame(id as never),
        gameIdOf(sandbox, title),
      );
      await window.waitForTimeout(1_100);
    }
    const bar = window.getByTestId('now-playing');
    await expect(bar).toBeVisible();
    const more = bar.getByRole('button', { name: '+1 more' });
    await expect(more).toBeVisible();
    await more.click();
    const extra = window.getByTestId('now-playing-more');
    await expect(extra).toContainText('Terraria');
    await expect(extra.getByRole('button', { name: 'Open game' })).toBeVisible();
    await extra.getByRole('button', { name: 'Stop Terraria' }).click();
    await expect(bar.getByRole('button', { name: /more/ })).toHaveCount(0);
    await expect(bar).not.toContainText('Terraria');
  });
});

// ── Escaneo de carpetas: lo que la pantalla ya no se calla (ESC-H1…H6) ──
test.describe('Folder scan findings', () => {
  // La carpeta que contesta el selector de carpetas del sistema, sin diálogo.
  const answerPickFolder = async (app: ElectronApplication, folder: string): Promise<void> => {
    await app.evaluate(({ ipcMain }, picked) => {
      ipcMain.removeHandler('dialog:pickFolder');
      ipcMain.handle('dialog:pickFolder', () => picked);
    }, folder);
  };

  const openScan = async (window: Page): Promise<Locator> => {
    await window.getByRole('button', { name: 'Add game' }).first().click();
    const dialog = window.getByRole('dialog');
    await dialog.getByRole('tab', { name: 'Scan your folders' }).click();
    return dialog;
  };

  // ESC-H1: una carpeta de juego (sin subcarpetas) como raíz se quedaba en la
  // bienvenida tras «Scan», sin la pista de señalar la carpeta que los contiene.
  test('a root with no subfolders says so after Scan', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      const root = join(sandbox.userDataDir, 'Lantern Hollow');
      mkdirSync(root, { recursive: true });
      writeFileSync(join(root, 'Lantern.exe'), 'not a real game');
      await answerPickFolder(app, root);
      const dialog = await openScan(window);
      await dialog.getByRole('button', { name: 'Choose a games folder' }).click();
      await expect(dialog.getByText(root, { exact: true })).toBeVisible();
      await dialog.getByRole('button', { name: 'Scan', exact: true }).click();
      await expect(
        dialog.getByText(
          'No subfolders found there. Point at the folder that CONTAINS your games, not at one game.',
        ),
      ).toBeVisible();
      await expect(dialog.getByText('Add games from your disk')).toHaveCount(0);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  // ESC-H6: con la raíz fuera de línea, «Rescan» acababa sin decir nada.
  test('a root that cannot be read is said after Scan', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      const root = join(sandbox.userDataDir, 'Unplugged Drive');
      await answerPickFolder(app, root);
      const dialog = await openScan(window);
      await dialog.getByRole('button', { name: 'Choose a games folder' }).click();
      await dialog.getByRole('button', { name: 'Scan', exact: true }).click();
      // On the screen itself, as its own notice (not as a failed rescan).
      await expect(
        dialog.getByText(
          `${root} couldn’t be read (is the drive connected?). What was found there before is kept.`,
          { exact: true },
        ),
      ).toBeVisible();
      await expect(dialog.getByText(/Couldn't scan your folders/)).toHaveCount(0);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  // ESC-H5: añadir la raíz de un disco avisa de lo que se salta. El guardado se
  // contesta desde el main para no vigilar de verdad el disco de la máquina.
  test('adding a drive root warns what is skipped', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerScan(app);
      await answerPickFolder(app, 'C:\\');
      await app.evaluate(({ ipcMain }) => {
        ipcMain.removeHandler('scan:setFolders');
        ipcMain.handle('scan:setFolders', (_event, folders: string[]) => folders);
      });
      const dialog = await openScan(window);
      await dialog.getByRole('button', { name: 'Add another' }).click();
      await expect(
        window.getByText(
          'C:\\ is a whole drive. Windows, Program Files, Users and other system folders are skipped; for a cleaner list, choose the folder that holds your games.',
        ),
      ).toBeVisible();
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  // ESC-H3: abrir el escaneo vincula a su carpeta un juego de la biblioteca sin
  // instalación aquí (a propósito, §11.2); ahora se dice cuál.
  test('opening the scan says which games it linked to their folders', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerScan(app);
      await app.evaluate(({ ipcMain }) => {
        ipcMain.removeHandler('scan:cached');
        ipcMain.handle('scan:cached', () => ({
          candidates: [],
          linkedGameIds: ['linked-game'],
          linkedTitles: ['Usability Harbour'],
          scannedAt: new Date().toISOString(),
          unreadableRoots: [],
        }));
      });
      const dialog = await openScan(window);
      // On the scan screen itself (the toast goes away on its own).
      await expect(
        dialog.getByText(
          'Linked Usability Harbour to its folder on this PC. Play now launches it from there.',
        ),
      ).toBeVisible();
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  // ESC-H2: las carpetas que aún no se han mirado no van al montón «sin match».
  test('folders not looked at yet are said as pending, with how many', async () => {
    const { app, window, sandbox } = await launchAfterplay({ games: SEED });
    try {
      await answerScan(app);
      await app.evaluate(({ ipcMain }) => {
        const pendingFolder = (name: string): Record<string, unknown> => ({
          folderName: name,
          path: `C:\\Usability Games\\${name}`,
          root: 'C:\\Usability Games',
          sizeBytes: 0,
          executablePath: null,
          executableCandidates: [],
          matches: [],
          alreadyInLibrary: false,
          linkedOnThisPc: false,
          plannedGameId: null,
          pending: true,
        });
        ipcMain.removeHandler('scan:cached');
        ipcMain.handle('scan:cached', () => ({
          candidates: [pendingFolder('Quiet Lagoon'), pendingFolder('Ember Steps')],
          linkedGameIds: [],
          linkedTitles: [],
          scannedAt: new Date().toISOString(),
          unreadableRoots: [],
        }));
      });
      const dialog = await openScan(window);
      await expect(
        dialog.getByText(
          'Still looking at 2 folders. They show up above once they’ve been checked.',
        ),
      ).toBeVisible();
      await expect(dialog.getByText('Still looking at this folder…')).toHaveCount(2);
      await expect(dialog.getByText('2 still to look at')).toBeVisible();
      await expect(dialog.getByText(/No match found/)).toHaveCount(0);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

import type { Page } from '@playwright/test';
import { simulateAskLibrary } from './askLibrary';
import { expect, goTo, launchAfterplay, offlineCatalog, test, type LaunchedApp } from './fixtures';
import type { SeedGame } from './sandbox';
import type { GameId } from '../src/shared/entityIds';

// LOS HALLAZGOS DE LOS RECORRIDOS (capítulo 32, `REC-H*`) Y DE LA BIBLIOTECA
// VACÍA (`VAC-H*`), comprobados en la app compilada. Cada bloque dice qué
// hallazgo cubre. Fechas fijas en el pasado: nada depende de la hora a la que
// corra. Juegos inventados.

const PAST = new Date(2025, 2, 10, 20, 0);

const STILL = 'Lantern Ridge Untouched';
const ENDS = 'Quiet Harbor Ending';
const BY_HAND = 'Inkwell Hours By Hand';
const MISTAKE = 'Plan Mistake Echoes';
const UNDONE = 'Plan Undo Lanterns';

const library = (): SeedGame[] => [
  { title: STILL, steamAppId: null, addedAt: PAST },
  { title: ENDS, steamAppId: null, addedAt: PAST },
  {
    title: BY_HAND,
    steamAppId: null,
    addedAt: PAST,
    playthroughs: [{ manualHours: 2 }],
  },
  { title: MISTAKE, planned: true, steamAppId: null, addedAt: PAST },
  {
    title: UNDONE,
    planned: true,
    steamAppId: null,
    addedAt: PAST,
    pinnedAt: PAST,
    playthroughs: [{ events: [{ type: 'plan_to_play', at: PAST, precision: 'datetime' }] }],
  },
];

const hashTo = async (window: Page, hash: string): Promise<void> => {
  await window.evaluate((target) => {
    globalThis.location.hash = target;
  }, hash);
  await window.waitForFunction((target) => globalThis.location.hash === target, hash);
};

test.describe('con biblioteca', () => {
  let launched: LaunchedApp;
  test.beforeAll(async () => {
    launched = await launchAfterplay({ games: library() });
    await launched.window.emulateMedia({ reducedMotion: 'reduce' });
  });
  test.afterAll(async () => {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  });
  const idOf = (title: string): GameId => launched.sandbox.gameIds.get(title) as GameId;

  test('REC-H5, REC-H2, REC-H7: un estado puesto se deshace, y la ficha dice el estado y su nota', async () => {
    const { window } = launched;
    await goTo(window, `/games/${idOf(ENDS)}`);
    await expect(window.getByRole('heading', { level: 1, name: ENDS })).toBeVisible();
    await window.locator('[data-status-control="header"]').click();
    const form = window.locator('[data-status-form]');
    await form.getByRole('radio', { name: /Mark as Beaten/ }).click();
    await form.getByRole('textbox', { name: 'Status note' }).fill('Short and sweet.');
    await form.getByRole('button', { name: 'Save status' }).click();

    // REC-H2: con estado y sin horas, ni «Not started yet.» ni «Finished … after».
    await expect(window.locator('[data-elevation-headline]')).toHaveText(
      'Finished, with no hours recorded.',
    );
    await expect(window.locator('[data-overview-empty]')).toContainText('No sessions recorded');
    await expect(
      window.locator('[data-overview-empty]').getByRole('button', { name: 'Play', exact: true }),
    ).toHaveCount(0);
    // REC-H7: la nota, junto al estado.
    await expect(window.locator('[data-status-note]')).toHaveText('“Short and sweet.”');

    // REC-H5: el aviso con «Undo» deja el juego como estaba.
    const toast = window.locator('[data-sonner-toast]').filter({ hasText: 'is marked as Beaten' });
    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(window.locator('[data-status-control="header"]')).toContainText('Unplayed');
    await expect(window.locator('[data-elevation-headline]')).toHaveText('Not started yet.');
  });

  test('REC-H3: las horas escritas a mano se dicen y levantan el edificio', async () => {
    const { window } = launched;
    await goTo(window, `/games/${idOf(BY_HAND)}`);
    await expect(window.locator('[data-hand-hours]')).toHaveText(
      '2h, all of it written down by hand.',
    );
    await expect(window.locator('[data-elevation-headline]')).not.toHaveText('Not started yet.');
    await expect(window.locator('[data-overview-empty]')).toContainText(
      'The 2h you wrote down by hand are the hatched base of its building.',
    );
  });

  test('REC-H14: sin ejecutable vinculado se dice qué falta y cómo se arregla', async () => {
    const { window } = launched;
    await goTo(window, `/games/${idOf(STILL)}`);
    const notice = window.locator('[data-not-linked]');
    await expect(notice).toContainText(`can’t time ${STILL} on this PC yet`);
    await expect(notice).toContainText('Link installation');
    // Una sola puerta: el botón de la cabecera.
    await expect(window.getByRole('button', { name: 'Link installation' })).toHaveCount(1);
  });

  test('REC-H6: una errata en el filtro de Library encuentra el juego y lo dice', async () => {
    const { window } = launched;
    await goTo(window, '/games');
    await window.getByRole('searchbox', { name: 'Filter the library by title' }).fill('lantrn');
    await expect(window.locator('[data-library-near]')).toContainText('Did you mean these?');
    await expect(window.locator('main').getByText(STILL, { exact: true }).first()).toBeVisible();
    await window.getByRole('button', { name: 'Clear search' }).click();
  });

  test('REC-H10: Backups explica cómo llevarse la biblioteca, e Integrations lleva ahí', async () => {
    const { window } = launched;
    await hashTo(window, '#/settings/integrations');
    await window.locator('[data-moving-library-link]').click();
    await expect
      .poll(() => window.evaluate(() => globalThis.location.hash))
      .toBe('#/settings/backups');
    await expect(window.locator('[data-backup-move-steps]')).toContainText(
      'Your API keys are not in that file',
    );
  });

  test('VAC-H7: con las manos vacías, Home nombra el juego sin empezar', async () => {
    const { window } = launched;
    await goTo(window, '/home');
    await expect(window.locator('[data-hands-waiting]').first()).toContainText('not started yet');
  });

  test('REC-H5: «Remove from Plan» quita una entrada sin nada tuyo, diciendo qué pasa', async () => {
    const { window } = launched;
    await goTo(window, `/plan/${idOf(MISTAKE)}`);
    await window.getByRole('button', { name: 'Remove from Plan' }).click();
    const dialog = window.getByRole('alertdialog');
    await expect(dialog.locator('[data-remove-from-plan-text]')).toContainText(
      'nothing else is lost',
    );
    await dialog.getByRole('button', { name: 'Remove from Plan' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(
      window.locator('[data-sonner-toast]').filter({ hasText: 'is off your Plan' }),
    ).toBeVisible();
    await goTo(window, '/plan');
    await expect(window.locator('main').getByText(MISTAKE, { exact: true })).toHaveCount(0);
  });

  test('V16-4: «Remove from Plan» offers Undo, and Undo brings the entry back exactly', async () => {
    const { window } = launched;
    const entryOf = (): Promise<unknown> =>
      window.evaluate(
        (title) =>
          globalThis.api.games
            .getPlanned()
            .then((games) => games.find((game) => game.title === title) ?? null),
        UNDONE,
      );
    const before = await entryOf();
    expect(before).not.toBeNull();
    await goTo(window, `/plan/${idOf(UNDONE)}`);
    await window.getByRole('button', { name: 'Remove from Plan' }).click();
    const dialog = window.getByRole('alertdialog');
    await expect(dialog.locator('[data-remove-from-plan-text]')).toContainText(
      'You can undo it for 10 seconds.',
    );
    await dialog.getByRole('button', { name: 'Remove from Plan' }).click();
    await goTo(window, '/plan');
    await expect(window.locator('main').getByText(UNDONE, { exact: true })).toHaveCount(0);
    const toast = window
      .locator('[data-sonner-toast]')
      .filter({ hasText: `${UNDONE} is off your Plan.` });
    await toast.getByRole('button', { name: 'Undo' }).click();
    await expect(window.getByText(`${UNDONE} is back on your Plan.`)).toBeVisible();
    await expect(window.locator('main').getByText(UNDONE, { exact: true }).first()).toBeVisible();
    // Nothing was written: the entry (its pin, its date on the Plan) is the same.
    expect(await entryOf()).toEqual(before);
  });
});

test.describe('biblioteca vacía', () => {
  let launched: LaunchedApp;
  test.beforeAll(async () => {
    launched = await launchAfterplay({ games: [] });
    await offlineCatalog(launched.app);
  });
  test.afterAll(async () => {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  });

  test('VAC-H1, VAC-H3: el «+» se pulsa, y la rejilla se mueve una vez y se queda quieta', async () => {
    const { window } = launched;
    await goTo(window, '/games');
    const tiles = window.locator('[data-attract-tile]');
    await expect(tiles.first()).toBeVisible();
    expect(
      await tiles.first().evaluate((element) => getComputedStyle(element).animationIterationCount),
    ).toBe('1');
    // Sin el arreglo, el texto de bienvenida se quedaba el clic (Playwright: «intercepts pointer events»).
    await window
      .getByRole('button', { name: 'Add game', exact: true })
      .first()
      .click({ timeout: 5000 });
    await expect(window.getByRole('dialog')).toBeVisible();
    await window.keyboard.press('Escape');
    await expect(window.getByRole('dialog')).toHaveCount(0);
  });

  test('VAC-H4: «Review keys» con las claves puestas no da la bienvenida de pedirlas', async () => {
    const { window } = launched;
    await goTo(window, '/games');
    await window.getByRole('button', { name: 'Review keys' }).click();
    await expect
      .poll(() => window.evaluate(() => globalThis.location.hash))
      .toBe('#/settings/integrations');
    await expect(window.getByText('Welcome!')).toHaveCount(0);
  });

  test('VAC-H2: Ctrl K en una biblioteca vacía dice que está vacía y ofrece Add game', async () => {
    const { app, window } = launched;
    await simulateAskLibrary(app, { result: { ok: false, error: 'network' } });
    await goTo(window, '/home');
    await window.keyboard.press('Control+k');
    const palette = window.getByRole('dialog');
    await palette.getByRole('combobox').fill('zzzzqx');
    await expect(palette.getByText('Your library is empty.', { exact: false })).toBeVisible();
    await expect(palette.getByRole('option', { name: /Ask your library/ })).toHaveCount(0);
    await expect(palette.getByRole('button', { name: 'Add game' })).toBeVisible();
    await window.keyboard.press('Escape');
  });

  test('VAC-H5: Stats y Sessions sin nada dicen qué serán y ofrecen Add game', async () => {
    const { window } = launched;
    await goTo(window, '/stats?tab=you');
    const empty = window.locator('[data-stats-empty="you"]');
    await expect(empty).toContainText('You becomes how you play');
    await expect(empty.getByRole('button', { name: 'Add game' })).toBeVisible();
    await expect(window.getByText(/to show this\./)).toHaveCount(0);
    await goTo(window, '/sessions');
    await expect(window.locator('[data-sessions-add-game]')).toBeVisible();
  });

  test('VAC-H8: TV › Library vacía no culpa a un filtro', async () => {
    const { window } = launched;
    // Lo último del bloque: deja la app en el modo TV.
    await window.evaluate(() => globalThis.api.window.bigPicture.enter());
    await expect(window.getByText('Your shelves are waiting')).toBeVisible({ timeout: 20_000 });
    await hashTo(window, '#/tv/library');
    await expect(window.locator('[data-tv-library-empty]')).toContainText(
      'Add games from the desktop app',
    );
  });
});

test('VAC-H6: con un juego en el Plan, Home enseña la escena y no el onboarding', async () => {
  const launched = await launchAfterplay({
    games: [{ title: 'Only Planned Lighthouse', planned: true, pinnedAt: PAST, steamAppId: null }],
  });
  try {
    const { window } = launched;
    await goTo(window, '/home');
    await expect(window.locator('[data-zone="hands"]').last()).toBeVisible();
    await expect(window.getByText('Your library starts here')).toHaveCount(0);
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
});

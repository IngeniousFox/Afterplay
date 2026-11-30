import type { Locator, Page } from '@playwright/test';
import type { GameDetail } from '../src/shared/types';
import { expect, goTo, launchAfterplay, type LaunchedApp, test } from './fixtures';
import type { SeedGame } from './sandbox';
import type { GameId } from '../src/shared/entityIds';

// EDIT NO ESCRIBE UN ESTADO QUE NADIE ELIGIÓ.
//
// Bug real: un juego añadido sin jugar (su playthrough no tiene ni un evento
// de estado) acababa Beaten al abrir Edit, rellenar la ruta de instalación y
// guardar. El formulario no sabía decir "sin estado", caía a Beaten, y el
// guardado lo leía como una corrección elegida y apuntaba un 'completed' de
// hoy. Aquí, en la UI real: el dropdown dice Unplayed, guardar sin tocarlo no
// escribe nada, y corregir un estado de verdad sigue como siempre.
//
// Biblioteca inventada y desechable: cuatro juegos, ninguno real.
const UNPLAYED = 'Sealed Lantern';
const ENDLESS_UNPLAYED = 'Tidal Engine';
const BEATEN = 'Copper Kite';
const TO_ENDLESS = 'Velvet Signal';

const library = (): SeedGame[] => [
  // Sin playthroughs declarados: el sembrado le da uno vacío, igual que el
  // alta de verdad de un juego sin jugar (initialStatus null).
  { title: UNPLAYED, steamAppId: null, releaseYear: 2024 },
  { title: ENDLESS_UNPLAYED, endless: true, steamAppId: null, releaseYear: 2024 },
  { title: TO_ENDLESS, steamAppId: null, releaseYear: 2023 },
  {
    title: BEATEN,
    steamAppId: null,
    releaseYear: 2022,
    playthroughs: [
      {
        events: [
          { type: 'started', at: new Date('2025-03-01T12:00:00Z') },
          { type: 'completed', at: new Date('2025-04-02T12:00:00Z') },
        ],
      },
    ],
  },
];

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

const fetchGame = async (page: Page, id: GameId): Promise<GameDetail> => {
  const game = await page.evaluate((target) => globalThis.api.games.getById(target), id);
  if (!game) throw new Error(`the sandbox has no game ${id}`);
  return game;
};

const openGame = async (title: string): Promise<Page> => {
  const page = launched.window;
  await goTo(page, '/home');
  await goTo(page, `/games/${idOf(title)}`);
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  return page;
};

const openEdit = async (page: Page): Promise<Locator> => {
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return dialog;
};

const saveEdit = async (page: Page, dialog: Locator): Promise<void> => {
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
};

test('saving Edit on an Unplayed game keeps it Unplayed, with no Beaten in History', async () => {
  const page = await openGame(UNPLAYED);
  const id = idOf(UNPLAYED);
  const before = await fetchGame(page, id);
  expect(before.iterations).toHaveLength(1);
  expect(before.iterations[0].currentState).toBeNull();
  expect(before.stateHistory).toHaveLength(0);
  await expect(page.locator('[data-status-control="header"]')).toContainText('Unplayed');

  const dialog = await openEdit(page);
  // El dropdown de Status dice la verdad: Unplayed, no Beaten.
  await expect(dialog.getByRole('button', { name: 'Unplayed', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Beaten', exact: true })).toHaveCount(0);
  // Bajo el desplegable, qué lo distingue del botón de estado de la ficha.
  await expect(dialog.locator('[data-status-corrects]')).toHaveText(
    "This corrects the record. To log a change that just happened, use the status button on the game's page.",
  );
  // Sin estado no hay fecha de salida que editar.
  await expect(dialog.getByText('Finished / left')).toBeVisible();
  await expect(dialog.getByText('(auto)')).toHaveCount(2);

  // El gesto del informe: poner la ruta de instalación y guardar.
  await dialog.getByRole('textbox', { name: 'Install folder' }).fill('D:\\E2E\\Sealed Lantern');
  await saveEdit(page, dialog);

  const after = await fetchGame(page, id);
  expect(after.installDirectory).toBe('D:\\E2E\\Sealed Lantern');
  expect(after.stateHistory).toHaveLength(0);
  expect(after.currentState).toBeNull();
  expect(after.iterations[0].currentState).toBeNull();

  await expect(page.locator('[data-status-control="header"]')).toContainText('Unplayed');
  const history = page.locator('[data-history-section]');
  await history.scrollIntoViewIfNeeded();
  await expect(history).toBeVisible();
  await expect(history.locator('[data-history-entry="status"]')).toHaveCount(0);
  await expect(history.getByText('Beaten')).toHaveCount(0);
});

test('Unplayed is offered while there is no status, and picking Beaten still writes it', async () => {
  const page = await openGame(UNPLAYED);
  const id = idOf(UNPLAYED);

  // Marcar y desmarcar Endless no se inventa un estado.
  let dialog = await openEdit(page);
  const endless = dialog.getByRole('checkbox', { name: /^Endless game/ });
  await endless.click();
  await expect(endless).toHaveAttribute('aria-checked', 'true');
  await expect(dialog.getByText('Endless tracking')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Unplayed', exact: true })).toBeVisible();
  await endless.click();
  await expect(endless).toHaveAttribute('aria-checked', 'false');
  await expect(dialog.getByRole('button', { name: 'Unplayed', exact: true })).toBeVisible();
  await saveEdit(page, dialog);
  expect((await fetchGame(page, id)).stateHistory).toHaveLength(0);

  // Elegirlo de verdad sí escribe: Beaten, con su fecha de salida a mano.
  dialog = await openEdit(page);
  await dialog.getByRole('button', { name: 'Unplayed', exact: true }).click();
  // Abierto: Unplayed (elegido) es la primera opción, y Beaten está ahí.
  await expect(
    dialog.getByRole('button', { name: 'Unplayed', exact: true, pressed: true }),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Beaten', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Beaten', exact: true })).toHaveCount(1);
  await expect(dialog.getByRole('button', { name: 'Unplayed', exact: true })).toHaveCount(0);
  await expect(dialog.getByText('(auto)')).toHaveCount(1);
  await saveEdit(page, dialog);

  const after = await fetchGame(page, id);
  expect(after.stateHistory.map((event) => event.type)).toEqual(['completed']);
  expect(after.currentState).toBe('completed');

  // Y ya con estado, Unplayed deja de ofrecerse: no es una forma de borrarlo.
  dialog = await openEdit(page);
  await dialog.getByRole('button', { name: 'Beaten', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Dropped', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Unplayed', exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Beaten', exact: true }).first().click();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('an endless game with no status shows Unplayed and stays without one', async () => {
  const page = await openGame(ENDLESS_UNPLAYED);
  const id = idOf(ENDLESS_UNPLAYED);
  expect((await fetchGame(page, id)).stateHistory).toHaveLength(0);

  const dialog = await openEdit(page);
  await expect(dialog.getByText('Endless tracking')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Unplayed', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Resting', exact: true })).toHaveCount(0);
  await saveEdit(page, dialog);

  const after = await fetchGame(page, id);
  expect(after.endless).toBe(true);
  expect(after.stateHistory).toHaveLength(0);
});

test('converting an Unplayed game to endless does not make up a Resting', async () => {
  const page = await openGame(TO_ENDLESS);
  const id = idOf(TO_ENDLESS);

  const dialog = await openEdit(page);
  await dialog.getByRole('checkbox', { name: /^Endless game/ }).click();
  await expect(dialog.getByRole('button', { name: 'Unplayed', exact: true })).toBeVisible();
  await saveEdit(page, dialog);

  const after = await fetchGame(page, id);
  expect(after.endless).toBe(true);
  expect(after.stateHistory).toHaveLength(0);
  expect(after.currentState).toBeNull();
});

test('a Beaten game saved without touching Status keeps its History as it was', async () => {
  const page = await openGame(BEATEN);
  const id = idOf(BEATEN);
  const before = await fetchGame(page, id);
  expect(before.currentState).toBe('completed');

  const dialog = await openEdit(page);
  await expect(dialog.getByRole('button', { name: 'Beaten', exact: true })).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Install folder' }).fill('D:\\E2E\\Copper Kite');
  await saveEdit(page, dialog);

  const after = await fetchGame(page, id);
  expect(after.stateHistory).toEqual(before.stateHistory);
  expect(after.currentState).toBe('completed');
});

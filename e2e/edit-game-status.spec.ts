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
// Los hallazgos de la Library (BIB-H2, H3, H9, H10): juegos propios, para no
// pisar el historial que comprueban los de arriba.
const PLAYING_SINCE_MARCH = 'Amber Drift';
const BEATEN_TO_CLEAR = 'Slate Harbor';
const LABELLED = 'Quiet Comet';
const STARTED_AT = new Date(2026, 2, 10, 19, 0);
// V14-1/V14-5: añadido a las 00:20 y empezado por su primera sesión a las
// 00:27 del 12 de noviembre: todo es del día de juego 11 (de 06:00 a 06:00).
// Fecha fija: nada depende de la hora a la que corre el test.
const NIGHT_START = 'Midnight Ferry';
const NIGHT_AT = new Date(2026, 10, 12, 0, 27);
// DAT-H2: un título de 5000 caracteres guardado antes del tope.
const OVERLONG = `Overlong ${'Lantern '.repeat(625)}`.trim();

const library = (): SeedGame[] => [
  {
    title: NIGHT_START,
    steamAppId: null,
    releaseYear: 2024,
    addedAt: new Date(2026, 10, 12, 0, 20),
    playthroughs: [
      {
        events: [{ type: 'started', at: NIGHT_AT, precision: 'datetime' }],
        sessions: [{ at: NIGHT_AT, hours: 1 }],
      },
    ],
  },
  {
    title: PLAYING_SINCE_MARCH,
    steamAppId: null,
    releaseYear: 2025,
    playthroughs: [{ events: [{ type: 'started', at: STARTED_AT, precision: 'datetime' }] }],
  },
  {
    title: BEATEN_TO_CLEAR,
    steamAppId: null,
    releaseYear: 2021,
    playthroughs: [
      {
        events: [
          { type: 'started', at: new Date('2025-03-01T12:00:00Z'), precision: 'day' },
          { type: 'completed', at: new Date('2025-04-02T12:00:00Z'), precision: 'day' },
        ],
      },
    ],
  },
  {
    title: LABELLED,
    steamAppId: null,
    releaseYear: 2020,
    playthroughs: [
      {
        label: 'NG+',
        events: [{ type: 'started', at: new Date('2025-05-01T12:00:00Z'), precision: 'day' }],
      },
    ],
  },
  // Sin playthroughs declarados: el sembrado le da uno vacío, igual que el
  // alta de verdad de un juego sin jugar (initialStatus null).
  { title: UNPLAYED, steamAppId: null, releaseYear: 2024 },
  {
    title: OVERLONG,
    steamAppId: null,
    releaseYear: 2019,
    playthroughs: [{ events: [{ type: 'started', at: STARTED_AT, precision: 'datetime' }] }],
  },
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

// ── Los hallazgos de la Library en Edit game ──────────────────────────────

// BIB-H2: un título vacío se guardaba y el modal se cerraba sin decir nada.
test('an empty title is said next to the field and blocks the save', async () => {
  const page = await openGame(LABELLED);
  const dialog = await openEdit(page);
  const title = dialog.getByRole('textbox', { name: 'Title' });
  await title.fill('   ');
  await expect(
    dialog.getByRole('alert').filter({ hasText: 'Give the game a title.' }),
  ).toBeVisible();
  await expect(title).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByRole('button', { name: 'Save changes', exact: true })).toBeDisabled();
  await title.fill(LABELLED);
  await expect(dialog.getByRole('button', { name: 'Save changes', exact: true })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

// DAT-H2: un título de 5000 caracteres dejaba los botones de la ficha fuera de
// la pantalla y no había tope al escribirlo. DAT-H4: «1e3» en las horas se
// dice junto al campo.
test('a title over 300 characters keeps the page usable, and Edit says how much to remove', async () => {
  const page = launched.window;
  await goTo(page, '/home');
  await goTo(page, `/games/${idOf(OVERLONG)}`);
  await expect(page.locator('[data-title-overlong]')).toContainText(
    'This title is longer than 300 characters',
  );
  const edit = page.getByRole('button', { name: 'Edit', exact: true }).first();
  await expect(edit).toBeInViewport();
  const dialog = await openEdit(page);
  const tooLong = `A title can have up to 300 characters. Remove ${OVERLONG.length - 300} to save.`;
  await expect(dialog.getByRole('alert').filter({ hasText: tooLong })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Save changes', exact: true })).toBeDisabled();
  const title = dialog.getByRole('textbox', { name: 'Title' });
  await title.fill('A'.repeat(290));
  await expect(dialog.locator('[data-title-left]')).toHaveText('10 characters left.');
  // Al tope no entra ni una letra más.
  await title.fill('A'.repeat(300));
  await title.press('End');
  await title.pressSequentially('B');
  await expect(title).toHaveValue('A'.repeat(300));
  await expect(dialog.locator('[data-title-left]')).toHaveText('No characters left.');

  // DAT-H4: «1e3» no se guarda, y se dice por qué.
  const hours = dialog.getByRole('textbox', { name: 'Hours played outside the app' });
  await hours.fill('1e3');
  await expect(
    dialog
      .getByRole('alert')
      .filter({ hasText: 'Enter hours as a plain number, like 42 or 12.5.' }),
  ).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Save changes', exact: true })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

// BIB-H10: vaciar la etiqueta «NG+» no la quitaba.
test('clearing a playthrough label brings back its plain name', async () => {
  const page = await openGame(LABELLED);
  const id = idOf(LABELLED);
  expect((await fetchGame(page, id)).iterations[0].label).toBe('NG+');
  const dialog = await openEdit(page);
  await dialog.getByPlaceholder('Playthrough 1').fill('');
  await saveEdit(page, dialog);
  expect((await fetchGame(page, id)).iterations[0].label).toBe('Playthrough 1');
});

// BIB-H3: «Finished» en noviembre con un inicio en diciembre se guardaba, y el
// Beaten elegido no se veía porque el evento quedaba detrás del started.
test('a finish before the start blocks the save, and one in the start month applies Beaten', async () => {
  const page = await openGame(PLAYING_SINCE_MARCH);
  const id = idOf(PLAYING_SINCE_MARCH);
  const dialog = await openEdit(page);
  await dialog.getByRole('button', { name: 'Playing', exact: true }).click();
  await dialog.getByRole('button', { name: 'Beaten', exact: true }).click();
  const save = dialog.getByRole('button', { name: 'Save changes', exact: true });
  const warning = dialog.getByRole('alert').filter({ hasText: 'before “Started”' });
  const popovers = page.locator('[data-slot="popover-content"]');

  // «Finished / left» a Year (el segundo selector), 2025: antes del inicio.
  await dialog.getByRole('button', { name: 'Year', exact: true }).nth(1).click();
  await dialog.getByRole('button', { name: 'Not set' }).click();
  await popovers.getByRole('button', { name: '2025', exact: true }).click();
  await expect(warning).toBeVisible();
  await expect(save).toBeDisabled();
  // El campo que no vale se marca (borde y aria-invalid), como un número que no vale.
  await expect(dialog.locator('[data-date-field="Finished / left"]')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await page.screenshot({ path: test.info().outputPath('edit-game-invalid-date.png') });

  // El mismo mes que el inicio (marzo de 2026) sí vale, y el estado se aplica.
  await dialog.getByRole('button', { name: 'Clear finished / left' }).click();
  await dialog.getByRole('button', { name: 'Month', exact: true }).nth(1).click();
  await expect(popovers).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Not set' }).click();
  await popovers.getByRole('button', { name: 'Mar', exact: true }).click();
  await expect(warning).toHaveCount(0);
  await saveEdit(page, dialog);

  const after = await fetchGame(page, id);
  expect(after.currentState).toBe('completed');
  const completed = after.stateHistory.find((event) => event.type === 'completed');
  expect(completed?.datePrecision).toBe('month');
  expect(completed?.occurredAt.getTime()).toBeGreaterThanOrEqual(STARTED_AT.getTime());
  await expect(page.locator('[data-status-control="header"]')).toContainText('Beaten');
});

// BIB-H9: la X de «Finished / left» dejaba «Not set» y al guardar volvía la fecha.
test('clearing the finish date with its X saves it without a date', async () => {
  const page = await openGame(BEATEN_TO_CLEAR);
  const id = idOf(BEATEN_TO_CLEAR);
  let dialog = await openEdit(page);
  await dialog.getByRole('button', { name: 'Clear finished / left' }).click();
  await saveEdit(page, dialog);

  const after = await fetchGame(page, id);
  expect(after.currentState).toBe('completed');
  const completed = after.stateHistory.find((event) => event.type === 'completed');
  expect(completed?.datePrecision).toBe('unknown');

  dialog = await openEdit(page);
  await expect(dialog.getByRole('button', { name: 'Clear finished / left' })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Not set' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
});

// V14-1/V14-5: el `started` que escribió una sesión a las 00:27 del 12 es del
// día de juego 11, como la sesión: en la cabecera, en el History, en Edit ›
// Started y en el editor de la fila. Guardar sin tocar la fecha no la reescribe.
test('a start written by a session at 00:27 says its play day everywhere, and saving keeps it', async () => {
  const page = await openGame(NIGHT_START);
  const id = idOf(NIGHT_START);
  const before = await fetchGame(page, id);
  const started = before.stateHistory.find((event) => event.type === 'started');
  expect(started?.occurredAt.getTime()).toBe(NIGHT_AT.getTime());

  await expect(page.locator('[data-status-control="header"]')).toContainText(/since 11 Nov/);
  const history = page.locator('[data-history-section]');
  await history.scrollIntoViewIfNeeded();
  await expect(history.locator('[data-history-entry="status"]')).toContainText('11 Nov 2026');
  // «Added to Afterplay» a las 00:20 de esa misma noche, también del 11.
  await expect(history.locator('[data-history-entry="added"]')).toContainText('11 Nov 2026');

  // El editor de la fila abre en el 11; guardar solo la nota deja la fecha.
  await history.getByRole('button', { name: 'Edit entry' }).first().click();
  await expect(history.locator('[data-date-field="Date"]')).toContainText('11 Nov 2026');
  await history.getByRole('textbox', { name: 'Note' }).fill('First night');
  await history.getByRole('button', { name: 'Save changes' }).click();
  await expect(history.getByText('First night')).toBeVisible();
  let after = (await fetchGame(page, id)).stateHistory.find((event) => event.type === 'started');
  expect(after?.occurredAt.getTime()).toBe(NIGHT_AT.getTime());
  expect(after?.datePrecision).toBe('datetime');

  // Edit › Started, también el 11; guardar otra cosa no toca la fecha.
  const dialog = await openEdit(page);
  await expect(dialog.locator('[data-date-field="Started"]')).toContainText('11 Nov 2026');
  await dialog.getByRole('textbox', { name: 'Install folder' }).fill('D:\\E2E\\Midnight Ferry');
  await saveEdit(page, dialog);
  after = (await fetchGame(page, id)).stateHistory.find((event) => event.type === 'started');
  expect(after?.occurredAt.getTime()).toBe(NIGHT_AT.getTime());
  expect(after?.datePrecision).toBe('datetime');
});

// Un borrador de Edit game que cambia el estado se guardaba sin que nadie
// recordara haberlo elegido: al reabrir, la línea «Draft kept» lo nombra.
test('a kept draft that changes the status says so when Edit opens again', async () => {
  const page = await openGame(NIGHT_START);
  let dialog = await openEdit(page);
  await dialog.getByRole('button', { name: 'Playing', exact: true }).click();
  await dialog.getByRole('button', { name: 'Beaten', exact: true }).click();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  dialog = await openEdit(page);
  await expect(dialog.locator('[data-draft-kept]')).toHaveText('Draft kept: status Beaten');
  await dialog.getByRole('button', { name: 'Start over' }).click();
  await expect(dialog.locator('[data-draft-kept]')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Playing', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect((await fetchGame(page, idOf(NIGHT_START))).currentState).toBe('started');
});

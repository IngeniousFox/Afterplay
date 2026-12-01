import { expect, test, type Page } from '@playwright/test';
import { gameIdOf, goTo, type Route } from './fixtures';
import { launchTower, seedTowerLibrary, TWICE_GAME, YEARS_GAME } from './towerFixture';

// EL EDIFICIO DE SESIONES (pestaña Sessions) y «Its lights» de un juego, sobre
// la biblioteca inventada de towerFixture.ts: los pisos a su hora, la regla de
// las 06:00, elegir un día, el tooltip de una luz con ratón y con teclado, las
// luces de un solo juego, una frase que lleva a su piso, el periodo, una
// sesión en marcha, una pendiente con su Assign, los meses de lejos y las
// temporadas de un juego.

const keyOf = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;

const hash = (window: Page): Promise<string> => window.evaluate(() => location.hash);

test('the Sessions tab is a building: floors, lights, picks, facts and filters', async () => {
  test.setTimeout(240_000);
  const { sandbox, midnight } = await seedTowerLibrary();
  const { app, window } = await launchTower(sandbox);
  try {
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await goTo(window, '/sessions');
    await expect(window.getByRole('heading', { level: 1, name: 'Sessions' })).toBeVisible();
    // El cartel dice qué se mira (el periodo), no cuánto: las cifras son del marcador.
    await expect(window.locator('[data-tower-sign]')).toContainText('All time');
    await expect(window.locator('[data-tower-sign]')).not.toContainText(/\d+h/);

    // La sesión que pasa de medianoche está en el piso del día en que empezó, a
    // las 23:10 (71,5 % del ancho), y no en el de después.
    const lights = await window.evaluate(() =>
      globalThis.api.sessions.getLights({ gameId: null, deviceId: null, from: null, to: null }),
    );
    const late = lights.sessions.find(
      (session) => session.startedAt.getTime() === midnight.startedAt.getTime(),
    );
    expect(late).toBeTruthy();
    const startedOn = keyOf(midnight.startedAt);
    const endedOn = keyOf(midnight.endedAt);
    const lateLight = window.locator(`[data-floor="${startedOn}"] [data-light="${late!.id}"]`);
    await expect(lateLight).toHaveCount(1);
    await expect(
      window.locator(`[data-floor="${endedOn}"] [data-light="${late!.id}"]`),
    ).toHaveCount(0);
    const left = await lateLight.evaluate((element) =>
      parseFloat((element as HTMLElement).style.left),
    );
    expect(left).toBeGreaterThan(71);
    expect(left).toBeLessThan(72);

    // Elegir ese piso lleva el diario hasta su día y lo marca, y va a la URL.
    await window.locator(`[data-floor-button="${startedOn}"]`).click();
    await expect.poll(() => hash(window)).toContain(`day=${startedOn}`);
    const pickedDay = window.locator(`[data-diary-day="${startedOn}"]`);
    await expect(pickedDay).toHaveAttribute('data-picked', 'true');
    await expect(pickedDay.locator(`[data-session="${late!.id}"]`)).toContainText('Night Ferry');
    await expect(pickedDay.locator(`[data-session="${late!.id}"]`)).toContainText('23:10 to 01:40');

    // El tooltip de la luz, al pasar el ratón y con el teclado.
    await lateLight.hover();
    await expect(window.getByText('23:10 to 01:40, 2h 30m')).toBeVisible();
    await window.mouse.move(2, 2);
    await expect(window.getByText('23:10 to 01:40, 2h 30m')).toHaveCount(0);
    await window.locator(`[data-floor-button="${startedOn}"]`).focus();
    await window.keyboard.press('ArrowRight');
    const focused = await window.evaluate(() => document.activeElement?.getAttribute('data-light'));
    expect(focused).toBeTruthy();
    await expect(window.locator('[data-slot="tooltip-content"]')).toBeVisible();
    // Abajo, al piso de antes (y lo elige).
    await window.keyboard.press('ArrowUp');
    await window.keyboard.press('ArrowDown');
    await expect.poll(() => hash(window)).not.toContain(`day=${startedOn}`);

    // Solo las luces de un juego: la leyenda lo pone en la URL y apaga las demás.
    const ferryId = gameIdOf(sandbox, 'Night Ferry');
    await window.getByRole('button', { name: /^And \d+ more games$/ }).click();
    await window.locator(`[data-legend="${ferryId}"]`).click();
    await expect.poll(() => hash(window)).toContain(`game=${ferryId}`);
    await expect(window.getByText(/Only Night Ferry.s lights are on/)).toBeVisible();
    const offOthers = await window
      .locator(`[data-light]:not([data-game="${ferryId}"])`)
      .evaluateAll((elements) => elements.every((element) => !element.hasAttribute('data-on')));
    expect(offOthers).toBe(true);
    await window.getByRole('button', { name: 'Show every game' }).click();
    await expect.poll(() => hash(window)).not.toContain('game=');

    // Una frase lleva a su piso: lo elige.
    await window.locator('[data-say="Brightest day"]').click();
    await expect.poll(() => hash(window)).toMatch(/day=\d{4}-\d\d-\d\d/);
    const picked = (await hash(window)).match(/day=(\d{4}-\d\d-\d\d)/)?.[1];
    await expect(window.locator(`[data-floor="${picked}"]`)).toHaveAttribute(
      'data-selected',
      'true',
    );

    // El periodo va a la URL y apaga los pisos de fuera.
    await window.getByRole('radio', { name: 'Week' }).click();
    await expect.poll(() => hash(window)).toContain('period=week');
    await expect(window.locator('[data-floor].opacity-45').first()).toBeVisible();
    await window.getByRole('radio', { name: 'All time' }).click();
    await expect.poll(() => hash(window)).not.toContain('period=');

    // Los meses de lejos se acercan al pulsar su cornisa.
    const far = window.locator('[data-far-month]').first();
    const month = await far.getAttribute('data-far-month');
    await far.click();
    await expect(window.locator(`[data-floor^="${month}-"]`).first()).toBeVisible();

    // La bandeja de pendientes, arriba: una fila por sesión con su Assign.
    const tray = window.getByRole('region', { name: 'Pending sessions' });
    await expect(tray.locator('[data-pending-row]')).toHaveCount(2);
    await tray.getByRole('button', { name: 'Assign' }).first().click();
    await expect(window.getByRole('dialog')).toBeVisible();
    await window.keyboard.press('Escape');
    // El modal deja la pantalla inerte mientras se cierra: se espera a que se vaya.
    await expect(window.getByRole('dialog')).toHaveCount(0);

    // El marcador sigue al periodo: la semana tiene menos sesiones que todo.
    const sessionsFigure = window.locator('[data-figure="Sessions"] [data-value]');
    const allTime = Number(await sessionsFigure.getAttribute('data-value'));
    expect(allTime).toBeGreaterThan(0);
    await window.getByRole('radio', { name: 'Week' }).click();
    await expect.poll(() => hash(window)).toContain('period=week');
    await expect
      .poll(async () => Number(await sessionsFigure.getAttribute('data-value')))
      .toBeLessThan(allTime);
    await window.getByRole('radio', { name: 'All time' }).click();
    await expect.poll(() => hash(window)).not.toContain('period=');

    // Dos filtros seguidos, antes de que la pantalla vuelva a pintar: los dos
    // quedan en la URL (antes el segundo devolvía el periodo de antes).
    await window.getByRole('radio', { name: 'Week' }).click();
    await expect.poll(() => hash(window)).toContain('period=week');
    const moonsId = gameIdOf(sandbox, 'Paper Moons');
    await window.evaluate((gameId) => {
      const radios = [...document.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
      radios.find((radio) => radio.textContent === 'All time')?.click();
      document.querySelector<HTMLButtonElement>(`[data-legend="${gameId}"]`)?.click();
    }, moonsId);
    await expect.poll(() => hash(window)).toContain(`game=${moonsId}`);
    expect(await hash(window)).not.toContain('period=');
    await window.getByRole('button', { name: 'Show every game' }).click();
    await expect.poll(() => hash(window)).not.toContain('game=');

    // El juego, con su buscador, en la fila del título.
    await window
      .getByRole('toolbar', { name: 'Session filters' })
      .getByRole('button', { name: /All games/ })
      .click();
    await window.getByRole('textbox', { name: 'Find a game' }).fill('paper');
    await window.keyboard.press('Enter');
    await expect.poll(() => hash(window)).toContain(`game=${gameIdOf(sandbox, 'Paper Moons')}`);
    await expect(window.locator('[data-diary] [data-session]').first()).toContainText(
      'Paper Moons',
    );
    await window.getByRole('button', { name: 'Show every game' }).click();

    // Bajar el diario marca en el edificio el día que queda arriba.
    await window.locator('[data-diary]').evaluate((element) => element.scrollTo({ top: 3000 }));
    await expect(window.locator('[data-floor][data-marked]')).toHaveCount(1);

    // Borrar una sesión desde el diario, sin elegir antes su piso.
    const row = window.locator(`[data-diary] [data-session="${late!.id}"]`);
    await row.scrollIntoViewIfNeeded();
    await row.getByRole('button', { name: 'Delete session' }).click();
    await window.getByRole('alertdialog').getByRole('button', { name: 'Delete session' }).click();
    await expect(row).toHaveCount(0);
    await expect(lateLight).toHaveCount(0);

    // Una sesión en marcha: su luz respira y su fila cuenta el tiempo.
    const live = await window.evaluate(
      (id) => globalThis.api.sessions.startForGame(id as never),
      gameIdOf(sandbox, 'Paper Moons'),
    );
    expect(live).toBeTruthy();
    await expect(window.locator('[data-light][data-live]')).toHaveCount(1);
    await window.locator('[data-diary]').evaluate((element) => element.scrollTo({ top: 0 }));
    await expect(window.locator('[data-diary] [data-session][data-live]')).toContainText(
      'Playing now, since',
    );
    await window.evaluate((id) => globalThis.api.sessions.close(id, new Date()), live!.id);
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

test("a game's Sessions tab shows its spells, near and far", async () => {
  test.setTimeout(180_000);
  const { sandbox } = await seedTowerLibrary();
  const { app, window } = await launchTower(sandbox);
  try {
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await goTo(window, `/games/${gameIdOf(sandbox, YEARS_GAME)}` as Route);
    await window.getByRole('tab', { name: /Sessions/ }).click();
    const lights = window.locator('[data-game-lights]');
    await expect(lights.getByRole('heading', { name: 'Its lights', exact: true })).toBeVisible();
    await expect(lights.locator('[data-spell="near"]')).toHaveCount(1);
    expect(await lights.locator('[data-spell="far"]').count()).toBeGreaterThan(3);
    await expect(lights.getByText(/\d+ dark nights/).first()).toBeVisible();
    await expect(lights.locator('[data-say="Came back"]')).toContainText(/times, last on/);

    // Mirar de cerca una temporada vieja la trae y manda la de cerca lejos.
    const before = await lights
      .locator('[data-spell="near"] [data-floor]')
      .first()
      .getAttribute('data-floor');
    await lights.locator('[data-spell="far"]').last().click();
    const after = await lights
      .locator('[data-spell="near"] [data-floor]')
      .first()
      .getAttribute('data-floor');
    expect(after).not.toBe(before);

    // Elegir un piso resalta su día en la lista.
    const floor = lights.locator('[data-spell="near"] [data-floor-button]').first();
    const key = await floor.getAttribute('data-floor-button');
    await floor.click();
    await expect(lights.locator(`[data-game-day="${key}"]`)).toHaveClass(/bg-phosphor/);
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// La cabecera de la pestaña decía «Sessions 2» y su lista «4 sessions»: las
// dos salen de la misma cuenta, pero la cifra grande llega contando por
// fotogramas, y una ventana tapada no pinta ninguno (nota del capítulo 11,
// v8). Sin fotogramas, la cifra que se VE acaba en la de la lista.
test("a game's Sessions count lands on the list's count even without animation frames", async () => {
  test.setTimeout(180_000);
  const { sandbox } = await seedTowerLibrary();
  const { app, window } = await launchTower(sandbox);
  try {
    await goTo(window, `/games/${gameIdOf(sandbox, TWICE_GAME)}` as Route);
    // Ningún fotograma más a partir de aquí: como una ventana tapada.
    await window.evaluate(() => {
      globalThis.requestAnimationFrame = (): number => 0;
    });
    await window.getByRole('tab', { name: /Sessions/ }).click();
    const list = window.locator('[data-game-lights] [data-game-side]');
    await expect(list.locator('[data-session]')).toHaveCount(11);
    const shown = window.locator('[data-figure="Sessions"] dd [aria-hidden]');
    await expect(shown).toHaveText('11', { timeout: 5_000 });
    await expect(list.getByRole('heading', { name: /Its sessions/ })).toContainText('11 sessions');
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

test("a game's Sessions tab lists every session of a playthrough, with delete in sight", async () => {
  test.setTimeout(180_000);
  const { sandbox } = await seedTowerLibrary();
  const { app, window } = await launchTower(sandbox);
  try {
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await goTo(window, `/games/${gameIdOf(sandbox, TWICE_GAME)}` as Route);
    await window.getByRole('tab', { name: /Sessions/ }).click();
    const list = window.locator('[data-game-lights] [data-game-side]');
    // Todas: once sesiones en dos playthroughs, cada una con su papelera a la vista.
    await expect(list.locator('[data-session]')).toHaveCount(11);
    await expect(list.getByRole('button', { name: 'Delete session' })).toHaveCount(11);
    await expect(list.getByRole('button', { name: 'Delete session' }).first()).toBeVisible();
    await expect(window.locator('[data-figure="Sessions"] [data-value]')).toHaveAttribute(
      'data-value',
      '11',
    );
    // Un playthrough: solo las suyas.
    // Numbered like the Overview panel (BIB-H30): «#2», not «Playthrough 2».
    await window.getByRole('radio', { name: /^#2/ }).click();
    await expect(list.locator('[data-session]')).toHaveCount(5);
    // Borrar una desde su fila.
    await list.getByRole('button', { name: 'Delete session' }).first().click();
    await window.getByRole('alertdialog').getByRole('button', { name: 'Delete session' }).click();
    await expect(list.locator('[data-session]')).toHaveCount(4);
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

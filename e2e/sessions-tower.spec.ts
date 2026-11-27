import { expect, test, type Page } from '@playwright/test';
import { gameIdOf, goTo, type Route } from './fixtures';
import { launchTower, seedTowerLibrary, YEARS_GAME } from './towerFixture';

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
    await expect(window.locator('[data-tower-sign]')).toContainText(/\d+ h/);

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

    // Elegir ese piso abre su día al lado, y va a la URL.
    await window.locator(`[data-floor-button="${startedOn}"]`).click();
    await expect.poll(() => hash(window)).toContain(`day=${startedOn}`);
    const panel = window.locator(`[data-day-panel="${startedOn}"]`);
    await expect(panel).toBeVisible();
    await expect(panel.locator(`[data-session="${late!.id}"]`)).toContainText('Night Ferry');
    await expect(panel.locator(`[data-session="${late!.id}"]`)).toContainText('23:10 to 01:40');

    // El tooltip de la luz, al pasar el ratón y con el teclado.
    await lateLight.hover();
    await expect(window.getByText('23:10 to 01:40, 2 h 30 min')).toBeVisible();
    await window.mouse.move(2, 2);
    await expect(window.getByText('23:10 to 01:40, 2 h 30 min')).toHaveCount(0);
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

    // Una sesión pendiente: el aviso de arriba lleva a su día, con Assign.
    await window.locator('[data-pending-link]').click();
    const pendingLine = window.locator('[data-pending]').first();
    await expect(pendingLine).toContainText('RetroArch');
    await pendingLine.getByRole('button', { name: 'Assign to a game' }).click();
    await expect(window.getByRole('dialog')).toBeVisible();
    await window.keyboard.press('Escape');

    // Una sesión en marcha: su luz respira y el día lo dice.
    const live = await window.evaluate(
      (id) => globalThis.api.sessions.startForGame(id as never),
      gameIdOf(sandbox, 'Paper Moons'),
    );
    expect(live).toBeTruthy();
    await expect(window.locator('[data-light][data-live]')).toHaveCount(1);
    const today = keyOf(new Date(Date.now() - 6 * 3600_000));
    await window.locator(`[data-floor-button="${today}"]`).click();
    await expect(window.locator(`[data-day-panel="${today}"]`)).toContainText('Playing now, since');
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
    await expect(lights.locator(`[data-game-day="${key}"] button`).first()).toHaveClass(
      /text-phosphor-hi/,
    );
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

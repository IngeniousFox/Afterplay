import { expect, test, type Page } from '@playwright/test';
import { gameIdOf, goTo, offlineCatalog, type Route } from './fixtures';
import {
  HAND_DAYS_AGO,
  HAND_GAME,
  HAND_HOURS,
  launchTower,
  resizeTower,
  seedTowerLibrary,
  TWICE_GAME,
  YEARS_GAME,
} from './towerFixture';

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
    // Centrada antes de pasar el ratón: según la hora a la que corre la prueba,
    // la planta queda justo bajo la escala de horas, que es fija y la taparía.
    await lateLight.evaluate((light) => light.scrollIntoView({ block: 'center' }));
    // Y por su borde izquierdo: la sesión pendiente del emulador se siembra
    // respecto a la hora actual y de madrugada cae sobre el centro de esta luz.
    await lateLight.hover({ position: { x: 3, y: 3 } });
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

    // Una frase lleva a su piso: lo elige. Vive en «Jump to a day», sobre el diario.
    await window.locator('[data-jump-menu]').click();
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

    // Bajar la pantalla (un solo desplazamiento) marca en el edificio el día que se lee.
    await window
      .locator('[data-sessions-building]')
      .evaluate((element) => element.scrollTo({ top: 3000 }));
    await expect(window.locator('[data-floor][data-marked]')).toHaveCount(1);

    // Borrar una sesión desde el diario, sin elegir antes su piso.
    const row = window.locator(`[data-diary] [data-session="${late!.id}"]`);
    await row.scrollIntoViewIfNeeded();
    await row.getByRole('button', { name: 'Delete session' }).click();
    await window.getByRole('alertdialog').getByRole('button', { name: 'Delete session' }).click();
    await expect(row).toHaveCount(0);
    // Held while its toast offers Undo (REC-H5); then deleted for real.
    await expect(lateLight).toHaveCount(0, { timeout: 20_000 });

    // Una sesión en marcha: su luz respira y su fila cuenta el tiempo.
    const live = await window.evaluate(
      (id) => globalThis.api.sessions.startForGame(id as never),
      gameIdOf(sandbox, 'Paper Moons'),
    );
    expect(live).toBeTruthy();
    await expect(window.locator('[data-light][data-live]')).toHaveCount(1);
    await window
      .locator('[data-sessions-building]')
      .evaluate((element) => element.scrollTo({ top: 0 }));
    await expect(window.locator('[data-diary] [data-session][data-live]')).toContainText(
      'Playing now, since',
    );
    // SES-H9: por qué no se puede borrar, dicho con texto y no solo al pasar el ratón.
    await expect(
      window.locator('[data-diary] [data-session][data-live] [data-live-undeletable]'),
    ).toContainText('Can be deleted once it ends');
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
    await window.locator('[data-detail-anchors] [data-anchor="sessions"]').click();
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
    await window.locator('[data-detail-anchors] [data-anchor="sessions"]').click();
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
    await window.locator('[data-detail-anchors] [data-anchor="sessions"]').click();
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

// ── Hallazgos del capítulo 20 (Sessions) ────────────────────────────────────

const setHash = async (window: Page, target: string): Promise<void> => {
  await window.evaluate((value) => {
    globalThis.location.hash = `#${value}`;
  }, target);
};

/** Lo que dice el marcador y lo que dice la cabecera del diario, en sesiones. */
const markerAndDiary = async (window: Page): Promise<[number, number]> => {
  const marker = Number(
    await window.locator('[data-figure="Sessions"] [data-value]').getAttribute('data-value'),
  );
  const header = await window.locator('section[aria-label="Diary"] h2').innerText();
  const diary = Number(/(\d+) sessions?/.exec(header)?.[1] ?? 0);
  return [marker, diary];
};

test('one rule for the marker and the diary, hours written by hand, and what lies outside the period', async () => {
  test.setTimeout(240_000);
  const { sandbox, midnight } = await seedTowerLibrary();
  const { app, window } = await launchTower(sandbox);
  try {
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await offlineCatalog(app);
    await goTo(window, '/sessions');
    await expect(window.locator('[data-floor]').first()).toBeVisible();

    // SES-H16: el marcador y el diario cuentan las mismas sesiones en cada periodo.
    for (const period of ['Week', 'Month', 'Year', 'All time']) {
      await window.getByRole('radio', { name: period }).click();
      await expect
        .poll(async () => {
          const [marker, diary] = await markerAndDiary(window);
          return marker === diary ? 'same' : `${marker} vs ${diary}`;
        })
        .toBe('same');
    }

    // SES-H12: las horas apuntadas en Edit, con su fin, en su piso y en el diario.
    const now = new Date();
    const handKey = keyOf(
      new Date(now.getFullYear(), now.getMonth(), now.getDate() - HAND_DAYS_AGO),
    );
    await expect(window.locator(`[data-floor="${handKey}"] [data-hand]`)).toHaveCount(1);
    await window.locator(`[data-floor-button="${handKey}"]`).click();
    await expect(window.locator(`[data-diary-hand="${handKey}"]`)).toContainText(`${HAND_HOURS}h`);
    await expect(window.locator(`[data-diary-hand="${handKey}"]`)).toContainText(HAND_GAME);

    // SES-H5: Escape desde una luz vuelve al piso a la primera.
    const startedOn = keyOf(midnight.startedAt);
    await window.locator(`[data-floor-button="${startedOn}"]`).focus();
    await window.keyboard.press('ArrowRight');
    expect(
      await window.evaluate(() => document.activeElement?.hasAttribute('data-light') ?? false),
    ).toBe(true);
    await window.keyboard.press('Escape');
    expect(
      await window.evaluate(() => document.activeElement?.getAttribute('data-floor-button')),
    ).toBe(startedOn);

    // SES-H20: un piso fuera del periodo dice por qué el diario no lo lista, y lleva a él.
    await window.getByRole('radio', { name: 'Week' }).click();
    await expect.poll(() => hash(window)).toContain('period=week');
    await window.locator('[data-floor].opacity-45 [data-floor-button]').first().click();
    const outside = window.locator('[data-picked-outside]');
    await expect(outside).toContainText('is outside this week');
    await outside.getByRole('button', { name: 'Show it in All time' }).click();
    await expect.poll(() => hash(window)).not.toContain('period=');
    await expect(outside).toHaveCount(0);

    // SES-H7: Ctrl K cambia solo el juego, y «All games» se encuentra escribiendo.
    await setHash(window, '/sessions?period=week');
    await expect.poll(() => hash(window)).toBe('#/sessions?period=week');
    // El router aplica la URL nueva en una transición: se espera a que la
    // pantalla la enseñe (sin día elegido, Week marcado) antes de abrir la paleta.
    await expect(window.getByRole('radio', { name: 'Week' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(window.locator('[data-day-chip]')).toHaveCount(0);
    await window.keyboard.press('Control+K');
    await window.keyboard.type('paper');
    await window.keyboard.press('Enter');
    await expect.poll(() => hash(window)).toContain(`game=${gameIdOf(sandbox, 'Paper Moons')}`);
    expect(await hash(window)).toContain('period=week');
    await window.keyboard.press('Control+K');
    // La paleta recuerda lo último escrito: se sustituye.
    await window.keyboard.press('Control+A');
    await window.keyboard.type('all games');
    await window.getByRole('option', { name: /All games/ }).click();
    await expect.poll(() => hash(window)).not.toContain('game=');
    expect(await hash(window)).toContain('period=week');

    // SES-H6: lo que no existe en la URL se quita, la pantalla enseña lo de
    // siempre y una línea dice por qué (v13: antes, en silencio; y un día sin
    // ninguna sesión se aceptaba).
    const notice = window.locator('[data-link-notice]');
    await setHash(window, '/sessions?day=2026-02-31');
    await expect.poll(() => hash(window)).toBe('#/sessions');
    await expect(notice).toHaveText('That link pointed to a day with no sessions.');
    await setHash(window, '/sessions?day=2099-01-01');
    await expect.poll(() => hash(window)).toBe('#/sessions');
    await expect(notice).toHaveText('That link pointed to a day with no sessions.');
    await expect(window.locator('[data-day-chip]')).toHaveCount(0);
    await setHash(window, '/sessions?device=no-such-device');
    await expect.poll(() => hash(window)).toBe('#/sessions');
    await expect(notice).toHaveText('That link pointed to a device that is no longer here.');
    await setHash(window, '/sessions?game=01900000-0000-7000-8000-000000000000');
    await expect.poll(() => hash(window)).toBe('#/sessions');
    await expect(notice).toHaveText('That link pointed to a game that is no longer here.');
    await expect(window.getByText(/Only .* lights are on/)).toHaveCount(0);
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// Sessions 2.0 (3 de diciembre): dos zonas, el edificio y el diario, con un
// solo desplazamiento; la tercera columna se fue a Stats y «Most played» es la
// leyenda de colores. Sustituye a la prueba de la banda de números (SES-H1,
// SES-H2), que medía una columna que ya no existe.
test('two zones and one scroll: the building follows the diary, and Most played is the legend', async () => {
  test.setTimeout(240_000);
  const { sandbox } = await seedTowerLibrary();
  const { app, window } = await launchTower(sandbox);
  try {
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await goTo(window, '/sessions');
    await expect(window.locator('[data-diary] [data-diary-day]').first()).toBeVisible();

    // La tercera columna no está: su frase y el enlace a Stats, sí.
    await expect(window.locator('[data-numbers]')).toHaveCount(0);
    await expect(
      window.locator('[data-sessions-summary] [data-sessions-stats-link]'),
    ).toHaveAttribute('href', /stats\?chapter=when-you-played/);

    // La leyenda: como mucho cinco juegos con nombre, cada uno con su color.
    const chips = window.locator('[data-legend-row] [data-legend]');
    const named = await chips.count();
    expect(named).toBeGreaterThan(0);
    expect(named).toBeLessThanOrEqual(5);
    const swatches = await window
      .locator('[data-legend-row] [data-legend-swatch]')
      .evaluateAll((elements) =>
        elements.map((element) => getComputedStyle(element).backgroundColor),
      );
    expect(new Set(swatches).size).toBe(swatches.length);
    // Las ventanas del primero son de su color (el primero de la paleta), si
    // tiene alguna en los meses de cerca.
    const firstId = (await chips.first().getAttribute('data-legend')) as string;
    const firstLight = window.locator(`[data-light][data-game="${firstId}"]`);
    if ((await firstLight.count()) > 0) {
      expect(
        await firstLight
          .first()
          .evaluate((element) => element.style.getPropertyValue('--c').trim()),
      ).toBe('#e9a23b');
    }
    // Pulsar un juego apaga las ventanas de los demás; otra vez, vuelven todas.
    await chips.first().click();
    await expect(chips.first()).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => hash(window)).toContain(`game=${firstId}`);
    const othersOff = await window
      .locator(`[data-light]:not([data-game="${firstId}"])`)
      .evaluateAll((elements) => elements.every((element) => !element.hasAttribute('data-on')));
    expect(othersOff).toBe(true);
    await chips.first().click();
    await expect.poll(() => hash(window)).not.toContain('game=');

    for (const width of [1000, 1280, 1920]) {
      await resizeTower(app, window, width, 760);
      const layout = await window.evaluate(() => {
        const scroller = document.querySelector<HTMLElement>('[data-sessions-building]')!;
        const tower = document.querySelector<HTMLElement>('[data-tower]')!.getBoundingClientRect();
        const diary = document
          .querySelector<HTMLElement>('section[aria-label="Diary"]')!
          .getBoundingClientRect();
        // Nada dentro de la pantalla se desplaza por su cuenta.
        const inner = [...scroller.querySelectorAll<HTMLElement>('*')].filter((element) => {
          const overflow = getComputedStyle(element).overflowY;
          return (
            (overflow === 'auto' || overflow === 'scroll') &&
            element.scrollHeight > element.clientHeight + 1
          );
        }).length;
        return {
          inner,
          overflow: scroller.scrollWidth - scroller.clientWidth,
          sideBySide: tower.right <= diary.left + 1,
        };
      });
      expect(layout.inner, `a pane with its own scroll at ${width}px`).toBe(0);
      expect(layout.overflow, `horizontal scroll at ${width}px`).toBeLessThanOrEqual(0);
      expect(layout.sideBySide, `building left of the diary at ${width}px`).toBe(true);
    }

    // Bajar la pantalla: el edificio se queda a la vista, pegado arriba, y el
    // piso recuadrado es el día que se lee en el diario. El edificio no sigue
    // al diario mientras el puntero está encima, así que se aparta antes.
    await window.mouse.move(2, 2);
    await window
      .locator('[data-sessions-building]')
      .evaluate((element) => element.scrollTo({ top: 2500 }));
    await expect
      .poll(() =>
        window.evaluate(() => {
          const scroller = document.querySelector<HTMLElement>('[data-sessions-building]')!;
          const view = scroller.getBoundingClientRect();
          const tower = document
            .querySelector<HTMLElement>('[data-tower]')!
            .getBoundingClientRect();
          const marked = document.querySelector<HTMLElement>('[data-floor][data-marked]');
          if (!marked) return 'no marked floor';
          const floor = marked.getBoundingClientRect();
          const line = view.top + scroller.clientHeight * 0.2;
          const reading = [
            ...document.querySelectorAll<HTMLElement>('[data-diary] [data-diary-day]'),
          ].find((element) => element.getBoundingClientRect().bottom > line + 4);
          if (Math.abs(tower.top - view.top) > 1) return 'building not pinned';
          if (floor.top < tower.top || floor.bottom > tower.bottom) return 'floor out of sight';
          return reading?.dataset.diaryDay === marked.dataset.floor
            ? 'same'
            : `${marked.dataset.floor} vs ${reading?.dataset.diaryDay}`;
        }),
      )
      .toBe('same');
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

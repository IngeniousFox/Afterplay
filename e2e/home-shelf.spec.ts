import type { Locator, Page } from '@playwright/test';
import type { SeedGame, SeedPlaythrough } from './sandbox';
import { giveCovers } from './covers';
import { expect, gameIdOf, launchAfterplay, test, type LaunchedApp } from './fixtures';

// HOME, LA ESTANTERÍA: la caja de delante es el Playing jugado más
// recientemente; la pila sale en el orden de Up next; soltar una losa de la
// pila sobre el cielo lo empieza de verdad (con su confirmación) y «Undo» lo
// devuelve al Plan; «Finished it» desde la caja lo sube a la balda del año y
// levanta su edificio; la ciudad de la ventana tiene un edificio por partida
// terminada, una obra por juego en las manos y una torre por enchufado, y un
// edificio señalado enseña su ficha y pulsado abre su caja; en la ventana pasa
// una cosa cada vez (estrella fugaz, avión, barca, nube), el avión vuela según
// lo que está en camino y la grúa trabaja si su juego se jugó estos días; una nota escrita
// en la tira de papel sigue ahí al recargar; lo dejado no sale y «Set it
// down» lo saca; nada en letra pixelada; sin scroll horizontal a 1600 × 1000
// ni a 1000 × 700; con movimiento reducido, nada se mueve en la ventana.
//
// Biblioteca sintética: tres juegos en Playing (uno sin tocar hace meses), un
// infinito enchufado, cinco partidas terminadas en cuatro años (una emulada,
// un juego terminado dos veces), uno abandonado y otro dejado cerca del final
// (que no salen) y tres fijados en Up next.

const now = new Date();
const daysAgo = (days: number, hour = 20): Date =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, hour, 0, 0);
// Algo terminado ESTE año: el 1 de enero a mediodía, o hace una hora si hoy es 1 de enero.
const earlierThisYear = (): Date => {
  const start = new Date(now.getFullYear(), 0, 1, 12);
  return start.getTime() < now.getTime() ? start : new Date(now.getTime() - 3_600_000);
};

const Y = now.getFullYear();
const finishedOn = (
  year: number,
  month: number,
  hours: number,
  platform?: string,
): SeedPlaythrough => ({
  platform,
  manualHours: hours,
  events: [
    { type: 'started' as const, at: new Date(year, month, 1, 20), precision: 'day' as const },
    {
      type: 'completed' as const,
      at: new Date(year, month, 6, 20),
      precision: 'datetime' as const,
    },
  ],
});

const shelfLibrary = (): SeedGame[] => [
  {
    title: 'Lantern Bay',
    hltb: { main: 6 },
    playthroughs: [
      {
        events: [{ type: 'started', at: daysAgo(30), precision: 'datetime' }],
        sessions: [
          { at: daysAgo(20), hours: 1.2 },
          { at: daysAgo(9), hours: 1 },
          { at: daysAgo(2), hours: 1.4 },
        ],
      },
    ],
  },
  {
    title: 'Copper Canyon',
    hltb: { main: 12 },
    playthroughs: [
      {
        events: [{ type: 'started', at: daysAgo(60), precision: 'datetime' }],
        sessions: [
          { at: daysAgo(40), hours: 4 },
          { at: daysAgo(25), hours: 3 },
        ],
      },
    ],
  },
  {
    title: 'Cold Harbor',
    hltb: { main: 20 },
    playthroughs: [
      {
        events: [{ type: 'started', at: daysAgo(140), precision: 'datetime' }],
        sessions: [{ at: daysAgo(120), hours: 2 }],
      },
    ],
  },
  {
    title: 'Orbit Orchard',
    endless: true,
    playthroughs: [
      {
        events: [{ type: 'resting', at: daysAgo(6), precision: 'day' }],
        sessions: [{ at: daysAgo(6), hours: 1.5 }],
      },
    ],
  },
  {
    title: 'Quiet Valley',
    hltb: { main: 8 },
    playthroughs: [
      {
        events: [
          {
            type: 'started',
            at: new Date(earlierThisYear().getTime() - 86_400_000),
            precision: 'day',
          },
          { type: 'completed', at: earlierThisYear(), precision: 'datetime' },
        ],
        manualHours: 9,
      },
    ],
  },
  {
    title: 'Sea Drift',
    hltb: { main: 10 },
    playthroughs: [
      {
        events: [
          { type: 'started', at: daysAgo(80), precision: 'datetime' },
          { type: 'dropped', at: daysAgo(20), precision: 'datetime' },
        ],
        sessions: [{ at: daysAgo(70), hours: 9 }],
      },
    ],
  },
  {
    title: 'Tide Rest',
    hltb: { main: 10 },
    playthroughs: [
      {
        events: [
          { type: 'started', at: daysAgo(60), precision: 'datetime' },
          { type: 'resting', at: daysAgo(15), precision: 'datetime' },
        ],
        sessions: [{ at: daysAgo(40), hours: 8.5 }],
      },
    ],
  },
  { title: 'Paper Lighthouse', hltb: { main: 20 }, playthroughs: [finishedOn(Y - 4, 2, 22)] },
  {
    title: 'Retro Cartridge',
    hltb: { main: 9 },
    playthroughs: [finishedOn(Y - 2, 1, 8, 'Emulated')],
  },
  {
    title: 'Twice Told',
    hltb: { main: 10 },
    achievements: { total: 12, unlocked: 12 },
    playthroughs: [finishedOn(Y - 2, 5, 11), finishedOn(Y - 1, 8, 12)],
  },
  {
    title: 'Doorstep One',
    planned: true,
    hltb: { main: 7 },
    playthroughs: [{ events: [{ type: 'plan_to_play', at: daysAgo(90), precision: 'datetime' }] }],
  },
  ...['Alpha Pinned', 'Beta Pinned', 'Gamma Pinned'].map((title, index): SeedGame => ({
    title,
    planned: true,
    pinnedAt: daysAgo(50 - index * 10),
    hltb: { main: 5 + index * 10 },
    playthroughs: [{ events: [{ type: 'plan_to_play', at: daysAgo(90), precision: 'datetime' }] }],
  })),
];

const withApp = async (run: (launched: LaunchedApp) => Promise<void>): Promise<void> => {
  const launched = await launchAfterplay({
    games: shelfLibrary(),
    // «Doorstep One» salió hace diez días: está en la puerta.
    afterSeed: (ctx, ids) => {
      const out = daysAgo(10, 12);
      ctx.store.patch('game_metadata', ids.get('Doorstep One') as string, {
        releaseDate: out,
        releaseDatePrecision: 'day',
        releaseYear: out.getFullYear(),
      });
    },
  });
  try {
    await launched.window.getByRole('region', { name: 'The shelf' }).waitFor();
    await run(launched);
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
};

const hero = (window: Page): Locator => window.locator('[data-hero]');
const slip = (window: Page): Locator => window.locator('[data-slip]');
const city = (window: Page): Locator => window.locator('[data-city]');
const statusLine = (window: Page): Locator => window.locator('[data-status-line]');
const undo = (window: Page): Promise<void> => window.getByRole('button', { name: 'Undo' }).click();
const stateOf = (window: Page, title: string): Promise<string | null | undefined> =>
  window.evaluate(
    (name) =>
      globalThis.api.games
        .getAll()
        .then((games) => games.find((game) => game.title === name)?.currentState),
    title,
  );
const plannedTitles = (window: Page): Promise<string[]> =>
  window.evaluate(() =>
    globalThis.api.games.getPlanned().then((games) => games.map((game) => game.title)),
  );
/** Abre la caja de una pieza y pulsa uno de sus botones. */
const act = async (window: Page, piece: Locator, button: string): Promise<void> => {
  await piece.click();
  const box = window.getByRole('dialog');
  await box.getByRole('button', { name: button }).click();
  await expect(box).toHaveCount(0);
};
const pileTitles = (window: Page): Promise<string[]> =>
  window
    .locator('[data-pile] [data-slab]')
    .evaluateAll((slabs) =>
      slabs.map((slab) =>
        (slab.getAttribute('aria-label') ?? '').replace(/, \w+ on the pile$/, ''),
      ),
    );

/** Arrastra una pieza hasta el centro de `to`, o hasta un punto de la pantalla. */
const dragTo = async (
  window: Page,
  from: Locator,
  to: Locator | { x: number; y: number },
): Promise<void> => {
  const a = await from.boundingBox();
  const b = 'x' in to ? { ...to, width: 0, height: 0 } : await to.boundingBox();
  if (!a || !b) throw new Error('nothing to drag');
  await window.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await window.mouse.down();
  // El módulo del arrastre se carga con el primer `pointerdown`.
  await window.waitForTimeout(150);
  const steps = 12;
  for (let step = 1; step <= steps; step++) {
    await window.mouse.move(
      a.x + a.width / 2 + ((b.x + b.width / 2 - (a.x + a.width / 2)) * step) / steps,
      a.y + a.height / 2 + ((b.y + b.height / 2 - (a.y + a.height / 2)) * step) / steps,
    );
  }
  await window.mouse.up();
};

const setSize = async (launched: LaunchedApp, width: number, height: number): Promise<void> => {
  await launched.app.evaluate(
    ({ BrowserWindow }, size) => {
      for (const w of BrowserWindow.getAllWindows()) {
        if (w.isVisible()) w.setContentSize(size.width, size.height);
      }
    },
    { width, height },
  );
  await launched.window.waitForFunction((target) => globalThis.innerWidth === target, width);
};

/**
 * Pide a la ventana un momento ya (una estrella fugaz, el avión, la barca o la
 * nube), sin esperar los minutos de su turno.
 */
const cue = (
  window: Page,
  detail: {
    kind: 'star' | 'plane' | 'boat' | 'cloud';
    course?: { kind: 'over' } | { kind: 'coming'; daysLeft: number } | { kind: 'landing' };
  },
): Promise<boolean> =>
  window
    .locator('[data-window]')
    .evaluate((el, d) => el.dispatchEvent(new CustomEvent('afterplay:sky', { detail: d })), detail);

/** Para las animaciones de lo que pasa en la ventana en este instante (ms desde su inicio). */
const freezeAt = (window: Page, ms: number): Promise<void> =>
  window.locator('[data-window]').evaluate((el, at) => {
    for (const animation of el.getAnimations({ subtree: true })) {
      const target = (animation.effect as KeyframeEffect | null)?.target;
      if (!target?.closest('[data-sky-moment], [data-moon-shade]')) continue;
      animation.pause();
      animation.currentTime = at;
    }
  }, ms);

/** Un punto del cielo de la ventana, lejos de todo lo que hay en el alféizar. */
const skyPoint = async (window: Page): Promise<{ x: number; y: number }> => {
  const frame = await window.locator('[data-window]').boundingBox();
  if (!frame) throw new Error('no window');
  return { x: frame.x + frame.width * 0.4, y: frame.y + 40 };
};

test.describe('Home › the shelf', () => {
  test('front box, pile order, drop on the sky to start with Undo, and Finished it', async () => {
    await withApp(async (launched) => {
      const { window, sandbox } = launched;
      await setSize(launched, 1600, 1000);

      // La caja de delante: el Playing jugado más recientemente, con su nombre al lado.
      await expect(hero(window).getByRole('heading', { name: 'Lantern Bay' })).toBeVisible();
      await expect(window.locator('[data-place="hands"][data-cold]')).toHaveAttribute(
        'aria-label',
        /Cold Harbor/,
      );

      // La pila, en el orden de Up next (el fijado antes, arriba).
      await expect
        .poll(() => pileTitles(window))
        .toEqual(['Alpha Pinned', 'Beta Pinned', 'Gamma Pinned']);

      const alphaId = gameIdOf(sandbox, 'Alpha Pinned');
      const alpha = window.locator(`[data-piece="pile:${alphaId}"]`);

      // A medio arrastre, los contornos dicen lo que pasará al soltar: la
      // ventana entera es «en tus manos», y el de la pila no entra en ella.
      const a = await alpha.boundingBox();
      const sky = await skyPoint(window);
      if (!a) throw new Error('no slab');
      await window.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await window.mouse.down();
      await window.waitForTimeout(150);
      for (let step = 1; step <= 12; step++) {
        await window.mouse.move(
          a.x + a.width / 2 + ((sky.x - (a.x + a.width / 2)) * step) / 12,
          a.y + a.height / 2 + ((sky.y - (a.y + a.height / 2)) * step) / 12,
        );
      }
      await expect(window.locator('[data-window]')).toHaveAttribute('data-over', '');
      await expect(statusLine(window)).toContainText('Let go here to start it.');
      const frames = await window.evaluate(() => {
        const rect = (selector: string): DOMRect | undefined =>
          document.querySelector(selector)?.getBoundingClientRect();
        return {
          window: rect('[data-window]')?.bottom ?? 0,
          pile: rect('[data-pile-frame]')?.top ?? 0,
        };
      });
      expect(frames.pile).toBeGreaterThanOrEqual(frames.window);
      // Sobre una losa, sigue siendo la pila (reordenar).
      const gamma = window.locator('[data-pile] [data-slab]').last();
      const g = await gamma.boundingBox();
      if (!g) throw new Error('no slab');
      await window.mouse.move(g.x + g.width / 2, g.y + g.height / 2, { steps: 6 });
      await expect(window.locator('[data-pile]')).toHaveAttribute('data-over', '');
      await expect(window.locator('[data-window]')).not.toHaveAttribute('data-over', '');
      await expect(statusLine(window)).toContainText('Let go where it should sit in the pile.');
      await window.keyboard.press('Escape');
      await window.mouse.up();
      await expect(statusLine(window)).toContainText('It went back where it was.');

      // Soltar una losa de la pila sobre el cielo pregunta antes; «Not now» no escribe nada.
      const confirm = window.getByRole('alertdialog');
      await dragTo(window, alpha, await skyPoint(window));
      await expect(confirm.getByRole('heading', { name: 'Start Alpha Pinned?' })).toBeVisible();
      await confirm.getByRole('button', { name: 'Not now' }).click();
      await expect(confirm).toHaveCount(0);
      await expect(statusLine(window)).toContainText('Alpha Pinned stays where it was.');
      expect(await plannedTitles(window)).toContain('Alpha Pinned');
      await expect
        .poll(() => pileTitles(window))
        .toEqual(['Alpha Pinned', 'Beta Pinned', 'Gamma Pinned']);
      await expect(hero(window)).toContainText('Lantern Bay');

      // Con «Start it», empieza el juego de verdad (y sale en la ciudad, en obras).
      await dragTo(window, alpha, await skyPoint(window));
      await confirm.getByRole('button', { name: 'Start it' }).click();
      await expect(hero(window).getByRole('heading', { name: 'Alpha Pinned' })).toBeVisible();
      await expect.poll(() => pileTitles(window)).toEqual(['Beta Pinned', 'Gamma Pinned']);
      expect(await plannedTitles(window)).not.toContain('Alpha Pinned');
      expect(await stateOf(window, 'Alpha Pinned')).toBe('started');
      await expect(city(window).locator('[data-site]')).toHaveCount(4);

      // «Undo» lo devuelve al Plan, fijado y en su sitio, y dice que sus días en
      // el Plan vuelven a contar desde hoy.
      await undo(window);
      await expect
        .poll(() => pileTitles(window))
        .toEqual(['Alpha Pinned', 'Beta Pinned', 'Gamma Pinned']);
      await expect(hero(window)).toContainText('Lantern Bay');
      await expect(statusLine(window)).toContainText(
        'Its days in your Plan start counting again today.',
      );
      await expect(city(window).locator('[data-site]')).toHaveCount(3);

      // «Finished it» desde la caja: sube a la balda del año y su edificio sale
      // en la ciudad con el tejado puesto.
      await expect(window.locator('[data-place="shelf"]')).toHaveCount(1);
      await expect(city(window).locator('[data-building]')).toHaveCount(5);
      await hero(window).getByRole('button', { name: 'Turn the box over', exact: true }).click();
      const box = window.getByRole('dialog');
      await expect(box.getByRole('heading', { name: 'Lantern Bay' })).toBeVisible();
      await expect(box).toContainText('In your hands');
      await box.getByRole('button', { name: 'Finished it' }).click();
      await expect(
        window.locator('[data-place="shelf"][aria-label^="Lantern Bay, finished"]'),
      ).toHaveCount(1);
      await expect(window.locator('[data-place="shelf"]')).toHaveCount(2);
      await expect(statusLine(window)).toContainText(
        'Lantern Bay is on the shelf, and its building has its roof: 2 finished this year.',
      );
      await expect(city(window).locator('[data-building]')).toHaveCount(6);
      await expect(city(window).locator('[data-site]')).toHaveCount(2);
      await expect(hero(window)).toContainText('Copper Canyon');
      expect(await stateOf(window, 'Lantern Bay')).toBe('completed');

      // Y «Undo» lo baja de la balda y lo devuelve a tus manos, en Playing.
      await undo(window);
      await expect(window.locator('[data-place="shelf"]')).toHaveCount(1);
      await expect(city(window).locator('[data-building]')).toHaveCount(5);
      await expect(hero(window)).toContainText('Lantern Bay');
      expect(await stateOf(window, 'Lantern Bay')).toBe('started');
    });
  });

  test('the city: one building per playthrough, a tip on each, and its box', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await setSize(launched, 1600, 1000);

      // Cuánto tarda la consulta de la ciudad (los hechos de Stats) con esta biblioteca.
      const ms = await window.evaluate(async () => {
        const start = performance.now();
        await globalThis.api.stats.getInsights();
        return Math.round(performance.now() - start);
      });
      console.log(`stats:getInsights for the city: ${ms} ms`);

      // Un edificio por partida terminada (el terminado dos veces, dos), una
      // obra por juego en las manos y una torre sin tejado por enchufado.
      await expect(city(window).locator('[data-building]')).toHaveCount(5);
      await expect(city(window).locator('[data-site]')).toHaveCount(3);
      await expect(city(window).locator('[data-endless]')).toHaveCount(1);
      // Solo para ratón: dentro de una ventana oculta a los lectores y sin paradas de tabulación.
      await expect(window.locator('[data-window]')).toHaveAttribute('aria-hidden', 'true');
      expect(
        await window
          .locator('[data-window] [tabindex], [data-window] button, [data-window] a')
          .count(),
      ).toBe(0);
      // La grúa está en la obra de delante; sin sesión en vivo, su luz no parpadea.
      await expect(city(window).locator('[data-beacon="still"]')).toHaveCount(1);

      // Señalar un edificio enseña su ficha; pulsarlo abre la caja del mueble.
      const twice = city(window).locator('[data-building]').nth(3);
      await twice.hover();
      const tip = window.locator('[data-slot="tooltip-content"]');
      await expect(tip).toContainText('Twice Told');
      await expect(tip).toContainText(`12h, finished 6 September ${Y - 1}`);
      await twice.click();
      const box = window.getByRole('dialog');
      await expect(box.getByRole('heading', { name: 'Twice Told' })).toBeVisible();
      await expect(box).toContainText(`On the bookcase, ${Y - 1}`);
      await window.keyboard.press('Escape');
      await expect(box).toHaveCount(0);

      // El de este año abre la caja de su lomo.
      await city(window).locator('[data-building]').last().click();
      await expect(box.getByRole('heading', { name: 'Quiet Valley' })).toBeVisible();
      await expect(box).toContainText(`Finished in ${Y}`);
      await window.keyboard.press('Escape');
      await expect(box).toHaveCount(0);

      // Una obra: la caja de ese juego en tus manos.
      const site = city(window).locator('[data-site]').first();
      await site.hover();
      await expect(tip).toContainText('going up:');
      await site.click();
      await expect(box).toContainText('In your hands');
      await window.keyboard.press('Escape');
    });
  });

  test('the window lives: one thing at a time, the plane brings what is coming, cranes work', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await setSize(launched, 1600, 1000);
      await expect(city(window).locator('[data-building]')).toHaveCount(5);
      const life = window.locator('[data-sky-life]');
      await expect(life).toHaveCount(1);
      const moments = window.locator('[data-sky-moment]');
      const frame = await window.locator('[data-window]').boundingBox();
      if (!frame) throw new Error('no window');
      const hz = await window
        .locator('[data-window]')
        .evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue('--hz')));
      const horizon = frame.y + frame.height - hz;

      // La grúa de delante trabaja: Lantern Bay se jugó hace dos días.
      const crane = city(window).locator('[data-crane]');
      await expect(crane).toHaveAttribute('data-crane', 'working');
      expect(
        await crane.evaluate((el) =>
          el.getAnimations().map((a) => (a as CSSAnimation).animationName),
        ),
      ).toEqual(['afterplay-city-swing']);

      // Nada en camino (lo de la puerta salió hace días): el avión pasa alto.
      await expect(life).toHaveAttribute('data-plane-next', 'over');
      await cue(window, { kind: 'plane' });
      const plane = window.locator('[data-sky-moment="plane"]');
      await expect(plane).toHaveAttribute('data-plane-course', 'over');
      await expect(plane).toHaveAttribute('data-altitude', '0.8');
      await expect(moments).toHaveCount(1);
      // Con algo que sale pasado mañana, más bajo; el día que sale, baja tras la ciudad.
      await cue(window, { kind: 'plane', course: { kind: 'coming', daysLeft: 2 } });
      await expect(plane).toHaveAttribute('data-plane-course', 'coming');
      expect(Number(await plane.getAttribute('data-altitude'))).toBeLessThan(0.4);
      await cue(window, { kind: 'plane', course: { kind: 'landing' } });
      await expect(plane).toHaveAttribute('data-plane-course', 'landing');
      const sky = frame.height - hz;
      expect(
        await plane.evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue('--to-y'))),
      ).toBeGreaterThan(sky);

      // La barca, sola, en la franja de agua junto al horizonte (nunca sobre la ciudad).
      await cue(window, { kind: 'boat' });
      const boat = window.locator('[data-sky-moment="boat"]');
      await expect(boat).toHaveCount(1);
      await expect(moments).toHaveCount(1);
      await freezeAt(window, 50_000);
      const hull = await boat.boundingBox();
      if (!hull) throw new Error('no boat');
      expect(hull.y).toBeGreaterThan(horizon + 4);
      expect(hull.y).toBeLessThan(horizon + 40);
      expect(hull.x).toBeGreaterThan(frame.x);
      expect(hull.x).toBeLessThan(frame.x + frame.width);

      // La nube cruza la luna, y mientras la luna se apaga un poco.
      await cue(window, { kind: 'cloud' });
      await expect(window.locator('[data-sky-moment="boat"]')).toHaveCount(0);
      const shade = window.locator('[data-moon-shade]');
      await expect(shade).toHaveCount(1);
      const middle = await shade.evaluate((el) => {
        const timing = el.getAnimations()[0]?.effect?.getComputedTiming();
        return Number(timing?.delay ?? 0) + Number(timing?.duration ?? 0) / 2;
      });
      await freezeAt(window, middle);
      const moon = await window.locator('[data-moon]').boundingBox();
      const cloud = await window.locator('[data-sky-moment="cloud"]').first().boundingBox();
      if (!moon || !cloud) throw new Error('no moon or cloud');
      expect(cloud.x).toBeLessThan(moon.x + moon.width / 2);
      expect(cloud.x + cloud.width).toBeGreaterThan(moon.x + moon.width / 2);
      expect(cloud.y).toBeLessThan(moon.y + moon.height);
      expect(cloud.y + cloud.height).toBeGreaterThan(moon.y);
      expect(Number(await shade.evaluate((el) => getComputedStyle(el).opacity))).toBeGreaterThan(
        0.9,
      );

      // La estrella fugaz, también por turno.
      await cue(window, { kind: 'star' });
      await expect(window.locator('[data-sky-moment="star"]')).toHaveCount(1);
      await expect(moments).toHaveCount(1);
      await expect(shade).toHaveCount(0);

      // Con movimiento reducido no sale nada, y la grúa se queda quieta.
      await window.emulateMedia({ reducedMotion: 'reduce' });
      await cue(window, { kind: 'plane' });
      await expect(moments).toHaveCount(0);
      expect(await crane.evaluate((el) => el.getAnimations().length)).toBe(0);
    });
  });

  test('the city comes back at once from its saved model, and only new buildings rise', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await setSize(launched, 1600, 1000);
      await expect(city(window).locator('[data-building]')).toHaveCount(5);
      await expect(city(window)).toHaveAttribute('data-city-source', 'live');

      // El modelo de la ciudad (no una foto) queda guardado en el renderer.
      const saved = (): Promise<{ buildings: string[] } | null> =>
        window.evaluate(() => {
          const text = localStorage.getItem('afterplay-city-model');
          if (!text) return null;
          const model = JSON.parse(text) as { city: { buildings: { key: string }[] } };
          return { buildings: model.city.buildings.map((item) => item.key) };
        });
      await expect.poll(async () => (await saved())?.buildings.length ?? 0).toBe(5);

      // Lo que se ve primero al recargar, la consulta aún sin pedir: de dónde
      // sale la ciudad, cuántos edificios trae y si alguno sube. Los nodos se
      // marcan para saber después si se han remontado. Antes, una base de la
      // instantánea retirada, con su tabla: al abrirse, se borra.
      await window.addInitScript(() => {
        type Seen = { source: string | null; buildings: number; rising: string[] };
        const w = globalThis as unknown as { __cityFirst: Seen | null };
        w.__cityFirst = null;
        // En cola, antes de que la app abra la suya.
        indexedDB.deleteDatabase('afterplay-city');
        const old = indexedDB.open('afterplay-city', 1);
        old.onupgradeneeded = () => {
          old.result
            .createObjectStore('snapshots', { keyPath: 'key' })
            .put({ key: 'stale', version: 1 });
        };
        old.onsuccess = () => old.result.close();
        const observer = new MutationObserver(() => {
          const node = document.querySelector('[data-city]');
          if (!node || w.__cityFirst) return;
          const buildings = [...node.querySelectorAll<HTMLElement>('[data-building]')];
          for (const building of buildings) building.dataset.seenFirst = '';
          w.__cityFirst = {
            source: node.getAttribute('data-city-source'),
            buildings: buildings.length,
            rising: buildings
              .filter((building) =>
                building
                  .getAnimations()
                  .some((a) => (a as CSSAnimation).animationName === 'afterplay-city-rise'),
              )
              .map((building) => building.dataset.building ?? ''),
          };
        });
        document.addEventListener('DOMContentLoaded', () =>
          observer.observe(document.body, { childList: true, subtree: true }),
        );
      });
      const first = (): Promise<{ source: string | null; buildings: number; rising: string[] }> =>
        window.evaluate(async () => {
          const w = globalThis as unknown as {
            __cityFirst: { source: string | null; buildings: number; rising: string[] } | null;
          };
          while (!w.__cityFirst) await new Promise((resolve) => setTimeout(resolve, 20));
          return w.__cityFirst;
        });
      const stores = (): Promise<string[]> =>
        window.evaluate(
          () =>
            new Promise<string[]>((resolve) => {
              const open = indexedDB.open('afterplay-city');
              open.onsuccess = () => {
                resolve([...open.result.objectStoreNames]);
                open.result.close();
              };
              open.onerror = () => resolve([]);
            }),
        );
      const positions = (): Promise<string[]> =>
        city(window)
          .locator('[data-building]')
          .evaluateAll((nodes) =>
            nodes.map((node) => {
              const box = node.getBoundingClientRect();
              return `${(node as HTMLElement).dataset.building}:${box.left}:${box.width}:${box.height}`;
            }),
          );
      const rising = (): Promise<(string | undefined)[]> =>
        city(window)
          .locator('[data-building]')
          .evaluateAll((nodes) =>
            nodes
              .filter((node) =>
                node
                  .getAnimations()
                  .some((a) => (a as CSSAnimation).animationName === 'afterplay-city-rise'),
              )
              .map((node) => (node as HTMLElement).dataset.building),
          );
      // Sin nada guardado, la primera vez sube toda; se espera a que acabe.
      await expect.poll(rising).toEqual([]);
      const before = await positions();

      await window.reload();
      expect(await first()).toEqual({ source: 'saved', buildings: 5, rising: [] });
      // La de verdad llega igual: nada se mueve, nada se remonta, nada sube.
      await expect(city(window)).toHaveAttribute('data-city-source', 'live', { timeout: 15_000 });
      expect(await positions()).toEqual(before);
      expect(await city(window).locator('[data-building][data-seen-first]').count()).toBe(5);
      expect(await rising()).toEqual([]);
      // La tabla de la instantánea ya no está; la de las miniaturas, sí.
      await expect.poll(stores).toEqual(['thumbs']);

      // Con un modelo guardado más viejo (le falta el edificio de este año),
      // solo ese sube al llegar la ciudad de verdad.
      const fresh = (await saved())?.buildings.at(-1) as string;
      await window.evaluate(() => {
        const model = JSON.parse(localStorage.getItem('afterplay-city-model') as string) as {
          city: { buildings: unknown[] };
        };
        model.city.buildings.pop();
        localStorage.setItem('afterplay-city-model', JSON.stringify(model));
      });
      await window.reload();
      expect(await first()).toEqual({ source: 'saved', buildings: 4, rising: [] });
      await expect(city(window)).toHaveAttribute('data-city-source', 'live', { timeout: 15_000 });
      await expect(city(window).locator('[data-building]')).toHaveCount(5);
      expect(await city(window).locator('[data-building][data-seen-first]').count()).toBe(4);
      await expect.poll(rising, { intervals: [50] }).toEqual([fresh]);
      await expect.poll(async () => (await saved())?.buildings.length ?? 0).toBe(5);

      // Una entrada rota no existe: la ciudad espera a la consulta, como siempre.
      await window.evaluate(() => localStorage.setItem('afterplay-city-model', '{"version":1,'));
      await window.reload();
      expect(await first()).toMatchObject({ source: 'live', buildings: 5 });

      // Al terminar un juego, el modelo guardado se renueva.
      await hero(window).getByRole('button', { name: 'Turn the box over', exact: true }).click();
      await window.getByRole('dialog').getByRole('button', { name: 'Finished it' }).click();
      await expect(city(window).locator('[data-building]')).toHaveCount(6);
      await expect.poll(async () => (await saved())?.buildings.length ?? 0).toBe(6);
    });
  });

  test('with covers, the front of the saved city comes with its covers already on', async () => {
    await withApp(async (launched) => {
      const { app, window, sandbox } = launched;
      await setSize(launched, 1600, 1000);
      // Carátulas generadas (600 × 900, por el camino de las de verdad) para
      // todo lo que sale en la ciudad.
      await giveCovers(app, window, sandbox, [
        'Lantern Bay',
        'Copper Canyon',
        'Cold Harbor',
        'Orbit Orchard',
        'Quiet Valley',
        'Paper Lighthouse',
        'Retro Cartridge',
        'Twice Told',
      ]);
      await window.reload();
      const pieces = city(window).locator('[data-building], [data-site], [data-endless]');
      await expect(pieces).toHaveCount(9);
      // Las enteras, pintadas; y sus copias reducidas, guardadas.
      await expect(city(window).locator('img[data-facade="full"].opacity-100')).toHaveCount(9);
      const fronts = (): Promise<number> =>
        window.evaluate(
          () =>
            new Promise<number>((resolve) => {
              const open = indexedDB.open('afterplay-city');
              open.onerror = () => resolve(0);
              open.onsuccess = () => {
                const db = open.result;
                if (!db.objectStoreNames.contains('thumbs')) return resolve(0);
                const keys = db.transaction('thumbs').objectStore('thumbs').getAllKeys();
                keys.onsuccess = () => {
                  resolve(keys.result.filter((key) => String(key).startsWith('front|')).length);
                  db.close();
                };
              };
            }),
        );
      // Ocho carátulas: «Twice Told» lleva dos edificios con la misma.
      await expect.poll(fronts, { timeout: 15_000 }).toBe(8);

      // Al volver a abrir, cuando la ciudad aparece por primera vez, cada pieza
      // de delante ya lleva su carátula pintable (la copia, decodificada).
      await window.addInitScript(() => {
        type Seen = { source: string | null; pieces: number; covered: number };
        const w = globalThis as unknown as { __coversFirst: Seen | null };
        w.__coversFirst = null;
        const observer = new MutationObserver(() => {
          const node = document.querySelector('[data-city]');
          if (!node || w.__coversFirst) return;
          const list = [...node.querySelectorAll('[data-building], [data-site], [data-endless]')];
          w.__coversFirst = {
            source: node.getAttribute('data-city-source'),
            pieces: list.length,
            covered: list.filter((piece) =>
              [...piece.querySelectorAll('img')].some(
                (img) => img.complete && img.naturalWidth > 0,
              ),
            ).length,
          };
        });
        document.addEventListener('DOMContentLoaded', () =>
          observer.observe(document.body, { childList: true, subtree: true }),
        );
      });
      await window.reload();
      expect(
        await window.evaluate(async () => {
          const w = globalThis as unknown as { __coversFirst: unknown };
          while (!w.__coversFirst) await new Promise((resolve) => setTimeout(resolve, 20));
          return w.__coversFirst;
        }),
      ).toEqual({ source: 'saved', pieces: 9, covered: 9 });
      // Y la entera releva a la copia con un fundido corto.
      await expect(city(window).locator('img[data-facade="full"].opacity-100')).toHaveCount(9);
      expect(
        await city(window)
          .locator('img[data-facade="full"]')
          .first()
          .evaluate((img) => getComputedStyle(img).transitionDuration),
      ).toBe('0.18s');
    });
  });

  test('every other move is undone for real', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await setSize(launched, 1600, 1000);

      // Lo dejado y lo abandonado no salen en Home: ni rincón, ni caja, ni contador.
      for (const title of ['Sea Drift', 'Tide Rest']) {
        await expect(window.locator(`[data-piece][aria-label^="${title},"]`)).toHaveCount(0);
      }
      const shelfRegion = window.getByRole('region', { name: 'The shelf' });
      await expect(shelfRegion).not.toContainText('Gathering dust');
      await expect(shelfRegion).not.toContainText('Dropped in');
      await expect(window.locator('[data-zone="dust"], [data-zone="box"]')).toHaveCount(0);

      // «Set it down» desde la caja abierta: sale de Home; Undo lo devuelve.
      await hero(window).getByRole('button', { name: 'Turn the box over', exact: true }).click();
      const box = window.getByRole('dialog');
      await expect(box.getByRole('heading', { name: 'Lantern Bay' })).toBeVisible();
      await box.getByRole('button', { name: 'Set it down' }).click();
      await expect(box).toHaveCount(0);
      await expect(statusLine(window)).toContainText(
        'Lantern Bay is set down. It leaves the shelf and stays in your library.',
      );
      await expect(window.locator('[data-place="hands"][aria-label^="Lantern Bay,"]')).toHaveCount(
        0,
      );
      await expect.poll(() => stateOf(window, 'Lantern Bay')).toBe('resting');
      await undo(window);
      await expect.poll(() => stateOf(window, 'Lantern Bay')).toBe('started');
      await expect(hero(window)).toContainText('Lantern Bay');

      // Fijar desde la puerta, y deshacerlo.
      const parcel = window.locator('[data-place="door"][aria-label^="Doorstep One,"]');
      await act(window, parcel, 'Put it on the pile');
      await expect
        .poll(() => pileTitles(window))
        .toEqual(['Alpha Pinned', 'Beta Pinned', 'Gamma Pinned', 'Doorstep One']);
      await expect(parcel).toHaveCount(0);
      await undo(window);
      await expect
        .poll(() => pileTitles(window))
        .toEqual(['Alpha Pinned', 'Beta Pinned', 'Gamma Pinned']);
      await expect(parcel).toHaveCount(1);

      // Quitar de la pila, y deshacerlo: vuelve a su sitio (y lo dice).
      const beta = window.locator('[data-pile] [data-slab][aria-label^="Beta Pinned,"]');
      await act(window, beta, 'Take it off the pile');
      await expect.poll(() => pileTitles(window)).toEqual(['Alpha Pinned', 'Gamma Pinned']);
      expect(await plannedTitles(window)).toContain('Beta Pinned');
      await undo(window);
      await expect
        .poll(() => pileTitles(window))
        .toEqual(['Alpha Pinned', 'Beta Pinned', 'Gamma Pinned']);
      await expect(statusLine(window)).toContainText(
        'Beta Pinned is back on the pile, in its place.',
      );
    });
  });

  test('a note persists, no pixel type, no horizontal scroll, and stillness under reduced motion', async () => {
    await withApp(async (launched) => {
      const { window } = launched;

      // La nota va en la última sesión del juego de delante, en la tira de papel.
      const field = slip(window).getByRole('textbox', {
        name: 'Where did you leave Lantern Bay?',
      });
      await field.fill('Left it at the second lighthouse.');
      await slip(window).getByRole('button', { name: 'Save' }).click();
      await expect(slip(window)).toContainText('Left it at the second lighthouse.');
      await window.reload();
      await window.waitForLoadState('domcontentloaded');
      await expect(slip(window)).toContainText('Left it at the second lighthouse.');

      // Ni una letra pixelada en Home.
      await expect(city(window)).toHaveCount(1);
      const pixel = await window.evaluate(
        () =>
          [...document.querySelectorAll('[data-shelf] *, [data-status-line] *')].filter(
            (el) =>
              el.classList.contains('font-osd') ||
              getComputedStyle(el).fontFamily.includes('VT323'),
          ).length,
      );
      expect(pixel).toBe(0);

      // Sin scroll horizontal, en la ventana de siempre y en la mínima.
      for (const [width, height] of [
        [1600, 1000],
        [1000, 700],
      ] as const) {
        await setSize(launched, width, height);
        await window.waitForTimeout(300);
        const overflow = await window.evaluate(() => {
          const shelf = document.querySelector('[data-shelf]');
          const scroller = shelf?.parentElement;
          const root = document.scrollingElement;
          return {
            home: scroller ? scroller.scrollWidth - scroller.clientWidth : -1,
            page: root ? root.scrollWidth - root.clientWidth : 0,
          };
        });
        expect(overflow, `${width} × ${height}`).toEqual({ home: 0, page: 0 });
      }

      // «Step back» cambia la escena por el mueble (cargado aparte); Escape vuelve.
      await window.locator('[data-step-back]').click();
      await expect(window.getByRole('heading', { name: 'The bookcase' })).toBeVisible();
      await window.keyboard.press('Escape');
      await expect(window.getByRole('region', { name: 'The shelf' })).toBeVisible();
      await expect(window.locator('[data-step-back]')).toBeFocused();

      // En la ventana algo se mueve (la grúa de lo jugado estos días); con
      // movimiento reducido, nada: ni subida, ni parpadeo, ni grúa, ni lo que
      // pasa de vez en cuando.
      const moving = (): Promise<number> =>
        window
          .locator('[data-window]')
          .evaluate((el) => el.getAnimations({ subtree: true }).length);
      await expect.poll(moving).toBeGreaterThan(0);
      await window.emulateMedia({ reducedMotion: 'reduce' });
      await expect.poll(moving).toBe(0);

      // Con una sesión en vivo, la caja de delante es la de ese juego y lo dice.
      await setSize(launched, 1600, 1000);
      await window.emulateMedia({ reducedMotion: 'no-preference' });
      const session = await window.evaluate(
        (id) => globalThis.api.sessions.startForGame(id as never),
        gameIdOf(launched.sandbox, 'Copper Canyon'),
      );
      try {
        await expect(hero(window)).toContainText('Copper Canyon');
        await expect(slip(window)).toContainText('Playing now');
        await expect(slip(window)).toContainText('this session');
        await expect(hero(window).getByRole('button', { name: 'Continue' })).toHaveCount(0);
        // La luz de la grúa parpadea solo con una sesión en vivo.
        await expect(city(window).locator('[data-beacon="live"]')).toHaveCount(1);
      } finally {
        if (session) {
          await window.evaluate((id) => globalThis.api.sessions.close(id, new Date()), session.id);
        }
      }
    });
  });
});

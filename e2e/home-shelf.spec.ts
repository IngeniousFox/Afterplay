import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import type { SeedGame, SeedPlaythrough } from './sandbox';
import { giveCovers } from './covers';
import { expect, gameIdOf, goTo, launchAfterplay, test, type LaunchedApp } from './fixtures';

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

/**
 * Una ciudad grande: unas 160 partidas terminadas, casi todas en los tres
 * últimos años (que no caben en una fila y empujan lo de antes hacia atrás) y
 * unas pocas hace cinco y nueve años, para que haya filas con `z` negativo y
 * filas de fondo pintadas en su lienzo.
 */
const crowdLibrary = (count: number): SeedGame[] =>
  Array.from({ length: count }, (_, index): SeedGame => {
    const ago = index % 10 === 0 ? 5 : index % 10 === 1 ? 9 : index % 3;
    const year = now.getFullYear() - ago;
    const hours = [3, 6, 9, 12, 2, 18, 26, 5, 40, 8, 14, 60, 4, 22][index % 14] as number;
    const at =
      ago === 0
        ? new Date(
            Math.min(now.getTime() - 3_600_000, new Date(year, 0, 1 + (index % 20), 12).getTime()),
          )
        : new Date(year, index % 12, 10, 12);
    return {
      title: `Crowd ${index + 1}`,
      hltb: { main: hours },
      playthroughs: [{ events: [{ type: 'completed', at, precision: 'day' }], manualHours: hours }],
    };
  });

const withApp = async (
  run: (launched: LaunchedApp) => Promise<void>,
  extra: SeedGame[] = [],
): Promise<void> => {
  const launched = await launchAfterplay({
    games: [...shelfLibrary(), ...extra],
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
 * Un edificio de esa fila que el puntero alcanza de verdad: un punto suyo
 * (cerca del tejado, donde menos lo tapan los de delante) cuyo elemento de
 * arriba del todo es él o algo suyo. Devuelve el punto y su clave.
 */
const reachable = (
  window: Page,
  rows: { from: number; to: number },
): Promise<{ key: string; x: number; y: number } | null> =>
  window.evaluate(({ from, to }) => {
    const pieces = [...document.querySelectorAll<HTMLElement>('[data-city] [data-building]')];
    for (const piece of pieces) {
      const row = Number(piece.dataset.row);
      if (row < from || row > to) continue;
      const box = piece.getBoundingClientRect();
      if (box.width < 3 || box.height < 6) continue;
      for (const dy of [3, 6, 10, 16]) {
        const x = box.x + box.width / 2;
        const y = box.y + Math.min(dy, box.height - 2);
        const hit = document.elementFromPoint(x, y)?.closest('[data-building]');
        if (hit === piece) return { key: piece.dataset.building ?? '', x, y };
      }
    }
    return null;
  }, rows);

/** Señalar un edificio enseña su ficha y pulsarlo abre su caja, con el mismo título. */
const pointAt = async (window: Page, rows: { from: number; to: number }): Promise<void> => {
  const spot = await reachable(window, rows);
  expect(spot, `a reachable building in rows ${rows.from}-${rows.to}`).not.toBeNull();
  if (!spot) return;
  await window.mouse.move(spot.x, spot.y);
  const tip = window.locator('[data-slot="tooltip-content"]');
  await expect(tip).toContainText('finished');
  const said = (await tip.textContent()) ?? '';
  await window.mouse.click(spot.x, spot.y);
  const box = window.getByRole('dialog');
  const title = (await box.getByRole('heading').first().textContent()) ?? '';
  expect(title.length).toBeGreaterThan(0);
  expect(said).toContain(title);
  await window.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await window.mouse.move(2, 2);
  await expect(tip).toHaveCount(0);
};

/**
 * Apunta, en cada fotograma, lo que hace la ciudad: su llegada, su colocación
 * (`data-layout`), lo que se corre la retenida y si hay velo de llegada.
 */
const recordCity = (window: Page): Promise<void> =>
  window.evaluate(() => {
    type Sample = { arrival: string; layout: string; shift: string; veil: boolean };
    const w = globalThis as unknown as { __city: Sample[]; __cityRun?: number };
    w.__city = [];
    const tick = (): void => {
      const node = document.querySelector('[data-city]');
      const frame = document.querySelector('[data-window]');
      if (node && frame) {
        const sample = {
          arrival: node.getAttribute('data-city-arrival') ?? '',
          layout: node.getAttribute('data-layout') ?? '',
          shift: getComputedStyle(frame).getPropertyValue('--city-shift').trim(),
          veil: document.querySelector('[data-arrival-veil]') !== null,
        };
        const last = w.__city[w.__city.length - 1];
        if (
          !last ||
          last.arrival !== sample.arrival ||
          last.layout !== sample.layout ||
          last.shift !== sample.shift ||
          last.veil !== sample.veil
        ) {
          w.__city.push(sample);
        }
      }
      w.__cityRun = requestAnimationFrame(tick);
    };
    tick();
  });
type CitySample = { arrival: string; layout: string; shift: string; veil: boolean };
const cityRecord = (window: Page): Promise<CitySample[]> =>
  window.evaluate(() => (globalThis as unknown as { __city: CitySample[] }).__city);

/** Lo mismo desde el primer fotograma de la carga siguiente (para ver la llegada entera). */
const recordCityFromLoad = async (window: Page): Promise<void> => {
  await window.addInitScript(() => {
    type Sample = { arrival: string; layout: string; shift: string; veil: boolean };
    const w = globalThis as unknown as { __city: Sample[] };
    w.__city = [];
    const tick = (): void => {
      const node = document.querySelector('[data-city]');
      if (node) {
        const sample = {
          arrival: node.getAttribute('data-city-arrival') ?? '',
          layout: node.getAttribute('data-layout') ?? '',
          shift: '',
          veil: document.querySelector('[data-arrival-veil]') !== null,
        };
        const last = w.__city[w.__city.length - 1];
        if (!last || last.arrival !== sample.arrival || last.veil !== sample.veil) {
          w.__city.push(sample);
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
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
  // V19-M2-4 (P2-H8): a 300-letter title on a wide spine stays inside the box,
  // in a few lines; the whole title is in its name and its tip.
  test('a 300-letter title stays inside its spine', async () => {
    const long = Array.from({ length: 40 }, (_, index) => `Wren${index}`)
      .join(' ')
      .slice(0, 300);
    await withApp(
      async (launched) => {
        const { window } = launched;
        await setSize(launched, 1600, 1000);
        const spine = window.locator('[data-zone="shelf"] [data-spine="wide"]', {
          has: window.locator('[data-spine-title]', { hasText: 'Wren0 Wren1' }),
        });
        await expect(spine).toHaveCount(1);
        const box = await spine.boundingBox();
        const title = await spine.locator('[data-spine-title]').boundingBox();
        expect(box && title).toBeTruthy();
        expect(title!.y).toBeGreaterThanOrEqual(box!.y);
        expect(title!.height).toBeLessThan(box!.height);
        await expect(spine).toHaveAttribute('aria-label', new RegExp(long.slice(0, 60)));
      },
      [
        {
          title: long,
          hltb: { main: 70 },
          playthroughs: [
            {
              events: [{ type: 'completed', at: earlierThisYear(), precision: 'day' }],
              manualHours: 70,
            },
          ],
        },
      ],
    );
  });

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
      await expect(tip).toContainText(`12h, finished 6 Sep ${Y - 1}`);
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
      // Su destino, en alto de cielo (`cqh`): por debajo del horizonte.
      const landsAt = await plane.evaluate((el) =>
        getComputedStyle(el).getPropertyValue('--to-y').trim(),
      );
      expect(landsAt).toMatch(/cqh$/);
      expect(parseFloat(landsAt)).toBeGreaterThan(100);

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

  test('every row of a big city can be pointed at, before and after a resize', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await setSize(launched, 1600, 1000);
      await expect(city(window).locator('[data-building]')).toHaveCount(5 + 160);
      // Filas con `z` negativo (la 2 y detrás) y filas de fondo, pintadas en su lienzo.
      expect(Number(await city(window).getAttribute('data-rows'))).toBeGreaterThanOrEqual(4);
      expect(
        await city(window)
          .locator('[data-building]')
          .evaluateAll(
            (pieces) => pieces.filter((p) => Number(getComputedStyle(p).zIndex) < 0).length,
          ),
      ).toBeGreaterThan(0);
      await expect(city(window)).toHaveAttribute('data-city-arrival', 'done');

      // Delante, la fila 2 (z negativo) y el fondo: ficha al señalarlos y caja al pulsarlos.
      const rows = [
        { from: 0, to: 0 },
        { from: 2, to: 2 },
        { from: 3, to: 9 },
      ];
      for (const range of rows) await pointAt(window, range);

      // Igual después de cambiar de tamaño, ya recolocada.
      const before = await city(window).getAttribute('data-resized');
      await setSize(launched, 1400, 900);
      await expect(city(window)).not.toHaveAttribute('data-resized', before ?? '');
      await expect(city(window)).toHaveAttribute('data-layout', /^1\d{3}x/);
      await window.waitForTimeout(600);
      for (const range of rows) await pointAt(window, range);
    }, crowdLibrary(160));
  });

  test('the city lights up once when it first arrives, not on return, not under reduced motion', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await setSize(launched, 1600, 1000);
      await expect(city(window).locator('[data-building]')).toHaveCount(5);
      await expect(city(window)).toHaveAttribute('data-city-source', 'live');
      await expect
        .poll(() => window.evaluate(() => localStorage.getItem('afterplay-city-model') !== null))
        .toBe(true);
      // Lo que se vio de la llegada, sin repetir seguidos.
      const arrivals = async (): Promise<string[]> =>
        (await cityRecord(window))
          .map((sample) => `${sample.arrival}${sample.veil ? '+veil' : ''}`)
          .filter((value, index, all) => value !== all[index - 1]);

      // Con la ciudad guardada: sale a oscuras y se enciende con la ola, una vez.
      // The record samples once per frame: the attribute can read 'done' a
      // frame before the sampler writes it down. Under the load of the whole
      // suite that frame was lost (the test failed only then), so the record
      // is polled instead of read once.
      await recordCityFromLoad(window);
      await window.reload();
      await expect(city(window)).toHaveAttribute('data-city-arrival', 'done');
      await expect.poll(arrivals).toEqual(['light+veil', 'done']);

      // Al volver a Home en la misma sesión, ya está encendida.
      await goTo(window, '/games');
      await expect(city(window)).toHaveCount(0);
      await recordCity(window);
      await goTo(window, '/home');
      await expect(city(window)).toHaveAttribute('data-city-arrival', 'done');
      await window.waitForTimeout(1200);
      expect(await arrivals()).toEqual(['done']);

      // Sin ciudad guardada: sube a oscuras y se enciende al acabar de subir.
      await window.evaluate(() => localStorage.removeItem('afterplay-city-model'));
      await window.reload();
      await expect(city(window)).toHaveAttribute('data-city-arrival', 'done', { timeout: 20_000 });
      await expect.poll(arrivals).toEqual(['rise', 'light+veil', 'done']);

      // Con movimiento reducido, la ciudad simplemente está.
      await window.emulateMedia({ reducedMotion: 'reduce' });
      await window.reload();
      await expect(city(window)).toHaveAttribute('data-city-arrival', 'done');
      await window.waitForTimeout(1200);
      expect(await arrivals()).toEqual(['done']);
    });
  });

  test('while the window is resized the city holds, then settles once without rising again', async () => {
    await withApp(async (launched) => {
      const { app, window } = launched;
      await setSize(launched, 1600, 1000);
      await expect(city(window)).toHaveAttribute('data-city-source', 'live');
      await expect(city(window)).toHaveAttribute('data-city-arrival', 'done');
      await window.waitForTimeout(2500);
      const stars = window.locator('[data-window] [data-stars]');
      const starsBefore = await stars.evaluate((el) => ({
        shadow: (el as HTMLElement).style.boxShadow,
        box: JSON.stringify(el.getBoundingClientRect()),
      }));
      const layoutBefore = await city(window).getAttribute('data-layout');
      await recordCity(window);

      // Un arrastre del borde: un paso cada 30 ms durante casi un segundo.
      await app.evaluate(({ BrowserWindow }) => {
        const target = BrowserWindow.getAllWindows().find((w) => w.isVisible());
        if (!target) return;
        let step = 0;
        const timer = setInterval(() => {
          step++;
          target.setContentSize(1600 - step * 12, 1000 - step * 4);
          if (step >= 25) clearInterval(timer);
        }, 30);
      });
      await window.waitForFunction(() => globalThis.innerWidth === 1300);
      await expect(city(window)).toHaveAttribute('data-layout', /^12\d\dx/);
      await window.waitForTimeout(800);
      const samples = await cityRecord(window);
      const layouts = [...new Set(samples.map((sample) => sample.layout))];
      // Mientras se arrastra, la ciudad se queda colocada como estaba (como mucho
      // se recoloca alguna vez si el renderer se para) y lo retenido se corre.
      expect(layouts[0]).toBe(layoutBefore);
      expect(layouts.length).toBeLessThanOrEqual(3);
      expect(samples.some((sample) => !['', '0px'].includes(sample.shift))).toBe(true);
      expect(samples[samples.length - 1]?.shift).toBe('0px');
      // Ni sube ni se vuelve a encender.
      expect(samples.every((sample) => sample.arrival === 'done' && !sample.veil)).toBe(true);
      expect(
        await city(window)
          .locator('[data-building]')
          .evaluateAll(
            (pieces) =>
              pieces.filter((piece) =>
                piece
                  .getAnimations()
                  .some((a) => (a as CSSAnimation).animationName === 'afterplay-city-rise'),
              ).length,
          ),
      ).toBe(0);
      // Las estrellas no se mueven ni se vuelven a sortear.
      expect(
        await stars.evaluate((el) => ({
          shadow: (el as HTMLElement).style.boxShadow,
          box: JSON.stringify(el.getBoundingClientRect()),
        })),
      ).toEqual(starsBefore);
    });
  });

  test('with nothing in your hands the window shows no text and the city starts near the edge', async () => {
    const launched = await launchAfterplay({
      games: [
        { title: 'Paper Lighthouse', hltb: { main: 20 }, playthroughs: [finishedOn(Y - 1, 2, 22)] },
        { title: 'Quiet Valley', hltb: { main: 8 }, playthroughs: [finishedOn(Y - 2, 4, 9)] },
      ],
    });
    try {
      const { window } = launched;
      await window.getByRole('region', { name: 'The shelf' }).waitFor();
      await setSize(launched, 1600, 1000);
      await expect(city(window).locator('[data-building]')).toHaveCount(2);
      await expect(window.locator('[data-hero-case]')).toHaveCount(0);
      // Sobre el cielo, nada escrito: solo el nombre del sitio, en el canto.
      const hands = window.locator('[data-zone="hands"]:not([data-window])');
      expect((await hands.innerText()).replace(/\s+/g, ' ').trim()).toMatch(
        /^In your hands ?nothing on the go$/,
      );
      await expect(city(window)).toHaveAttribute('data-city-start', '0.02');
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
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
      // Un juego con final se queda On Hold (Resting es solo de un endless).
      await expect(statusLine(window)).toContainText(
        'Lantern Bay is On Hold. It leaves the shelf and stays in your library.',
      );
      await expect(window.locator('[data-place="hands"][aria-label^="Lantern Bay,"]')).toHaveCount(
        0,
      );
      await expect.poll(() => stateOf(window, 'Lantern Bay')).toBe('on_hold');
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

  test('a tall pile goes on in columns under the sill, and every game can be reached', async () => {
    // Treinta fijados más: de 6 a 40 horas, uno sin cronometrar y uno de 300
    // horas, más alto que el cuarto. Hoy medirían varios miles de px.
    const tall = Array.from({ length: 30 }, (_, index): SeedGame => ({
      title: index === 3 ? 'Endless Ledger' : `Tall Pile ${index + 1}`,
      planned: true,
      // Fijados después de los tres de siempre, una hora tras otra.
      pinnedAt: new Date(daysAgo(20).getTime() + index * 3_600_000),
      hltb: index === 3 ? { main: 300 } : index === 7 ? {} : { main: 6 + ((index * 13) % 35) },
      playthroughs: [
        { events: [{ type: 'plan_to_play', at: daysAgo(90), precision: 'datetime' }] },
      ],
    }));
    const titles = ['Alpha Pinned', 'Beta Pinned', 'Gamma Pinned', ...tall.map((g) => g.title)];
    await withApp(async (launched) => {
      const { window } = launched;
      const turn = window.locator('[data-pile-turn]');
      const turnText = async (): Promise<string> =>
        (await turn.count()) > 0 ? ((await turn.textContent()) ?? '') : '';
      const showPile = (): Promise<void> =>
        window.locator('[data-pile]').evaluate((el) => el.scrollIntoView({ block: 'center' }));

      /** Lo que se ve de la pila: losas y nombres dentro de su sitio, y alcanzables. */
      const look = (): Promise<{
        indices: number[];
        titles: string[];
        outside: string[];
        hidden: string[];
        columns: number;
        cut: string;
      }> =>
        window.evaluate(() => {
          const rect = (selector: string): DOMRect => {
            const el = document.querySelector(selector);
            if (!el) throw new Error(`no ${selector}`);
            return el.getBoundingClientRect();
          };
          const scene = rect('[data-shelf]');
          const sky = rect('[data-window]');
          const wall = rect('[data-pile-wall]');
          const floor = rect('[data-pile-foot]');
          // En dos columnas de página, la pared de la pila empieza bajo el
          // alféizar; en una, la pila tiene su tramo debajo de todo.
          const ceiling = Math.max(sky.bottom, wall.top) - 0.5;
          const slabs = [...document.querySelectorAll<HTMLElement>('[data-pile] [data-slab]')];
          const names = [...document.querySelectorAll<HTMLElement>('[data-pile] [data-label-for]')];
          const outside: string[] = [];
          const hidden: string[] = [];
          for (const el of [...slabs, ...names]) {
            const box = el.getBoundingClientRect();
            const what = el.getAttribute('aria-label') ?? el.textContent ?? '';
            if (
              box.top < ceiling ||
              box.bottom > floor.top + 0.5 ||
              box.left < scene.left - 0.5 ||
              box.right > scene.right + 0.5
            ) {
              outside.push(what);
            }
            const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
            if (!hit || !el.contains(hit)) hidden.push(what);
          }
          return {
            indices: slabs.map((el) => Number(el.dataset.pileIndex)),
            titles: slabs.map((el) =>
              (el.getAttribute('aria-label') ?? '').replace(/, \w+ on the pile$/, ''),
            ),
            outside,
            hidden,
            columns: Number(
              document.querySelector('[data-pile]')?.getAttribute('data-pile-columns'),
            ),
            cut:
              [...document.querySelectorAll('[data-pile] [data-cut], [data-pile] [data-label-for]')]
                .map((el) => el.textContent ?? '')
                .find((text) => text.includes('taller than the room')) ?? '',
          };
        });

      for (const [width, height] of [
        [1600, 1000],
        [1220, 700],
        [1000, 700],
      ] as const) {
        const size = `${width} × ${height}`;
        await setSize(launched, width, height);
        await window.waitForTimeout(400);
        // Desde el principio de la pila (la tanda se queda al cambiar de tamaño).
        for (let guard = 0; guard < 40 && (await look()).indices[0] !== 0; guard++) {
          await turn.click();
        }
        await window.screenshot({ path: test.info().outputPath(`pile-${width}x${height}.png`) });

        const seen: number[] = [];
        const names: string[] = [];
        let cut = '';
        for (let batch = 0; batch < 40; batch++) {
          await showPile();
          await expect
            .poll(
              async () => {
                const now = await look();
                return { outside: now.outside, hidden: now.hidden };
              },
              { message: `${size}, batch ${batch + 1}` },
            )
            .toEqual({ outside: [], hidden: [] });
          const now = await look();
          expect(now.columns, size).toBeGreaterThan(1);
          seen.push(...now.indices);
          names.push(...now.titles);
          cut ||= now.cut;
          const text = await turnText();
          if (!text.startsWith('Behind')) break;
          expect(text, size).toMatch(/^Behind: \d+ more, \d+ h$/);
          await turn.click();
        }
        // Todos, una vez cada uno y en el orden de la pila, de tanda en tanda.
        expect(seen, size).toEqual(titles.map((_, index) => index));
        expect(names, size).toEqual(titles);
        expect(cut, size).toMatch(/^Endless Ledger\s*\d+ h, taller than the room$/);
      }

      // Con teclado, y anunciado: la última tanda vuelve al principio.
      await expect(turn).toHaveText(/^In front: \d+ more, \d+ h$/);
      await turn.focus();
      await window.keyboard.press('Enter');
      await expect(window.locator('[data-pile-foot] [aria-live]')).toHaveText(
        /^Showing games 1 to \d+ of 33 on the pile\.$/,
      );
      await expect(turn).toBeFocused();
      await expect(turn).toHaveText(/^Behind: \d+ more, \d+ h$/);
      expect((await look()).indices[0]).toBe(0);

      // Reordenar entre columnas: la primera losa, soltada encima de la primera
      // de la segunda columna, queda justo antes de ella; la marca sale en esa
      // columna. «Undo» lo deshace.
      await setSize(launched, 1600, 1000);
      await window.waitForTimeout(400);
      await showPile();
      const second = window.locator('[data-pile] [data-pile-column]').nth(1);
      const target = second.locator('[data-slab]').first();
      const targetTitle = ((await target.getAttribute('aria-label')) ?? '').replace(
        /, \w+ on the pile$/,
        '',
      );
      const from = window.locator('[data-pile] [data-slab]').first();
      const a = await from.boundingBox();
      const b = await target.boundingBox();
      const column = await second.boundingBox();
      if (!a || !b || !column) throw new Error('no slabs');
      await window.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await window.mouse.down();
      await window.waitForTimeout(150);
      const end = { x: b.x + b.width / 2, y: b.y + Math.min(4, b.height / 4) };
      for (let step = 1; step <= 12; step++) {
        await window.mouse.move(
          a.x + a.width / 2 + ((end.x - (a.x + a.width / 2)) * step) / 12,
          a.y + a.height / 2 + ((end.y - (a.y + a.height / 2)) * step) / 12,
        );
      }
      const mark = await window.locator('[data-pile-mark]').boundingBox();
      expect(mark).not.toBeNull();
      if (mark) {
        expect(mark.x).toBeGreaterThanOrEqual(column.x - 10);
        expect(mark.x + mark.width).toBeLessThanOrEqual(column.x + column.width + 10);
        expect(Math.abs(mark.y - b.y)).toBeLessThan(4);
      }
      await window.mouse.up();
      // Lo que se ve de la pila: Alpha ya no es lo primero y va justo antes.
      const adjacent = async (): Promise<boolean> => {
        const order = await pileTitles(window);
        const at = order.indexOf('Alpha Pinned');
        return at > 0 && order[at + 1] === targetTitle;
      };
      await expect.poll(adjacent).toBe(true);
      expect((await pileTitles(window)).slice(0, 2)).toEqual(['Beta Pinned', 'Gamma Pinned']);
      await undo(window);
      await expect.poll(async () => (await pileTitles(window))[0]).toBe('Alpha Pinned');
    }, tall);
  });

  test('Resting is only for endless games, On Hold only for games with an ending', async () => {
    await withApp(async ({ window }) => {
      // La guarda del main: ninguna puerta (tampoco una futura) escribe un
      // estado que el juego no puede tomar, y el error dice por qué.
      const tryAdd = (title: string, type: 'resting' | 'on_hold'): Promise<string> =>
        window.evaluate(
          async ({ name, kind }) => {
            const games = await globalThis.api.games.getAll();
            const game = games.find((candidate) => candidate.title === name);
            if (!game) return 'missing';
            const detail = await globalThis.api.games.getById(game.id);
            const iterationId = detail?.iterations[0]?.id;
            if (!iterationId) return 'no playthrough';
            try {
              await globalThis.api.stateEvents.add({
                iterationId,
                type: kind,
                occurredAt: 'now',
                datePrecision: 'datetime',
                note: null,
              });
              return 'written';
            } catch (error) {
              return (error as Error).message;
            }
          },
          { name: title, kind: type },
        );
      expect(await tryAdd('Lantern Bay', 'resting')).toContain(
        'Only a game without an ending can be Resting',
      );
      expect(await tryAdd('Orbit Orchard', 'on_hold')).toContain(
        "A game without an ending can't be On Hold",
      );
      expect(await stateOf(window, 'Lantern Bay')).toBe('started');
      expect(await stateOf(window, 'Orbit Orchard')).toBe('resting');

      // Un juego con final que YA estaba en Resting (de antes de la regla) se
      // sigue leyendo y se puede sacar de ahí.
      expect(await stateOf(window, 'Tide Rest')).toBe('resting');
      expect(await tryAdd('Tide Rest', 'on_hold')).toBe('written');
      await expect.poll(() => stateOf(window, 'Tide Rest')).toBe('on_hold');
      // Y su ficha se abre sin romperse.
      await window.evaluate(async () => {
        const games = await globalThis.api.games.getAll();
        const id = games.find((game) => game.title === 'Tide Rest')?.id;
        if (id) globalThis.location.hash = `#/games/${id}`;
      });
      await expect(window.getByRole('heading', { level: 1, name: 'Tide Rest' })).toBeVisible();
    });
  });

  test('with many games in your hands, the slip never covers the front box buttons', async () => {
    // Trece juegos más en Playing: la pila de la derecha se llena (ARM-H17).
    const playing = Array.from({ length: 13 }, (_, index): SeedGame => ({
      title: `Busy Hands ${index + 1}`,
      hltb: { main: 10 },
      playthroughs: [
        {
          events: [{ type: 'started', at: daysAgo(40 + index), precision: 'datetime' }],
          sessions: [{ at: daysAgo(30 + index), hours: 1 }],
        },
      ],
    }));
    await withApp(async (launched) => {
      const { window } = launched;
      for (const [width, height] of [
        [1000, 700],
        [1280, 800],
        [1600, 1000],
      ] as const) {
        await setSize(launched, width, height);
        await window.waitForTimeout(300);
        const turn = hero(window).getByRole('button', { name: 'Turn the box over', exact: true });
        await expect(turn).toBeVisible();
        // Lo que hay en el centro de cada botón de delante es el propio botón,
        // y la tira de papel empieza donde acaba la columna del juego.
        const layout = await window.evaluate(() => {
          const buttons = [
            ...document.querySelectorAll<HTMLButtonElement>('[data-hero] button'),
          ].filter((button) => !button.hasAttribute('data-hero-case'));
          const covered = buttons
            .filter((button) => {
              const box = button.getBoundingClientRect();
              const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
              return hit !== button && !button.contains(hit);
            })
            .map((button) => button.textContent);
          const heroBox = document.querySelector('[data-hero]')?.getBoundingClientRect();
          const slipBox = document.querySelector('[data-slip]')?.getBoundingClientRect();
          return {
            covered,
            overlap: heroBox && slipBox ? Math.max(0, heroBox.right - slipBox.left) : -1,
          };
        });
        expect(layout, `${width} × ${height}`).toEqual({ covered: [], overlap: 0 });
      }
    }, playing);
  });

  // HOM-H5, HOM-H6: un Play que no arranca lo dice en la caja (que sigue
  // abierta) igual que junto a la caja de delante, con la misma frase; un .exe
  // de 0 bytes no deja «Launching…» colgado (ni se llega a abrir: Windows
  // sacaría su propio cuadro). Nunca se lanza nada de verdad.
  test('a launch that fails says why, in every box, and never hangs on Launching', async () => {
    await withApp(async (launched) => {
      const { window, sandbox } = launched;
      await setSize(launched, 1600, 1000);
      const empty = join(sandbox.userDataDir, 'Empty Game.exe');
      writeFileSync(empty, '');
      const missing = join(sandbox.userDataDir, 'Moved Away', 'Gone.exe');
      const setExe = (title: string, path: string): Promise<unknown> =>
        window.evaluate(
          ({ id, exe }) => globalThis.api.games.update(id as never, { executablePath: exe }),
          { id: gameIdOf(sandbox, title), exe: path },
        );
      await setExe('Lantern Bay', empty);
      await setExe('Orbit Orchard', missing);
      await window.reload();
      await window.getByRole('region', { name: 'The shelf' }).waitFor();

      // Junto a la caja de delante: el motivo, y el botón vuelve.
      const front = hero(window).getByRole('button', { name: 'Continue', exact: true });
      await front.click();
      await expect(hero(window).getByRole('alert')).toHaveText(
        // The sentence names Windows only where Windows is what refuses it
        // (main/lib/openPath.ts: NOT_A_PROGRAM).
        process.platform === 'win32'
          ? 'Couldn’t launch the game: Windows can’t run this file. It isn’t a working program; check the path in Edit.'
          : 'Couldn’t launch the game: This file isn’t a working Windows program; check the path in Edit.',
      );
      await expect(front).toBeEnabled();
      await expect(hero(window).getByRole('button', { name: 'Launching…' })).toHaveCount(0);

      // Dentro de la caja de un enchufado: la caja sigue abierta con el motivo.
      await window.locator('[data-place="plugged"]').first().click();
      const box = window.getByRole('dialog');
      await box.getByRole('button', { name: 'Play', exact: true }).click();
      await expect(box.getByRole('alert')).toHaveText(
        'Couldn’t find the executable. It may have been moved or uninstalled. Check the path in Edit.',
      );
      await expect(box).toBeVisible();
      await window.keyboard.press('Escape');
      await expect(box).toHaveCount(0);

      // Ninguno de los dos abrió una sesión.
      const live = await window.evaluate(() =>
        globalThis.api.games.getAll().then((games) => games.filter((game) => game.isLive).length),
      );
      expect(live).toBe(0);
    });
  });

  // HOM-H10: arrastrar a la balda un juego que se está jugando pregunta antes;
  // «Undo» devuelve el estado y dice que la sesión sigue cerrada.
  test('dragging a game being played onto the shelf asks first, and Undo says what it restores', async () => {
    await withApp(async (launched) => {
      const { window, sandbox } = launched;
      await setSize(launched, 1600, 1000);
      const session = await window.evaluate(
        (id) => globalThis.api.sessions.startForGame(id as never),
        gameIdOf(sandbox, 'Lantern Bay'),
      );
      expect(session).not.toBeNull();
      await expect(slip(window)).toContainText('Playing now');
      const shelfZone = window.locator('[data-zone="shelf"]');
      const confirm = window.getByRole('alertdialog');

      await dragTo(window, window.locator('[data-hero-case]'), shelfZone);
      await expect(confirm.getByRole('heading', { name: 'Finish Lantern Bay?' })).toBeVisible();
      await expect(confirm).toContainText('It is being played right now.');
      await confirm.getByRole('button', { name: 'Not now' }).click();
      await expect(confirm).toHaveCount(0);
      expect(await stateOf(window, 'Lantern Bay')).toBe('started');
      await expect(slip(window)).toContainText('Playing now');

      await dragTo(window, window.locator('[data-hero-case]'), shelfZone);
      await confirm.getByRole('button', { name: 'Finished it' }).click();
      await expect.poll(() => stateOf(window, 'Lantern Bay')).toBe('completed');

      await undo(window);
      await expect.poll(() => stateOf(window, 'Lantern Bay')).toBe('started');
      await expect(statusLine(window)).toContainText(
        'Lantern Bay is back in your hands. Its session stays ended',
      );
    });
  });

  // HOM-H9: soltar una losa en su mismo hueco no deja la pista en la línea.
  // HOM-H12: una sola parada de teclado por losa, también las finas.
  test('a slab dropped back in its slot leaves no hint, and each slab is one Tab stop', async () => {
    await withApp(async (launched) => {
      const { window, sandbox } = launched;
      await setSize(launched, 1600, 1000);
      const beta = window.locator(`[data-piece="pile:${gameIdOf(sandbox, 'Beta Pinned')}"]`);
      const b = await beta.boundingBox();
      if (!b) throw new Error('no slab');
      await dragTo(window, beta, { x: b.x + b.width / 2 + 44, y: b.y + b.height / 2 });
      await expect
        .poll(() => pileTitles(window))
        .toEqual(['Alpha Pinned', 'Beta Pinned', 'Gamma Pinned']);
      await expect(statusLine(window)).not.toContainText('Let go where it should sit', {
        timeout: 2_000,
      });
      await expect(window.getByRole('button', { name: 'Undo' })).toHaveCount(0);

      // Los nombres aparte de las losas finas se pulsan, pero no son paradas.
      const labels = window.locator('[data-pile] [data-label-for]');
      expect(await labels.count()).toBeGreaterThan(0);
      for (const label of await labels.all()) {
        await expect(label).toHaveAttribute('tabindex', '-1');
      }
      const stops = await window
        .locator('[data-pile]')
        .evaluate(
          (pile) =>
            [...pile.querySelectorAll<HTMLElement>('button, a, [tabindex]')].filter(
              (el) => el.tabIndex >= 0,
            ).length,
        );
      expect(stops).toBe(3);
      // Y el nombre sigue abriendo su caja con el ratón.
      await labels.first().click();
      await expect(window.getByRole('dialog')).toContainText('On the pile');
      await window.keyboard.press('Escape');
    });
  });

  // HOM-H13: un título de una palabra no se parte por la mitad.
  test('the front title wraps at words, never inside one', async () => {
    const tidewatch: SeedGame = {
      title: 'Tidewatch',
      hltb: { main: 9 },
      playthroughs: [
        {
          events: [{ type: 'started', at: daysAgo(3), precision: 'datetime' }],
          sessions: [{ at: daysAgo(0, Math.max(0, now.getHours() - 1)), hours: 0.5 }],
        },
      ],
    };
    await withApp(
      async (launched) => {
        const { window } = launched;
        const lines = (): Promise<number> =>
          hero(window)
            .getByRole('heading', { name: 'Tidewatch' })
            .evaluate((heading) => {
              const range = document.createRange();
              range.selectNodeContents(heading);
              return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
            });
        for (const [width, height] of [
          [1647, 1000],
          [1280, 800],
          [1000, 700],
        ] as const) {
          await setSize(launched, width, height);
          await window.waitForTimeout(300);
          expect(await lines(), `${width} × ${height}`).toBe(1);
        }
      },
      [tidewatch],
    );
  });

  // HOM-H7: mientras llegan los datos, ningún sitio dice que está vacío.
  test('while the data loads, no place says it is empty', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await window.addInitScript(() => {
        const w = globalThis as unknown as { __emptySeen: string[] };
        w.__emptySeen = [];
        const phrases = [
          'The pile is empty.',
          'nothing on the go',
          'Nothing finished yet',
          'nothing pinned yet',
        ];
        const look = (): void => {
          const shelf = document.querySelector('[data-shelf]');
          if (shelf) {
            for (const el of shelf.querySelectorAll<HTMLElement>('p, span, small')) {
              if (el.children.length > 0) continue;
              const text = el.textContent ?? '';
              const phrase = phrases.find((item) => text.startsWith(item));
              if (phrase && el.checkVisibility({ visibilityProperty: true })) {
                if (!w.__emptySeen.includes(phrase)) w.__emptySeen.push(phrase);
              }
            }
          }
          requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      });
      await window.reload();
      await window.getByRole('region', { name: 'The shelf' }).waitFor();
      await expect.poll(() => pileTitles(window)).toHaveLength(3);
      await window.waitForTimeout(500);
      expect(
        await window.evaluate(
          () => (globalThis as unknown as { __emptySeen: string[] }).__emptySeen,
        ),
      ).toEqual([]);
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
          const scroller = document.querySelector('[data-home-scroller]');
          const root = document.scrollingElement;
          return {
            home: scroller ? scroller.scrollWidth - scroller.clientWidth : -1,
            page: root ? root.scrollWidth - root.clientWidth : 0,
          };
        });
        expect(overflow, `${width} × ${height}`).toEqual({ home: 0, page: 0 });
      }

      // La parada de las baldas del mando de «Step back» cambia la escena por el
      // mueble (cargado aparte); Escape vuelve, con el foco en «Tonight».
      await window.locator('[data-step-back]').click();
      await expect(window.getByRole('heading', { name: 'The bookcase' })).toBeVisible();
      await expect(window.locator('[data-step-back]')).toHaveAttribute('aria-pressed', 'true');
      await window.keyboard.press('Escape');
      await expect(window.getByRole('region', { name: 'The shelf' })).toBeVisible();
      await expect(window.locator('[data-step-dial] [data-stop="tonight"]')).toBeFocused();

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

// ── El camino a casa (la balda de abajo) ────────────────────────────────────
//
// Ocho paquetes llegados (uno hoy, uno sin duración, uno de título muy largo)
// y cuatro encargos, tres con fechas juntas: las etiquetas de papel llevan su
// día y lo que falta, en una fila repartida y en el orden de la calle; cada
// paquete dice cuánto lleva fuera y tus horas, y su «To the pile» lo sube a la
// pila (con Undo), con ratón y con teclado; nada se pisa ni se corta a
// 1600 × 1000, 1220 × 700, 1000 × 700 ni con la balda a 640 px.

const dayAhead = (days: number): Date =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12, 0, 0);
const shortDayOf = (at: Date): string =>
  at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).replace('Sept', 'Sep');

/** Los llegados (además de «Doorstep One», a 10 días): título, días fuera, HowLongToBeat. */
const ROAD_ARRIVED: [string, number, number | null][] = [
  ['Fresh Off The Press', 0, 12],
  ['Lamplight Courier', 2, 30],
  ['Untimed Parcel', 5, null],
  ['The Extraordinarily Long Voyage of the Paper Lantern Society', 18, 45],
  ['Kiln', 25, 3],
  ['Saltmarsh Radio', 33, 9],
  ['Hollow Signal', 47, 16],
];
/** Los encargos, del más cercano al más lejano: tres en días seguidos. */
const ROAD_ORDERED: [string, number][] = [
  ['Rails to Nowhere', 20],
  ['Witchwood Fair Deluxe Edition', 21],
  ['Salt Meridian', 22],
  ['Paper Comet', 88],
];

const withRoad = async (run: (launched: LaunchedApp) => Promise<void>): Promise<void> => {
  const planned = (title: string, hltb: number | null): SeedGame => ({
    title,
    planned: true,
    hltb: { main: hltb },
    playthroughs: [{ events: [{ type: 'plan_to_play', at: daysAgo(90), precision: 'datetime' }] }],
  });
  const launched = await launchAfterplay({
    games: [
      ...shelfLibrary(),
      ...ROAD_ARRIVED.map(([title, , hltb]) => planned(title, hltb)),
      ...ROAD_ORDERED.map(([title]) => planned(title, 10)),
    ],
    afterSeed: (ctx, ids) => {
      const release = (title: string, at: Date): void => {
        ctx.store.patch('game_metadata', ids.get(title) as string, {
          releaseDate: at,
          releaseDatePrecision: 'day',
          releaseYear: at.getFullYear(),
        });
      };
      release('Doorstep One', daysAgo(10, 12));
      for (const [title, days] of ROAD_ARRIVED) release(title, daysAgo(days, 12));
      for (const [title, days] of ROAD_ORDERED) release(title, dayAhead(days));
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

const doorParcel = (window: Page, title: string): Locator =>
  window.locator(`[data-place="door"][aria-label^="${title},"]`);
const toThePile = (window: Page, title: string): Locator =>
  window
    .locator('[data-parcel]')
    .filter({ has: doorParcel(window, title) })
    .getByRole('button', { name: 'To the pile' });

type RoadLayout = {
  width: number;
  side: boolean;
  overlaps: string[];
  clipped: string[];
  cut: string[];
  covered: string[];
};

/** Lo que se pisa, se sale o se corta en la balda de abajo. */
const roadLayout = (window: Page): Promise<RoadLayout> =>
  window.evaluate(() => {
    const bay = document.querySelector<HTMLElement>('[data-zone="door"]');
    const road = document.querySelector<HTMLElement>('[data-road]');
    const scene = document.querySelector<HTMLElement>('[data-shelf]');
    if (!bay || !road || !scene) throw new Error('no bay');
    const rect = (el: Element): DOMRect => el.getBoundingClientRect();
    const name = (el: Element): string =>
      el.getAttribute('aria-label')?.split(',')[0] ?? el.textContent?.trim().slice(0, 40) ?? '?';
    const hit = (a: DOMRect, b: DOMRect): boolean =>
      a.left < b.right - 0.5 &&
      b.left < a.right - 0.5 &&
      a.top < b.bottom - 0.5 &&
      b.top < a.bottom - 0.5;
    const pairs = (els: Element[], label: string): string[] => {
      const out: string[] = [];
      els.forEach((a, i) =>
        els.slice(i + 1).forEach((b) => {
          if (hit(rect(a), rect(b))) out.push(`${label}: ${name(a)} × ${name(b)}`);
        }),
      );
      return out;
    };
    const tags = [...bay.querySelectorAll('[data-order-tag]')];
    const parcels = [...bay.querySelectorAll('[data-parcel]')];
    const roadParcels = [...bay.querySelectorAll('[data-road-parcel]')];
    const labels = [...bay.querySelectorAll(':scope > div:last-child > span')];
    const lamps = [...bay.querySelectorAll('[data-lamp]')];
    const overlaps = [
      ...pairs(lamps, 'lamps'),
      ...pairs(tags, 'tags'),
      ...pairs(parcels, 'parcels'),
      ...pairs(labels, 'place names'),
      ...tags.flatMap((tag) =>
        roadParcels
          .filter((parcel) => hit(rect(tag), rect(parcel)))
          .map(() => `tag over a parcel on the road: ${name(tag)}`),
      ),
    ];
    // Dentro de su sitio: las etiquetas en la calle (que recorta), los
    // paquetes y los nombres dentro de la escena.
    const inside = (a: DOMRect, b: DOMRect): boolean =>
      a.left >= b.left - 0.5 &&
      a.right <= b.right + 0.5 &&
      a.top >= b.top - 0.5 &&
      a.bottom <= b.bottom + 0.5;
    const clipped = [
      ...tags.filter((tag) => !inside(rect(tag), rect(road))).map(name),
      ...[...parcels, ...labels].filter((el) => !inside(rect(el), rect(scene))).map(name),
    ];
    // Ningún texto cortado: lo que hay dentro de cada botón cabe en él.
    const cut = [...bay.querySelectorAll<HTMLElement>('button, button *, [data-place] *')]
      .filter(
        (el) =>
          el.clientWidth > 0 &&
          (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1),
      )
      .map(name);
    // Cada «To the pile» y cada etiqueta se pueden pulsar: lo de encima es él.
    const covered = [...bay.querySelectorAll<HTMLElement>('[data-parcel] button, [data-order-tag]')]
      .filter((button) => {
        const box = rect(button);
        const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return top !== button && !button.contains(top);
      })
      .map(name);
    const mat = document.querySelector('[data-mat]');
    return {
      width: Math.round(rect(bay).width),
      // De lado: la calle y el felpudo acaban a la vez, en el canto.
      side: mat ? Math.abs(rect(mat).bottom - rect(road).bottom) < 2 : false,
      overlaps,
      clipped,
      cut,
      covered,
    };
  });

/** El Undo del aviso más nuevo (el anterior puede seguir saliendo un momento). */
const undoLatest = (window: Page): Promise<void> =>
  window.getByRole('button', { name: 'Undo' }).last().click();

test.describe('Home › the road home', () => {
  test('tags with date and days, parcels with days out and hours, To the pile with Undo', async () => {
    await withRoad(async (launched) => {
      const { window } = launched;
      await setSize(launched, 1600, 1000);
      const bay = window.locator('[data-zone="door"]');

      // Los nombres de los dos sitios, con su recuento.
      await expect(bay).toContainText('On order4 on their way, the next in 20 days');
      await expect(bay).toContainText('At the door8 out, not on the pile yet');

      // Las etiquetas: el más cercano primero (al tabular) y a la derecha (en la calle).
      const tags = window.locator('[data-order-tag]');
      await expect(tags).toHaveCount(4);
      for (const [index, [title, days]] of ROAD_ORDERED.entries()) {
        const tag = tags.nth(index);
        await expect(tag).toHaveAttribute('aria-label', new RegExp(`^${title}, on order`));
        await expect(tag).toContainText(shortDayOf(dayAhead(days)));
        await expect(tag).toContainText(title);
        await expect(tag).toContainText(`in ${days} days`);
      }
      const xs = await tags.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().x));
      expect([...xs].sort((a, b) => b - a)).toEqual(xs);
      await expect(window.locator('[data-road] line')).toHaveCount(4);
      await expect(window.locator('[data-road-parcel]')).toHaveCount(4);

      // Los paquetes: cuánto llevan fuera y tus horas (a la escala sin ritmo, la habitual).
      await expect(window.locator('[data-place="door"]')).toHaveCount(8);
      await expect(doorParcel(window, 'Fresh Off The Press')).toContainText('out today');
      await expect(doorParcel(window, 'Fresh Off The Press')).toContainText('about 12h');
      await expect(doorParcel(window, 'Doorstep One')).toContainText('out 10 days');
      await expect(doorParcel(window, 'Doorstep One')).toContainText('about 7h');
      await expect(doorParcel(window, 'Untimed Parcel')).toContainText('not timed yet');
      await expect(
        window.locator('[data-parcel]').getByRole('button', { name: 'To the pile' }),
      ).toHaveCount(8);

      // «To the pile» con el ratón: sube al final de la pila, lo dice, y Undo lo devuelve.
      const before = ['Alpha Pinned', 'Beta Pinned', 'Gamma Pinned'];
      await expect.poll(() => pileTitles(window)).toEqual(before);
      await toThePile(window, 'Kiln').click();
      await expect.poll(() => pileTitles(window)).toEqual([...before, 'Kiln']);
      await expect(statusLine(window)).toContainText('Kiln is on the pile, fourth from the top.');
      await expect(doorParcel(window, 'Kiln')).toHaveCount(0);
      await expect(bay).toContainText('7 out, not on the pile yet');
      expect(await plannedTitles(window)).toContain('Kiln');
      await undoLatest(window);
      await expect.poll(() => pileTitles(window)).toEqual(before);
      await expect(doorParcel(window, 'Kiln')).toHaveCount(1);

      // Con el teclado: de la caja a su botón, Enter, y el foco pasa al paquete
      // que ocupa su sitio.
      await doorParcel(window, 'Doorstep One').focus();
      await window.keyboard.press('Tab');
      await expect(toThePile(window, 'Doorstep One')).toBeFocused();
      await window.keyboard.press('Enter');
      await expect.poll(() => pileTitles(window)).toEqual([...before, 'Doorstep One']);
      await expect(doorParcel(window, 'Doorstep One')).toHaveCount(0);
      await expect(window.locator('[data-place="door"]:focus')).toHaveCount(1);
      await undoLatest(window);
      await expect.poll(() => pileTitles(window)).toEqual(before);

      // La caja sigue abriendo con Enter, y la etiqueta de un encargo también.
      await doorParcel(window, 'Doorstep One').focus();
      await window.keyboard.press('Enter');
      const box = window.getByRole('dialog');
      await expect(box.getByRole('heading', { name: 'Doorstep One' })).toBeVisible();
      await expect(box).toContainText('At the door');
      await window.keyboard.press('Escape');
      await expect(box).toHaveCount(0);

      // Las etiquetas se tabulan de la más cercana a la más lejana.
      await tags.first().focus();
      for (const [index] of ROAD_ORDERED.entries()) {
        await expect(tags.nth(index)).toBeFocused();
        if (index < ROAD_ORDERED.length - 1) await window.keyboard.press('Tab');
      }
      await window.keyboard.press('Enter');
      await expect(box.getByRole('heading', { name: 'Paper Comet' })).toBeVisible();
      await expect(box).toContainText('On order');
      await window.keyboard.press('Escape');
      await expect(box).toHaveCount(0);

      // El paquete se sigue arrastrando a la pila; y la etiqueta también.
      // (En medio de la vista: abajo, la línea de estado tapa lo que queda debajo.)
      await bay.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await dragTo(
        window,
        doorParcel(window, 'Saltmarsh Radio'),
        window.locator('[data-pile] [data-slab]').last(),
      );
      await expect.poll(() => pileTitles(window)).toContain('Saltmarsh Radio');
      await undoLatest(window);
      await expect.poll(() => pileTitles(window)).toEqual(before);
      await dragTo(window, tags.first(), window.locator('[data-pile] [data-slab]').last());
      await expect.poll(() => pileTitles(window)).toContain('Rails to Nowhere');
      await undoLatest(window);
      await expect.poll(() => pileTitles(window)).toEqual(before);
    });
  });

  test('nothing overlaps or is cut at three sizes and at 640 px, focus shows, stillness', async () => {
    const testInfo = test.info();
    await withRoad(async (launched) => {
      const { window } = launched;
      const bayFrame = window.locator('[data-zone="door"]').locator('xpath=..');
      const centre = (): Promise<void> =>
        bayFrame.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      for (const [width, height] of [
        [1600, 1000],
        [1220, 700],
        [1000, 700],
      ] as const) {
        await setSize(launched, width, height);
        await window.waitForTimeout(300);
        await centre();
        const layout = await roadLayout(window);
        console.log(`road ${width}×${height}: bay ${layout.width}px, side by side: ${layout.side}`);
        expect({ ...layout, width: 0, side: false }, `${width} × ${height}`).toEqual({
          width: 0,
          side: false,
          overlaps: [],
          clipped: [],
          cut: [],
          covered: [],
        });
        await window.screenshot({
          path: testInfo.outputPath(`road-${width}x${height}-window.png`),
        });
        await bayFrame.screenshot({ path: testInfo.outputPath(`road-${width}x${height}-bay.png`) });
      }

      // La balda tan estrecha como puede quedar junto a una pila ancha.
      await setSize(launched, 1600, 1000);
      await bayFrame.evaluate((el) => {
        el.style.width = '640px';
      });
      await window.waitForTimeout(200);
      await centre();
      const narrow = await roadLayout(window);
      expect({ ...narrow, width: 0, side: false }, '640 px').toEqual({
        width: 0,
        side: false,
        overlaps: [],
        clipped: [],
        cut: [],
        covered: [],
      });
      await bayFrame.screenshot({ path: testInfo.outputPath('road-640-bay.png') });
      await bayFrame.evaluate((el) => {
        el.style.width = '';
      });

      // El foco de teclado se ve: en el botón y en la caja.
      const outline = (locator: Locator): Promise<string> =>
        locator.evaluate((el) => {
          const style = getComputedStyle(el);
          return `${style.outlineStyle} ${style.outlineColor}`;
        });
      await doorParcel(window, 'Kiln').focus();
      await window.keyboard.press('Tab');
      await expect(toThePile(window, 'Kiln')).toBeFocused();
      expect(await outline(toThePile(window, 'Kiln'))).toBe('solid rgb(255, 179, 71)');
      await window.keyboard.press('Shift+Tab');
      await expect(doorParcel(window, 'Kiln')).toBeFocused();
      expect(await outline(doorParcel(window, 'Kiln'))).toBe('solid rgb(255, 179, 71)');
      await window.keyboard.press('Shift+Tab');
      await bayFrame.screenshot({ path: testInfo.outputPath('road-focus.png') });

      // Con movimiento reducido, los paquetes no se mueven.
      await window.emulateMedia({ reducedMotion: 'reduce' });
      expect(
        await window
          .locator('[data-parcel]')
          .first()
          .evaluate((el) => getComputedStyle(el).transitionProperty),
      ).toBe('none');
    });
  });
});

test.describe('Home › the pile ruler', () => {
  // V16-3: with four games pinned the lowest week of the ruler («4 wk») sat
  // half under the floor. Every label of the ruler is whole above the floor.
  test('no ruler label sinks under the floor, at the normal size and at 1000×700', async () => {
    await withApp(
      async (launched) => {
        const { window } = launched;
        for (const [width, height] of [
          [1600, 1000],
          [1000, 700],
        ] as const) {
          await setSize(launched, width, height);
          await expect(window.locator('[data-pile] [data-slab]')).toHaveCount(4);
          await expect(window.locator('[data-ruler-tick]').first()).toBeVisible();
          const floorTop = await window
            .locator('[data-pile-foot]')
            .evaluate((el) => el.getBoundingClientRect().top);
          const sunk = await window
            .locator('[data-ruler-tick]')
            .evaluateAll(
              (ticks, floor) =>
                ticks
                  .filter((tick) => tick.getBoundingClientRect().bottom > floor + 0.5)
                  .map((tick) => tick.textContent),
              floorTop,
            );
          expect(sunk, `${width}×${height}`).toEqual([]);
        }
      },
      [
        {
          title: 'Delta Pinned',
          planned: true,
          pinnedAt: daysAgo(5),
          hltb: { main: 9 },
          playthroughs: [
            { events: [{ type: 'plan_to_play', at: daysAgo(90), precision: 'datetime' }] },
          ],
        },
      ],
    );
  });
});

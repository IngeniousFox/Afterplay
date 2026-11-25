import type { Locator, Page } from '@playwright/test';
import type { SeedGame } from './sandbox';
import { expect, gameIdOf, launchAfterplay, test, type LaunchedApp } from './fixtures';

// HOME, LA ESTANTERÍA: la caja de delante es el Playing jugado más
// recientemente; la pila sale en el orden de Up next; arrastrar de la pila a
// las manos lo empieza de verdad y «Undo» lo devuelve al Plan; «Finished it»
// desde la caja lo sube a la balda del año; una nota escrita en la página del
// manual sigue ahí al recargar; sin scroll horizontal a 1600 × 1000 ni a
// 1000 × 700; con movimiento reducido la lámpara no respira.
//
// Biblioteca sintética: tres juegos en Playing (uno sin tocar hace meses), un
// infinito enchufado, uno terminado este año, uno dejado cerca del final y
// tres fijados en Up next.

const now = new Date();
const daysAgo = (days: number, hour = 20): Date =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, hour, 0, 0);
// Algo terminado ESTE año: el 1 de enero a mediodía, o hace una hora si hoy es 1 de enero.
const earlierThisYear = (): Date => {
  const start = new Date(now.getFullYear(), 0, 1, 12);
  return start.getTime() < now.getTime() ? start : new Date(now.getTime() - 3_600_000);
};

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

const notes = (window: Page): Locator => window.locator('[data-notes]');
const statusLine = (window: Page): Locator => window.locator('[data-status-line]');
const dust = (window: Page, title: string): Locator =>
  window.locator(`[data-place="dust"][aria-label^="${title},"]`);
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

const dragTo = async (window: Page, from: Locator, to: Locator): Promise<void> => {
  const a = await from.boundingBox();
  const b = await to.boundingBox();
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

test.describe('Home › the shelf', () => {
  test('front box, pile order, drag to start with Undo, and Finished it', async () => {
    await withApp(async (launched) => {
      const { window, sandbox } = launched;
      await setSize(launched, 1600, 1000);

      // La caja de delante: el Playing jugado más recientemente, con su página de notas.
      await expect(notes(window)).toContainText('Lantern Bay');
      await expect(window.locator('[data-place="hands"][data-cold]')).toHaveAttribute(
        'aria-label',
        /Cold Harbor/,
      );

      // La pila, en el orden de Up next (el fijado antes, arriba).
      await expect
        .poll(() => pileTitles(window))
        .toEqual(['Alpha Pinned', 'Beta Pinned', 'Gamma Pinned']);

      // Arrastrar de la pila a las manos pregunta antes; «Not now» no escribe nada.
      const alphaId = gameIdOf(sandbox, 'Alpha Pinned');
      const alpha = window.locator(`[data-piece="pile:${alphaId}"]`);
      const hands = window.locator('[data-zone="hands"]');
      const confirm = window.getByRole('alertdialog');
      await dragTo(window, alpha, hands);
      await expect(confirm.getByRole('heading', { name: 'Start Alpha Pinned?' })).toBeVisible();
      await confirm.getByRole('button', { name: 'Not now' }).click();
      await expect(confirm).toHaveCount(0);
      await expect(statusLine(window)).toContainText('Alpha Pinned stays where it was.');
      expect(await plannedTitles(window)).toContain('Alpha Pinned');
      await expect
        .poll(() => pileTitles(window))
        .toEqual(['Alpha Pinned', 'Beta Pinned', 'Gamma Pinned']);
      await expect(notes(window)).toContainText('Lantern Bay');

      // Con «Start it», empieza el juego de verdad.
      await dragTo(window, alpha, hands);
      await confirm.getByRole('button', { name: 'Start it' }).click();
      await expect(notes(window)).toContainText('Alpha Pinned');
      await expect.poll(() => pileTitles(window)).toEqual(['Beta Pinned', 'Gamma Pinned']);
      expect(await plannedTitles(window)).not.toContain('Alpha Pinned');
      expect(await stateOf(window, 'Alpha Pinned')).toBe('started');

      // «Undo» lo devuelve al Plan, fijado y en su sitio, y dice que sus días en
      // el Plan vuelven a contar desde hoy.
      await undo(window);
      await expect
        .poll(() => pileTitles(window))
        .toEqual(['Alpha Pinned', 'Beta Pinned', 'Gamma Pinned']);
      await expect(notes(window)).toContainText('Lantern Bay');
      await expect(statusLine(window)).toContainText(
        'Its days in your Plan start counting again today.',
      );

      // «Finished it» desde la caja: sube a la balda del año.
      await expect(window.locator('[data-place="shelf"]')).toHaveCount(1);
      await notes(window).getByRole('button', { name: 'Turn the box over' }).click();
      const box = window.getByRole('dialog');
      await expect(box.getByRole('heading', { name: 'Lantern Bay' })).toBeVisible();
      await expect(box).toContainText('In your hands');
      await box.getByRole('button', { name: 'Finished it' }).click();
      await expect(
        window.locator('[data-place="shelf"][aria-label^="Lantern Bay, finished"]'),
      ).toHaveCount(1);
      await expect(window.locator('[data-place="shelf"]')).toHaveCount(2);
      await expect(notes(window)).toContainText('Copper Canyon');
      expect(await stateOf(window, 'Lantern Bay')).toBe('completed');

      // Y «Undo» lo baja de la balda y lo devuelve a tus manos, en Playing.
      await undo(window);
      await expect(window.locator('[data-place="shelf"]')).toHaveCount(1);
      await expect(notes(window)).toContainText('Lantern Bay');
      expect(await stateOf(window, 'Lantern Bay')).toBe('started');
    });
  });

  test('every other move is undone for real', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await setSize(launched, 1600, 1000);

      // Retomar desde el polvo, y deshacerlo.
      await expect(dust(window, 'Sea Drift')).toHaveCount(1);
      await act(window, dust(window, 'Sea Drift'), 'Pick it back up');
      await expect(notes(window)).toContainText('Sea Drift');
      await expect(dust(window, 'Sea Drift')).toHaveCount(0);
      expect(await stateOf(window, 'Sea Drift')).toBe('started');
      await undo(window);
      await expect(dust(window, 'Sea Drift')).toHaveCount(1);
      await expect(notes(window)).toContainText('Lantern Bay');
      expect(await stateOf(window, 'Sea Drift')).toBe('dropped');

      // «Leave it for good» sobre uno que descansa: pasa a abandonado; Undo lo devuelve.
      await act(window, dust(window, 'Tide Rest'), 'Leave it for good');
      await expect.poll(() => stateOf(window, 'Tide Rest')).toBe('dropped');
      await expect(dust(window, 'Tide Rest')).toHaveCount(1);
      await undo(window);
      await expect.poll(() => stateOf(window, 'Tide Rest')).toBe('resting');

      // Sobre uno ya abandonado: sale del rincón (sin tocar su estado); Undo lo
      // vuelve a poner, y si se deja, sigue fuera al recargar.
      await act(window, dust(window, 'Sea Drift'), 'Leave it for good');
      await expect(dust(window, 'Sea Drift')).toHaveCount(0);
      expect(await stateOf(window, 'Sea Drift')).toBe('dropped');
      await undo(window);
      await expect(dust(window, 'Sea Drift')).toHaveCount(1);
      await act(window, dust(window, 'Sea Drift'), 'Leave it for good');
      await expect(dust(window, 'Sea Drift')).toHaveCount(0);
      await window.reload();
      await window.waitForLoadState('domcontentloaded');
      await window.getByRole('region', { name: 'The shelf' }).waitFor();
      await expect(dust(window, 'Tide Rest')).toHaveCount(1);
      await expect(dust(window, 'Sea Drift')).toHaveCount(0);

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

  test('a note persists, no horizontal scroll, and no lamp under reduced motion', async () => {
    await withApp(async (launched) => {
      const { window } = launched;

      // La nota va en la última sesión del juego de delante.
      const field = notes(window).getByRole('textbox', {
        name: 'Where did you leave Lantern Bay?',
      });
      await field.fill('Left it at the second lighthouse.');
      await notes(window).getByRole('button', { name: 'Save' }).click();
      await expect(notes(window)).toContainText('Left it at the second lighthouse.');
      await window.reload();
      await window.waitForLoadState('domcontentloaded');
      await expect(notes(window)).toContainText('Left it at the second lighthouse.');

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

      // La lámpara respira; con movimiento reducido, no.
      const lamp = window.locator('[data-lamp]');
      expect(await lamp.evaluate((el) => getComputedStyle(el).animationName)).toBe(
        'afterplay-shelf-lamp',
      );
      await window.emulateMedia({ reducedMotion: 'reduce' });
      await expect
        .poll(() => lamp.evaluate((el) => getComputedStyle(el).animationName))
        .toBe('none');

      // Con una sesión en vivo, la caja de delante es la de ese juego y lo dice.
      await setSize(launched, 1600, 1000);
      const session = await window.evaluate(
        (id) => globalThis.api.sessions.startForGame(id as never),
        gameIdOf(launched.sandbox, 'Copper Canyon'),
      );
      try {
        await expect(notes(window)).toContainText('Copper Canyon');
        await expect(notes(window)).toContainText('Playing now');
        await expect(notes(window)).toContainText('this session');
        await expect(notes(window).getByRole('button', { name: 'Continue' })).toHaveCount(0);
      } finally {
        if (session) {
          await window.evaluate((id) => globalThis.api.sessions.close(id, new Date()), session.id);
        }
      }
    });
  });
});

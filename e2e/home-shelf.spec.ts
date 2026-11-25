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
  ...['Alpha Pinned', 'Beta Pinned', 'Gamma Pinned'].map((title, index): SeedGame => ({
    title,
    planned: true,
    pinnedAt: daysAgo(50 - index * 10),
    hltb: { main: 5 + index * 10 },
    playthroughs: [{ events: [{ type: 'plan_to_play', at: daysAgo(90), precision: 'datetime' }] }],
  })),
];

const withApp = async (run: (launched: LaunchedApp) => Promise<void>): Promise<void> => {
  const launched = await launchAfterplay({ games: shelfLibrary() });
  try {
    await launched.window.getByRole('region', { name: 'The shelf' }).waitFor();
    await run(launched);
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
};

const notes = (window: Page): Locator => window.locator('[data-notes]');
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

      // Arrastrar de la pila a las manos: empieza el juego de verdad.
      const alphaId = gameIdOf(sandbox, 'Alpha Pinned');
      await dragTo(
        window,
        window.locator(`[data-piece="pile:${alphaId}"]`),
        window.locator('[data-zone="hands"]'),
      );
      await expect(notes(window)).toContainText('Alpha Pinned');
      await expect.poll(() => pileTitles(window)).toEqual(['Beta Pinned', 'Gamma Pinned']);
      const planned = await window.evaluate(() =>
        globalThis.api.games.getPlanned().then((games) => games.map((game) => game.title)),
      );
      expect(planned).not.toContain('Alpha Pinned');

      // «Undo» lo devuelve al Plan, fijado y en su sitio.
      await window.getByRole('button', { name: 'Undo' }).click();
      await expect
        .poll(() => pileTitles(window))
        .toEqual(['Alpha Pinned', 'Beta Pinned', 'Gamma Pinned']);
      await expect(notes(window)).toContainText('Lantern Bay');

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
    });
  });
});

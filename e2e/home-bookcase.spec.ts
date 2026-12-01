import type { Page } from '@playwright/test';
import type { SeedGame, SeedPlaythrough } from './sandbox';
import { expect, launchAfterplay, test, type LaunchedApp } from './fixtures';

// HOME, EL MUEBLE ENTERO («Step back»): un lomo por partida terminada (un
// juego terminado dos veces sale dos veces), una pestaña por año con los
// vacíos; en torres, un solar por año; clic en un año de las torres vuelve a
// las baldas y lo enseña; un lomo abre su caja con el día y las horas; las
// cajas son un solo punto de tabulación con flechas; Escape vuelve a Home; y
// sin scroll horizontal a 1600 × 1000 ni a 1000 × 700.
//
// Biblioteca sintética: terminados en cuatro de los últimos cinco años (el
// segundo, vacío), uno emulado, uno terminado dos veces y un juego en las manos.

const Y = new Date().getFullYear();
const on = (year: number, month: number, day: number): Date => new Date(year, month, day, 20);
// Algo terminado ESTE año y ya pasado: el 1 de enero a las 00:30, o hace un minuto.
const thisYear = (): Date => {
  const start = new Date(Y, 0, 1, 0, 30);
  return start.getTime() < Date.now() ? start : new Date(Date.now() - 60_000);
};

const finished = (at: Date, hours: number, platform?: string): SeedPlaythrough => ({
  platform,
  manualHours: hours,
  events: [
    {
      type: 'started',
      at: new Date(at.getTime() - 5 * 86_400_000),
      precision: 'day',
    },
    { type: 'completed', at, precision: 'datetime' },
  ],
});

const bookcaseLibrary = (): SeedGame[] => [
  {
    title: 'Lantern Bay',
    hltb: { main: 6 },
    playthroughs: [
      {
        events: [{ type: 'started', at: on(Y, 0, 1), precision: 'day' }],
        sessions: [{ at: new Date(Date.now() - 2 * 86_400_000), hours: 1.2 }],
      },
    ],
  },
  { title: 'Paper Lighthouse', hltb: { main: 20 }, playthroughs: [finished(on(Y - 4, 2, 10), 22)] },
  { title: 'Moth Choir', hltb: { main: 5 }, playthroughs: [finished(on(Y - 4, 9, 2), 4.5)] },
  {
    title: 'Retro Cartridge',
    hltb: { main: 9 },
    playthroughs: [finished(on(Y - 2, 1, 9), 8, 'Emulated')],
  },
  {
    title: 'Twice Told',
    hltb: { main: 10 },
    achievements: { total: 12, unlocked: 12 },
    playthroughs: [finished(on(Y - 2, 5, 14), 11), finished(on(Y - 1, 8, 4), 12)],
  },
  { title: 'Late Arrival', hltb: { main: 3 }, playthroughs: [finished(thisYear(), 3)] },
];

const BOOKS = 6;
const YEARS = [Y - 4, Y - 3, Y - 2, Y - 1, Y];

const withApp = async (run: (launched: LaunchedApp) => Promise<void>): Promise<void> => {
  const launched = await launchAfterplay({ games: bookcaseLibrary() });
  try {
    await launched.window.getByRole('region', { name: 'The shelf' }).waitFor();
    await run(launched);
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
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

const overflow = (window: Page): Promise<{ home: number; page: number }> =>
  window.evaluate(() => {
    const scroller = document.querySelector('[data-bookcase]')?.parentElement;
    const root = document.scrollingElement;
    return {
      home: scroller ? scroller.scrollWidth - scroller.clientWidth : -1,
      page: root ? root.scrollWidth - root.clientWidth : 0,
    };
  });

test.describe('Home › the bookcase', () => {
  test('shelves, towers, a year back on the shelves, a box and Escape', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await setSize(launched, 1600, 1000);

      await window.locator('[data-step-back]').click();
      const bookcase = window.getByRole('region', { name: 'The bookcase' });
      await expect(bookcase.getByRole('heading', { name: 'The bookcase' })).toBeVisible();
      await expect(window.getByRole('button', { name: 'Back to tonight' })).toBeFocused();

      // Un lomo por partida terminada: «Twice Told» dos veces.
      const spines = bookcase.locator('[data-cases] [data-book]');
      await expect(spines).toHaveCount(BOOKS);
      await expect(
        bookcase.locator('[data-cases] [aria-label^="Twice Told, finished"]'),
      ).toHaveCount(2);
      // Una pestaña por año, también el vacío.
      await expect(bookcase.locator('[data-year-tab]')).toHaveCount(YEARS.length);
      await expect(
        bookcase.getByRole('button', { name: `${Y - 3}: nothing finished` }),
      ).toBeVisible();
      await expect(bookcase).toContainText(`${BOOKS} boxes since March ${Y - 4}.`);
      await expect(bookcase).toContainText('The short grey case is the one you emulated');

      // Un solo punto de tabulación para todas las cajas, y flechas para moverse.
      const cases = bookcase.locator('[data-cases]');
      await expect(cases.locator('[tabindex="0"]')).toHaveCount(1);
      await cases.locator('[tabindex="0"]').focus();
      await expect(cases.locator('[aria-label^="Paper Lighthouse, finished"]')).toBeFocused();
      await window.keyboard.press('ArrowRight');
      await expect(cases.locator('[aria-label^="Moth Choir, finished"]')).toBeFocused();
      await window.keyboard.press('ArrowLeft');
      await window.keyboard.press('ArrowLeft');
      await expect(cases.locator(`[data-year-tab="${Y - 4}"]`)).toBeFocused();
      await window.keyboard.press('End');
      await expect(cases.locator('[aria-label^="Late Arrival, finished"]')).toBeFocused();
      await expect(cases.locator('[tabindex="0"]')).toHaveCount(1);

      // Un lomo abre su caja con el día y las horas.
      await bookcase.locator('[data-cases] [aria-label^="Twice Told, finished"]').nth(1).click();
      const box = window.getByRole('dialog');
      await expect(box).toContainText(`On the bookcase, ${Y - 1}`);
      await expect(box.getByRole('heading', { name: 'Twice Told' })).toBeVisible();
      await expect(box).toContainText(`Finished on 4 Sep ${Y - 1}`);
      await expect(box).toContainText('It took you 12h');
      await expect(box).toContainText('This is the second time you finished it.');
      await expect(box).toContainText('12 of 12');
      await expect(box.getByRole('link', { name: 'Open game' })).toBeVisible();
      await window.keyboard.press('Escape');
      await expect(box).toHaveCount(0);
      // Escape cerró la caja, no el mueble.
      await expect(bookcase).toBeVisible();

      // En torres: un solar por año; el vacío, con su contorno.
      await bookcase.getByRole('radio', { name: 'In towers' }).click();
      await expect(bookcase.locator('[data-lot]')).toHaveCount(YEARS.length);
      await expect(bookcase.locator('[data-empty-lot]')).toHaveCount(1);
      await expect(bookcase.locator('[data-lot] [data-floor]')).toHaveCount(BOOKS);
      await expect(bookcase.locator(`[data-lot="${Y - 4}"] [data-floor]`)).toHaveCount(2);
      await expect(bookcase.locator('[data-cases]')).toHaveCount(0);

      // Clic en un año: vuelve a las baldas y lo enseña.
      await bookcase.locator(`[data-lot-label="${Y - 2}"]`).click();
      await expect(bookcase.getByRole('radio', { name: 'On the shelves' })).toHaveAttribute(
        'aria-checked',
        'true',
      );
      await expect(bookcase.locator(`[data-year-tab="${Y - 2}"]`)).toBeFocused();
      await expect(window.locator('[data-bookcase-status]')).toContainText(`${Y - 2}: 2 finished`);

      // Escape vuelve a Home, con el foco en «Step back».
      await window.locator('[data-bookcase-status]').click();
      await window.keyboard.press('Escape');
      await expect(window.getByRole('region', { name: 'The shelf' })).toBeVisible();
      await expect(window.locator('[data-step-back]')).toBeFocused();
    });
  });

  // HOM-H14: tras cerrar una caja con Escape, el foco vuelve a su lomo (y su
  // tooltip se abre); el Escape siguiente vuelve a Home a la primera, no
  // cierra antes el tooltip. Lo mismo tras cerrar la paleta de Ctrl K.
  test('Escape after closing a box, or the palette, goes back to Home at once', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await setSize(launched, 1600, 1000);
      const bookcase = window.getByRole('region', { name: 'The bookcase' });
      const shelf = window.getByRole('region', { name: 'The shelf' });
      const box = window.getByRole('dialog');

      for (const wait of [900, 2500]) {
        await window.locator('[data-step-back]').click();
        await expect(bookcase).toBeVisible();
        await bookcase.locator('[data-cases] [aria-label^="Moth Choir, finished"]').click();
        await expect(box.getByRole('heading', { name: 'Moth Choir' })).toBeVisible();
        await window.keyboard.press('Escape');
        await expect(box).toHaveCount(0);
        await expect(bookcase).toBeVisible();
        await window.waitForTimeout(wait);
        await window.keyboard.press('Escape');
        await expect(shelf, `Escape ${wait} ms after closing the box`).toBeVisible();
        await expect(window.locator('[data-step-back]')).toBeFocused();
      }

      // Con la paleta: Escape la cierra, y el siguiente vuelve a Home.
      await window.locator('[data-step-back]').click();
      await expect(bookcase).toBeVisible();
      await bookcase.locator('[data-cases] [tabindex="0"]').focus();
      await window.keyboard.press('Control+k');
      const palette = window.getByRole('dialog', { name: 'Search games, screens and actions' });
      await expect(palette).toBeVisible();
      await window.keyboard.press('Escape');
      await expect(palette).toHaveCount(0);
      await expect(bookcase).toBeVisible();
      await window.waitForTimeout(900);
      await window.keyboard.press('Escape');
      await expect(shelf).toBeVisible();
    });
  });

  test('no horizontal scroll at 1600 × 1000 or 1000 × 700', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await window.locator('[data-step-back]').click();
      const bookcase = window.getByRole('region', { name: 'The bookcase' });
      await expect(bookcase.locator('[data-cases] [data-book]')).toHaveCount(BOOKS);
      for (const [width, height] of [
        [1600, 1000],
        [1000, 700],
      ] as const) {
        await setSize(launched, width, height);
        for (const arrangement of ['On the shelves', 'In towers']) {
          await bookcase.getByRole('radio', { name: arrangement }).click();
          await window.waitForTimeout(300);
          expect(await overflow(window), `${arrangement}, ${width} × ${height}`).toEqual({
            home: 0,
            page: 0,
          });
        }
      }
    });
  });
});

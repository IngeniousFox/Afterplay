import type { Locator, Page } from '@playwright/test';
import type { SeedGame, SeedPlaythrough } from './sandbox';
import { expect, goTo, launchAfterplay, offlineCatalog, test, type LaunchedApp } from './fixtures';

// HOME, EL MUEBLE ENTERO y las tres distancias del mando de «Step back»
// (Tonight, On the shelves · all N, In towers): un lomo por partida terminada
// (un juego terminado dos veces sale dos veces), una pestaña por año con los
// vacíos; en torres, un solar por año; clic en un año de las torres vuelve a
// las baldas, lo enseña y el mando cambia con él; un lomo abre su caja con el
// día y las horas; las cajas son un solo punto de tabulación con flechas. El
// mando con ratón y con teclado, el foco que se queda en él, Escape que vuelve
// una parada, Ctrl K desde Home y desde otra pantalla, el zoom de verdad y
// nada de él con movimiento reducido; el mando entero y sin tapar nada a
// 1000 × 700; y sin scroll horizontal a 1600 × 1000 ni a 1000 × 700.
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
    const scroller = document.querySelector('[data-home-scroller]');
    const root = document.scrollingElement;
    return {
      home: scroller ? scroller.scrollWidth - scroller.clientWidth : -1,
      page: root ? root.scrollWidth - root.clientWidth : 0,
    };
  });

type Stop = 'tonight' | 'shelves' | 'towers';
const STOPS: readonly Stop[] = ['tonight', 'shelves', 'towers'];

const dial = (window: Page): Locator => window.locator('[data-step-dial]');
const stop = (window: Page, to: Stop): Locator => dial(window).locator(`[data-stop="${to}"]`);

/** Solo la parada pedida está pulsada. */
const expectStop = async (window: Page, to: Stop): Promise<void> => {
  for (const one of STOPS) {
    await expect(stop(window, one), one).toHaveAttribute('aria-pressed', String(one === to));
  }
};

// Las animaciones del zoom que se van viendo (las de `afterplay-step-*`), apuntadas
// cada vez que cambia una clase en Home: duran 200-260 ms, demasiado poco para
// pillarlas con un sondeo.
const recordZoom = (window: Page): Promise<void> =>
  window.evaluate(() => {
    const seen: string[] = [];
    (globalThis as { __zoom?: string[] }).__zoom = seen;
    const look = (): void => {
      for (const animation of document.getAnimations()) {
        const name = 'animationName' in animation ? String(animation.animationName) : '';
        if (name.startsWith('afterplay-step-') && !seen.includes(name)) seen.push(name);
      }
    };
    new MutationObserver(look).observe(document.body, {
      attributes: true,
      attributeFilter: ['class'],
      subtree: true,
    });
  });
const zoomSeen = (window: Page): Promise<string[]> =>
  window.evaluate(() => [...((globalThis as { __zoom?: string[] }).__zoom ?? [])]);
const clearZoom = (window: Page): Promise<void> =>
  window.evaluate(() => {
    (globalThis as { __zoom?: string[] }).__zoom?.splice(0);
  });

// Lo que se puede usar y queda debajo del mando: nada.
const underDial = (window: Page): Promise<string[]> =>
  window.evaluate(() => {
    const control = document.querySelector('[data-step-dial]');
    if (!control) return ['(no dial)'];
    const box = control.getBoundingClientRect();
    const hits: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(
      'button, a[href], input, textarea, select, [tabindex], [data-piece]',
    )) {
      if (control.contains(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (getComputedStyle(el).visibility === 'hidden') continue;
      const overlaps =
        r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top;
      if (overlaps)
        hits.push(el.getAttribute('aria-label') ?? el.textContent?.trim() ?? el.tagName);
    }
    return hits;
  });

test.describe('Home › the bookcase', () => {
  test('the dial with the mouse: shelves, towers, a year back on the shelves, a box, tonight', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await setSize(launched, 1600, 1000);
      const shelf = window.getByRole('region', { name: 'The shelf' });

      // El mando, a la vista esta noche, con sus tres paradas.
      await expect(dial(window)).toBeVisible();
      await expect(dial(window)).toHaveAccessibleName('Step back');
      await expect(stop(window, 'tonight')).toHaveText('Tonight');
      await expect(stop(window, 'shelves')).toHaveText(`On the shelves · all ${BOOKS}`);
      await expect(stop(window, 'shelves')).toHaveAttribute(
        'aria-label',
        `On the shelves · all ${BOOKS} finished playthroughs since ${Y - 4}`,
      );
      await expect(stop(window, 'towers')).toHaveText('In towers');
      await expectStop(window, 'tonight');
      // «Step back» ya no está escondido en el canto de la balda.
      await expect(shelf.locator('[data-step-back]')).toHaveCount(0);
      await expect(shelf).toContainText(`Finished in ${Y}`);

      await window.locator('[data-step-back]').click();
      const bookcase = window.getByRole('region', { name: 'The bookcase' });
      await expect(bookcase.getByRole('heading', { name: 'The bookcase' })).toBeVisible();
      await expect(shelf).toHaveCount(0);
      await expectStop(window, 'shelves');
      // El foco se queda en el mando, en la parada pulsada.
      await expect(window.locator('[data-step-back]')).toBeFocused();
      // La cabecera ya no lleva su propio cambio de disposición ni su vuelta.
      await expect(bookcase.getByRole('radiogroup')).toHaveCount(0);
      await expect(window.getByRole('button', { name: 'Back to tonight' })).toHaveCount(0);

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
      await expect(bookcase).toContainText('this wide is 10 hours of yours, as on Home');
      await expect(bookcase.getByRole('button', { name: 'Light it again' })).toBeVisible();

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
      await expectStop(window, 'shelves');

      // En torres: un solar por año; el vacío, con su contorno.
      await stop(window, 'towers').click();
      await expectStop(window, 'towers');
      await expect(bookcase.locator('[data-lot]')).toHaveCount(YEARS.length);
      await expect(bookcase.locator('[data-empty-lot]')).toHaveCount(1);
      await expect(bookcase.locator('[data-lot] [data-floor]')).toHaveCount(BOOKS);
      await expect(bookcase.locator(`[data-lot="${Y - 4}"] [data-floor]`)).toHaveCount(2);
      await expect(bookcase.locator('[data-cases]')).toHaveCount(0);
      await expect(bookcase).toContainText('this tall is 20 hours');
      await expect(bookcase.getByRole('button', { name: 'Build them again' })).toBeVisible();

      // Clic en un año: vuelve a las baldas, lo enseña y el mando cambia con él.
      await bookcase.locator(`[data-lot-label="${Y - 2}"]`).click();
      await expectStop(window, 'shelves');
      await expect(bookcase.locator(`[data-year-tab="${Y - 2}"]`)).toBeFocused();
      await expect(window.locator('[data-bookcase-status]')).toContainText(`${Y - 2}: 2 finished`);

      // «Tonight» vuelve a la escena.
      await stop(window, 'tonight').click();
      await expect(shelf).toBeVisible();
      await expect(bookcase).toHaveCount(0);
      await expectStop(window, 'tonight');
      await expect(stop(window, 'tonight')).toBeFocused();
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
        await expect(stop(window, 'tonight')).toBeFocused();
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

  test('the dial with the keyboard, Escape one stop at a time, and focus that stays', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await setSize(launched, 1600, 1000);
      const shelf = window.getByRole('region', { name: 'The shelf' });
      const bookcase = window.getByRole('region', { name: 'The bookcase' });

      await stop(window, 'tonight').focus();
      await window.keyboard.press('Tab');
      await expect(stop(window, 'shelves')).toBeFocused();
      await window.keyboard.press('Enter');
      await expect(bookcase.locator('[data-cases] [data-book]')).toHaveCount(BOOKS);
      await expectStop(window, 'shelves');
      await expect(stop(window, 'shelves')).toBeFocused();
      // El foco se ve: el anillo de fósforo.
      expect(
        await stop(window, 'shelves').evaluate((el) => getComputedStyle(el).outlineStyle),
      ).toBe('solid');

      await window.keyboard.press('Tab');
      await expect(stop(window, 'towers')).toBeFocused();
      await window.keyboard.press('Space');
      await expect(bookcase.locator('[data-lots]')).toBeVisible();
      await expectStop(window, 'towers');
      await expect(stop(window, 'towers')).toBeFocused();

      // Escape vuelve una parada: de las torres a las baldas...
      await window.keyboard.press('Escape');
      await expect(bookcase.locator('[data-cases]')).toBeVisible();
      await expect(bookcase.locator('[data-lots]')).toHaveCount(0);
      await expectStop(window, 'shelves');
      await expect(stop(window, 'shelves')).toBeFocused();

      // ...y de las baldas a esta noche, también con el foco dentro del mueble.
      // Con el foco en una caja se abre su Tip, pero Escape vuelve una parada
      // a la primera: no se lo queda el Tip (HOM-H14).
      await bookcase.locator('[data-cases] [tabindex="0"]').focus();
      await expect(window.locator('[data-slot="tooltip-content"]')).toBeVisible();
      await window.keyboard.press('Escape');
      await expect(shelf).toBeVisible();
      await expect(bookcase).toHaveCount(0);
      await expectStop(window, 'tonight');
      await expect(stop(window, 'tonight')).toBeFocused();

      // Esta noche no hay parada más cerca: Escape no hace nada.
      await window.keyboard.press('Escape');
      await expect(shelf).toBeVisible();
      await expectStop(window, 'tonight');

      // Con un diálogo abierto, Escape es suyo: cierra la caja y el mueble sigue.
      await stop(window, 'towers').click();
      await bookcase.locator('[data-floor]').first().click();
      await expect(window.getByRole('dialog')).toBeVisible();
      await window.keyboard.press('Escape');
      await expect(window.getByRole('dialog')).toHaveCount(0);
      await expect(bookcase.locator('[data-lots]')).toBeVisible();
      await expectStop(window, 'towers');
    });
  });

  test('Ctrl K takes Home to each stop, from Home and from another screen', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await offlineCatalog(launched.app);
      const shelf = window.getByRole('region', { name: 'The shelf' });
      const bookcase = window.getByRole('region', { name: 'The bookcase' });
      const palette = window.getByRole('dialog', { name: 'Search games, screens and actions' });
      const command = async (text: string, id: string): Promise<void> => {
        await window.keyboard.press('Control+k');
        await expect(palette).toBeVisible();
        await window.keyboard.type(text);
        const row = palette.locator(`[data-command="${id}"]`);
        await expect(row).toBeVisible();
        await row.click();
        await expect(palette).toHaveCount(0);
      };

      await command('step back towers', 'home-towers');
      await expect(bookcase.locator('[data-lots]')).toBeVisible();
      await expectStop(window, 'towers');

      await command('step back on the shelves', 'home-shelves');
      await expect(bookcase.locator('[data-cases]')).toBeVisible();
      await expectStop(window, 'shelves');

      await command('back to tonight', 'home-tonight');
      await expect(shelf).toBeVisible();
      await expectStop(window, 'tonight');

      // Desde otra pantalla: Home, ya a esa distancia.
      await goTo(window, '/games');
      await expect(shelf).toHaveCount(0);
      await command('bookcase', 'home-shelves');
      await expect(window).toHaveURL(/#\/home$/);
      await expect(bookcase.locator('[data-cases] [data-book]')).toHaveCount(BOOKS);
      await expectStop(window, 'shelves');
      await goTo(window, '/games');
      await command('in towers', 'home-towers');
      await expect(bookcase.locator('[data-lots]')).toBeVisible();
      await expectStop(window, 'towers');
    });
  });

  test('a real zoom between stops, the dial never moves, and none of it under reduced motion', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await setSize(launched, 1600, 1000);
      const shelf = window.getByRole('region', { name: 'The shelf' });
      const bookcase = window.getByRole('region', { name: 'The bookcase' });
      await window.emulateMedia({ reducedMotion: 'no-preference' });
      await recordZoom(window);
      const at = await dial(window).boundingBox();

      // Alejarse: lo de esta noche se encoge y se va, el mueble llega.
      await stop(window, 'shelves').click();
      await expect(bookcase.locator('[data-cases]')).toBeVisible();
      await expect
        .poll(() => zoomSeen(window))
        .toEqual(['afterplay-step-leave-back', 'afterplay-step-arrive-back']);
      expect(await dial(window).boundingBox()).toEqual(at);

      // Acercarse: al revés.
      await clearZoom(window);
      await stop(window, 'tonight').click();
      await expect(shelf).toBeVisible();
      await expect
        .poll(() => zoomSeen(window))
        .toEqual(['afterplay-step-leave-in', 'afterplay-step-arrive-in']);
      // Y al acabar, nada queda encogido ni transparente.
      await expect
        .poll(() =>
          window.evaluate(() => {
            const s = document.querySelector('[data-shelf]');
            const stage = s?.parentElement;
            return stage
              ? `${getComputedStyle(stage).opacity} ${getComputedStyle(stage).scale}`
              : '';
          }),
        )
        .toBe('1 none');
      expect(await dial(window).boundingBox()).toEqual(at);

      // Con movimiento reducido, cambia sin animación.
      await window.emulateMedia({ reducedMotion: 'reduce' });
      await clearZoom(window);
      await stop(window, 'towers').click();
      await expect(bookcase.locator('[data-lots]')).toBeVisible();
      await window.keyboard.press('Escape');
      await expect(bookcase.locator('[data-cases]')).toBeVisible();
      await window.keyboard.press('Escape');
      await expect(shelf).toBeVisible();
      await window.waitForTimeout(500);
      expect(await zoomSeen(window)).toEqual([]);
      expect(await dial(window).boundingBox()).toEqual(at);
    });
  });

  test('at 1600 × 1000 and 1000 × 700 the dial fits, covers nothing, and nothing scrolls sideways', async () => {
    await withApp(async (launched) => {
      const { window } = launched;
      await window.emulateMedia({ reducedMotion: 'reduce' });
      const bookcase = window.getByRole('region', { name: 'The bookcase' });
      for (const [width, height] of [
        [1600, 1000],
        [1000, 700],
      ] as const) {
        await setSize(launched, width, height);
        for (const to of STOPS) {
          await stop(window, to).click();
          await expectStop(window, to);
          if (to === 'shelves') {
            await expect(bookcase.locator('[data-cases] [data-book]')).toHaveCount(BOOKS);
          }
          if (to === 'towers') await expect(bookcase.locator('[data-lots]')).toBeVisible();
          await window.mouse.move(2, height - 2);
          await window.waitForTimeout(400);
          const where = `${to}, ${width} × ${height}`;
          // El mando entero dentro de la ventana, y nada que se use debajo.
          const box = await dial(window).boundingBox();
          expect(box, where).not.toBeNull();
          expect(box!.x, where).toBeGreaterThanOrEqual(0);
          expect(box!.x + box!.width, where).toBeLessThanOrEqual(width);
          expect(box!.y, where).toBeGreaterThanOrEqual(0);
          expect(await underDial(window), where).toEqual([]);
          expect(await overflow(window), where).toEqual({ home: 0, page: 0 });
          await window.screenshot({
            path: test.info().outputPath(`step-dial-${width}x${height}-${to}.png`),
          });
        }
      }

      // Sin saltos de scroll: el mueble empieza arriba, y al volver se ve el mando.
      await stop(window, 'shelves').click();
      await window.evaluate(() => {
        const scroller = document.querySelector('[data-home-scroller]');
        if (scroller) scroller.scrollTop = scroller.scrollHeight;
      });
      await window.keyboard.press('Escape');
      await expect(window.getByRole('region', { name: 'The shelf' })).toBeVisible();
      await expect(dial(window)).toBeInViewport();
      expect(
        await window.evaluate(() => document.querySelector('[data-home-scroller]')?.scrollTop),
      ).toBe(0);
    });
  });
});

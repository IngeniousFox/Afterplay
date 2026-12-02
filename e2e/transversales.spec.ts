import type { Locator, Page } from '@playwright/test';
import {
  expect,
  gameIdOf,
  goTo,
  launchAfterplay,
  offlineCatalog,
  test,
  type LaunchedApp,
  type Route,
} from './fixtures';
import type { SeedGame } from './sandbox';

// LOS HALLAZGOS TRANSVERSALES (capítulo 31 de la prueba a fondo).
//
// LO QUE BLINDA:
//  - TRA-H1: la sinopsis de un juego del Plan no se queda a medias: si el
//    recorte se come algo, «More» (un botón, con teclado) la abre entera, en
//    la tarjeta grande de Up next y en las filas; si cabe, no hay botón.
//  - TRA-H2: cerrar la paleta (Ctrl K o su botón) o «Add game» con Esc
//    devuelve el foco al control desde el que se abrió.
//  - TRA-H3: Library y Stats vuelven a su posición al volver atrás desde la
//    ficha de un juego; entrar de nuevo por la barra abre arriba.
//  - TRA-H5: una cifra con unidades se lee «1h 27m», como se ve.
//  - TRA-H7: tras los botones de la ventana, «Skip to content» y la barra
//    superior van antes que el contenido, y el salto deja el foco en él.
//
// QUE ES REAL Y QUE ES DOBLE: la app entera es real; la biblioteca es
// inventada (títulos de mentira) y el catálogo contesta vacío, sin red. Nada
// depende de la hora: las fechas sembradas son fijas y lejanas.

const LONG_SUMMARY = Array.from(
  { length: 12 },
  (_, index) =>
    `Sentence ${index + 1} of a made-up synopsis that keeps going so the clamp has something to hide.`,
).join(' ');

const NEXT_UP = 'Transversal Next Up';
const QUEUE_LONG = 'Transversal Long Queue';
const QUEUE_SHORT = 'Transversal Short Queue';

const planned = (title: string, pinnedAt?: Date, main = 12): SeedGame => ({
  title,
  planned: true,
  pinnedAt,
  releaseYear: 2019,
  hltb: { main },
  playthroughs: [
    {
      events: [
        { type: 'plan_to_play', at: new Date('2025-03-02T12:00:00.000Z'), precision: 'day' },
      ],
    },
  ],
});

// Muchos terminados: la rejilla de Library filtrada a «Beaten» tiene que dar
// para bajar 300 px.
const beaten = Array.from({ length: 60 }, (_, index): SeedGame => ({
  title: `Transversal Beaten ${String(index + 1).padStart(2, '0')}`,
  releaseYear: 2015,
  playthroughs: [
    {
      manualHours: 5 + index,
      events: [{ type: 'completed', at: new Date(2024, index % 12, 10), precision: 'day' }],
    },
  ],
}));

// TRA-H1 en la app instalada: con una cola más larga que la pantalla, las
// filas de abajo (content-visibility: auto, maquetadas solo al verse) no
// tenían «More». Doce más, todas con sinopsis larga.
const QUEUE_MORE = Array.from(
  { length: 12 },
  (_, index) => `Transversal Deep Queue ${String(index + 1).padStart(2, '0')}`,
);

const LIBRARY: SeedGame[] = [
  // HLTB 1.45 h: el «1h 27m» del hallazgo.
  planned(NEXT_UP, new Date('2025-04-01T12:00:00.000Z'), 1.45),
  planned(QUEUE_LONG),
  planned(QUEUE_SHORT),
  ...QUEUE_MORE.map((title) => planned(title)),
  ...beaten,
];

const launch = (): Promise<LaunchedApp> =>
  launchAfterplay({
    games: LIBRARY,
    afterSeed: (ctx, ids) => {
      const summary = (title: string, text: string): void => {
        ctx.store.patch('game_metadata', ids.get(title) as string, { summary: text } as never);
      };
      summary(NEXT_UP, LONG_SUMMARY);
      summary(QUEUE_LONG, LONG_SUMMARY);
      summary(QUEUE_SHORT, 'Short and whole.');
      for (const title of QUEUE_MORE) summary(title, LONG_SUMMARY);
    },
  });

const hash = (page: Page): Promise<string> => page.evaluate(() => globalThis.location.hash);

test.describe('TRA-H1. Plan descriptions are never left cut', () => {
  test('More opens the whole synopsis, by mouse and by keyboard, and Less folds it', async () => {
    const { app, window, sandbox } = await launch();
    try {
      await goTo(window, '/plan');
      const card = window.getByRole('article', { name: 'Up next, first in line' });
      const cardText = card.locator('[data-expandable-text]');
      await expect(cardText).toHaveAttribute('data-expandable-text', 'clamped');
      const more = card.getByRole('button', { name: 'More', exact: true });
      await expect(more).toBeVisible();
      await expect(more).toHaveAttribute('aria-expanded', 'false');
      await more.focus();
      await window.keyboard.press('Enter');
      await expect(cardText).toHaveAttribute('data-expandable-text', 'open');
      const less = card.getByRole('button', { name: 'Less', exact: true });
      await expect(less).toHaveAttribute('aria-expanded', 'true');
      // Opened, nothing is clipped any more.
      expect(
        await cardText.evaluate((element) => element.scrollHeight <= element.clientHeight + 1),
      ).toBe(true);
      await less.click();
      await expect(cardText).toHaveAttribute('data-expandable-text', 'clamped');

      // In a queue row: More opens it in place and does not open the game.
      const row = window.locator('.group', { hasText: QUEUE_LONG }).first();
      const rowMore = row.getByRole('button', { name: 'More', exact: true });
      await rowMore.click();
      await expect(row.locator('[data-expandable-text]')).toHaveAttribute(
        'data-expandable-text',
        'open',
      );
      expect(await hash(window)).toBe('#/plan');

      // A synopsis that fits has no button.
      const short = window.locator('.group', { hasText: QUEUE_SHORT }).first();
      await expect(short.getByText('Short and whole.')).toBeVisible();
      await expect(short.getByRole('button', { name: 'More', exact: true })).toHaveCount(0);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('every cut synopsis in a long queue has More, also below the fold', async () => {
    const { app, window, sandbox } = await launch();
    try {
      await goTo(window, '/plan');
      for (const title of QUEUE_MORE) {
        const row = window.locator('.group', { hasText: title }).first();
        await row.scrollIntoViewIfNeeded();
        const text = row.locator('[data-expandable-text]');
        await expect(text).toHaveAttribute('data-expandable-text', 'clamped');
        // It really is cut where it is seen…
        await expect
          .poll(() => text.evaluate((element) => element.scrollHeight > element.clientHeight + 1))
          .toBe(true);
        // …so the whole text is one press away.
        await expect(row.getByRole('button', { name: 'More', exact: true })).toBeVisible();
      }
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

test.describe('TRA-H2. Closing the palette or Add game gives focus back', () => {
  test('Escape returns focus to the control that opened it', async () => {
    const { app, window, sandbox } = await launch();
    try {
      await offlineCatalog(app);
      await goTo(window, '/games');
      const search = window.getByRole('button', { name: 'Search games, screens and actions' });
      const addGame = window.getByRole('button', { name: 'Add game' }).first();
      const palette = window.getByRole('dialog', { name: 'Search games, screens and actions' });

      // The palette from its button.
      await search.focus();
      await window.keyboard.press('Enter');
      await expect(palette).toBeVisible();
      await window.keyboard.press('Escape');
      await expect(palette).toHaveCount(0);
      await expect(search).toBeFocused();

      // The palette by shortcut: back to what had focus.
      await addGame.focus();
      await window.keyboard.press('Control+k');
      await expect(palette).toBeVisible();
      await window.keyboard.press('Escape');
      await expect(palette).toHaveCount(0);
      await expect(addGame).toBeFocused();

      // Add game from its button.
      await addGame.focus();
      await window.keyboard.press('Enter');
      const dialog = window.getByRole('dialog');
      await expect(dialog.getByRole('textbox', { name: 'Search a game' })).toBeFocused();
      await window.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(addGame).toBeFocused();

      // Add game through the palette: focus goes back to where it all began.
      await search.focus();
      await window.keyboard.press('Enter');
      await palette.getByRole('combobox').fill('add game');
      await palette
        .getByRole('option', { name: /Add game/ })
        .first()
        .click();
      await expect(dialog.getByRole('textbox', { name: 'Search a game' })).toBeFocused();
      await window.keyboard.press('Escape');
      await expect(window.getByRole('dialog')).toHaveCount(0);
      await expect(search).toBeFocused();
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

// El contenedor con scroll de cada pantalla.
const libraryScroller = (page: Page): Locator =>
  page.locator('div.overflow-y-auto', { has: page.getByTestId('library-grid') }).first();
const statsScroller = (page: Page): Locator => page.locator('.afterplay-stats-screen');

const scrollTo = async (scroller: Locator, top: number): Promise<void> => {
  await scroller.evaluate((element, y) => element.scrollTo({ top: y, behavior: 'instant' }), top);
  await expect.poll(() => scroller.evaluate((element) => element.scrollTop)).toBe(top);
  // El aviso de scroll (lo que se guarda) llega en el fotograma siguiente.
  await scroller.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
};

test.describe('TRA-H3. Library and Stats keep their place on Back', () => {
  test('Library: filter Beaten, scroll 300 px, open a game, Back', async () => {
    const { app, window, sandbox } = await launch();
    try {
      await goTo(window, '/games');
      const filters = window.getByRole('complementary', { name: 'Filters' });
      const beatenFilter = filters.getByRole('button', { name: /^Beaten/ });
      await beatenFilter.click();
      await expect(beatenFilter).toHaveAttribute('aria-pressed', 'true');
      await expect(window.locator('[data-game-card]')).toHaveCount(60);

      const scroller = libraryScroller(window);
      await scrollTo(scroller, 300);
      // A card in sight, clicked without letting Playwright scroll to it.
      const card = window.locator('[data-game-card]').nth(12);
      await card.evaluate((element) => (element as HTMLElement).click());
      await expect.poll(() => hash(window)).toMatch(/^#\/games\/.+/);

      await window.getByRole('button', { name: 'Back to Library' }).click();
      await expect.poll(() => hash(window)).toBe('#/games');
      await expect(beatenFilter).toHaveAttribute('aria-pressed', 'true');
      await expect
        .poll(() => libraryScroller(window).evaluate((element) => element.scrollTop))
        .toBeGreaterThanOrEqual(299);
      expect(
        await libraryScroller(window).evaluate((element) => element.scrollTop),
      ).toBeLessThanOrEqual(301);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('Stats: scroll 600 px, open a game, Back; entering from the bar starts at the top', async () => {
    const { app, window, sandbox } = await launch();
    try {
      await window.getByRole('link', { name: 'Stats', exact: true }).click();
      await expect.poll(() => hash(window)).toBe('#/stats');
      const scroller = statsScroller(window);
      await expect
        .poll(() => scroller.evaluate((element) => element.scrollHeight - element.clientHeight))
        .toBeGreaterThan(700);
      await scrollTo(scroller, 600);

      const id = gameIdOf(sandbox, 'Transversal Beaten 01');
      await window.evaluate((target) => {
        globalThis.location.hash = `#/games/${target}`;
      }, id);
      await expect(
        window.getByRole('heading', { level: 1, name: 'Transversal Beaten 01' }),
      ).toBeVisible();

      await window.evaluate(() => globalThis.history.back());
      await expect.poll(() => hash(window)).toBe('#/stats');
      await expect
        .poll(() => statsScroller(window).evaluate((element) => element.scrollTop))
        .toBeGreaterThanOrEqual(599);
      expect(
        await statsScroller(window).evaluate((element) => element.scrollTop),
      ).toBeLessThanOrEqual(601);

      // A new visit from the top bar is not a «back»: it opens at the top.
      await goTo(window, `/games/${id}` as Route);
      await window.getByRole('link', { name: 'Stats', exact: true }).click();
      await expect.poll(() => hash(window)).toBe('#/stats');
      await expect(statsScroller(window)).toBeVisible();
      expect(await statsScroller(window).evaluate((element) => element.scrollTop)).toBe(0);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

test.describe('TRA-H5. A figure reads as it looks', () => {
  test('the Up next HLTB figure reads «1h 27m», not «1h27m»', async () => {
    const { app, window, sandbox } = await launch();
    try {
      await goTo(window, '/plan');
      const card = window.getByRole('article', { name: 'Up next, first in line' });
      const unit = card.locator('[data-figure-part="unit"]').first();
      await expect(unit).toBeVisible();
      expect(await unit.evaluate((element) => element.parentElement?.textContent)).toBe('1h 27m');
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

test.describe('TRA-H7. The top bar first, and a skip link', () => {
  test('from a fresh Home, Tab reaches Skip to content and the top bar before the content', async () => {
    const { app, window, sandbox } = await launch();
    try {
      await expect.poll(() => hash(window)).toBe('#/home');
      const stops: string[] = [];
      for (let index = 0; index < 16; index++) {
        await window.keyboard.press('Tab');
        stops.push(
          await window.evaluate(() => {
            const active = document.activeElement as HTMLElement | null;
            if (!active || active === document.body) return '(body)';
            const name = active.getAttribute('aria-label') ?? active.textContent ?? '';
            return `${name.trim()}${active.closest('main') ? ' [main]' : ''}`;
          }),
        );
      }
      const skip = stops.indexOf('Skip to content');
      expect(skip, stops.join(' | ')).toBeGreaterThanOrEqual(0);
      expect(stops[skip + 1], stops.join(' | ')).toBe('Afterplay');
      expect(stops.indexOf('Add game'), stops.join(' | ')).toBeGreaterThan(skip);
      // Nothing of the screen comes before the top bar's Add game.
      expect(
        stops.slice(0, stops.indexOf('Add game')).some((stop) => stop.endsWith('[main]')),
        stops.join(' | '),
      ).toBe(false);

      // The skip link shows when focused, and lands in the content.
      const skipButton = window.getByRole('button', { name: 'Skip to content' });
      await skipButton.focus();
      await expect(skipButton).toHaveCSS('opacity', '1');
      await window.keyboard.press('Enter');
      expect(await window.evaluate(() => document.activeElement?.closest('main') !== null)).toBe(
        true,
      );
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

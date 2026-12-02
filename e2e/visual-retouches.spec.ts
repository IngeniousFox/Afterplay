import type { ElectronApplication, Locator, Page } from '@playwright/test';
import { expect, gameIdOf, goTo, launchAfterplay, test, type LaunchedApp } from './fixtures';
import type { SeedGame } from './sandbox';
import {
  answerCatalog,
  answerCatalogImages,
  CATALOG_TITLE,
  USABILITY_SEED,
} from './usabilityFixture';

// LOS QUINCE RETOQUES DE LA GALERÍA (m2-v9-galeria) y el mosaico del Journey
// (STA-H1), con lo que se puede afirmar sin mirar píxeles: el orden de Tab, los
// nombres a la vista, el campo de fecha marcado, «Start over» como botón, la
// altura de la banda de juegos en marcha, el título largo entero, el título
// bajo la carátula en «Did you mean…» y el «+N» del Journey. Cada caso guarda
// sus capturas a 1600×1000 y 1000×700 en la salida del test, para mirarlas.
//
// QUÉ ES REAL Y QUÉ ES DOBLE: la app entera es real; la biblioteca es
// inventada; el catálogo y el escaneo se contestan desde el main, sin red.

const SIZES = [
  [1600, 1000],
  [1000, 700],
] as const;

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
  await launched.window.waitForTimeout(250);
};

const shot = async (page: Page, name: string, width: number, height: number): Promise<void> => {
  await page.screenshot({ path: test.info().outputPath(`${name}-${width}x${height}.png`) });
};

/** Lo que tiene el foco: su rol, su nombre accesible y si está elegido. */
const focused = (
  page: Page,
): Promise<{ role: string | null; name: string; selected: string | null }> =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return {
      role: el?.getAttribute('role') ?? el?.tagName.toLowerCase() ?? null,
      name: (el?.getAttribute('aria-label') ?? el?.textContent ?? '').trim(),
      selected: el?.getAttribute('aria-selected') ?? el?.getAttribute('aria-checked') ?? null,
    };
  });

const box = async (locator: Locator): Promise<{ x: number; y: number; w: number; h: number }> => {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error('sin caja');
  return { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
};

test.describe('Add game', () => {
  test('Tab follows the dialog top to bottom, each group is one stop, and every Change says what it changes', async () => {
    const launched = await launchAfterplay({ games: USABILITY_SEED });
    const { app, window, sandbox } = launched;
    try {
      await answerCatalog(app);
      await answerCatalogImages(app);
      for (const [width, height] of SIZES) {
        await setSize(launched, width, height);
        await window.getByRole('button', { name: 'Add game' }).first().click();
        const dialog = window.getByRole('dialog');
        const search = dialog.getByRole('textbox', { name: 'Search a game' });
        await expect(search).toBeFocused();

        // Hacia atrás desde el buscador: la pestaña elegida (una parada para
        // las dos), el destino elegido (una parada para los dos) y la X.
        await window.keyboard.press('Shift+Tab');
        expect(await focused(window)).toEqual({
          role: 'tab',
          name: 'Search the catalog',
          selected: 'true',
        });
        await shot(window, 'add-game-tab-focus', width, height);
        // Las flechas se mueven dentro del grupo.
        await window.keyboard.press('ArrowRight');
        expect(await focused(window)).toEqual({
          role: 'tab',
          name: 'Scan your folders',
          selected: 'true',
        });
        await window.keyboard.press('ArrowLeft');
        await window.keyboard.press('Shift+Tab');
        expect(await focused(window)).toMatchObject({ role: 'radio', selected: 'true' });
        expect((await focused(window)).name).toContain('I have it');
        await window.keyboard.press('Shift+Tab');
        expect((await focused(window)).name).toBe('Close');
        // Y hacia delante: radio, pestaña, buscador, Cancel.
        await window.keyboard.press('Tab');
        await window.keyboard.press('Tab');
        await window.keyboard.press('Tab');
        await expect(search).toBeFocused();
        await window.keyboard.press('Tab');
        expect((await focused(window)).name).toBe('Cancel');

        // El juego elegido y sus imágenes: tres controles, tres nombres.
        await search.fill('Candidate');
        await dialog.getByRole('button', { name: new RegExp(CATALOG_TITLE) }).click();
        await expect(
          dialog.getByRole('button', { name: 'Change game', exact: true }),
        ).toBeVisible();
        const cover = dialog.getByRole('button', { name: 'Change cover', exact: true });
        await expect(cover).toBeVisible();
        await expect(dialog.getByRole('button', { name: /hero image$/ })).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Change', exact: true })).toHaveCount(0);
        // A su tamaño de verdad: letra de cuerpo pequeño, con caja de control.
        const label = cover.locator('span').filter({ hasText: 'Change cover' }).last();
        const style = await label.evaluate((el) => {
          const css = getComputedStyle(el);
          return { size: parseFloat(css.fontSize), border: css.borderTopStyle };
        });
        expect(style.size).toBeGreaterThanOrEqual(12);
        expect(style.border).toBe('solid');
        await cover.scrollIntoViewIfNeeded();
        await shot(window, 'add-game-change-labels', width, height);

        // «Start over»: un botón de verdad (borde, alto de Cancel), callado.
        const startOver = dialog.getByRole('button', { name: 'Start over', exact: true });
        await expect(startOver).toBeVisible();
        const [startBox, cancelBox] = await Promise.all([
          box(startOver),
          box(dialog.getByRole('button', { name: 'Cancel', exact: true })),
        ]);
        expect(Math.abs(startBox.h - cancelBox.h)).toBeLessThanOrEqual(2);
        expect(await startOver.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe(
          'dashed',
        );
        await shot(window, 'add-game-start-over', width, height);

        // Un campo que entra en vista con Tab deja ver su rótulo, encima.
        const steamId = dialog.getByRole('textbox', { name: 'OVERRIDE STEAM APP ID' });
        await dialog.evaluate((el) => {
          const body = el.querySelector('.overflow-y-auto');
          if (body) body.scrollTop = body.scrollHeight;
        });
        await steamId.focus();
        await steamId.evaluate((el) => el.scrollIntoView({ block: 'start' }));
        const margin = await steamId.evaluate((el) =>
          parseFloat(getComputedStyle(el).scrollMarginTop),
        );
        expect(margin).toBeGreaterThanOrEqual(40);
        await shot(window, 'add-game-scroll-margin', width, height);

        await startOver.click();
        await window.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
      }
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

test('the not-found page is a street at night, with the focus on its title and no ring', async ({
  afterplay,
}) => {
  const { window } = afterplay;
  for (const [width, height] of SIZES) {
    await setSize(afterplay, width, height);
    await window.evaluate(() => {
      globalThis.location.hash = '#/a-page-that-does-not-exist';
    });
    const page = window.getByTestId('route-not-found');
    await expect(page).toBeVisible();
    await expect(page.getByRole('heading', { name: 'This page doesn’t exist' })).toBeFocused();
    await expect(page.getByRole('button', { name: 'Go to Home' })).not.toBeFocused();
    // El cielo no hace que la página se desplace.
    expect(await page.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    await expect(page.locator('[data-tower-sign]')).toContainText('Empty lot');
    await shot(window, 'not-found', width, height);
    await goTo(window, '/home');
  }
});

const LONG_TITLE =
  'Long title for the header test, a game name that keeps going and going and going until it is a hundred and fifty characters long and then a few more words';

// P2-H8: the game page heading shows three lines at most; a longer title is
// cut with «Full title», which opens it whole (broken at word boundaries) and
// «Shorter title» folds it again. The header buttons stay inside the window in
// both states.
test('a 150-character title is capped with «Full title», opens whole at word boundaries, and the header still fits at 1000×700', async () => {
  const launched = await launchAfterplay({
    games: [{ title: LONG_TITLE, releaseYear: 2017, genres: ['Indie'] }],
  });
  const { window, sandbox, app } = launched;
  try {
    await goTo(window, `/games/${gameIdOf(sandbox, LONG_TITLE)}`);
    const title = window.getByRole('heading', { level: 1, name: LONG_TITLE });
    const titleFacts = (): Promise<{
      text: string | null;
      clamp: string;
      cut: boolean;
      inside: boolean;
      wrap: string;
    }> =>
      title.evaluate((el) => {
        const css = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return {
          text: el.textContent,
          clamp: css.webkitLineClamp,
          cut: el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1,
          inside: rect.right <= globalThis.innerWidth && rect.left >= 0,
          wrap: css.overflowWrap,
        };
      });
    // The back link and the actions row stay inside the window.
    const outsideHeader = (): Promise<string[]> =>
      window.locator('[data-detail-header]').evaluate((header) =>
        [...header.querySelectorAll('button, a')]
          .map((el) => ({ name: el.textContent?.trim() ?? '', rect: el.getBoundingClientRect() }))
          .filter(({ rect }) => rect.width > 0 && (rect.right > innerWidth + 0.5 || rect.left < 0))
          .map(({ name }) => name),
      );
    const fullTitle = window.getByRole('button', { name: 'Full title' });
    const shorterTitle = window.getByRole('button', { name: 'Shorter title' });
    let sawCut = false;
    for (const [width, height] of SIZES) {
      await setSize(launched, width, height);
      await expect(title).toBeVisible();
      const capped = await titleFacts();
      expect(capped).toMatchObject({
        text: LONG_TITLE,
        clamp: '3',
        inside: true,
        wrap: 'break-word',
      });
      // Where it needs more than three lines (the big heading of a wide
      // window) it is cut, and said; where it fits, there is nothing to open.
      if (capped.cut) sawCut = true;
      expect(await outsideHeader()).toEqual([]);
      if (!capped.cut) {
        await expect(fullTitle).toHaveCount(0);
        await shot(window, 'long-title', width, height);
        continue;
      }
      await expect(fullTitle).toBeVisible();
      await fullTitle.click();
      await expect(shorterTitle).toBeVisible();
      // Opened: the whole title, broken only at word boundaries.
      expect(await titleFacts()).toEqual({
        text: LONG_TITLE,
        clamp: 'none',
        cut: false,
        inside: true,
        wrap: 'break-word',
      });
      const brokenInsideWord = await title.evaluate((el) => {
        const node = el.firstChild;
        if (!node || node.nodeType !== Node.TEXT_NODE) return null;
        const text = node.textContent ?? '';
        const range = document.createRange();
        let lastTop: number | null = null;
        for (let index = 0; index < text.length; index++) {
          range.setStart(node, index);
          range.setEnd(node, index + 1);
          const top = range.getBoundingClientRect().top;
          if (
            lastTop !== null &&
            top > lastTop + 2 &&
            text[index - 1] !== ' ' &&
            text[index] !== ' '
          )
            return text.slice(Math.max(0, index - 10), index + 10);
          lastTop = top;
        }
        return null;
      });
      expect(brokenInsideWord).toBeNull();
      expect(await outsideHeader()).toEqual([]);
      await shot(window, 'long-title', width, height);
      await shorterTitle.click();
      await expect(fullTitle).toBeVisible();
      expect((await titleFacts()).clamp).toBe('3');
      expect(await outsideHeader()).toEqual([]);
    }
    expect(sawCut).toBe(true);
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// V13-3 y V13-1: un título de 300 letras sin espacios (el tope del campo) en
// el subtítulo de Edit game baja de línea dentro del diálogo, entero; y
// «Start over» es el mismo botón que en Add game (borde discontinuo, icono).
const TITLE_300 = 'A'.repeat(300);

test('Edit game: a 300-character title wraps inside the dialog, and Start over is a real button', async () => {
  const launched = await launchAfterplay({
    games: [{ title: TITLE_300, releaseYear: 2019, genres: ['Indie'] }],
  });
  const { window, sandbox, app } = launched;
  try {
    await goTo(window, `/games/${gameIdOf(sandbox, TITLE_300)}`);
    for (const [width, height] of SIZES) {
      await setSize(launched, width, height);
      await window.getByRole('button', { name: 'Edit', exact: true }).click();
      const dialog = window.getByRole('dialog');
      const subtitle = dialog.locator('[data-edit-subtitle]');
      await expect(subtitle).toHaveText(TITLE_300);
      const facts = await subtitle.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const shell = el.closest('[data-modal-shell]')!.getBoundingClientRect();
        const close = el
          .closest('[data-modal-shell]')!
          .querySelector('button[aria-label="Close"]')!
          .getBoundingClientRect();
        return {
          inside: rect.left >= shell.left && rect.right <= shell.right,
          clearOfClose: rect.right <= close.left,
          cut: el.scrollWidth > el.clientWidth + 1,
          // Más de una línea: más alto que dos veces su letra.
          multiline: rect.height > parseFloat(getComputedStyle(el).fontSize) * 2,
        };
      });
      expect(facts.inside, `${width}×${height}`).toBe(true);
      expect(facts.clearOfClose, `${width}×${height}`).toBe(true);
      expect(facts.cut, `${width}×${height}`).toBe(false);
      expect(facts.multiline, `${width}×${height}`).toBe(true);
      await shot(window, 'edit-game-long-subtitle', width, height);

      // Un cambio sin guardar: «Start over» con borde discontinuo y su icono,
      // del alto de Cancel.
      await dialog.getByRole('textbox', { name: 'Title' }).fill('Short title');
      const startOver = dialog.getByRole('button', { name: 'Start over', exact: true });
      await expect(startOver).toBeVisible();
      expect(await startOver.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe('dashed');
      await expect(startOver.locator('svg')).toHaveCount(1);
      const [startBox, cancelBox] = await Promise.all([
        box(startOver),
        box(dialog.getByRole('button', { name: 'Cancel', exact: true })),
      ]);
      expect(Math.abs(startBox.h - cancelBox.h)).toBeLessThanOrEqual(2);
      await shot(window, 'edit-game-start-over', width, height);
      await startOver.click();
      await expect(dialog.getByRole('textbox', { name: 'Title' })).toHaveValue(TITLE_300);
      await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
      await expect(dialog).toHaveCount(0);
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// Retoque 7 (v13): la unidad de una cifra («m», «h», «under») se lee: al
// menos 12 px pintada, al menos dos tercios de su cifra, y sobre la misma línea
// de base. Las sesiones van a las 20:00 de días fijos: no depende de la hora.
test('the unit of a duration figure is readable and sits on its baseline', async () => {
  const launched = await launchAfterplay({
    games: [
      {
        title: 'Units Lantern',
        releaseYear: 2018,
        genres: ['Indie'],
        playthroughs: [
          {
            events: [{ type: 'started', at: new Date(2026, 9, 3, 20) }],
            sessions: [
              { at: new Date(2026, 9, 3, 20), hours: 2.25 },
              { at: new Date(2026, 9, 5, 20), hours: 0.4 },
              { at: new Date(2026, 9, 7, 20), hours: 0.01 },
            ],
          },
        ],
      },
    ],
  });
  const { window, sandbox, app } = launched;
  try {
    await goTo(window, `/games/${gameIdOf(sandbox, 'Units Lantern')}`);
    for (const [width, height] of SIZES) {
      await setSize(launched, width, height);
      const parts = window.locator('[data-figure-part]:visible');
      await expect(parts.first()).toBeVisible();
      const measured = await parts.evaluateAll((els) =>
        els.map((el) => {
          const figure = el.parentElement!;
          const digits = [...figure.children].find((child) => /\d/.test(child.textContent ?? ''));
          const unitSize = parseFloat(getComputedStyle(el).fontSize);
          const figureSize = parseFloat(getComputedStyle(figure).fontSize);
          // La línea de base de cada trozo: un punto de altura cero al final
          // de su texto se coloca en ella.
          const baseline = (node: Element): number => {
            const probe = document.createElement('span');
            probe.style.display = 'inline-block';
            probe.style.height = '0';
            node.appendChild(probe);
            const y = probe.getBoundingClientRect().bottom;
            probe.remove();
            return y;
          };
          return {
            text: `${figure.textContent}`,
            unitSize,
            figureSize,
            offBaseline: digits ? Math.abs(baseline(el) - baseline(digits)) : 0,
          };
        }),
      );
      expect(measured.length).toBeGreaterThan(0);
      for (const part of measured) {
        expect(part.unitSize, part.text).toBeGreaterThanOrEqual(12);
        expect(part.unitSize / part.figureSize, part.text).toBeGreaterThanOrEqual(0.66);
        expect(part.offBaseline, part.text).toBeLessThanOrEqual(1);
      }
      await shot(window, 'figure-units', width, height);
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

test('with three games running, the extra rows stay compact and the band stays short', async ({
  afterplay,
}) => {
  const { window, sandbox } = afterplay;
  for (const title of ['Terraria', 'Alan Wake', '112 Operator']) {
    await window.evaluate(
      (id) => globalThis.api.sessions.startForGame(id as never),
      gameIdOf(sandbox, title),
    );
    await window.waitForTimeout(1_100);
  }
  const bar = window.getByTestId('now-playing');
  await expect(bar).toBeVisible();
  await bar.getByRole('button', { name: '+1 more' }).click();
  const extra = window.getByTestId('now-playing-more');
  await expect(extra.getByRole('button', { name: 'Open game' })).toBeVisible();
  await expect(extra.getByRole('button', { name: /^Stop / })).toBeVisible();
  for (const [width, height] of SIZES) {
    await setSize(afterplay, width, height);
    const rect = await box(bar);
    // La barra de 72 px y dos filas de 36: menos de una cuarta parte de 700.
    expect(rect.h).toBeLessThanOrEqual(150);
    await shot(window, 'now-playing-three', width, height);
  }
});

const scanWithSuggestions = async (app: ElectronApplication): Promise<void> => {
  await app.evaluate(({ ipcMain }) => {
    const suggestion = (
      igdbId: number,
      title: string,
      releaseYear: number,
    ): Record<string, unknown> => ({
      igdbId,
      title,
      coverUrl: null,
      releaseYear,
      platforms: ['PC (Microsoft Windows)'],
      genres: ['Adventure'],
      summary: null,
    });
    const report = {
      candidates: [
        {
          folderName: 'Cinder and Oak',
          path: 'C:\\Visual Games\\Cinder and Oak',
          root: 'Visual Games',
          sizeBytes: 9_216,
          executablePath: 'C:\\Visual Games\\Cinder and Oak\\CinderOak.exe',
          executableCandidates: ['C:\\Visual Games\\Cinder and Oak\\CinderOak.exe'],
          matches: [],
          suggestions: [
            suggestion(992_001, 'Gestalt: Steam and Cinder, the Complete Edition', 2024),
            suggestion(992_002, 'Cinders', 2012),
            suggestion(992_003, 'Cinder City', 2026),
            suggestion(992_004, 'The Cinder War', 2026),
            suggestion(992_005, 'Secret Agent Cinder', 2015),
          ],
          alreadyInLibrary: false,
          linkedOnThisPc: false,
          plannedGameId: null,
          pending: false,
        },
      ],
      linkedGameIds: [],
      linkedTitles: [],
      scannedAt: new Date().toISOString(),
      unreadableRoots: [],
    };
    ipcMain.removeHandler('scan:getFolders');
    ipcMain.handle('scan:getFolders', () => ['C:\\Visual Games']);
    ipcMain.removeHandler('scan:cached');
    ipcMain.handle('scan:cached', () => report);
    ipcMain.removeHandler('scan:run');
    ipcMain.handle('scan:run', () => report);
  });
};

test('in «Did you mean…» each title sits whole under its cover, not on it', async () => {
  const launched = await launchAfterplay({ games: USABILITY_SEED });
  const { app, window, sandbox } = launched;
  try {
    await scanWithSuggestions(app);
    for (const [width, height] of SIZES) {
      await setSize(launched, width, height);
      await window.getByRole('button', { name: 'Add game' }).first().click();
      const dialog = window.getByRole('dialog');
      await dialog.getByRole('tab', { name: 'Scan your folders' }).click();
      await dialog.getByRole('button', { name: /Cinder and Oak/ }).click();
      const group = dialog.getByRole('group', { name: 'Did you mean…' });
      await expect(group).toBeVisible();
      const cards = group.locator('[data-match-card]');
      await expect(cards).toHaveCount(5);
      for (let index = 0; index < 5; index++) {
        const card = cards.nth(index);
        const cover = await box(card.locator('[data-match-cover]'));
        const title = card.locator('[data-match-title]');
        const titleBox = await box(title);
        expect(titleBox.y).toBeGreaterThanOrEqual(cover.y + cover.h - 0.5);
        // Entero: ni recortado ni con puntos suspensivos.
        expect(
          await title.evaluate(
            (el) => el.scrollHeight <= el.clientHeight + 1 && getComputedStyle(el).webkitLineClamp,
          ),
        ).toBe('none');
      }
      await group.scrollIntoViewIfNeeded();
      await shot(window, 'did-you-mean', width, height);
      await window.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// STA-H1: un mes con más juegos de los que caben en la fila.
const monthAgo = new Date();
monthAgo.setDate(1);
monthAgo.setMonth(monthAgo.getMonth() - 2);
const busyMonth: SeedGame[] = Array.from({ length: 11 }, (_, index) => ({
  title: `Mosaic ${['Hearthstone', 'Warfare', 'Fragments of the Mountain', 'Zombies', 'Lantern', 'Saltmarsh', 'Quill', 'Ember', 'Moth', 'Atlas', 'Cinder'][index]}`,
  releaseYear: 2020,
  playthroughs: [
    {
      events: [{ type: 'started', at: new Date(monthAgo.getTime() + index * 3_600_000) }],
      sessions: [
        {
          at: new Date(monthAgo.getFullYear(), monthAgo.getMonth(), 3 + index, 20),
          hours: 11 - index,
        },
      ],
    },
  ],
}));

test('a Journey month with more games than fit says how many more and opens them all', async () => {
  const launched = await launchAfterplay({ games: busyMonth });
  const { app, window, sandbox } = launched;
  try {
    await goTo(window, '/stats?tab=journey');
    for (const [width, height] of SIZES) {
      await setSize(launched, width, height);
      const page = window.locator('[data-month-key]').first();
      await page.scrollIntoViewIfNeeded();
      const more = page.locator('[data-mosaic-more]:visible');
      await expect(more).toHaveCount(1);
      const hidden = Number(await more.getAttribute('data-mosaic-more'));
      const shown = await page.locator('[data-hover-mark]:visible').count();
      expect(shown + hidden).toBe(11);
      await expect(more).toContainText(`+${hidden}`);
      // Ningún título visible se parte por la mitad de una palabra.
      await shot(window, 'journey-mosaic', width, height);
      await more.click();
      const grid = page.locator('[data-mosaic-expanded]');
      await expect(grid.locator('[data-hover-mark]')).toHaveCount(11);
      await shot(window, 'journey-mosaic-open', width, height);
      await grid.getByRole('button', { name: 'Show fewer' }).click();
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

test('the status card hint sits on its own line above the buttons', async () => {
  const launched = await launchAfterplay({
    games: [{ title: 'Hint Mothlight', releaseYear: 2017, genres: ['Indie'] }],
  });
  const { app, window, sandbox } = launched;
  try {
    await goTo(window, `/games/${gameIdOf(sandbox, 'Hint Mothlight')}`);
    for (const [width, height] of SIZES) {
      await setSize(launched, width, height);
      await window.locator('[data-status-control="header"]').click();
      const hint = window.locator('[data-status-hint]');
      await expect(hint).toBeVisible();
      await window.waitForTimeout(400);
      // Una línea a su tamaño, encima de los botones y no a su lado.
      const rect = await box(hint);
      expect(rect.h).toBeLessThanOrEqual(24);
      const cancel = await box(window.getByRole('button', { name: 'Cancel', exact: true }).last());
      expect(cancel.y).toBeGreaterThanOrEqual(rect.y + rect.h - 1);
      await shot(window, 'status-hint', width, height);
      await window.keyboard.press('Escape');
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

test('the note slip on Home fits its whole placeholder at every width', async ({ afterplay }) => {
  const { window } = afterplay;
  await goTo(window, '/home');
  for (const [width, height] of [...SIZES, [1220, 700] as const]) {
    await setSize(afterplay, width, height);
    const input = window.locator('[data-slip] input[type="text"]').first();
    if ((await input.count()) > 0 && (await input.isVisible())) {
      // Lo que mide el texto de ejemplo con la letra del campo, frente a su ancho útil.
      const fit = await input.evaluate((el) => {
        const field = el as HTMLInputElement;
        const css = getComputedStyle(field);
        const context = document.createElement('canvas').getContext('2d');
        if (!context) return { text: 0, room: 0 };
        context.font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
        return {
          text: Math.ceil(context.measureText(field.placeholder).width),
          room: field.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight),
        };
      });
      expect(fit.text, `${width}×${height}`).toBeLessThanOrEqual(fit.room);
    }
    await shot(window, 'home-slip', width, height);
  }
});

// STA-H2: el enlace al mes en curso llega a su página viva, no al año de debajo.
test('a link to the current month lands on its live page', async () => {
  const now = new Date();
  const earlier = new Date(now.getFullYear(), now.getMonth() - 3, 10, 20);
  const today = new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - 1), 20);
  const games: SeedGame[] = [
    {
      title: 'Live Month Lantern',
      playthroughs: [
        {
          events: [{ type: 'started', at: earlier }],
          sessions: [
            { at: earlier, hours: 2 },
            { at: today, hours: 1 },
          ],
        },
      ],
    },
    ...busyMonth.slice(0, 4),
  ];
  const launched = await launchAfterplay({ games });
  const { app, window, sandbox } = launched;
  try {
    await setSize(launched, 1000, 700);
    const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    await window.evaluate((month) => {
      globalThis.location.hash = `#/stats?view=journey&month=${month}`;
    }, key);
    const live = window.locator('[data-live-month]');
    await expect(live).toBeInViewport({ ratio: 0.3 });
    await shot(window, 'journey-current-month', 1000, 700);
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

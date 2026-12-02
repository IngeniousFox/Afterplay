import type { Locator, Page } from '@playwright/test';
import { formatHours } from '../src/shared/format';
import { playDayOf } from '../src/shared/playDay';
import type { SeedGame } from './sandbox';
import { expect, gameIdOf, launchAfterplay, test, type LaunchedApp } from './fixtures';

// LAS PANTALLAS DEL MODO TV CONTRA LO QUE DICE EL ESCRITORIO (26-tv-hallazgos):
//
//   · TV-H10 / TV-H12: «Play» de TV es el Play del escritorio — abre la sesión
//     al pulsar, sin esperar a que el watcher vea el proceso, y un fallo se
//     dice con las palabras de la ficha de escritorio.
//   · TV-H8: el hero y la ficha de TV cuentan las mismas sesiones con un juego
//     en marcha (la abierta incluida).
//   · TV-H2: volver de una ficha abierta desde «Your library» deja el foco en
//     esa estantería, no en la copia del mismo juego de «Playing».
//   · TV-H3: la página de un mes del Journey de TV enseña una carátula por
//     juego y las cifras del mes (las de Home de TV), diciendo lo escrito a mano.
//
// NADA SE LANZA DE VERDAD: `games:launchExecutable` se dobla en el main (la
// respuesta que daría Windows), y el resto es real (main, SQLite, watcher).
// Ninguna cifra depende de la hora: las sesiones se siembran días atrás, en
// fechas fijas o al principio del día de juego en curso (06:00).

const now = new Date();
const daysAgo = (days: number, hour = 20): Date =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, hour, 0, 0);
const ADDED = new Date(2023, 0, 1, 12);

// Harbor Lights es el protagonista (lo último jugado); Marsh Song está en
// «Playing» y, por horas, también la primera de «Your library».
const tvLibrary = (): SeedGame[] => [
  {
    title: 'Harbor Lights',
    addedAt: ADDED,
    playthroughs: [
      {
        events: [{ type: 'started', at: daysAgo(20), precision: 'datetime' }],
        sessions: [
          { at: daysAgo(8), hours: 1 },
          { at: daysAgo(4), hours: 1 },
          { at: daysAgo(1), hours: 1 },
        ],
      },
    ],
  },
  {
    title: 'Marsh Song',
    addedAt: ADDED,
    playthroughs: [
      {
        events: [{ type: 'started', at: daysAgo(30), precision: 'datetime' }],
        sessions: [
          { at: daysAgo(12), hours: 6 },
          { at: daysAgo(3), hours: 6 },
        ],
      },
    ],
  },
  {
    title: 'Copper Canyon',
    addedAt: ADDED,
    // Los tiempos de «Twin» en la prueba (TV-H7): + Extras y 100% iguales.
    hltb: { main: 4, extras: 8, completionist: 8 },
    playthroughs: [
      {
        events: [{ type: 'started', at: daysAgo(40), precision: 'datetime' }],
        sessions: [{ at: daysAgo(5), hours: 2 }],
      },
    ],
  },
  {
    title: 'Quiet Valley',
    addedAt: ADDED,
    playthroughs: [
      {
        manualHours: 9,
        events: [
          { type: 'started', at: new Date(2024, 4, 1, 20), precision: 'day' },
          { type: 'completed', at: new Date(2024, 4, 20, 20), precision: 'datetime' },
        ],
      },
    ],
  },
];

const withApp = async (
  games: SeedGame[],
  run: (launched: LaunchedApp) => Promise<void>,
): Promise<void> => {
  const launched = await launchAfterplay({ games });
  try {
    await run(launched);
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
};

const enterTv = async (window: Page): Promise<void> => {
  await window.evaluate(() => globalThis.api.window.bigPicture.enter());
  await expect(window.getByText('Your library', { exact: true })).toBeVisible({ timeout: 20_000 });
};

const goToHash = async (window: Page, hash: string): Promise<void> => {
  await window.evaluate((target) => {
    globalThis.location.hash = target;
  }, hash);
  await window.waitForFunction((target) => globalThis.location.hash === target, hash);
};

const isLive = (window: Page, title: string): Promise<boolean> =>
  window.evaluate(
    (name) =>
      globalThis.api.games
        .getAll()
        .then((games) => games.find((game) => game.title === name)?.isLive === true),
    title,
  );

const setExe = (window: Page, id: string, path: string): Promise<unknown> =>
  window.evaluate(
    ({ gameId, exe }) => globalThis.api.games.update(gameId as never, { executablePath: exe }),
    { gameId: id, exe: path },
  );

// La respuesta de Windows al lanzar, doblada en el main.
const stubLaunch = async (
  launched: LaunchedApp,
  result: { ok: true } | { ok: false; reason: 'missing' },
): Promise<void> => {
  await launched.app.evaluate(({ ipcMain }, answer) => {
    ipcMain.removeHandler('games:launchExecutable');
    ipcMain.handle('games:launchExecutable', () => answer);
  }, result);
};

const tvFocusedShelf = (window: Page): Promise<{ shelf: string | null; label: string | null }> =>
  window.evaluate(() => {
    const focused = document.querySelector<HTMLElement>('[data-tv-fx-focus]');
    return {
      shelf: focused?.closest('[data-tv-shelf]')?.getAttribute('data-tv-shelf') ?? null,
      label: focused?.getAttribute('aria-label') ?? null,
    };
  });

const tickerValues = (scope: Locator): Promise<string[]> =>
  scope
    .locator('[data-value]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-value') ?? ''));

test.describe('Modo TV — pantallas', () => {
  test('TV-H10, TV-H12: Play opens the session at once, and a failure uses the desk words', async () => {
    await withApp(tvLibrary(), async (launched) => {
      const { window, sandbox } = launched;
      const harbor = gameIdOf(sandbox, 'Harbor Lights');
      const copper = gameIdOf(sandbox, 'Copper Canyon');
      const marsh = gameIdOf(sandbox, 'Marsh Song');
      for (const id of [harbor, copper, marsh])
        await setExe(window, id, `C:\\Games\\Not Really\\${id}.exe`);
      await stubLaunch(launched, { ok: true });
      await window.reload();
      await window.getByRole('link', { name: 'Home', exact: true }).waitFor();
      await enterTv(window);

      // El hero: la sesión se abre al pulsar (el watcher no verá nunca un
      // proceso: sin el Play del escritorio, no habría sesión).
      await window.getByRole('button', { name: 'Play', exact: true }).click();
      await expect.poll(() => isLive(window, 'Harbor Lights'), { timeout: 3_000 }).toBe(true);
      await expect(window.getByText('Playing now', { exact: true }).first()).toBeVisible();

      // La ficha de TV: lo mismo.
      await goToHash(window, `#/tv/game/${copper}`);
      await window.getByRole('button', { name: 'Play', exact: true }).click();
      await expect.poll(() => isLive(window, 'Copper Canyon'), { timeout: 3_000 }).toBe(true);
      // Con el juego en marcha el botón de lanzar es el estado en vivo.
      await expect(window.getByRole('button', { name: 'Play', exact: true })).toHaveCount(0);

      // Un Play que no arranca: la frase de la ficha de escritorio, y sin sesión.
      await stubLaunch(launched, { ok: false, reason: 'missing' });
      await goToHash(window, `#/tv/game/${marsh}`);
      await window.getByRole('button', { name: 'Play', exact: true }).click();
      await expect(
        window.getByText(
          'Couldn’t find the executable. It may have been moved or uninstalled. Check the path in Edit.',
        ),
      ).toBeVisible();
      await expect(window.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
      expect(await isLive(window, 'Marsh Song')).toBe(false);
    });
  });

  test('TV-H8: the hero and the TV game page count the open session alike', async () => {
    await withApp(tvLibrary(), async (launched) => {
      const { window, sandbox } = launched;
      const harbor = gameIdOf(sandbox, 'Harbor Lights');
      const session = await window.evaluate(
        (id) => globalThis.api.sessions.startForGame(id as never),
        harbor,
      );
      expect(session).not.toBeNull();
      await enterTv(window);

      // Tres cerradas y la abierta.
      await expect(window.getByText(/· 4 sessions$/)).toBeVisible();
      await goToHash(window, `#/tv/game/${harbor}`);
      // La pestaña «Sessions» con su recuento, y la cifra del Overview.
      await expect(window.getByRole('button', { name: /^Sessions\s*4$/ })).toBeVisible();
      await expect
        .poll(() =>
          window.evaluate(() => {
            const label = Array.from(document.querySelectorAll('span')).find(
              (span) =>
                span.textContent?.trim() === 'Sessions' &&
                span.previousElementSibling?.querySelector('[data-value]'),
            );
            return (
              label?.previousElementSibling
                ?.querySelector('[data-value]')
                ?.getAttribute('data-value') ?? null
            );
          }),
        )
        .toBe('4');
    });
  });

  test('TV-H7: How long to beat merges tiers with the same hours instead of stacking them', async () => {
    await withApp(tvLibrary(), async (launched) => {
      const { window, sandbox } = launched;
      await enterTv(window);
      await goToHash(window, `#/tv/game/${gameIdOf(sandbox, 'Copper Canyon')}`);
      const marks = window.locator('[data-hltb-mark]');
      await expect(marks).toHaveCount(2);
      await expect(marks.nth(1)).toContainText('+ Extras · 100%');
      // Ninguna etiqueta pisa a otra.
      const boxes = await marks.evaluateAll((nodes) =>
        nodes.map((node) => {
          const box = node.getBoundingClientRect();
          return { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
        }),
      );
      for (let a = 0; a < boxes.length; a++)
        for (let b = a + 1; b < boxes.length; b++) {
          const overlap =
            boxes[a].left < boxes[b].right &&
            boxes[b].left < boxes[a].right &&
            boxes[a].top < boxes[b].bottom &&
            boxes[b].top < boxes[a].bottom;
          expect(overlap, `marks ${a} and ${b}`).toBe(false);
        }
    });
  });

  test('TV-H2: back from a game opened in Your library focuses that shelf, not Playing', async () => {
    await withApp(tvLibrary(), async (launched) => {
      const { window } = launched;
      await enterTv(window);

      // Marsh Song está en las dos estanterías.
      const playingCopy = window.locator('[data-tv-shelf="playing"] [aria-label^="Marsh Song."]');
      const libraryCopy = window.locator('[data-tv-shelf="library"] [aria-label^="Marsh Song."]');
      await expect(playingCopy).toHaveCount(1);
      await expect(libraryCopy).toHaveCount(1);

      await libraryCopy.click();
      await expect(window.getByRole('heading', { name: 'Marsh Song' })).toBeVisible();
      await window.getByRole('button', { name: 'Back', exact: true }).click();
      await expect(window.getByText('Your library', { exact: true })).toBeVisible();

      await expect
        .poll(() => tvFocusedShelf(window), { timeout: 5_000 })
        .toEqual({ shelf: 'library', label: expect.stringMatching(/^Marsh Song\./) });
    });
  });

  test('TV-H3: a Journey month page shows one cover per game and the month figures', async () => {
    // Marzo de 2024: Marsh Song tres veces (dos con sesiones, una con 3 h
    // escritas a mano) y Twin una vez. Cuatro playthroughs, dos juegos.
    const march = (day: number, hour = 20): Date => new Date(2024, 2, day, hour);
    const games: SeedGame[] = [
      {
        title: 'Marsh Song',
        addedAt: ADDED,
        playthroughs: [
          {
            events: [
              { type: 'started', at: march(2), precision: 'datetime' },
              { type: 'completed', at: march(5, 23), precision: 'datetime' },
            ],
            sessions: [
              { at: march(2), hours: 2 },
              { at: march(4), hours: 1 },
            ],
          },
          {
            events: [
              { type: 'started', at: march(10), precision: 'datetime' },
              { type: 'completed', at: march(12, 23), precision: 'datetime' },
            ],
            sessions: [{ at: march(10), hours: 1 }],
          },
          {
            manualHours: 3,
            events: [
              { type: 'started', at: march(20), precision: 'day' },
              { type: 'completed', at: march(25), precision: 'datetime' },
            ],
          },
        ],
      },
      {
        title: 'Twin',
        addedAt: ADDED,
        playthroughs: [
          {
            events: [
              { type: 'started', at: march(15), precision: 'datetime' },
              { type: 'completed', at: march(16, 23), precision: 'datetime' },
            ],
            sessions: [{ at: march(15), hours: 1 }],
          },
        ],
      },
    ];
    await withApp(games, async (launched) => {
      const { window } = launched;
      await enterTv(window);
      await goToHash(window, '#/tv/journey');
      // Cubierta, 2024, marzo de 2024.
      await window.getByRole('button', { name: 'Next page' }).click();
      await window.getByRole('button', { name: 'Next page' }).click();
      await expect(window.getByRole('heading', { name: /March/ })).toBeVisible();

      await expect(window.locator('[data-journey-cover]')).toHaveCount(2);
      const figures = window.locator('[data-tv-month-figures]');
      // 5 h medidas + 3 h a mano, 4 sesiones, 2 juegos.
      await expect.poll(() => tickerValues(figures)).toEqual([formatHours(8), '4', '2']);
      await expect(figures).toContainText('incl. 3h logged by hand');
    });
  });

  test('TV-H3: TV Home counts the month like the Journey, and says what was logged by hand', async () => {
    // Todo al principio del día de juego en curso (06:00): siempre en el mes
    // de juego de ahora y nunca en el futuro, sea la hora que sea.
    const today = playDayOf(now);
    const dayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 6, 0, 0);
    const games: SeedGame[] = [
      {
        title: 'Harbor Lights',
        addedAt: ADDED,
        playthroughs: [
          {
            events: [{ type: 'started', at: dayStart, precision: 'datetime' }],
            sessions: [{ at: dayStart, hours: 0.5 }],
          },
        ],
      },
      {
        title: 'Celeste 64',
        addedAt: ADDED,
        playthroughs: [
          {
            manualHours: 3,
            events: [
              { type: 'started', at: dayStart, precision: 'day' },
              { type: 'completed', at: dayStart, precision: 'datetime' },
            ],
          },
        ],
      },
    ];
    await withApp(games, async (launched) => {
      const { window } = launched;
      await enterTv(window);
      const month = window.locator('[data-tv-month]');
      const name = today.toLocaleDateString('en-US', { month: 'long' });
      await expect(month).toContainText(`${name} so far`);
      // 30 min medidos + 3 h a mano, 1 sesión, 2 juegos.
      await expect.poll(() => tickerValues(month)).toEqual([formatHours(3.5), '1', '2']);
      await expect(month).toContainText('incl. 3h logged by hand');
    });
  });
});

import { expect, gameIdOf, goTo, launchAfterplay, test } from './fixtures';
import type { SeedGame } from './sandbox';
import type { GameId } from '../src/shared/entityIds';

// TIEMPO CON MANDO (`sessions.controllerSec`, AFTERPLAY-2.0.md §10.9): la
// pieza «Controller or keyboard» de Overview › When you played, la fila de
// Compare, la línea de la ficha y el icono del diario. Con sesiones medidas
// para el mando salen; sin ellas, la pieza es una línea y lo demás no está.
// Datos sintéticos, nada personal.

const now = new Date();
const thisYear = now.getFullYear();
const daysAgo = (days: number, hour = 20): Date =>
  new Date(thisYear, now.getMonth(), now.getDate() - days, hour);
const lastYear = (day: number): Date => new Date(thisYear - 1, 5, day, 21);

const CARD = '[data-insight="when-you-played.controller"]';

// Este año: cuatro sesiones de una hora con el dato (90 %, 80 %, 20 %, 70 %
// con mando → 65 %) y dos de antes del dato. El año pasado: cinco con el dato
// al 10 %, para la fila de Compare.
const library = (): SeedGame[] => [
  {
    title: 'Pad Game',
    playthroughs: [
      {
        events: [{ type: 'started', at: lastYear(1), precision: 'day' }],
        sessions: [
          ...[1, 3, 5, 7, 9].map((day) => ({ at: lastYear(day), hours: 1, controllerShare: 0.1 })),
          { at: daysAgo(30), hours: 1 },
          { at: daysAgo(25), hours: 1 },
          { at: daysAgo(9), hours: 1, controllerShare: 0.9 },
          { at: daysAgo(7), hours: 1, controllerShare: 0.8 },
          { at: daysAgo(5), hours: 1, controllerShare: 0.2 },
          { at: daysAgo(3), hours: 1, controllerShare: 0.7 },
        ],
      },
    ],
  },
];

test('con sesiones medidas para el mando, la pieza, la fila, la línea y el icono', async () => {
  const launched = await launchAfterplay({ games: library() });
  try {
    const { window, sandbox } = launched;
    await window.emulateMedia({ reducedMotion: 'reduce' });

    // Overview › When you played, del año en curso: 65 % con mando.
    await goTo(window, '/stats');
    await window.getByRole('button', { name: String(thisYear), exact: true }).click();
    const card = window.locator(CARD);
    await expect(card).toHaveAttribute('data-insight-state', 'ready');
    await expect(card).toContainText('65%');
    await expect(card).toContainText('of your measured time in');
    await expect(card).toContainText('Keyboard and mouse');
    await expect(card).toContainText('n = 4');

    // Compare: los dos años tienen el dato → una fila más.
    await goTo(window, '/stats?tab=compare');
    const row = window.locator('[data-insight="compare.metrics"] [data-metric="controllerShare"]');
    await expect(row).toBeVisible();
    await expect(row).toContainText('Controller time');
    await expect(row).toContainText('10% → 65%');

    // La ficha: 4 + 5 sesiones con el dato, (2,6 + 0,5) h de 9 → 34 % con mando.
    const id = gameIdOf(sandbox, 'Pad Game') as GameId;
    await goTo(window, `/games/${id}`);
    await expect(window.locator('.afterplay-detail-controller')).toHaveText(
      'Mostly on keyboard and mouse: 66%',
    );

    // Sus luces (la parte Sessions de la página): la marca en las tres sesiones
    // de la temporada de cerca con más de la mitad con mando.
    await window.locator('[data-detail-anchors] [data-anchor="sessions"]').click();
    const sessions = window.locator('#game-section-sessions');
    await expect(sessions.locator('[data-game-lights]')).toBeVisible();
    await expect(sessions.locator('.afterplay-session-controller')).toHaveCount(3);
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
});

test('sin el dato, la pieza es una línea y no hay línea en la ficha', async () => {
  const launched = await launchAfterplay({
    games: [
      {
        title: 'Old Game',
        playthroughs: [{ sessions: [1, 2, 3, 4].map((d) => ({ at: daysAgo(d), hours: 1 })) }],
      },
    ],
  });
  try {
    const { window, sandbox } = launched;
    await goTo(window, '/stats');
    const line = window.locator(CARD);
    await expect(line).toHaveAttribute('data-insight-state', 'insufficient');
    await expect(line).toHaveClass(/afterplay-insight-line/);
    await expect(line).toContainText('No sessions measured for controller use yet');

    const id = gameIdOf(sandbox, 'Old Game') as GameId;
    await goTo(window, `/games/${id}`);
    await expect(window.locator('[data-detail-anchors]')).toBeVisible();
    await expect(window.locator('.afterplay-detail-controller')).toHaveCount(0);
    await window.locator('[data-detail-anchors] [data-anchor="sessions"]').click();
    const sessions = window.locator('#game-section-sessions');
    await expect(sessions.locator('[data-game-lights] [data-session]').first()).toBeVisible();
    await expect(sessions.locator('.afterplay-session-controller')).toHaveCount(0);
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
});

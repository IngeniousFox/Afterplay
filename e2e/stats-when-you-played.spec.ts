import { expect, goTo, launchAfterplay, test } from './fixtures';
import type { SeedGame } from './sandbox';

// OVERVIEW › «WHEN YOU PLAYED»: las tarjetas A8, A1, A5, A3 y H5 salen
// enteras (`ready`) con muestra suficiente y se reducen a UNA línea
// (`insufficient`) sin ella. Datos sintéticos, nada personal.

const CARDS = [
  'when-you-played.achievement-clock',
  'when-you-played.hour-map',
  'when-you-played.consistency',
  'when-you-played.focus',
  'when-you-played.memorable-days',
];

// 30 sesiones medidas cada tres días desde julio de 2026 (13 semanas, 30 días
// activos) repartidas entre dos juegos, y 60 logros con fecha fiable.
const richLibrary = (): SeedGame[] =>
  [0, 1].map((gameIndex) => ({
    title: `Clock Game ${gameIndex + 1}`,
    achievements: gameIndex === 0 ? { total: 60, unlocked: 60 } : undefined,
    playthroughs: [
      {
        events: [{ type: 'started', at: new Date(2026, 6, 6), precision: 'day' }],
        sessions: Array.from({ length: 15 }, (_, n) => ({
          at: new Date(2026, 6, 6 + (n * 2 + gameIndex) * 3, 20 + (n % 3)),
          hours: 1 + (n % 4) * 0.5,
        })),
      },
    ],
  }));

const card = (id: string): string => `[data-insight="${id}"]`;

test('con muestra suficiente, las cinco tarjetas salen enteras', async () => {
  const launched = await launchAfterplay({ games: richLibrary() });
  try {
    const { window } = launched;
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await goTo(window, '/stats');
    for (const id of CARDS)
      await expect(window.locator(card(id))).toHaveAttribute('data-insight-state', 'ready');

    // Las dos rejillas tienen sus 7 × 24 celdas y su franja destacada.
    const hourMap = window.locator(card('when-you-played.hour-map'));
    await expect(hourMap.locator('.afterplay-hour-cell')).toHaveCount(168);
    await expect(hourMap.locator('.afterplay-hour-peak')).toHaveCount(1);
    await expect(hourMap.locator('.afterplay-insight-coverage')).toHaveText(
      /^Measured sessions only, since /,
    );
    await expect(
      window
        .locator(card('when-you-played.achievement-clock'))
        .locator('.afterplay-insight-coverage'),
    ).toHaveText('Reconstructed from achievement unlock times');

    // H5: tres días, cada uno enlaza con Sessions en ese día.
    const days = window.locator(card('when-you-played.memorable-days')).locator('li a');
    await expect(days).toHaveCount(3);
    await expect(days.first()).toHaveAttribute('href', /#\/sessions\?day=2026-\d\d-\d\d$/);

    // El desglose de A1 lista los dos juegos.
    await hourMap.getByRole('button', { name: 'See the games' }).click();
    await expect(window.getByText('Games on your hour map')).toBeVisible();
    const list = window.getByRole('list', { name: 'Games on your hour map' });
    await expect(list.getByRole('listitem')).toHaveCount(2);
    await expect(list).toContainText('Clock Game 1');
    await window.keyboard.press('Escape');

    // Con el año 2026 (todo el sembrado es de 2026) siguen enteras.
    await window.getByRole('button', { name: '2026', exact: true }).click();
    for (const id of CARDS)
      await expect(window.locator(card(id))).toHaveAttribute('data-insight-state', 'ready');
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
});

test('sin muestra, cada tarjeta es una línea', async () => {
  const launched = await launchAfterplay({
    games: [
      {
        title: 'Quiet Game',
        playthroughs: [
          {
            manualHours: 40,
            events: [{ type: 'started', at: new Date(2019, 2, 1), precision: 'day' }],
            sessions: [{ at: new Date(2026, 7, 2, 21), hours: 1 }],
          },
        ],
      },
    ],
  });
  try {
    const { window } = launched;
    await goTo(window, '/stats');
    for (const id of CARDS) {
      const line = window.locator(card(id));
      await expect(line).toHaveAttribute('data-insight-state', 'insufficient');
      await expect(line).toHaveClass(/afterplay-insight-line/);
    }
    await expect(window.locator(card('when-you-played.hour-map'))).toContainText(
      'Needs 19 more measured sessions to show this.',
    );
    await expect(window.locator('.afterplay-hour-cell')).toHaveCount(0);
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
});

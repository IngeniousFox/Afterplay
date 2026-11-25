import type { Locator, Page } from '@playwright/test';
import { expect, goTo, launchAfterplay, test } from './fixtures';
import type { SeedGame } from './sandbox';
import { whatYouPlayedAfterSeed, whatYouPlayedLibrary } from './whatYouPlayedFixture';

// EL HOVER DE LAS GRÁFICAS DE OVERVIEW (y de las piezas compartidas que
// pinta: la vitrina de logros del año, la cosecha de You › The cabinet).
//
// Todas se comportan como la de referencia («The value of each purchase»):
// al señalar un dato sale una ficha flotante (`[data-chart-tip]`) dentro de
// la tarjeta y NADA se mueve: ni la gráfica, ni la tarjeta, ni su alto. Este
// spec pasa el ratón por cada gráfica con datos sembrados y lo comprueba.
//
// La biblioteca es la sintética de «What you played» (etiquetas, plataformas,
// gasto, un portátil con sesiones) con logros fechados en un juego medido
// para el reloj de logros y la vitrina. Nada personal.

const library = (): SeedGame[] =>
  whatYouPlayedLibrary().map((game) =>
    game.title === 'Measured Run 1' ? { ...game, achievements: { total: 60, unlocked: 60 } } : game,
  );

type Box = { x: number; y: number; width: number; height: number };

const boxOf = async (locator: Locator): Promise<Box> => {
  const box = await locator.boundingBox();
  if (!box) throw new Error('sin caja: el elemento no se ve');
  return box;
};

const expectSameBox = (after: Box, before: Box, what: string): void => {
  expect(Math.abs(after.x - before.x), `${what}: x`).toBeLessThan(0.5);
  expect(Math.abs(after.y - before.y), `${what}: y`).toBeLessThan(0.5);
  expect(Math.abs(after.height - before.height), `${what}: alto`).toBeLessThan(0.5);
};

/**
 * Pasa el ratón por `chart` en dos pasos (fracciones de su caja) y comprueba
 * que la ficha sale dentro de `card` y que ni la gráfica ni la tarjeta se
 * han movido ni cambiado de alto.
 */
const hoverKeepsStill = async (
  page: Page,
  name: string,
  card: Locator,
  chart: Locator,
  points: readonly [readonly [number, number], readonly [number, number]] = [
    [0.3, 0.55],
    [0.62, 0.55],
  ],
): Promise<void> => {
  await card.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  // Fuera de cualquier gráfica antes de medir, y con la página quieta (las
  // tarjetas de arriba terminan de cargar): dos medidas iguales seguidas.
  await page.mouse.move(2, 2);
  await expect
    .poll(
      async () => {
        const first = [await boxOf(card), await boxOf(chart)];
        await page.waitForTimeout(400);
        const second = [await boxOf(card), await boxOf(chart)];
        return first.reduce(
          (sum, box, index) =>
            sum + Math.abs(box.y - second[index].y) + Math.abs(box.height - second[index].height),
          0,
        );
      },
      { message: `${name}: la página no se queda quieta` },
    )
    .toBeLessThan(0.1);
  const cardBefore = await boxOf(card);
  const chartBefore = await boxOf(chart);
  for (const [fx, fy] of points) {
    await page.mouse.move(
      chartBefore.x + chartBefore.width * fx,
      chartBefore.y + chartBefore.height * fy,
      {
        steps: 4,
      },
    );
  }
  const tip = card.locator('[data-chart-tip]');
  await expect(tip, `${name}: ficha`).toBeVisible();
  const tipBox = await boxOf(tip);
  const cardAfter = await boxOf(card);
  expect(tipBox.x, `${name}: ficha dentro (izquierda)`).toBeGreaterThanOrEqual(cardAfter.x - 1);
  expect(tipBox.y, `${name}: ficha dentro (arriba)`).toBeGreaterThanOrEqual(cardAfter.y - 1);
  expect(tipBox.x + tipBox.width, `${name}: ficha dentro (derecha)`).toBeLessThanOrEqual(
    cardAfter.x + cardAfter.width + 1,
  );
  expect(tipBox.y + tipBox.height, `${name}: ficha dentro (abajo)`).toBeLessThanOrEqual(
    cardAfter.y + cardAfter.height + 1,
  );
  expectSameBox(cardAfter, cardBefore, `${name}: tarjeta`);
  expectSameBox(await boxOf(chart), chartBefore, `${name}: gráfica`);
  // Al salir, la ficha se va.
  await page.mouse.move(2, 2);
  await expect(tip, `${name}: la ficha se va`).toHaveCount(0);
};

const insight = (page: Page, id: string): Locator => page.locator(`[data-insight="${id}"]`);
const statCard = (page: Page, inner: string): Locator =>
  page.locator('.afterplay-stat-card').filter({ has: page.locator(inner) });

test('Overview: cada gráfica enseña su ficha sin mover nada', async () => {
  test.setTimeout(240_000);
  const launched = await launchAfterplay({
    games: library(),
    afterSeed: whatYouPlayedAfterSeed,
  });
  try {
    const { window: page } = launched;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await goTo(page, '/stats');
    await expect(page.locator('.afterplay-stats-hero')).toBeVisible();

    // ── When you played (All time) ──
    for (const id of [
      'when-you-played.achievement-clock',
      'when-you-played.hour-map',
      'when-you-played.focus',
    ])
      await expect(insight(page, id)).toHaveAttribute('data-insight-state', 'ready');

    await hoverKeepsStill(
      page,
      'Activity',
      statCard(page, '.afterplay-heat-cell'),
      page.locator('.afterplay-heat-cell').first().locator('xpath=../..'),
    );
    for (const id of ['when-you-played.achievement-clock', 'when-you-played.hour-map']) {
      const card = insight(page, id);
      await hoverKeepsStill(page, id, card, card.locator('.afterplay-hour-grid'));
    }
    const focus = insight(page, 'when-you-played.focus');
    await hoverKeepsStill(page, 'A3', focus, focus.locator('.afterplay-focus-strip'), [
      [0.2, 0.5],
      [0.7, 0.5],
    ]);
    const consistency = insight(page, 'when-you-played.consistency');
    await expect(consistency).toHaveAttribute('data-insight-state', 'ready');
    await hoverKeepsStill(
      page,
      'A5',
      consistency,
      consistency.locator('.afterplay-consistency-chart'),
    );

    const categories = page.locator('.afterplay-category-card');
    await expect(categories).toHaveCount(3);
    for (const index of [0, 1, 2]) {
      const card = categories.nth(index);
      await hoverKeepsStill(
        page,
        `barras ${index}`,
        card,
        card.locator('.afterplay-category-stage'),
      );
      // La línea de lectura sigue diciendo el pico.
      await expect(card.locator('.afterplay-category-focus')).toContainText('Peak');
    }

    const sessionLength = page.locator('.afterplay-session-length-card');
    await hoverKeepsStill(
      page,
      'Session length',
      sessionLength,
      sessionLength.locator('.afterplay-session-stage'),
    );

    // ── What you played (All time) ──
    const status = statCard(page, '.afterplay-status-strip');
    await hoverKeepsStill(page, 'Status', status, status.locator('.afterplay-status-strip'), [
      [0.1, 0.5],
      [0.45, 0.5],
    ]);
    const age = page.locator('.afterplay-age-card');
    // Sobre el anillo: arriba (12 en punto) y a la derecha (3 en punto).
    await hoverKeepsStill(page, 'Game age', age, age.locator('.afterplay-age-orbit-wrap'), [
      [0.5, 0.17],
      [0.85, 0.5],
    ]);
    // Sin el ratón, el centro y la línea de abajo dicen la era más grande.
    await expect(age.locator('.afterplay-age-focus')).toContainText('Biggest era');

    const tags = insight(page, 'what-you-played.tag-fingerprint');
    await expect(tags).toHaveAttribute('data-insight-state', 'ready');
    await hoverKeepsStill(
      page,
      'B1',
      tags,
      tags.getByRole('list', { name: 'Tags you play most' }),
      [
        [0.5, 0.1],
        [0.5, 0.4],
      ],
    );

    const platforms = insight(page, 'what-you-played.platforms');
    await hoverKeepsStill(
      page,
      'F2',
      platforms,
      platforms
        .getByRole('group', { name: 'Playthroughs started per year, by platform' })
        .locator('> div')
        .first(),
    );
    const inGame = insight(page, 'what-you-played.in-game-spend');
    await hoverKeepsStill(
      page,
      'D3',
      inGame,
      inGame
        .getByRole('group', { name: 'Purchases and in-game spend per year' })
        .locator('> div')
        .first(),
    );
    const devices = insight(page, 'what-you-played.devices');
    await hoverKeepsStill(
      page,
      'G1',
      devices.locator('.afterplay-wyp-device').first(),
      devices.locator('[data-band]').first().locator('xpath=..'),
      [
        [0.2, 0.5],
        [0.6, 0.5],
      ],
    );

    // ── Con un año: cambios de estado y la vitrina de logros del año ──
    await page.getByRole('button', { name: '2026', exact: true }).click();
    await hoverKeepsStill(page, 'Status 2026', status, status.locator('.afterplay-status-strip'), [
      [0.1, 0.5],
      [0.45, 0.5],
    ]);
    const months = page.getByTestId('achievement-month-card');
    await hoverKeepsStill(
      page,
      'Unlocks by month',
      months,
      months.locator('.afterplay-month-stage'),
      [
        [0.03, 0.8],
        [0.06, 0.8],
      ],
    );
    const rarity = page
      .locator('div')
      .filter({ has: page.locator('[data-rarity-ring]') })
      .last();
    await hoverKeepsStill(
      page,
      'Rarity split',
      rarity,
      rarity.locator('[data-rarity-ring] > div'),
      [
        [0.5, 0.12],
        [0.88, 0.5],
      ],
    );

    // ── You › The cabinet: la cosecha por año ──
    await goTo(page, '/stats?tab=you');
    const harvest = page.locator('[data-harvest-card]');
    await expect(harvest).toBeVisible();
    await hoverKeepsStill(page, 'Harvest', harvest, harvest.locator('[data-harvest-bar]').first(), [
      [0.3, 0.5],
      [0.6, 0.5],
    ]);
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
});

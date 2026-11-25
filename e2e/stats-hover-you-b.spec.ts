import type { Locator, Page } from '@playwright/test';
import { cabinetLibrary, costsLibrary, seedFeats, seedPurchases } from './costsCabinetFixture';
import { expect, goTo, launchAfterplay, test } from './fixtures';
import { JOURNEY_GAMES, journeyAfterSeed } from './journeyFixture';
import { whatsNextCompareSeed } from './whatsNextCompareSeed';

// EL HOVER COMÚN DE STATS (kit/chartHover), grupo «You B»: What it costs, The
// cabinet, What's next, Compare y el Journey. Para cada gráfica con datos
// sembrados: al señalar un dato sale una ficha flotante (`[data-chart-tip]`)
// dentro de su tarjeta, y NI la gráfica NI la tarjeta se mueven o cambian de
// alto. Era el fallo de origen: una línea encima de la gráfica que cambiaba
// de contenido al señalar y la empujaba unos píxeles.

type Box = { x: number; y: number; width: number; height: number };

const boxOf = async (locator: Locator): Promise<Box> => {
  const box = await locator.boundingBox();
  if (!box) throw new Error('sin caja: el elemento no se ve');
  return box;
};

const expectSameBox = (after: Box, before: Box, what: string): void => {
  for (const key of ['x', 'y', 'width', 'height'] as const)
    expect(Math.abs(after[key] - before[key]), `${what}: ${key}`).toBeLessThan(0.5);
};

/** Espera a que la caja deje de moverse (el desplazamiento y el pintado diferido de la pantalla). */
const settle = async (locator: Locator): Promise<void> => {
  let previous = await boxOf(locator);
  for (let attempt = 0; attempt < 40; attempt++) {
    await locator.page().waitForTimeout(100);
    const current = await boxOf(locator);
    if (Math.abs(current.y - previous.y) < 0.1 && Math.abs(current.height - previous.height) < 0.1)
      return;
    previous = current;
  }
};

/**
 * Señala `target` (o el punto `at` relativo a él) con el ratón en dos pasos y
 * comprueba la ficha y que nada se haya movido. `scope` es donde debe estar la
 * ficha (la tarjeta; el Journey la lleva por portal a todo el documento).
 */
const pointAt = async (
  page: Page,
  {
    card,
    chart,
    target = chart,
    at = { x: 0.5, y: 0.5 },
    tipInCard = true,
  }: {
    card: Locator;
    chart: Locator;
    target?: Locator;
    at?: { x: number; y: number };
    tipInCard?: boolean;
  },
): Promise<void> => {
  await chart.scrollIntoViewIfNeeded();
  // Lejos de cualquier gráfica, para empezar sin nada señalado.
  await page.mouse.move(2, 2);
  await settle(card);
  const cardBefore = await boxOf(card);
  const chartBefore = await boxOf(chart);
  const point = await boxOf(target);
  const x = point.x + point.width * at.x;
  const y = point.y + point.height * at.y;
  await page.mouse.move(x - 5, y - 3);
  await page.mouse.move(x, y);

  const tip = (tipInCard ? card : page).locator('[data-chart-tip]');
  await expect(tip).toHaveCount(1);
  await expect(tip).toBeVisible();
  if (tipInCard) {
    const tipBox = await boxOf(tip);
    expect(tipBox.x).toBeGreaterThanOrEqual(cardBefore.x - 0.5);
    expect(tipBox.y).toBeGreaterThanOrEqual(cardBefore.y - 0.5);
    expect(tipBox.x + tipBox.width).toBeLessThanOrEqual(cardBefore.x + cardBefore.width + 0.5);
    expect(tipBox.y + tipBox.height).toBeLessThanOrEqual(cardBefore.y + cardBefore.height + 0.5);
  }
  expectSameBox(await boxOf(chart), chartBefore, 'la gráfica');
  expectSameBox(await boxOf(card), cardBefore, 'la tarjeta');

  // Al salir, la ficha se va.
  await page.mouse.move(2, 2);
  await expect(tip).toHaveCount(0);
};

const card = (page: Page, id: string): Locator => page.locator(`[data-insight="${id}"]`);
/** El contenedor de las marcas HTML de una gráfica (el que escucha el ratón). */
const marksOf = (scope: Locator): Locator => scope.locator('[data-hover-mark]');
const chartOf = (scope: Locator): Locator =>
  scope.locator('div:has(> [data-hover-mark]), ol:has(> li > button[data-hover-mark])').first();

test('What it costs y The cabinet: cada gráfica señala sin moverse', async () => {
  test.setTimeout(180_000);
  const { app, window, sandbox } = await launchAfterplay({
    games: [...costsLibrary(), ...cabinetLibrary()],
    afterSeed: (ctx, gameIds) => {
      seedPurchases(ctx, gameIds);
      seedFeats(ctx, gameIds);
    },
  });
  try {
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await goTo(window, '/stats?tab=you');
    await expect(window.locator('.afterplay-stats-you-intro')).toBeVisible();

    // D4: el calendario de compras. Su línea «Biggest month» no cambia.
    const calendar = card(window, 'what-it-costs.purchase-calendar');
    await expect(calendar).toHaveAttribute('data-insight-state', 'ready');
    const biggest = await calendar.getByText('Biggest month').locator('..').textContent();
    await pointAt(window, {
      card: calendar,
      chart: chartOf(calendar),
      target: marksOf(calendar).nth(1),
    });
    await calendar.getByRole('group').nth(1).hover();
    await expect(calendar.getByText('Biggest month').locator('..')).toHaveText(biggest ?? '');
    await expect(calendar.getByText('Inspecting')).toHaveCount(0);
    await window.mouse.move(2, 2);

    // B7: el histograma de «From cart to play».
    const cart = card(window, 'what-it-costs.purchase-to-play');
    await pointAt(window, { card: cart, chart: chartOf(cart), target: marksOf(cart).first() });

    // D2: el mosaico de portadas de lo que dejaste.
    const dropped = card(window, 'what-it-costs.dropped-money');
    await pointAt(window, {
      card: dropped,
      chart: chartOf(dropped),
      target: marksOf(dropped).first(),
    });

    // E3: la línea de hazañas. «Rarest of all» no cambia al señalar otro año.
    const feats = card(window, 'cabinet.rarest-per-year');
    const rarest = await feats.getByText('Rarest of all').locator('..').textContent();
    await pointAt(window, {
      card: feats,
      chart: chartOf(feats),
      target: feats.getByRole('button', { name: /^2019: / }),
    });
    await feats.getByRole('button', { name: /^2019: / }).hover();
    await expect(feats.getByText('Rarest of all').locator('..')).toHaveText(rarest ?? '');
    await window.mouse.move(2, 2);

    // E2: la nube de logros por hora (SVG, como la referencia).
    const rate = card(window, 'cabinet.achievement-rate');
    const cloud = rate.getByRole('img');
    await pointAt(window, { card: rate, chart: cloud, target: cloud.locator('circle').first() });
    await expect(rate.locator('title')).toHaveCount(0);

    // E1: los histogramas de cuándo caen los logros (el que tenga muestra).
    const timing = card(window, 'cabinet.achievement-timing');
    await expect(timing).toHaveAttribute('data-insight-state', 'ready');
    const histogram = chartOf(timing);
    await pointAt(window, { card: timing, chart: histogram, target: marksOf(timing).first() });
    // (La vitrina de arriba, AchievementsShowcase, es compartida con Overview
    // y la lleva su grupo.)
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

test("What's next y Compare: cada gráfica señala sin moverse", async () => {
  test.setTimeout(180_000);
  const { app, window, sandbox } = await launchAfterplay(whatsNextCompareSeed());
  try {
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await goTo(window, '/stats?tab=you');

    // H3: la tira de la cola del simulador.
    const whatIf = card(window, 'whats-next.what-if');
    await expect(whatIf).toHaveAttribute('data-insight-state', 'ready');
    await pointAt(window, {
      card: whatIf,
      chart: whatIf.locator('.afterplay-whatif-line'),
      target: marksOf(whatIf).first(),
    });
    await expect(whatIf.locator('.afterplay-whatif-line [title]')).toHaveCount(0);

    // «Everything waiting»: la barra de reparto.
    const waiting = card(window, 'whats-next.waiting');
    await pointAt(window, {
      card: waiting,
      chart: waiting.locator('.afterplay-debt-composition'),
      target: marksOf(waiting).first(),
    });

    // F4: las barras de lo que sigue esperando (siguen siendo botones).
    const still = card(window, 'whats-next.still-waiting');
    await pointAt(window, { card: still, chart: chartOf(still), target: marksOf(still).last() });

    // Compare: las mancuernas (con la fila de mando si la hubiera) y el heatmap.
    await goTo(window, '/stats?tab=compare');
    const metrics = card(window, 'compare.metrics');
    await expect(metrics).toHaveAttribute('data-insight-state', 'ready');
    await pointAt(window, {
      card: metrics,
      chart: metrics.locator('.afterplay-compare-dumbbells'),
      target: metrics.locator('[data-metric]').first(),
      at: { x: 0.6, y: 0.5 },
    });
    const heatmaps = card(window, 'compare.heatmaps');
    await expect(heatmaps).toHaveAttribute('data-insight-state', 'ready');
    const heatmap = heatmaps.getByRole('img').first();
    await pointAt(window, { card: heatmaps, chart: heatmap, at: { x: 0.5, y: 0.5 } });
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

test('Journey: el mosaico del mes y el índice señalan sin moverse', async () => {
  test.setTimeout(180_000);
  const { app, window, sandbox } = await launchAfterplay({
    games: JOURNEY_GAMES,
    afterSeed: journeyAfterSeed,
  });
  try {
    await window.emulateMedia({ reducedMotion: 'reduce' });
    await goTo(window, '/stats');
    await window.getByRole('button', { name: 'Journey', exact: true }).click();

    // El mosaico de un mes cerrado: la ficha del playthrough (por portal).
    const month = window
      .locator('[data-month-key]')
      .filter({ has: window.locator('button[aria-label^="Open "]') })
      .first();
    await expect(month).toBeVisible();
    const tiles = month.locator('button[aria-label^="Open "]').first().locator('..');
    await pointAt(window, {
      card: month,
      chart: tiles,
      target: tiles.locator('[data-hover-mark]').first(),
      tipInCard: false,
    });

    // El índice: la celda de un mes, con su ficha dentro del margen.
    const index = window.getByRole('navigation', { name: 'Journey date navigation' });
    const cells = index.locator('[data-hover-mark]');
    await expect(cells.first()).toBeVisible();
    await pointAt(window, { card: index, chart: chartOf(index), target: cells.first() });
    await expect(index.locator('[title]')).toHaveCount(0);
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

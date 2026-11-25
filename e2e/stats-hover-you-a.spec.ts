import type { Locator, Page, TestInfo } from '@playwright/test';
import { expect, goTo, launchAfterplay, test, type LaunchedApp } from './fixtures';
import { howYouFinishLibrary } from './howYouFinishFixture';
import type { SandboxOptions } from './sandbox';
import { whatDrawsYouAfterSeed, whatDrawsYouLibrary } from './whatDrawsYouFixture';
import { yourHistoryLibrary } from './yourHistoryFixture';

// EL HOVER COMÚN DE STATS › YOU («Your history», «What draws you», «How you
// finish»): al señalar una gráfica sale su ficha flotante (`[data-chart-tip]`)
// dentro de la tarjeta, y NADA se mueve: ni la gráfica ni la tarjeta cambian
// de sitio ni de alto. Con las bibliotecas sintéticas de cada capítulo.

type Probe = {
  /** `data-insight` de la tarjeta. */
  card: string;
  /** La gráfica cuya caja no debe moverse. */
  chart: string;
  /** Dónde se apunta (por defecto, el centro de la gráfica). */
  target?: string;
};

const CHAPTERS: { chapter: string; options: () => SandboxOptions; probes: Probe[] }[] = [
  {
    chapter: 'your-history',
    options: () => ({ games: yourHistoryLibrary() }),
    probes: [
      {
        card: 'your-history.eras',
        chart: '.afterplay-eras-stage',
        target: '[data-era-kind="game"]',
      },
      {
        card: 'your-history.activity-years',
        chart: '.afterplay-activity-grid',
        target: '[data-score]:not([data-score="0"])',
      },
      { card: 'your-history.shelf', chart: '.afterplay-shelf-stage' },
      {
        card: 'your-history.endless',
        chart: '.afterplay-endless-returns',
        target: '.afterplay-endless-returns button:not([disabled])',
      },
      { card: 'your-history.typical-year', chart: '.afterplay-typical-year-stage' },
      {
        card: 'your-history.records',
        chart: '.afterplay-records-stage',
        target: '.afterplay-records-stage button',
      },
    ],
  },
  {
    chapter: 'what-draws-you',
    options: () => ({ games: whatDrawsYouLibrary(), afterSeed: whatDrawsYouAfterSeed }),
    probes: [
      {
        card: 'what-draws-you.sagas',
        chart: '.afterplay-saga-shelves',
        target: '[data-saga-entry]',
      },
    ],
  },
  {
    chapter: 'how-you-finish',
    options: () => ({ games: howYouFinishLibrary() }),
    probes: [
      // Sobre la curva (el centro) y sobre la fila de abandonos del eje.
      { card: 'how-you-finish.survival', chart: 'svg[role="img"]' },
      { card: 'how-you-finish.survival', chart: 'svg[role="img"]', target: 'svg rect' },
      { card: 'how-you-finish.pace', chart: 'svg[role="img"]', target: 'svg circle' },
      {
        card: 'how-you-finish.finish-by-length',
        chart: 'ul[aria-label="Finish rate by HowLongToBeat length"]',
        target: 'ul[aria-label="Finish rate by HowLongToBeat length"] > li',
      },
      { card: 'how-you-finish.returns', chart: 'svg[role="img"]', target: 'svg circle' },
      {
        card: 'how-you-finish.drop-rates',
        chart: 'ul[aria-label="Drop rate by group, against your average"]',
        target: 'ul[aria-label="Drop rate by group, against your average"] > li',
      },
    ],
  },
];

const boxOf = async (locator: Locator): Promise<number[]> => {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return [box!.x, box!.y, box!.width, box!.height].map((value) => Math.round(value * 2) / 2);
};

const probeChart = async (
  window: Page,
  chapter: Locator,
  probe: Probe,
  shot: string,
): Promise<void> => {
  const card = chapter.locator(`[data-insight="${probe.card}"]`);
  await expect(card, probe.card).toHaveAttribute('data-insight-state', 'ready');
  const chart = card.locator(probe.chart).first();
  await chart.scrollIntoViewIfNeeded();
  // El puntero fuera de toda gráfica antes de medir.
  await window.mouse.move(4, 4);
  // Se mide cuando el scroller ha dejado de moverse (dos lecturas iguales).
  const measure = async (): Promise<{ chart: number[]; card: number[] }> => ({
    chart: await boxOf(chart),
    card: await boxOf(card),
  });
  let before = await measure();
  for (let attempt = 0; attempt < 20; attempt++) {
    await window.waitForTimeout(150);
    const again = await measure();
    if (JSON.stringify(again) === JSON.stringify(before)) break;
    before = again;
  }

  const target = await (probe.target ? card.locator(probe.target).first() : chart).boundingBox();
  expect(target, probe.card).not.toBeNull();
  const x = target!.x + target!.width / 2;
  const y = target!.y + target!.height / 2;
  // En dos pasos: la ficha sale con el segundo movimiento.
  await window.mouse.move(x - 6, y - 3);
  await window.mouse.move(x, y);

  const tip = card.locator('[data-chart-tip]');
  await expect(tip, probe.card).toBeVisible();
  const tipBox = await tip.boundingBox();
  const cardBox = await card.boundingBox();
  expect(tipBox!.x, `${probe.card}: tip inside the card`).toBeGreaterThanOrEqual(cardBox!.x - 1);
  expect(tipBox!.y).toBeGreaterThanOrEqual(cardBox!.y - 1);
  expect(tipBox!.x + tipBox!.width).toBeLessThanOrEqual(cardBox!.x + cardBox!.width + 1);
  expect(tipBox!.y + tipBox!.height).toBeLessThanOrEqual(cardBox!.y + cardBox!.height + 1);

  // Nada se ha movido: ni la gráfica ni la tarjeta (posición y alto).
  expect(await measure(), probe.card).toEqual(before);
  await window.waitForTimeout(300);
  expect(await measure(), probe.card).toEqual(before);
  await window.screenshot({ path: shot });
};

const sizeWindow = async ({ app }: LaunchedApp, width: number): Promise<void> => {
  await app.evaluate(({ BrowserWindow }, size) => {
    for (const w of BrowserWindow.getAllWindows()) {
      if (w.isVisible()) w.setContentSize(size, 1000);
    }
  }, width);
};

const run = async (
  { chapter, options, probes }: (typeof CHAPTERS)[number],
  testInfo: TestInfo,
): Promise<void> => {
  const launched = await launchAfterplay(options());
  try {
    const { window } = launched;
    await window.emulateMedia({ reducedMotion: 'reduce' });
    // A lo ancho y a 1000 px, donde las tarjetas se recolocan.
    for (const width of [1600, 1000]) {
      await sizeWindow(launched, width);
      await goTo(window, '/stats?tab=you');
      const section = window.locator(`[data-stats-chapter="${chapter}"]`);
      await expect(section).toBeVisible();
      for (const [index, probe] of probes.entries()) {
        await probeChart(
          window,
          section,
          probe,
          testInfo.outputPath(`${width}-${index}-${probe.card.split('.')[1]}.png`),
        );
      }
    }
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
};

test.describe('Stats › You: the chart hover keeps everything in place', () => {
  for (const entry of CHAPTERS) {
    test(entry.chapter, async ({}, testInfo) => {
      test.setTimeout(180_000);
      await run(entry, testInfo);
    });
  }
});

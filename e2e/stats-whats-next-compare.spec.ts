import { expect, goTo, launchAfterplay, test } from './fixtures';
import { whatsNextCompareSeed } from './whatsNextCompareSeed';

// YOU › WHAT'S NEXT Y LA PESTAÑA COMPARE: con una biblioteca sembrada
// suficiente, sus tarjetas salen enteras (`ready`); con una vacía, cada una se
// reduce a UNA línea (`insufficient`). El simulador H3 responde al deslizador.

const WHATS_NEXT = [
  'whats-next.what-if',
  'whats-next.waiting',
  'whats-next.will-you-finish',
  'whats-next.still-waiting',
  'whats-next.saga-releases',
];
const COMPARE = ['compare.differences', 'compare.metrics', 'compare.top-games'];

test.describe("Stats — What's next y Compare", () => {
  test('con datos: tarjetas listas y el simulador mueve las fechas', async () => {
    const launched = await launchAfterplay(whatsNextCompareSeed());
    try {
      const { window } = launched;
      await window.emulateMedia({ reducedMotion: 'reduce' });
      await goTo(window, '/stats?tab=you');
      for (const id of WHATS_NEXT)
        await expect(window.locator(`[data-insight="${id}"]`)).toHaveAttribute(
          'data-insight-state',
          'ready',
        );

      // El simulador: la cola lleva lo que juegas y Up next; la empezada en
      // 2020 sin tocar desde entonces no entra.
      const whatIf = window.locator('[data-insight="whats-next.what-if"]');
      await expect(whatIf).toContainText('Lantern Road');
      await expect(whatIf).toContainText('Hollow Pines');
      await expect(whatIf).not.toContainText('Cinder Vale');
      const conclusion = whatIf.locator('.afterplay-insight-conclusion');
      const before = await conclusion.textContent();
      const slider = whatIf.locator('input[type="range"]');
      await slider.fill('30');
      await expect(whatIf.locator('[data-whatif-hours]')).toHaveText('30');
      await expect(conclusion).not.toHaveText(before ?? '');
      // Saltarse los largos deja fuera Neon Courier (46 h).
      await whatIf.getByRole('switch').click();
      await expect(whatIf).toContainText('Skipped');

      // La saga con entrega anunciada.
      await expect(window.locator('[data-insight="whats-next.saga-releases"]')).toContainText(
        'Moss Kingdom III',
      );

      await goTo(window, '/stats?tab=compare');
      await expect(window.locator('[data-stats-tab-state="ready"]')).toBeVisible();
      for (const id of COMPARE)
        await expect(window.locator(`[data-insight="${id}"]`)).toHaveAttribute(
          'data-insight-state',
          'ready',
        );
      await expect(
        window.locator('[data-insight="compare.metrics"] [data-metric]'),
      ).not.toHaveCount(0);
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });

  // Since VAC-H5 (78bf2397) an EMPTY library shows the «Nothing to count yet»
  // state instead of the cards; the cards' own one-line text needs a library
  // with something in it but nothing to count: one untouched game.
  test('biblioteca vacía: el vacío de Stats, sin tarjetas', async () => {
    const launched = await launchAfterplay({ games: [] });
    try {
      const { window } = launched;
      for (const tab of ['you', 'compare'] as const) {
        await goTo(window, `/stats?tab=${tab}`);
        const empty = window.locator(`[data-stats-empty="${tab}"]`);
        await expect(empty).toContainText('Nothing to count yet');
        await expect(empty.getByRole('button', { name: 'Add game' })).toBeVisible();
        await expect(window.locator('[data-insight]')).toHaveCount(0);
      }
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });

  test('sin datos: una línea por tarjeta', async () => {
    const launched = await launchAfterplay({ games: [{ title: 'Lantern Road' }] });
    try {
      const { window } = launched;
      await goTo(window, '/stats?tab=you');
      for (const id of WHATS_NEXT)
        await expect(window.locator(`[data-insight="${id}"]`)).toHaveAttribute(
          'data-insight-state',
          'insufficient',
        );
      await goTo(window, '/stats?tab=compare');
      await expect(window.locator('[data-insight="compare.years"]')).toHaveAttribute(
        'data-insight-state',
        'insufficient',
      );
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  });
});

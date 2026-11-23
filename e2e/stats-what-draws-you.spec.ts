import type { Page } from '@playwright/test';
import { expect, goTo, launchAfterplay, test, type LaunchedApp } from './fixtures';
import { tinyLibrary, whatDrawsYouAfterSeed, whatDrawsYouLibrary } from './whatDrawsYouFixture';

// STATS › YOU › «WHAT DRAWS YOU»: las seis tarjetas del capítulo (B4, que
// manda, B3, B2, B8 y, al final, B5 y B6) salen listas con una biblioteca sintética
// suficiente, y se reducen a una línea sin datos. B6 (solo el embudo del
// Plan) no aparece si nada ha salido nunca del Plan: decisión del usuario.

const CARDS = [
  'what-draws-you.sagas',
  'what-draws-you.release-delay',
  'what-draws-you.critics',
  'what-draws-you.taste-over-time',
  'what-draws-you.studios',
  'what-draws-you.plan-funnel',
];

const openChapter = async (page: Page): Promise<void> => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await goTo(page, '/stats?tab=you');
  await expect(page.locator('#stats-what-draws-you')).toBeVisible();
};

const close = async (launched: LaunchedApp): Promise<void> => {
  await launched.app.close().catch(() => {});
  launched.sandbox.cleanup();
};

test('with enough history every card is ready, in slot order', async () => {
  const launched = await launchAfterplay({
    games: whatDrawsYouLibrary(),
    afterSeed: whatDrawsYouAfterSeed,
  });
  try {
    const { window } = launched;
    await openChapter(window);
    const chapter = window.locator('[data-stats-chapter="what-draws-you"]');
    for (const id of CARDS) {
      await expect(chapter.locator(`[data-insight="${id}"]`)).toHaveAttribute(
        'data-insight-state',
        'ready',
      );
    }
    const order = await chapter
      .locator('[data-insight]')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-insight')));
    expect(order).toEqual(CARDS);

    // Las frases salen de plantilla y de los datos sembrados.
    await expect(chapter.locator('[data-insight="what-draws-you.sagas"]')).toContainText(
      'Next: Echo Harbor III',
    );
    await expect(chapter.locator('[data-insight="what-draws-you.plan-funnel"]')).toContainText(
      'Moved to your library',
    );
    // B6: solo el embudo, sin espera ni Up next.
    await expect(chapter.locator('[data-insight="what-draws-you.plan-funnel"]')).not.toContainText(
      /Up next|wait/i,
    );

    // El desglose lista los juegos que forman la cifra.
    await chapter
      .locator('[data-insight="what-draws-you.release-delay"] .afterplay-insight-drilldown')
      .click();
    await expect(window.getByRole('dialog')).toContainText('Draws Game 01');
  } finally {
    await close(launched);
  }
});

test('without enough history each card is one line and the funnel stays away', async () => {
  const launched = await launchAfterplay({ games: tinyLibrary() });
  try {
    const { window } = launched;
    await openChapter(window);
    const chapter = window.locator('[data-stats-chapter="what-draws-you"]');
    for (const id of CARDS.filter((card) => card !== 'what-draws-you.plan-funnel')) {
      const card = chapter.locator(`[data-insight="${id}"]`);
      await expect(card).toHaveAttribute('data-insight-state', 'insufficient');
      await expect(card).toContainText(/Needs \d+/);
    }
    await expect(chapter.locator('[data-insight="what-draws-you.plan-funnel"]')).toHaveCount(0);
  } finally {
    await close(launched);
  }
});

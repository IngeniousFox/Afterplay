import type { Locator, Page } from '@playwright/test';
import {
  cabinetLibrary,
  costsLibrary,
  seedFeats,
  seedPurchases,
  seedThin,
  thinLibrary,
} from './costsCabinetFixture';
import { expect, goTo, launchAfterplay, test } from './fixtures';

// «WHAT IT COSTS» Y «THE CABINET» (Stats → You): con datos sembrados de sobra,
// sus tarjetas salen listas; con dos compras y un logro, cada una es UNA línea
// («Needs N more…»), y sin ninguna compra el capítulo del dinero no existe.

const COSTS = [
  'what-it-costs.purchase-value',
  'what-it-costs.purchase-to-play',
  'what-it-costs.dropped-money',
  'what-it-costs.purchase-calendar',
];
const CABINET = [
  'cabinet.achievement-timing',
  'cabinet.rarest-per-year',
  'cabinet.achievement-rate',
];

const openYou = async (page: Page): Promise<void> => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await goTo(page, '/stats?tab=you');
  await expect(page.locator('.afterplay-stats-you-intro')).toBeVisible();
};

const card = (page: Page, id: string): Locator => page.locator(`[data-insight="${id}"]`);

test('con datos de sobra, las tarjetas del dinero y de la vitrina salen listas', async () => {
  const { app, window, sandbox } = await launchAfterplay({
    games: [...costsLibrary(), ...cabinetLibrary()],
    afterSeed: (ctx, gameIds) => {
      seedPurchases(ctx, gameIds);
      seedFeats(ctx, gameIds);
    },
  });
  try {
    await openYou(window);
    await expect(window.locator('#stats-what-it-costs')).toBeVisible();
    for (const id of [...COSTS, ...CABINET]) {
      const locator = card(window, id);
      await locator.scrollIntoViewIfNeeded();
      await expect(locator).toHaveAttribute('data-insight-state', 'ready');
    }

    // D1: la pieza principal, con el abanico de €/h de titular, la mejor
    // compra con su portada y su desglose con los juegos.
    const value = card(window, 'what-it-costs.purchase-value');
    await expect(value).toHaveAttribute('data-insight-variant', 'feature');
    await expect(value.locator('.afterplay-insight-headline')).toContainText('an hour');
    await expect(value.locator('.afterplay-insight-conclusion')).toContainText('an hour has cost');
    await expect(value.getByRole('region', { name: 'Best value' })).toContainText('Ledger Game');
    await value.getByRole('button', { name: 'See the games' }).click();
    const panel = window.getByRole('dialog');
    await expect(panel.getByText('Ledger Game', { exact: false }).first()).toBeVisible();
    await window.keyboard.press('Escape');

    // E3: la hazaña más rara (0.6 %, de 2021) y una medalla por año.
    const feats = card(window, 'cabinet.rarest-per-year');
    await expect(feats.locator('.afterplay-insight-conclusion')).toContainText(
      'Medal Quest feat 1',
    );
    await expect(feats.getByRole('button', { name: /^2019: / })).toBeVisible();
    await expect(feats.getByRole('button', { name: /^2021: / })).toBeVisible();

    // E2: Trophy Saga, Medal Quest y Badge Hunt A tienen la lista entera.
    const rate = card(window, 'cabinet.achievement-rate');
    await expect(rate.locator('.afterplay-insight-conclusion')).toContainText(
      'You chase achievements in 3 games',
    );
    await expect(rate.getByRole('img')).toBeVisible();
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

test('con pocos datos, cada tarjeta es una línea', async () => {
  const { app, window, sandbox } = await launchAfterplay({
    games: thinLibrary(),
    afterSeed: seedThin,
  });
  try {
    await openYou(window);
    for (const id of [...COSTS, ...CABINET]) {
      const locator = card(window, id);
      await locator.scrollIntoViewIfNeeded();
      await expect(locator).toHaveAttribute('data-insight-state', 'insufficient');
      await expect(locator).toContainText('to show this');
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

test('sin compras apuntadas, el capítulo del dinero no aparece', async () => {
  const { app, window, sandbox } = await launchAfterplay({
    games: cabinetLibrary(),
    afterSeed: seedFeats,
  });
  try {
    await openYou(window);
    await expect(window.locator('[data-stats-chapter="cabinet"]')).toBeVisible();
    await expect(window.locator('[data-stats-chapter="what-it-costs"]')).toHaveCount(0);
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

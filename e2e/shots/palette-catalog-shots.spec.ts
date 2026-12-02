import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { launchAfterplay, type LaunchedApp } from '../fixtures';
import type { SandboxOptions } from '../sandbox';
import {
  answerPaletteCatalog,
  stubPlanCreation,
  USABILITY_SEED as SEED,
} from '../usabilityFixture';

// CAPTURAS DE CTRL K CON EL CATÁLOGO («Not in Afterplay yet»). No es un test:
// tus juegos y el catálogo; solo el catálogo (con «See all»); lo tuyo por otro
// nombre («Already in Afterplay») junto a lo nuevo; buscando; el
// vacío sin claves de IGDB; el aviso tras «Add to Plan» directo; y una a
// 1280. Biblioteca inventada y catálogo sin red (e2e/usabilityFixture.ts).
// Guarda los PNG FUERA del repo:
//
//   npm run build
//   $env:PALETTE_CATALOG_SHOTS_DIR='<carpeta>'; npx playwright test -c playwright.shots.config.ts palette-catalog

const OUT = process.env.PALETTE_CATALOG_SHOTS_DIR ?? join(tmpdir(), 'afterplay-palette-catalog');

const resize = async (launched: LaunchedApp, width: number, height: number): Promise<void> => {
  await launched.app.evaluate(
    ({ BrowserWindow }, size) => {
      for (const w of BrowserWindow.getAllWindows())
        if (w.isVisible()) w.setContentSize(size.width, size.height);
    },
    { width, height },
  );
  await launched.window.waitForFunction((w) => globalThis.innerWidth === w, width);
  await launched.window.waitForTimeout(400);
};

const shot = async (page: Page, name: string, settle = 700): Promise<void> => {
  await page.mouse.move(2, 2);
  await page.waitForTimeout(settle);
  await page.screenshot({ path: join(OUT, `catalogo-${name}.png`) });
};

const typeInPalette = async (page: Page, text: string): Promise<void> => {
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog', { name: 'Search games, screens and actions' });
  await palette.waitFor();
  await palette.getByRole('combobox').fill(text);
};

const withApp = async (
  options: SandboxOptions,
  width: number,
  body: (launched: LaunchedApp) => Promise<void>,
): Promise<void> => {
  const launched = await launchAfterplay(options);
  try {
    await resize(launched, width, 1000);
    await body(launched);
  } finally {
    await launched.app.close().catch(() => {});
    launched.sandbox.cleanup();
  }
};

const catalogShown = (page: Page): Promise<void> =>
  page.getByRole('group', { name: 'Not in Afterplay yet' }).waitFor();

test.beforeAll(() => mkdirSync(OUT, { recursive: true }));

test('palette with the catalog', async () => {
  await withApp({ games: SEED }, 1680, async ({ app, window }) => {
    await answerPaletteCatalog(app);
    await typeInPalette(window, 'usability');
    await catalogShown(window);
    await shot(window, 'tuyos-y-catalogo-1680');
    await window.keyboard.press('Escape');

    await typeInPalette(window, 'quillmoor');
    await catalogShown(window);
    await shot(window, 'solo-catalogo-1680');
    await window.keyboard.press('Escape');

    // Yours by another name and new ones, the two late groups together.
    await typeInPalette(window, 'harbour keeper');
    await catalogShown(window);
    await window.getByRole('group', { name: 'Already in Afterplay' }).waitFor();
    await shot(window, 'ya-tuyo-1680');
    await window.keyboard.press('Escape');

    await stubPlanCreation(app, 'Usability Orchard');
    await typeInPalette(window, 'quillmoor');
    await catalogShown(window);
    await window.keyboard.press('Control+Enter');
    await window.getByText('Quillmoor Odyssey is on your Plan').waitFor();
    await shot(window, 'aviso-apuntado-1680', 300);
  });

  await withApp({ games: SEED }, 1680, async ({ app, window }) => {
    await answerPaletteCatalog(app, { delayMs: 60_000 });
    await typeInPalette(window, 'usability');
    await window.getByText('Looking in the catalog…').waitFor();
    await shot(window, 'buscando-con-filas-1680');
    await window.keyboard.press('Escape');
    await typeInPalette(window, 'quillmoor');
    await window.getByText('Looking in the catalog…').waitFor();
    await shot(window, 'buscando-vacio-1680');
  });

  await withApp(
    { games: SEED, credentials: { twitchClientId: '', twitchClientSecret: '' } },
    1680,
    async ({ app, window }) => {
      await answerPaletteCatalog(app);
      await typeInPalette(window, 'quillmoor');
      await window.getByText('Nothing matches “quillmoor”.').waitFor();
      await shot(window, 'vacio-sin-claves-1680');
    },
  );

  await withApp({ games: SEED }, 1280, async ({ app, window }) => {
    await answerPaletteCatalog(app);
    await typeInPalette(window, 'tidewater quillmoor');
    await catalogShown(window);
    await shot(window, 'catalogo-1280');
  });

  await withApp({ games: SEED }, 1680, async ({ app, window }) => {
    await answerPaletteCatalog(app, { down: true });
    await typeInPalette(window, 'usability');
    await window
      .getByText('Couldn’t reach the catalog — check your connection and try again.')
      .waitFor();
    await shot(window, 'catalogo-caido-1680');
  });
});

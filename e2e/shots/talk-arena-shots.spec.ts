import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { giveCatalogCovers, giveCovers } from '../covers';
import { launchAfterplay, type LaunchedApp } from '../fixtures';
import type { SandboxOptions } from '../sandbox';
import {
  COVERED_TITLES,
  E2E_CATALOG,
  OUTSIDE_TURNS,
  catalogCoverUrl,
  talkOptions,
} from '../talkFixture';

// CAPTURAS DE «ON THE SAND» (Talk, la arena a la derecha de una charla). No
// es un test: una charla sobre un juego que no tienes (la caja en contorno,
// las páginas, una nota y un pronóstico, los pasos) a 1680 y 2560 px y como
// cajón a 1040; una charla sobre juegos de la biblioteca y del Plan a 1440;
// una charla que no ha traído nada a 1440; y el alta del Plan abierta desde
// la caja con su búsqueda escrita. Motor con guion de e2e, biblioteca
// desechable, carátulas de mentira y el catálogo sin red (contesta el test).
// Guarda los PNG FUERA del repo:
//
//   npm run build
//   $env:TALK_ARENA_SHOTS_DIR='<carpeta>'; npx playwright test -c playwright.shots.config.ts talk-arena

const OUT = process.env.TALK_ARENA_SHOTS_DIR ?? join(tmpdir(), 'afterplay-talk-arena-shots');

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

const shot = async (page: Page, name: string, settle = 900): Promise<void> => {
  await page.mouse.move(2, 2);
  await page.waitForTimeout(settle);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
};

const say = async (page: Page, text: string): Promise<void> => {
  const box = page.getByRole('textbox', { name: 'Say something' });
  await box.fill(text);
  await box.press('Enter');
  await page.locator('[data-answer][data-phase="settled"]').last().waitFor({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Send' }).waitFor();
  await page.waitForFunction(
    () => [...document.querySelectorAll('[data-answer]')].at(-1)?.hasAttribute('data-landed'),
    undefined,
    { timeout: 40_000 },
  );
};

const open = async (options: SandboxOptions): Promise<LaunchedApp> => {
  const launched = await launchAfterplay(options);
  const titles = COVERED_TITLES.filter((title) => launched.sandbox.gameIds.has(title));
  await giveCovers(launched.app, launched.window, launched.sandbox, titles);
  // El alta del Plan busca en el catálogo: aquí, sin red, con un resultado inventado.
  await launched.app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('igdb:search');
    ipcMain.handle('igdb:search', () => [
      {
        igdbId: 990001,
        title: 'Invented Meridian',
        coverUrl: null,
        releaseYear: 2025,
        platforms: ['PC (Microsoft Windows)'],
        genres: ['Adventure'],
        summary: null,
      },
    ]);
    ipcMain.removeHandler('igdb:searchSteam');
    ipcMain.handle('igdb:searchSteam', () => []);
    ipcMain.removeHandler('igdb:getById');
    ipcMain.handle('igdb:getById', () => null);
  });
  // Las portadas de los juegos de fuera del catálogo de mentira (no todos tienen).
  await giveCatalogCovers(
    launched.app,
    launched.sandbox,
    E2E_CATALOG.flatMap((game) => (game.coverUrl ? [catalogCoverUrl(game.igdbId)] : [])),
  );
  return launched;
};

const close = async (launched: LaunchedApp): Promise<void> => {
  await launched.app.close().catch(() => {});
  launched.sandbox.cleanup();
};

const toTalk = async (page: Page): Promise<void> => {
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Talk', exact: true })
    .click();
  await page.getByRole('textbox', { name: 'Say something' }).waitFor();
};

/** Una charla sobre juegos de la biblioteca y del Plan: mira, apunta y escribe. */
const OWN_TURNS = [
  [
    { model: 'claude-opus-5-5' },
    { tool: 'get_game', input: { gameId: '{{game:Invented Lantern}}' } },
    { tool: 'plan', input: { query: 'harbor' } },
    {
      text: 'You are two evenings into Invented Lantern. Invented Harbor is first in your Plan and about 11 hours, so it fits right after.',
      chunk: 24,
      every: 12,
    },
  ],
  [
    { tool: 'search_library', input: { query: 'kiln' } },
    {
      tool: 'record_call',
      input: {
        gameId: '{{game:Invented Lantern}}',
        stance: 'will_like',
        statement: 'You will finish this one.',
      },
    },
    {
      tool: 'add_note',
      input: { section: 'pulls_you_in', text: 'Comes back to short evenings.', origin: 'talk' },
    },
    {
      text: 'Invented Kiln went the same way: short evenings, and you saw it through.',
      chunk: 24,
      every: 12,
    },
  ],
];

test('Talk: «On the sand», en capturas', async () => {
  test.setTimeout(600_000);
  mkdirSync(OUT, { recursive: true });

  // 1. Un juego que no tienes: 1680, 2560, el cajón a 1040 y el alta del Plan.
  {
    const launched = await open(
      talkOptions({ seedNotebook: true, library: 'wide', script: { turns: OUTSIDE_TURNS } }),
    );
    try {
      const page = launched.window;
      await resize(launched, 1680, 1000);
      await toTalk(page);
      await say(page, 'Is Invented Meridian worth a try?');
      await say(page, 'Is it like anything I finished?');
      await say(page, 'And with the expansions?');
      await page.locator('[data-talk-city]').first().waitFor({ timeout: 15_000 });
      await shot(page, 'arena-new-1680', 1400);
      await resize(launched, 2560, 1300);
      await shot(page, 'arena-new-2560');
      const threadWidth = async (): Promise<number> =>
        (await page.locator('[data-thread-scroll] > div').first().boundingBox())!.width;
      await resize(launched, 1360, 900);
      await shot(page, 'arena-new-1360');
      console.log(`[arena] hilo a 1360: ${await threadWidth()} px`);
      await resize(launched, 1200, 900);
      await shot(page, 'arena-new-1200-closed');
      console.log(`[arena] hilo a 1200: ${await threadWidth()} px`);
      await resize(launched, 1040, 800);
      await shot(page, 'arena-new-1040-closed');
      await page.getByRole('button', { name: /^On the sand, \d+$/ }).click();
      await shot(page, 'arena-drawer-1040');
      await page.keyboard.press('Escape');
      await resize(launched, 1680, 1000);
      await page.locator('[data-sand-add]').last().click();
      await page.getByRole('dialog').getByText('Invented Meridian').first().waitFor();
      await shot(page, 'arena-add-to-plan-1680');
    } finally {
      await close(launched);
    }
  }

  // 2. Juegos de la biblioteca y del Plan, a 1440.
  {
    const launched = await open(
      talkOptions({ seedNotebook: true, library: 'wide', script: { turns: OWN_TURNS } }),
    );
    try {
      const page = launched.window;
      await resize(launched, 1440, 900);
      await toTalk(page);
      await say(page, 'Should I play Invented Harbor next?');
      await say(page, 'Will I finish Invented Lantern?');
      await page.locator('[data-talk-city]').first().waitFor({ timeout: 15_000 });
      await shot(page, 'arena-own-1440', 1400);
    } finally {
      await close(launched);
    }
  }

  // 3. Nada traído: la charla sola, en medio, a 1440.
  {
    const launched = await open(
      talkOptions({
        script: {
          turns: [
            [{ text: 'Happy to talk. What did you play this week?', chunk: 24, every: 12 }],
            [{ text: 'Two short evenings sounds like a good week.', chunk: 24, every: 12 }],
          ],
        },
      }),
    );
    try {
      const page = launched.window;
      await resize(launched, 1440, 900);
      await toTalk(page);
      await say(page, 'Hi there');
      await say(page, 'Only a couple of short evenings.');
      await page.locator('[data-talk-city]').first().waitFor({ timeout: 15_000 });
      await shot(page, 'arena-chat-1440', 1400);
    } finally {
      await close(launched);
    }
  }
  console.log(`[arena] capturas en ${OUT}`);
});

// EL COMPAÑERO (entrega 1): la apertura con todo lo que se le puede pedir, los
// juegos puestos delante bajo una respuesta (suyo, del Plan y dos de fuera, uno
// sin portada), la arena con todos los de fuera, la ficha corta de uno y el
// alta del Plan con el juego ya elegido. Prefijo `companero-`.
test('Talk: el compañero, en capturas', async () => {
  test.setTimeout(600_000);
  mkdirSync(OUT, { recursive: true });

  // 1. La apertura: cajas de pie y preguntas, cada una con su etiqueta.
  {
    const launched = await open(talkOptions({ sky: true, library: 'wide' }));
    try {
      const page = launched.window;
      await resize(launched, 1440, 900);
      await toTalk(page);
      await page.locator('[data-starter="discover"]').waitFor();
      await page.locator('[data-talk-city]').first().waitFor({ timeout: 15_000 });
      await shot(page, 'companero-opening-1440', 1400);
      // El tamaño de ventana de serie.
      await resize(launched, 1280, 768);
      await shot(page, 'companero-opening-1280');
      await resize(launched, 1040, 800);
      await shot(page, 'companero-opening-1040');
    } finally {
      await close(launched);
    }
  }

  // 2. Una charla con juegos puestos delante, a 1680 y en una columna.
  {
    const launched = await open(
      talkOptions({ seedNotebook: true, library: 'wide', script: { turns: OUTSIDE_TURNS } }),
    );
    try {
      const page = launched.window;
      await resize(launched, 1680, 1000);
      await toTalk(page);
      await say(page, 'Is Invented Meridian worth a try?');
      await say(page, 'Is it like anything I finished?');
      await page.locator('[data-talk-city]').first().waitFor({ timeout: 15_000 });
      const cards = page.locator('[data-answer]').nth(1).locator('[data-shown-games]');
      await cards.scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, 260);
      await shot(page, 'companero-shown-1680', 1400);
      await resize(launched, 1200, 900);
      await cards.scrollIntoViewIfNeeded();
      await shot(page, 'companero-shown-1200');
      await resize(launched, 1680, 1000);
      // La ficha corta de uno de fuera, sin salir de la charla.
      await page.locator('[data-sand-outside-open]').last().click();
      await page.locator('[data-catalog-sheet]').getByText('How long people take').waitFor();
      await shot(page, 'companero-sheet-1680');
      // Y su «Add to Plan»: el alta del Plan con el juego ya elegido.
      await page
        .locator('[data-catalog-sheet]')
        .getByRole('button', { name: 'Add to Plan' })
        .click();
      await page.getByRole('dialog').getByText('Invented Meridian').first().waitFor();
      await shot(page, 'companero-add-preselected-1680');
    } finally {
      await close(launched);
    }
  }
  console.log(`[compañero] capturas en ${OUT}`);
});

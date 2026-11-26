import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { giveCovers } from '../covers';
import { launchAfterplay, type LaunchedApp } from '../fixtures';
import type { SandboxOptions } from '../sandbox';
import { COVERED_TITLES, RICH_TURN, TALK_TURN, USED_TURN, talkOptions } from '../talkFixture';

// CAPTURAS DEL COMPAÑERO TALK (fases 3 y 4, «el escritorio bajo la lámpara»).
// No es un test: recorre la apertura con cajas y sin biblioteca, una charla de
// un juego, una respuesta con su resguardo, las carátulas de lo que miró y una
// nota nueva, un hilo largo, la búsqueda, una fila que pregunta antes de
// borrarse, los papeles con y sin contenido y el cuaderno, a 1000, 1280, 1440
// y 2000 px, con el motor con guion de e2e, datos inventados y carátulas de
// mentira (e2e/covers.ts). Guarda los PNG FUERA del repo (por defecto, en la
// carpeta temporal):
//
//   npm run build
//   $env:TALK_SHOTS_DIR='<carpeta>'; npx playwright test -c playwright.shots.config.ts talk-shots
//
// TALK_SHOTS_SIZES='1440,2000' y TALK_SHOTS_SCENES='opening,verdict' acotan la vuelta.

const OUT = process.env.TALK_SHOTS_DIR ?? join(tmpdir(), 'afterplay-talk-shots');
const ALL_SIZES = [
  { name: '2000', width: 2000, height: 1100 },
  { name: '1440', width: 1440, height: 980 },
  { name: '1280', width: 1280, height: 900 },
  { name: '1000', width: 1000, height: 900 },
] as const;
const onlySizes = process.env.TALK_SHOTS_SIZES?.split(',');
const SIZES = ALL_SIZES.filter((size) => !onlySizes || onlySizes.includes(size.name));
const onlyScenes = process.env.TALK_SHOTS_SCENES?.split(',');
const scene = (name: string): boolean => !onlyScenes || onlyScenes.includes(name);

const go = async (page: Page, hash: string): Promise<void> => {
  await page.evaluate((target) => {
    globalThis.location.hash = `#${target}`;
  }, hash);
  await page.waitForFunction((target) => globalThis.location.hash === `#${target}`, hash);
};

const resize = async (launched: LaunchedApp, width: number, height: number): Promise<void> => {
  await launched.app.evaluate(
    ({ BrowserWindow }, size) => {
      for (const w of BrowserWindow.getAllWindows())
        if (w.isVisible()) w.setContentSize(size.width, size.height);
    },
    { width, height },
  );
  await launched.window.waitForFunction((w) => globalThis.innerWidth === w, width);
  await launched.window.waitForTimeout(300);
};

const shot = async (page: Page, name: string): Promise<void> => {
  // Nada a medio entrar: las cajas, los papeles y las carátulas ya quietos.
  await page.mouse.move(2, 2);
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
};

const say = async (page: Page, text: string): Promise<void> => {
  const box = page.getByRole('textbox', { name: 'Say something' });
  await box.fill(text);
  await box.press('Enter');
};

const settled = (page: Page): Promise<void> =>
  page.locator('[data-answer][data-phase="settled"]').last().waitFor({ timeout: 30_000 });

/** Abre la app con carátulas para los juegos que haya. */
const open = async (options: SandboxOptions, covered = true): Promise<LaunchedApp> => {
  const launched = await launchAfterplay(options);
  if (covered) {
    const titles = COVERED_TITLES.filter((title) => launched.sandbox.gameIds.has(title));
    await giveCovers(launched.app, launched.window, launched.sandbox, titles);
  }
  return launched;
};

const close = async (launched: LaunchedApp): Promise<void> => {
  await launched.app.close().catch(() => {});
  launched.sandbox.cleanup();
};

test('Talk: capturas', async () => {
  test.setTimeout(1_200_000);
  mkdirSync(OUT, { recursive: true });

  for (const size of SIZES) {
    // La apertura con cajas: un pronóstico fallado, lo terminado, lo jugado, el Plan.
    if (scene('opening')) {
      const opening = await open(
        talkOptions({ seedNotebook: true, wrongCall: true, script: { turns: [RICH_TURN] } }),
      );
      try {
        await resize(opening, size.width, size.height);
        await go(opening.window, '/talk');
        await opening.window.locator('[data-starter]').first().waitFor();
        await shot(opening.window, `talk-opening-${size.name}`);
        // Coger una caja: viaja junto al titular y su pregunta cae en la caja de escribir.
        await opening.window.locator('[data-starter^="playing:"]').click();
        await shot(opening.window, `talk-opening-picked-${size.name}`);
      } finally {
        await close(opening);
      }
    }

    // Sin biblioteca: sin cajas, el titular de siempre y su explicación; papeles vacíos.
    if (scene('empty')) {
      const empty = await open(talkOptions({ library: 'empty' }), false);
      try {
        await resize(empty, size.width, size.height);
        await go(empty.window, '/talk');
        await empty.window.getByRole('heading', { name: 'Talk about games' }).waitFor();
        await shot(empty.window, `talk-opening-empty-${size.name}`);
      } finally {
        await close(empty);
      }
    }

    // Una respuesta entera: resguardo, carátulas de lo que miró, nota nueva y papeles.
    if (scene('verdict') || scene('search') || scene('delete') || scene('game')) {
      const full = await open(
        talkOptions({
          seedNotebook: true,
          library: 'wide',
          script: { turns: [RICH_TURN, TALK_TURN, TALK_TURN] },
        }),
      );
      try {
        await resize(full, size.width, size.height);
        await go(full.window, '/talk');
        await say(full.window, 'Will I finish Invented Lantern this time?');
        await settled(full.window);
        await shot(full.window, `talk-verdict-${size.name}`);

        // Una charla de un juego: desde su ficha, la caja grande junto al titular.
        const gameId = full.sandbox.gameIds.get('Invented Kiln');
        await go(full.window, `/talk?game=${gameId}`);
        await full.window.getByRole('heading', { name: 'Talk about Invented Kiln' }).waitFor();
        await shot(full.window, `talk-game-opening-${size.name}`);
        await say(full.window, 'Would I play Invented Kiln again?');
        await settled(full.window);
        await shot(full.window, `talk-game-${size.name}`);

        // Buscar: un título y un mensaje.
        await full.window.getByRole('searchbox', { name: 'Search your talks' }).fill('evenings');
        await full.window.locator('[data-search-result]').first().waitFor();
        await shot(full.window, `talk-search-${size.name}`);
        await full.window.getByRole('searchbox', { name: 'Search your talks' }).fill('');

        // Una fila que pregunta antes de borrarse.
        const row = full.window.locator('[data-talk-row]').last();
        await row.hover();
        await row.getByRole('button', { name: /^More for/ }).click();
        await full.window.getByRole('button', { name: 'Delete', exact: true }).click();
        await row.getByRole('button', { name: 'Keep' }).waitFor();
        await shot(full.window, `talk-delete-ask-${size.name}`);
        await row.getByRole('button', { name: 'Keep' }).click();

        // El cuaderno (comparte los resguardos con el carril).
        await go(full.window, '/talk/notebook');
        await full.window.getByRole('heading', { name: 'What it knows about you' }).waitFor();
        await shot(full.window, `notebook-${size.name}`);
      } finally {
        await close(full);
      }
    }

    // Una respuesta que usó notas que ya estaban: metidas en el bloc, a la derecha.
    if (scene('used')) {
      const used = await open(
        talkOptions({ seedNotebook: true, library: 'wide', script: { turns: [USED_TURN] } }),
      );
      try {
        await resize(used, size.width, size.height);
        await go(used.window, '/talk');
        await say(used.window, 'Would I enjoy going back to Invented Kiln?');
        await settled(used.window);
        await used.window.locator('[data-used-notes] [data-note-slip]').first().waitFor();
        await shot(used.window, `talk-used-notes-${size.name}`);
      } finally {
        await close(used);
      }
    }

    // A media respuesta, con «Stop»: las carátulas ya fuera y el texto escribiéndose.
    if (scene('stop')) {
      const slowText = [
        ...RICH_TURN.filter((step) => !('text' in step)),
        {
          text: 'You played it three evenings running and came back each time. '.repeat(6),
          chunk: 4,
          every: 90,
        },
      ];
      const stop = await open(
        talkOptions({ seedNotebook: true, library: 'wide', script: { turns: [slowText] } }),
      );
      try {
        await resize(stop, size.width, size.height);
        await go(stop.window, '/talk');
        await say(stop.window, 'Will I finish Invented Lantern this time?');
        await stop.window.locator('[data-answer] [data-answer-text]').waitFor({ timeout: 20_000 });
        await stop.window.waitForTimeout(900);
        await stop.window.mouse.move(2, 2);
        await stop.window.screenshot({ path: join(OUT, `talk-stop-${size.name}.png`) });
      } finally {
        await close(stop);
      }
    }

    // Un hilo largo, de varios días no (el reloj es el de hoy), con varias respuestas.
    if (scene('long')) {
      const long = await open(
        talkOptions({ seedNotebook: true, script: { turns: [TALK_TURN, TALK_TURN, TALK_TURN] } }),
      );
      try {
        await resize(long, size.width, size.height);
        await go(long.window, '/talk');
        const questions = [
          'Will I finish Invented Lantern this time?',
          'And Invented Kiln, would I play it again?',
          'What about something short for Sunday?',
        ];
        for (const [index, text] of questions.entries()) {
          await say(long.window, text);
          await long.window.locator('[data-answer] [data-verdict]').nth(index).waitFor();
          await settled(long.window);
          await long.window.getByRole('button', { name: 'Send' }).waitFor();
        }
        await long.window
          .getByRole('textbox', { name: 'Say something' })
          .fill('A longer message\nthat runs\nover several\nlines in the box\nbefore it is sent');
        await shot(long.window, `talk-long-${size.name}`);
      } finally {
        await close(long);
      }
    }

    // Un pronóstico que lo jugado dio por fallado: el cuaderno con el sello.
    if (scene('notebook')) {
      const checked = await open(talkOptions({ seedNotebook: true, wrongCall: true }));
      try {
        await resize(checked, size.width, size.height);
        await go(checked.window, '/talk/notebook');
        await checked.window.locator('[data-resolution="wrong"]').first().waitFor();
        await shot(checked.window, `notebook-checked-${size.name}`);
      } finally {
        await close(checked);
      }
    }
  }
  console.log(`[talk] capturas en ${OUT}`);
});

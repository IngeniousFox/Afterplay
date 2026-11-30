import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { giveCovers } from '../covers';
import { launchAfterplay, type LaunchedApp } from '../fixtures';
import type { SandboxOptions } from '../sandbox';
import { COVERED_TITLES, RICH_TURN, TALK_TURN, talkOptions } from '../talkFixture';

// CAPTURAS DE TALK, «LA ORILLA». No es un test: recorre la
// apertura con el arco (con un fallo, lo terminado, lo jugado y el Plan), la
// apertura sin biblioteca, la que llega desde un juego, un turno pensando (las
// cajas que entran a la luz y sus edificios encendidos), escribiendo (el
// farolillo en la tarjeta) y asentado (el farolillo en el agua, la estrella
// nueva y la línea de la nota), un hilo largo, la búsqueda y una fila que
// pregunta antes de borrarse, a 1000, 1280, 1440 y 2000 px, con el motor con
// guion de e2e, una ciudad inventada y carátulas de mentira (e2e/covers.ts).
// Guarda los PNG FUERA del repo (por defecto, en la carpeta temporal):
//
//   npm run build
//   $env:TALK_SHOTS_DIR='<carpeta>'; npx playwright test -c playwright.shots.config.ts talk-shots
//
// TALK_SHOTS_SIZES='1440,2000' y TALK_SHOTS_SCENES='opening,turn' acotan la vuelta.

const OUT = process.env.TALK_SHOTS_DIR ?? join(tmpdir(), 'afterplay-talk-shots');
const ALL_SIZES = [
  { name: '2000', width: 2000, height: 1100 },
  { name: '1440', width: 1440, height: 980 },
  { name: '1280', width: 1280, height: 800 },
  { name: '1000', width: 1000, height: 760 },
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

const shot = async (page: Page, name: string, settle = 700): Promise<void> => {
  await page.mouse.move(2, 2);
  await page.waitForTimeout(settle);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
};

const say = async (page: Page, text: string): Promise<void> => {
  const box = page.getByRole('textbox', { name: 'Say something' });
  await box.fill(text);
  await box.press('Enter');
};

/** La ÚLTIMA respuesta ya tiene todo en su sitio (farolillos en el agua, notas en el cielo). */
const landed = async (page: Page): Promise<void> => {
  await page.waitForFunction(
    () => [...document.querySelectorAll('[data-answer]')].at(-1)?.hasAttribute('data-landed'),
    undefined,
    { timeout: 40_000 },
  );
};

/** La ciudad del panorama ya pintada (llega cuando el renderer está ocioso). */
const cityDrawn = async (page: Page): Promise<void> => {
  await page.locator('[data-talk-city]').first().waitFor({ timeout: 15_000 });
  await page.waitForTimeout(1_400);
};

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

/** Un turno con pausas: piensa un rato mirando juegos, apunta un pronóstico y una nota, y escribe. */
const SLOW_TURN = [
  { model: 'claude-opus-5-5' },
  { wait: 500 },
  { tool: 'search_library', input: { query: 'invented' } },
  { wait: 400 },
  { tool: 'finished_games', input: { from: '2000-01-01', to: '2099-12-31' } },
  { wait: 400 },
  { tool: 'list_notes', input: {} },
  { wait: 2_600 },
  {
    tool: 'record_call',
    input: {
      gameId: '{{game:Invented Harbor}}',
      stance: 'will_like',
      statement: 'You will finish it in chapters, a few evenings at a time.',
    },
  },
  {
    tool: 'add_note',
    input: {
      section: 'pulls_you_in',
      text: 'Long games work when they come in chapters.',
      origin: 'talk',
    },
  },
  { wait: 300 },
  {
    text: 'Eleven of your finished games went past twenty hours, so this is a real ask. But look at which ones: the long ones you finished were told in chapters, and each chapter ended cleanly.\n\nInvented Harbor is long in that same way. It is eight short stories that share a map. That is the shape you keep coming back to.\n\nSo yes, I think you will like it, and you will finish it in pieces. I have set that call on the water, and I wrote down what I learned about you and long games.',
    chunk: 6,
    every: 45,
  },
];

test('Talk: capturas', async () => {
  test.setTimeout(1_800_000);
  mkdirSync(OUT, { recursive: true });

  for (const size of SIZES) {
    // La apertura con el arco: un pronóstico fallado, lo terminado, lo jugado, el Plan.
    if (scene('opening')) {
      const opening = await open(
        talkOptions({
          seedNotebook: true,
          wrongCall: true,
          library: 'city',
          script: { turns: [RICH_TURN] },
        }),
      );
      try {
        await resize(opening, size.width, size.height);
        await go(opening.window, '/talk');
        await opening.window.locator('[data-starter]').first().waitFor();
        await cityDrawn(opening.window);
        await shot(opening.window, `talk-opening-${size.name}`);
        // Coger una caja: da un paso adelante y su pregunta cae en la caja de escribir.
        await opening.window.locator('[data-starter^="playing:"]').click();
        await shot(opening.window, `talk-opening-picked-${size.name}`);
      } finally {
        await close(opening);
      }
    }

    // Sin biblioteca: sin arco, el titular de siempre y su explicación.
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

    // Un turno entero: pensando, escribiendo y asentado.
    if (scene('turn') || scene('game') || scene('search') || scene('delete')) {
      const full = await open(
        talkOptions({
          seedNotebook: true,
          library: 'city',
          script: { turns: [SLOW_TURN, TALK_TURN, TALK_TURN] },
        }),
      );
      try {
        await resize(full, size.width, size.height);
        await go(full.window, '/talk');
        await full.window.locator('[data-starter]').first().waitFor();
        await cityDrawn(full.window);
        await full.window.locator('[data-starter^="plan:"]').click();
        await full.window.getByRole('textbox', { name: 'Say something' }).press('Enter');
        // Pensando: las cajas que mira entran a la luz y sus edificios se encienden.
        // (En una columna las cajas no se ven al hablar: basta con lo que miró en el hilo.)
        await full.window
          .locator(size.width >= 1100 ? '[data-camp-looked]' : '[data-answer] [data-looked-game]')
          .nth(3)
          .waitFor({ timeout: 20_000 });
        await shot(full.window, `talk-thinking-${size.name}`, 350);
        // Escribiendo: el farolillo en la tarjeta, encendido, y el texto saliendo caliente.
        await full.window
          .locator('[data-answer] [data-lantern="lit"]')
          .waitFor({ timeout: 20_000 });
        await full.window.waitForTimeout(1_200);
        await full.window.mouse.move(2, 2);
        await full.window.screenshot({ path: join(OUT, `talk-writing-${size.name}.png`) });
        // Asentado: el farolillo en el agua, la estrella nueva y la línea de la nota.
        await landed(full.window);
        await shot(full.window, `talk-settled-${size.name}`, 1_600);

        // Una charla de un juego: desde su ficha, esa caja sola, ya elegida.
        const gameId = full.sandbox.gameIds.get('Invented Kiln');
        await go(full.window, `/talk?game=${gameId}`);
        await full.window.getByRole('heading', { name: 'Talk about Invented Kiln' }).waitFor();
        // La caja viaja desde su sitio en la charla (0,7 s): que llegue.
        await shot(full.window, `talk-game-opening-${size.name}`, 1_600);
        await say(full.window, 'Would I play Invented Kiln again?');
        await landed(full.window);
        await shot(full.window, `talk-game-${size.name}`, 1_200);

        // Buscar: un título y un mensaje.
        if (size.width >= 1100) {
          await full.window.getByRole('searchbox', { name: 'Search your talks' }).fill('evenings');
          await full.window.locator('[data-search-result]').first().waitFor();
          await shot(full.window, `talk-search-${size.name}`);
          await full.window.getByRole('searchbox', { name: 'Search your talks' }).fill('');
        } else {
          await full.window.getByRole('button', { name: 'Other nights' }).first().click();
          await full.window.getByRole('searchbox', { name: 'Search your talks' }).fill('evenings');
          await full.window.locator('[data-search-result]').first().waitFor();
          await shot(full.window, `talk-search-${size.name}`);
          await full.window.getByRole('searchbox', { name: 'Search your talks' }).fill('');
        }

        // Una fila que pregunta antes de borrarse.
        const row = full.window.locator('[data-talk-row]').last();
        await row.hover();
        await row.getByRole('button', { name: /^More for/ }).click();
        await full.window.getByRole('button', { name: 'Delete', exact: true }).click();
        await row.getByRole('button', { name: 'Keep' }).waitFor();
        await shot(full.window, `talk-delete-ask-${size.name}`);
        await row.getByRole('button', { name: 'Keep' }).click();
      } finally {
        await close(full);
      }
    }

    // El cielo: arriba, una nota reescribiéndose, la que pregunta, el agua y la orilla.
    if (scene('sky')) {
      const sky = await open(
        talkOptions({
          sky: true,
          wrongCall: true,
          library: 'city',
          script: { turns: [TALK_TURN] },
        }),
      );
      try {
        await resize(sky, size.width, size.height);
        await go(sky.window, '/talk/notebook');
        await sky.window.getByRole('heading', { name: 'What it knows about you' }).waitFor();
        await sky.window.locator('[data-sky-call][data-zone="out"]').waitFor();
        await shot(sky.window, `talk-sky-${size.name}`, 1_000);
        // La que lleva tiempo sin mirarse: pregunta.
        const stale = sky.window.locator('[data-sky-note][data-brightness="dim"]').first();
        await stale.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await shot(sky.window, `talk-sky-stale-${size.name}`);
        // Una nota reescribiéndose, en su sitio.
        const note = sky.window.locator('[data-sky-note]', { hasText: 'Slow openings lose you.' });
        await note.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await note.locator('[data-sky-star]').click();
        await note.getByRole('button', { name: 'Rewrite' }).click();
        await sky.window
          .getByLabel('Rewrite this note')
          .fill('Slow openings lose you, unless the music is good');
        await sky.window.mouse.move(2, 2);
        await sky.window.waitForTimeout(500);
        await sky.window.screenshot({ path: join(OUT, `talk-sky-rewrite-${size.name}.png`) });
        await sky.window.getByRole('button', { name: 'Cancel' }).click();
        // El agua: el marcador y los farolillos por zonas.
        await go(sky.window, '/talk/notebook#water');
        await shot(sky.window, `talk-sky-water-${size.name}`, 1_200);
        // El cielo hasta el horizonte, de una pieza (con la página de siempre
        // y con una mucho más alta).
        const page = sky.window.locator('[data-testid="notebook-page"] > div');
        const toHorizon = async (): Promise<void> => {
          await page.evaluate((el) => {
            const water = el.querySelector('#water') as HTMLElement;
            el.scrollTop = water.offsetTop - el.clientHeight + 140;
          });
        };
        await toHorizon();
        await shot(sky.window, `talk-sky-horizon-${size.name}`);
        await page.evaluate((el) => {
          el.scrollTop = 0;
        });
        for (let index = 0; index < 7; index++) {
          await sky.window.getByRole('button', { name: 'Write a note yourself' }).click();
          await sky.window
            .getByLabel('Your note, in your own words')
            .fill(`An invented note number ${index + 1}, long enough to wrap onto a second line.`);
          await sky.window
            .getByLabel('Which constellation')
            .selectOption(index % 2 === 0 ? 'pulls_you_in' : 'where_you_are');
          await sky.window.getByRole('button', { name: 'Put it in the sky' }).click();
          await sky.window
            .locator('[data-sky-note]', { hasText: `An invented note number ${index + 1},` })
            .waitFor();
        }
        await toHorizon();
        await shot(sky.window, `talk-sky-tall-horizon-${size.name}`);
        // La orilla, al pie.
        await sky.window.locator('[data-testid="notebook-page"] > div').evaluate((el) => {
          el.scrollTop = el.scrollHeight;
        });
        await shot(sky.window, `talk-sky-foot-${size.name}`);
      } finally {
        await close(sky);
      }
    }

    // El cielo sin nada todavía.
    if (scene('sky-empty')) {
      const empty = await open(talkOptions({ library: 'empty' }), false);
      try {
        await resize(empty, size.width, size.height);
        await go(empty.window, '/talk/notebook');
        await empty.window.getByRole('heading', { name: 'What it knows about you' }).waitFor();
        await shot(empty.window, `talk-sky-empty-${size.name}`, 1_000);
      } finally {
        await close(empty);
      }
    }

    // Un hilo largo, con varias respuestas.
    if (scene('long')) {
      const long = await open(
        talkOptions({
          seedNotebook: true,
          library: 'city',
          script: { turns: [TALK_TURN, TALK_TURN, TALK_TURN] },
        }),
      );
      try {
        await resize(long, size.width, size.height);
        await go(long.window, '/talk');
        const questions = [
          'Will I finish Invented Lantern this time?',
          'And Invented Kiln, would I play it again?',
          'What about something short for Sunday?',
        ];
        for (const text of questions) {
          await say(long.window, text);
          await landed(long.window);
          await long.window.getByRole('button', { name: 'Send' }).waitFor();
        }
        await long.window
          .getByRole('textbox', { name: 'Say something' })
          .fill('A longer message\nthat runs\nover several\nlines in the box\nbefore it is sent');
        await shot(long.window, `talk-long-${size.name}`, 1_000);
      } finally {
        await close(long);
      }
    }
  }
  console.log(`[talk] capturas en ${OUT}`);
});

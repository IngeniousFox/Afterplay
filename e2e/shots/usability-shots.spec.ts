import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { giveCovers } from '../covers';
import { gameIdOf, launchAfterplay, type LaunchedApp } from '../fixtures';
import { OLD_TALK_TITLE, talkOptions } from '../talkFixture';
import {
  answerCatalog,
  answerRadar,
  CATALOG_TITLE,
  RADAR_TITLE,
  USABILITY_SEED,
} from '../usabilityFixture';

// CAPTURAS DEL REPASO DE USABILIDAD. No es un test: recorre, a 1920 × 1080 y
// a 1366 × 768, lo que cambió en cada parte, sobre la biblioteca inventada de
// e2e/usabilityFixture.ts. Guarda los PNG FUERA del repo (por defecto, en la
// carpeta temporal):
//
//   npm run build
//   $env:USABILITY_SHOTS_DIR='<carpeta>'; npx playwright test -c playwright.shots.config.ts usability-shots
//
// USABILITY_SHOTS_PARTS='a,b' acota las partes.

const OUT = process.env.USABILITY_SHOTS_DIR ?? join(tmpdir(), 'afterplay-usability-shots');
const SIZES = [
  { name: '1920', width: 1920, height: 1080 },
  { name: '1366', width: 1366, height: 768 },
] as const;
const onlyParts = process.env.USABILITY_SHOTS_PARTS?.split(',');
const part = (name: string): boolean => !onlyParts || onlyParts.includes(name);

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

const shotOf =
  (page: Page, size: string) =>
  async (name: string, settle = 700): Promise<void> => {
    await page.mouse.move(2, 2);
    await page.waitForTimeout(settle);
    await page.screenshot({ path: join(OUT, `${name}-${size}.png`) });
  };

const openLibrary = async (): Promise<LaunchedApp> => {
  const launched = await launchAfterplay({ games: USABILITY_SEED });
  await giveCovers(
    launched.app,
    launched.window,
    launched.sandbox,
    USABILITY_SEED.map((game) => game.title),
  );
  await answerRadar(launched.app);
  await answerCatalog(launched.app);
  return launched;
};

const close = async (launched: LaunchedApp): Promise<void> => {
  await launched.app.close().catch(() => {});
  launched.sandbox.cleanup();
};

test('Usability: captures', async () => {
  test.setTimeout(1_200_000);
  mkdirSync(OUT, { recursive: true });

  for (const size of SIZES) {
    if (part('a')) {
      const launched = await openLibrary();
      const { window } = launched;
      const shot = shotOf(window, size.name);
      try {
        await resize(launched, size.width, size.height);
        // The Plan: Up next with its handles and arrows, the queue with its pins.
        await go(window, '/plan');
        await window.getByRole('region', { name: 'Up next' }).waitFor();
        await shot('a-plan-rows');
        await window.getByRole('button', { name: /On the horizon/ }).click();
        await window.getByRole('button', { name: 'Not interested', exact: true }).waitFor();
        await window
          .getByRole('region', { name: 'On the horizon' })
          .evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await shot('a-plan-horizon');

        // A game opened from Sessions says it goes back there.
        await go(window, '/sessions');
        await window.getByRole('button', { name: 'Open Usability Lantern' }).click();
        await window.getByRole('button', { name: 'Back to Sessions' }).waitFor();
        await shot('a-game-back-sessions', 1_200);
        await window.getByRole('tab', { name: 'Sessions' }).click();
        await shot('a-game-sessions-tab', 1_000);
        await go(window, `/plan/${gameIdOf(launched.sandbox, 'Usability Harbour')}`);
        await window.getByRole('button', { name: 'Back to Plan' }).waitFor();
        await shot('a-plan-game-back', 1_200);
      } finally {
        await close(launched);
      }

      // The sky: a chosen note shows its actions; Talk: the list and the header.
      const talk = await launchAfterplay(talkOptions({ sky: true, oldTalk: true }));
      try {
        await resize(talk, size.width, size.height);
        const shotTalk = shotOf(talk.window, size.name);
        await go(talk.window, '/talk/notebook');
        await talk.window.getByRole('heading', { name: 'What it knows about you' }).waitFor();
        const note = talk.window.locator('[data-sky-note]', {
          hasText: 'Slow openings lose you.',
        });
        await note.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await note.getByText('Slow openings lose you.', { exact: true }).click();
        await note.getByRole('button', { name: 'Rewrite' }).waitFor();
        await shotTalk('a-sky-note-chosen', 1_000);
        await go(talk.window, '/talk');
        await talk.window.getByRole('link', { name: OLD_TALK_TITLE }).first().click();
        await talk.window.getByRole('button', { name: 'Rename this talk' }).waitFor();
        await shotTalk('a-talk-list', 1_400);
      } finally {
        await close(talk);
      }
    }

    if (part('b')) {
      const launched = await openLibrary();
      const { window } = launched;
      const shot = shotOf(window, size.name);
      const dialog = window.getByRole('dialog');
      const choose = async (label: RegExp): Promise<void> => {
        await dialog.getByRole('radio', { name: label }).click();
      };
      try {
        await resize(launched, size.width, size.height);
        // From the top bar, on Home: "I have it" is marked, before typing anything.
        await window.getByRole('button', { name: 'Add game' }).first().click();
        await dialog.getByRole('radiogroup', { name: 'Where does it go?' }).waitFor();
        await shot('b-add-from-topbar');
        await dialog.getByRole('textbox', { name: 'Search a game' }).fill('Candidate');
        await dialog.getByRole('button', { name: new RegExp(CATALOG_TITLE) }).waitFor();
        await shot('b-add-search-results');
        await dialog.getByRole('button', { name: new RegExp(CATALOG_TITLE) }).click();
        await dialog.getByRole('button', { name: 'Add to library' }).waitFor();
        await shot('b-add-chosen-library', 1_000);
        await choose(/^I want to play it/);
        await dialog.getByRole('button', { name: 'Add to Plan' }).waitFor();
        await shot('b-add-chosen-plan', 1_000);
        await window.keyboard.press('Escape');

        // From the Plan: "Plan a game" opens the same dialog on "I want to play it".
        await go(window, '/plan');
        await window.getByRole('button', { name: 'Plan a game' }).click();
        await dialog.getByRole('radiogroup', { name: 'Where does it go?' }).waitFor();
        await shot('b-add-from-plan');
        await window.keyboard.press('Escape');

        // From the radar: the game already chosen, both answers in sight.
        await window.getByRole('button', { name: /On the horizon/ }).click();
        await window.getByRole('button', { name: RADAR_TITLE, exact: true }).click();
        await dialog.getByRole('button', { name: 'Add to Plan' }).waitFor();
        await shot('b-add-from-radar', 1_000);
        await window.keyboard.press('Escape');
      } finally {
        await close(launched);
      }
    }

    if (part('c')) {
      const launched = await openLibrary();
      const { window } = launched;
      const shot = shotOf(window, size.name);
      const palette = window.getByRole('dialog', { name: 'Search games, screens and actions' });
      const type = async (text: string): Promise<void> => {
        await palette.getByRole('combobox').fill(text);
        await window.waitForTimeout(300);
      };
      try {
        await resize(launched, size.width, size.height);
        await go(window, '/home');
        await window.keyboard.press('Control+k');
        await palette.getByRole('group', { name: 'Go to' }).waitFor();
        await shot('c-palette-empty');
        await type('plan');
        await shot('c-palette-plan');
        await type('usability');
        await shot('c-palette-title');
        await type('igdb');
        await shot('c-palette-keyword');
        await window.keyboard.press('Escape');
        // In Stats the palette still filters by game; places and actions come below.
        await go(window, '/stats');
        await window.keyboard.press('Control+k');
        await type('lantern');
        await shot('c-palette-stats');
        await window.keyboard.press('Escape');
      } finally {
        await close(launched);
      }
    }
  }
});

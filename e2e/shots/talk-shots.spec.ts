import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { launchAfterplay, type LaunchedApp } from '../fixtures';
import { TALK_TURN, talkOptions } from '../talkFixture';

// CAPTURAS DEL COMPAÑERO TALK (fase 3). No es un test: recorre Talk vacío, a
// media respuesta y terminado con veredicto, el cuaderno, Ajustes → Talk y la
// entrada desde la caja y la ficha, a 1440 y a 1000 px, con el motor con
// guion de e2e y datos inventados. Guarda los PNG FUERA del repo:
//
//   npm run build
//   $env:TALK_SHOTS_DIR='<carpeta>'; npx playwright test -c playwright.shots.config.ts talk-shots

const OUT = process.env.TALK_SHOTS_DIR ?? '';
const SIZES = [
  { name: '1440', width: 1440, height: 980 },
  { name: '1000', width: 1000, height: 900 },
] as const;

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
  await launched.window.waitForTimeout(400);
};

const shot = async (page: Page, name: string): Promise<void> => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
};

const say = async (page: Page, text: string): Promise<void> => {
  const box = page.getByRole('textbox', { name: 'Say something' });
  await box.fill(text);
  await box.press('Enter');
};

test.skip(!OUT, 'TALK_SHOTS_DIR sin poner');

test('Talk: capturas', async () => {
  test.setTimeout(600_000);
  mkdirSync(OUT, { recursive: true });

  for (const size of SIZES) {
    // Vacío: Talk recién encendido, sin cuaderno ni conversaciones.
    const empty = await launchAfterplay(talkOptions({}));
    try {
      await resize(empty, size.width, size.height);
      await go(empty.window, '/talk');
      await empty.window.getByRole('heading', { name: 'Talk about games' }).waitFor();
      await shot(empty.window, `talk-empty-${size.name}`);
    } finally {
      await empty.app.close().catch(() => {});
      empty.sandbox.cleanup();
    }

    // A media respuesta y terminada, con cuaderno sembrado.
    const slow = [...TALK_TURN.slice(0, 3), { wait: 6_000 }, ...TALK_TURN.slice(3)];
    const full = await launchAfterplay(
      talkOptions({ seedNotebook: true, script: { turns: [slow] } }),
    );
    try {
      await resize(full, size.width, size.height);
      await go(full.window, '/talk');
      await say(full.window, 'Will I finish Invented Lantern this time?');
      await full.window.getByText('came back each time').waitFor();
      await shot(full.window, `talk-mid-answer-${size.name}`);
      await full.window.getByRole('heading', { name: 'You will finish this one.' }).waitFor();
      await full.window.getByText('I wrote down that short evenings').waitFor();
      await full.window.locator('[data-verdict]').last().scrollIntoViewIfNeeded();
      await shot(full.window, `talk-verdict-${size.name}`);

      await go(full.window, '/talk/notebook');
      await full.window.getByRole('heading', { name: 'What it knows about you' }).waitFor();
      await shot(full.window, `notebook-${size.name}`);

      await go(full.window, '/settings/talk');
      await full.window.getByText('Which Claude does the talking').waitFor();
      await shot(full.window, `settings-talk-${size.name}`);

      const gameId = full.sandbox.gameIds.get('Invented Lantern');
      await go(full.window, `/games/${gameId}`);
      await full.window.locator('[data-talk-entry]').waitFor();
      await shot(full.window, `game-page-entry-${size.name}`);

      await go(full.window, '/home');
      await full.window.getByRole('button', { name: 'Turn the box over', exact: true }).click();
      await full.window.locator('[data-box] [data-talk-entry]').waitFor();
      await shot(full.window, `box-entry-${size.name}`);
    } finally {
      await full.app.close().catch(() => {});
      full.sandbox.cleanup();
    }

    // Un pronóstico que lo jugado dio por fallado (fase 4): la línea y el cuaderno.
    const checked = await launchAfterplay(talkOptions({ seedNotebook: true, wrongCall: true }));
    try {
      await resize(checked, size.width, size.height);
      await go(checked.window, '/talk');
      await checked.window.locator('[data-follow-up]').waitFor();
      await shot(checked.window, `talk-wrong-call-${size.name}`);
      await go(checked.window, '/talk/notebook');
      await checked.window.locator('[data-resolution="wrong"]').first().waitFor();
      await checked.window.locator('[data-resolution="wrong"]').first().scrollIntoViewIfNeeded();
      await shot(checked.window, `notebook-checked-${size.name}`);
    } finally {
      await checked.app.close().catch(() => {});
      checked.sandbox.cleanup();
    }
  }
});

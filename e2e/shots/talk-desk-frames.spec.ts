import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { giveCovers } from '../covers';
import { launchAfterplay, type LaunchedApp } from '../fixtures';
import { COVERED_TITLES, RICH_TURN, talkOptions } from '../talkFixture';

// EL ESCRITORIO DE TALK EN MOVIMIENTO, FOTOGRAMA A FOTOGRAMA (fase 4). No es
// un test: graba con el screencast de Chromium (un fotograma por pintado, ~16
// a 40 ms) las cajas que entran, coger una, el primer envío (la caja de
// escribir que viaja), las carátulas que salen de la estantería mientras
// trabaja, el resguardo que se posa y una fila que se borra. Datos inventados
// y carátulas de mentira. Guarda FUERA del repo (por defecto, en la carpeta
// temporal):
//
//   npm run build
//   $env:TALK_DESK_FRAMES_DIR='<carpeta>'; npx playwright test -c playwright.shots.config.ts talk-desk-frames

const OUT = process.env.TALK_DESK_FRAMES_DIR ?? join(tmpdir(), 'afterplay-talk-desk-frames');

const SIZES = [
  { width: 1440, height: 900 },
  { width: 2000, height: 1100 },
];

/** Graba la página mientras corre `action`, y un poco después. */
const record = async (
  page: Page,
  name: string,
  action: () => Promise<void>,
  tail = 600,
): Promise<void> => {
  const dir = join(OUT, name);
  mkdirSync(dir, { recursive: true });
  const session = await page.context().newCDPSession(page);
  const frames: { at: number; data: string }[] = [];
  const started = Date.now();
  session.on('Page.screencastFrame', (frame) => {
    frames.push({ at: Date.now() - started, data: frame.data });
    void session.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {});
  });
  await session.send('Page.startScreencast', { format: 'jpeg', quality: 72, everyNthFrame: 1 });
  try {
    await action();
    await page.waitForTimeout(tail);
  } finally {
    await session.send('Page.stopScreencast').catch(() => {});
    await session.detach().catch(() => {});
  }
  frames.forEach((frame, index) => {
    writeFileSync(
      join(dir, `${String(index).padStart(4, '0')}-${String(frame.at).padStart(5, '0')}ms.jpg`),
      Buffer.from(frame.data, 'base64'),
    );
  });
  const gaps = frames.slice(1).map((frame, index) => frame.at - frames[index]!.at);
  writeFileSync(
    join(dir, 'frames.json'),
    JSON.stringify({ frames: frames.length, maxGapMs: Math.max(0, ...gaps) }, null, 1),
  );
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
};

const go = async (page: Page, hash: string): Promise<void> => {
  await page.evaluate((target) => {
    globalThis.location.hash = `#${target}`;
  }, hash);
  await page.waitForFunction((target) => globalThis.location.hash === `#${target}`, hash);
};

test('Talk: el escritorio en movimiento, en fotogramas', async () => {
  test.setTimeout(900_000);
  for (const size of SIZES) {
    const tag = String(size.width);
    const launched = await launchAfterplay(
      talkOptions({
        seedNotebook: true,
        wrongCall: true,
        library: 'wide',
        script: { turns: [RICH_TURN, [{ text: 'Fine.' }]] },
      }),
    );
    try {
      const page = launched.window;
      const titles = COVERED_TITLES.filter((title) => launched.sandbox.gameIds.has(title));
      await giveCovers(launched.app, page, launched.sandbox, titles);
      await resize(launched, size.width, size.height);
      await go(page, '/home');
      await page.waitForTimeout(400);

      // 1. Las cajas entran al mostrarse la apertura.
      await record(
        page,
        `boxes-enter-${tag}`,
        async () => {
          await go(page, '/talk');
          await page.locator('[data-starter]').first().waitFor();
        },
        900,
      );

      // 2. Coger una caja: viaja junto al titular y su pregunta cae abajo.
      await page.mouse.move(2, 2);
      await record(page, `pick-box-${tag}`, async () => {
        await page.locator('[data-starter^="playing:"]').click();
      });

      // 3-5. El primer envío: la caja de escribir viaja, las cajas se van, la
      // lámpara respira, las carátulas salen de la estantería y el resguardo
      // se posa cuando empieza a escribir.
      await record(
        page,
        `first-send-${tag}`,
        async () => {
          await page.getByRole('textbox', { name: 'Say something' }).press('Enter');
          await page.locator('[data-answer][data-phase="settled"]').waitFor({ timeout: 30_000 });
        },
        900,
      );

      // 6. Una fila que se borra (la de otra charla, para ver cerrarse el hueco).
      await page.getByRole('button', { name: 'New talk' }).first().click();
      await page.getByRole('textbox', { name: 'Say something' }).fill('A second talk');
      await page.getByRole('textbox', { name: 'Say something' }).press('Enter');
      await page.locator('[data-answer][data-phase="settled"]').waitFor({ timeout: 30_000 });
      const id = await page
        .locator('[data-talk-row]')
        .filter({ hasText: 'How is Invented' })
        .getAttribute('data-talk-row');
      const row = page.locator(`[data-talk-row="${id}"]`);
      await row.hover();
      await row.getByRole('button', { name: /^More for/ }).click();
      await page.getByRole('button', { name: 'Delete', exact: true }).click();
      await record(page, `delete-row-${tag}`, async () => {
        await row.getByRole('button', { name: 'Delete', exact: true }).click();
        await row.waitFor({ state: 'detached' });
      });
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  }
  console.log(`[talk] fotogramas en ${OUT}`);
});

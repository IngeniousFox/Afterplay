import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { giveCovers } from '../covers';
import { launchAfterplay, type LaunchedApp } from '../fixtures';
import { COVERED_TITLES, TALK_TURN, talkOptions } from '../talkFixture';

// LA ORILLA DE TALK EN MOVIMIENTO, FOTOGRAMA A FOTOGRAMA. No es un test: graba
// con el screencast de Chromium (un fotograma por pintado, ~16 a 40 ms) el
// primer envío (el arco que se va, la caja elegida que viaja a la derecha, la caja de escribir que baja y el panorama que
// se encoge) y lo que pasa al acabar la respuesta (el farolillo que deja la
// tarjeta y baja al agua, y la línea de la nota de la que sube una chispa
// que se vuelve estrella), y la cámara que se inclina al cielo y vuelve a la
// orilla. Datos inventados y carátulas de mentira. Guarda FUERA del repo:
//
//   npm run build
//   $env:TALK_SHORE_FRAMES_DIR='<carpeta>'; npx playwright test -c playwright.shots.config.ts talk-shore-frames

const OUT = process.env.TALK_SHORE_FRAMES_DIR ?? join(tmpdir(), 'afterplay-talk-shore-frames');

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

test('Talk: la orilla en movimiento, en fotogramas', async () => {
  test.setTimeout(900_000);
  for (const size of SIZES) {
    const tag = String(size.width);
    // Una respuesta que tarda un poco en empezar a escribir y apunta un
    // pronóstico y una nota: hay farolillo y chispa.
    const turn = [
      { wait: 1_200 },
      ...TALK_TURN.filter((step) => !('text' in step)),
      {
        text: 'You played it three evenings running and came back each time. I wrote down that short evenings keep you coming back.',
        chunk: 8,
        every: 40,
      },
    ];
    const launched = await launchAfterplay(
      talkOptions({ seedNotebook: true, library: 'city', script: { turns: [turn] } }),
    );
    try {
      const page = launched.window;
      const titles = COVERED_TITLES.filter((title) => launched.sandbox.gameIds.has(title));
      await giveCovers(launched.app, page, launched.sandbox, titles);
      await resize(launched, size.width, size.height);
      await go(page, '/talk');
      await page.locator('[data-starter]').first().waitFor();
      await page.locator('[data-talk-city]').first().waitFor({ timeout: 15_000 });
      await page.waitForTimeout(1_500);
      await page.locator('[data-starter^="playing:"]').click();
      await page.mouse.move(2, 2);
      await page.waitForTimeout(500);

      // 1. El primer envío: un solo movimiento, de la apertura a la charla.
      await record(
        page,
        `first-send-${tag}`,
        async () => {
          await page.getByRole('textbox', { name: 'Say something' }).press('Enter');
          await page.waitForTimeout(1_600);
        },
        0,
      );

      // 2 y 3. Al acabar: el farolillo baja al agua y la chispa sube a su estrella.
      await page.locator('[data-answer] [data-answer-text]').waitFor({ timeout: 20_000 });
      await record(
        page,
        `landing-${tag}`,
        async () => {
          await page.waitForFunction(
            () =>
              [...document.querySelectorAll('[data-answer]')].at(-1)?.hasAttribute('data-landed'),
            undefined,
            { timeout: 30_000 },
          );
        },
        1_400,
      );

      // 4 y 5. Mirar arriba y volver: la cámara se inclina al cielo y baja a la orilla.
      await page.mouse.move(2, 2);
      await page.waitForTimeout(400);
      await record(
        page,
        `tilt-up-${tag}`,
        async () => {
          await page.locator('[data-look-up]').click();
          await page.getByRole('heading', { name: 'What it knows about you' }).waitFor();
          await page.waitForTimeout(700);
        },
        0,
      );
      await record(
        page,
        `tilt-down-${tag}`,
        async () => {
          await page.getByRole('link', { name: 'Back to the shore' }).first().click();
          await page.waitForTimeout(800);
        },
        0,
      );
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  }
  console.log(`[talk] fotogramas en ${OUT}`);
});

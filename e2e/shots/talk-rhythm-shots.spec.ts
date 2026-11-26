import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type Page } from '@playwright/test';
import { launchAfterplay, type LaunchedApp } from '../fixtures';
import { RHYTHM_SCRIPTS, talkOptions } from '../talkFixture';
import { rhythmStats, startRhythm, stopRhythm } from '../talkRhythm';

// EL RITMO DE UN TURNO, FOTOGRAMA A FOTOGRAMA. No es un test: graba un turno
// de cada cadencia (`RHYTHM_SCRIPTS`) como fotogramas cada ~50 ms, a 1440 y
// 2000 px y uno por debajo de 1280, con el motor con guion de e2e y datos
// inventados. Junto a cada serie, `stats.json` con lo medido dentro de la
// página. Guarda FUERA del repo (por defecto, en la carpeta temporal):
//
//   npm run build
//   $env:TALK_RHYTHM_DIR='<carpeta>'; npx playwright test -c playwright.shots.config.ts talk-rhythm

const OUT = process.env.TALK_RHYTHM_DIR ?? join(tmpdir(), 'afterplay-talk-rhythm');

const RUNS: { cadence: keyof typeof RHYTHM_SCRIPTS; width: number; height: number }[] = [
  ...(['burst', 'batches', 'slowStart', 'toolsThenText', 'lateCall'] as const).flatMap(
    (cadence) => [
      { cadence, width: 1440, height: 900 },
      { cadence, width: 2000, height: 1100 },
    ],
  ),
  { cadence: 'toolsThenText', width: 1000, height: 820 },
  { cadence: 'batches', width: 1000, height: 820 },
];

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

test('Talk: el ritmo de un turno, en fotogramas', async () => {
  test.setTimeout(900_000);
  for (const run of RUNS) {
    const dir = join(OUT, `${run.cadence}-${run.width}`);
    mkdirSync(dir, { recursive: true });
    const engine = run.cadence === 'slowStart' ? 'local-claude' : 'api-key';
    const launched = await launchAfterplay(
      talkOptions({ seedNotebook: true, engine, script: { turns: [RHYTHM_SCRIPTS[run.cadence]] } }),
    );
    try {
      const page = launched.window;
      await resize(launched, run.width, run.height);
      await go(page, '/talk');
      await page.getByRole('heading', { name: 'Talk about games' }).waitFor();
      await startRhythm(page);
      const box = page.getByRole('textbox', { name: 'Say something' });
      await box.fill('How will Invented Lantern go for me?');
      const started = Date.now();
      await box.press('Enter');
      const settled = page.locator('[data-answer][data-phase="settled"]');
      let index = 0;
      let after = 0;
      // Hasta que está escrita, y un poco más (las notas entran al final).
      while (Date.now() - started < 30_000 && after < 16) {
        const at = Date.now() - started;
        await page.screenshot({
          path: join(
            dir,
            `${String(index++).padStart(4, '0')}-${String(at).padStart(5, '0')}ms.jpg`,
          ),
          type: 'jpeg',
          quality: 70,
        });
        if (after > 0 || (await settled.count()) > 0) after++;
        const wait = 50 - ((Date.now() - started) % 50);
        await page.waitForTimeout(wait);
      }
      const samples = await stopRhythm(page);
      writeFileSync(
        join(dir, 'stats.json'),
        JSON.stringify({ stats: rhythmStats(samples), samples }, null, 1),
      );
    } finally {
      await launched.app.close().catch(() => {});
      launched.sandbox.cleanup();
    }
  }
  console.log(`[ritmo] fotogramas en ${OUT}`);
});

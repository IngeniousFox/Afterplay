import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from '@playwright/test';
import { gameIdOf, goTo, launchAfterplay } from '../fixtures';
import { tinyLibrary, whatDrawsYouAfterSeed, whatDrawsYouLibrary } from '../whatDrawsYouFixture';
import { seedShotCover } from './statsShotCovers';

// CAPTURAS DEL CAPÍTULO «WHAT DRAWS YOU» (Stats › You) a 1600 y a 1000 px, con
// la biblioteca sintética del capítulo (e2e/whatDrawsYouFixture.ts) y con una
// biblioteca mínima (cada tarjeta, una línea). Nada personal.
//
//   npm run build
//   $env:SHOTS_SET='stats-draws'; npx playwright test -c playwright.shots.config.ts stats-draws

const SET = process.env.SHOTS_SET ?? 'stats-draws';
const OUT = join(process.cwd(), 'docs', 'redesign', 'screens', SET);

test('capturas del capítulo What draws you', async () => {
  test.setTimeout(240_000);
  mkdirSync(OUT, { recursive: true });
  for (const [name, options] of [
    ['full', { games: whatDrawsYouLibrary(), afterSeed: whatDrawsYouAfterSeed }],
    ['tiny', { games: tinyLibrary() }],
  ] as const) {
    const { app, window, sandbox } = await launchAfterplay(options);
    try {
      // Portadas sintéticas (sin red) para las piezas que enseñan carátulas.
      if (name === 'full') {
        const titles = options.games.map((game) => game.title);
        for (const [index, title] of titles.entries()) {
          const coverUrl = seedShotCover(sandbox.userDataDir, title, index);
          await window.evaluate(
            ({ id, patch }) => globalThis.api.games.update(id as never, patch),
            {
              id: gameIdOf(sandbox, title),
              patch: { coverUrl },
            },
          );
        }
        await window.reload();
        await window.waitForLoadState('domcontentloaded');
        await window.getByRole('link', { name: 'Home', exact: true }).waitFor({ state: 'visible' });
      }
      await window.emulateMedia({ reducedMotion: 'reduce' });
      for (const width of name === 'full' ? [1600, 1000] : [1600]) {
        await app.evaluate(({ BrowserWindow }, size) => {
          for (const w of BrowserWindow.getAllWindows()) {
            if (w.isVisible()) w.setContentSize(size, 1000);
          }
        }, width);
        await goTo(window, '/stats?tab=you');
        const chapter = window.locator('[data-stats-chapter="what-draws-you"]');
        await chapter.waitFor();
        await window.waitForTimeout(800);
        // La pantalla de Stats tiene su propio scroller: se baja por pasos
        // desde el encabezado del capítulo hasta su final.
        const scroller = window.locator('.afterplay-stats-screen').first();
        const { top, bottom, client } = await chapter.evaluate((el) => {
          const box = el.getBoundingClientRect();
          const scrollerEl = el.closest('.afterplay-stats-screen') as HTMLElement;
          const frame = scrollerEl.getBoundingClientRect();
          return {
            top: box.top - frame.top + scrollerEl.scrollTop - 16,
            bottom: box.bottom - frame.top + scrollerEl.scrollTop,
            client: scrollerEl.clientHeight,
          };
        });
        let step = 0;
        for (let y = top; step === 0 || y < bottom - client * 0.5; y += client * 0.85) {
          step += 1;
          await scroller.evaluate(
            (el, to) => el.scrollTo({ top: to, behavior: 'instant' as ScrollBehavior }),
            Math.round(y),
          );
          await window.waitForTimeout(300);
          await window.screenshot({ path: join(OUT, `draws-${name}-${width}-${step}.png`) });
        }
      }
      if (name === 'full') {
        await window
          .locator('[data-insight="what-draws-you.sagas"] .afterplay-insight-drilldown')
          .click();
        await window.waitForTimeout(500);
        await window.screenshot({ path: join(OUT, 'draws-drilldown.png') });
      }
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  }
});

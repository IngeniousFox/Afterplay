import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from '@playwright/test';
import { goTo, launchAfterplay } from '../fixtures';
import { whatsNextCompareSeed } from '../whatsNextCompareSeed';
import { seedStatsCovers } from './statsCoverArt';

// CAPTURAS DE YOU › WHAT'S NEXT Y DE COMPARE a 1600 y a 1000 px, con la
// biblioteca sintética de e2e/whatsNextCompareSeed.ts. Nada personal.
//
//   npm run build
//   $env:SHOTS_SET='stats-next-compare'; npx playwright test -c playwright.shots.config.ts stats-next-compare

const SET = process.env.SHOTS_SET ?? 'stats-next-compare';
const OUT = join(process.cwd(), 'docs', 'redesign', 'screens', SET);

test("capturas de What's next y Compare", async () => {
  test.setTimeout(240_000);
  mkdirSync(OUT, { recursive: true });
  const { app, window, sandbox } = await launchAfterplay(whatsNextCompareSeed());
  try {
    await seedStatsCovers(sandbox, window);
    await window.emulateMedia({ reducedMotion: 'reduce' });
    for (const width of [1600, 1000]) {
      await app.evaluate(({ BrowserWindow }, size) => {
        for (const entry of BrowserWindow.getAllWindows())
          if (entry.isVisible()) entry.setContentSize(size, 1000);
      }, width);
      await window.waitForFunction((size) => globalThis.innerWidth === size, width);

      await goTo(window, '/stats?tab=you');
      const heading = window.locator('#stats-whats-next');
      await heading.waitFor();
      await window.waitForTimeout(800);
      await heading.evaluate((element) => element.scrollIntoView({ block: 'start' }));
      await window.waitForTimeout(500);
      await window.screenshot({ path: join(OUT, `whats-next-${width}-1.png`) });
      await window
        .locator('.afterplay-stats-screen')
        .first()
        .evaluate((element) =>
          element.scrollBy({ top: 850, behavior: 'instant' as ScrollBehavior }),
        );
      await window.waitForTimeout(500);
      await window.screenshot({ path: join(OUT, `whats-next-${width}-2.png`) });

      // El simulador movido: 20 h y sin los largos.
      const whatIf = window.locator('[data-insight="whats-next.what-if"]');
      await whatIf.locator('input[type="range"]').fill('20');
      await whatIf.getByRole('switch').click();
      await whatIf.scrollIntoViewIfNeeded();
      await window.waitForTimeout(300);
      await whatIf.screenshot({ path: join(OUT, `whats-next-${width}-simulated.png`) });

      await goTo(window, '/stats?tab=compare');
      const scroller = window.locator('.afterplay-stats-screen').first();
      await window.locator('[data-insight="compare.metrics"]').waitFor();
      await window.waitForTimeout(800);
      const { height, client } = await scroller.evaluate((element) => ({
        height: element.scrollHeight,
        client: element.clientHeight,
      }));
      const steps = Math.min(6, Math.ceil(height / (client * 0.85)));
      for (let index = 0; index < steps; index++) {
        await scroller.evaluate(
          (element, top) => element.scrollTo({ top, behavior: 'instant' as ScrollBehavior }),
          Math.round(index * client * 0.85),
        );
        await window.waitForTimeout(400);
        await window.screenshot({ path: join(OUT, `compare-${width}-${index + 1}.png`) });
      }
    }
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

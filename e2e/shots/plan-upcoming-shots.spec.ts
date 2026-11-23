import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from '@playwright/test';
import { goTo, launchAfterplay } from '../fixtures';
import {
  MISSING_KEYS_STATUS,
  buildUpcomingFeed,
  readyStatus,
  seedUpcoming,
} from '../upcomingFixture';
import { whatYouPlayedAfterSeed, whatYouPlayedLibrary } from '../whatYouPlayedFixture';
import { seedShotCover } from './statsShotCovers';
import { EMPTY_UPCOMING_FEED } from '../../src/shared/upcoming';

// CAPTURAS DE PLAN > UPCOMING a 1600 y 1000 px: «These weeks», un mes pasado,
// «Further out», «For you» encendido y el aviso sin claves. Feed sembrado
// (e2e/upcomingFixture.ts) con portadas sintéticas en la caché de imágenes y
// la biblioteca de «What you played» para que haya huella de etiquetas.
//
//   npm run build
//   $env:SHOTS_SET='upcoming'; npx playwright test -c playwright.shots.config.ts plan-upcoming

const SET = process.env.SHOTS_SET ?? 'upcoming';
const OUT = join(process.cwd(), 'docs', 'redesign', 'screens', SET);

test('capturas de Plan > Upcoming', async () => {
  test.setTimeout(300_000);
  mkdirSync(OUT, { recursive: true });
  const { app, window, sandbox } = await launchAfterplay({
    games: whatYouPlayedLibrary(),
    afterSeed: whatYouPlayedAfterSeed,
  });
  const resize = (width: number, height: number): Promise<void> =>
    app.evaluate(
      ({ BrowserWindow }, size) => {
        for (const w of BrowserWindow.getAllWindows())
          if (w.isVisible()) w.setContentSize(size.width, size.height);
      },
      { width, height },
    );
  const shot = async (name: string): Promise<void> => {
    await window.waitForTimeout(700);
    await window.screenshot({ path: join(OUT, `${name}.png`) });
  };
  const rail = window.getByRole('navigation', { name: 'Jump to' });
  try {
    await window.emulateMedia({ reducedMotion: 'reduce' });
    const feed = buildUpcomingFeed({
      cover: (title, index) => seedShotCover(sandbox.userDataDir, title, index),
    });
    await seedUpcoming(app, window, { feed, status: readyStatus() });

    for (const width of [1600, 1000]) {
      await resize(width, 1000);
      await goTo(window, '/plan');
      await shot(`plan-queue-${width}`);
      await goTo(window, '/plan?tab=upcoming');
      await window.getByRole('heading', { name: 'These weeks' }).waitFor();
      await shot(`upcoming-weeks-${width}`);

      const october = feed.months.at(-1)!.month;
      const label = new Date(october).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
      await rail.getByRole('button', { name: label, exact: true }).click();
      await shot(`upcoming-month-${width}`);

      await rail.getByRole('button', { name: 'Further out' }).click();
      await shot(`upcoming-later-${width}`);

      await rail.getByRole('button', { name: 'These weeks' }).click();
      const forYou = window
        .getByRole('group', { name: 'Filters' })
        .getByRole('button', { name: 'For you', exact: true });
      if (await forYou.isVisible()) {
        await forYou.click();
        await shot(`upcoming-foryou-${width}`);
        await forYou.click();
      }
    }

    await seedUpcoming(app, window, { feed: EMPTY_UPCOMING_FEED, status: MISSING_KEYS_STATUS });
    await goTo(window, '/plan?tab=upcoming');
    await window.getByText('Upcoming needs your IGDB keys').waitFor();
    await shot('upcoming-missing-keys-1000');
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

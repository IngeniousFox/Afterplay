import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from './fixtures';
import type { UpcomingRelease } from '../src/shared/upcoming';

// Plan > Upcoming, CAPA DE DATOS en e2e (docs/AFTERPLAY-2.0.md §15.9): la
// pasada no corre ni sale a la red, el feed sale del `upcoming.json` que se
// deja en el userData del sandbox (formato en src/main/upcoming/cacheFormat.ts),
// Refresh solo lo vuelve a leer y la preferencia de plataformas se guarda.
// Datos inventados.

const release = (id: string, title: string, date: number): UpcomingRelease => ({
  id,
  igdbId: Number(id.split(':')[1]),
  steamAppId: null,
  title,
  coverUrl: null,
  summary: null,
  developer: null,
  collection: null,
  genres: [],
  steamTags: [],
  dates: [{ platform: 'pc', date, precision: 'day', source: 'igdb', port: false }],
  firstReleaseAt: date,
  hype: 10,
  steamWishlistRank: null,
  rating: null,
  ratingCount: 0,
  steamReviews: null,
  hasDemo: false,
  trailerVideoId: null,
  steamOnly: false,
  interest: 30,
});

const seed = (userDataDir: string, titles: string[], e2eStatus?: object): void => {
  const releases = titles.map((title, index) =>
    release(`igdb:${index + 1}`, title, Date.UTC(2026, 10, 20 + index)),
  );
  writeFileSync(
    join(userDataDir, 'upcoming.json'),
    JSON.stringify({
      version: 1,
      feed: {
        generatedAt: Date.UTC(2026, 10, 23),
        releases,
        windowIds: releases.map((entry) => entry.id),
        windowTotal: 12,
        months: [],
        laterIds: [],
      },
      lastSuccessAt: Date.UTC(2026, 10, 23),
      ...(e2eStatus ? { e2eStatus } : {}),
    }),
  );
};

test('Upcoming lee el feed sembrado, Refresh no sale a la red y las plataformas se recuerdan', async ({
  afterplay,
}) => {
  const page = afterplay.window;
  seed(afterplay.sandbox.userDataDir, ['Seeded One', 'Seeded Two']);

  const feed = await page.evaluate(() => globalThis.api.upcoming.getFeed());
  expect(feed.releases.map((entry) => entry.title)).toEqual(['Seeded One', 'Seeded Two']);
  expect(feed.windowTotal).toBe(12);

  // Refresh en e2e: relee el fichero y contesta al momento, sin pasada.
  seed(afterplay.sandbox.userDataDir, ['Reseeded'], { missingCredentials: true });
  const status = await page.evaluate(() => globalThis.api.upcoming.refresh());
  expect(status).toEqual({
    state: 'idle',
    lastSuccessAt: Date.UTC(2026, 10, 23),
    error: null,
    missingCredentials: true,
  });
  const again = await page.evaluate(() => globalThis.api.upcoming.getFeed());
  expect(again.releases.map((entry) => entry.title)).toEqual(['Reseeded']);

  expect(await page.evaluate(() => globalThis.api.upcoming.getPlatforms())).toEqual([
    'pc',
    'switch',
    'switch2',
    'ps5',
    'xbox',
  ]);
  await page.evaluate(() => globalThis.api.upcoming.setPlatforms(['xbox', 'pc']));
  expect(await page.evaluate(() => globalThis.api.upcoming.getPlatforms())).toEqual(['pc', 'xbox']);
});

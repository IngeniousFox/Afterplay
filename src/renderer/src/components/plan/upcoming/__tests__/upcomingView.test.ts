// QUE BLINDA: lo que la pestaña Upcoming deriva del feed (filas por día,
// meses, «Further out», detalle, lo tuyo y «For you»). Datos SINTÉTICOS.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EMPTY_UPCOMING_FEED,
  formatUpcomingDate,
  type UpcomingFeed,
  type UpcomingPlatform,
  type UpcomingPlatformDate,
  type UpcomingRelease,
} from '../../../../../../shared/upcoming';
import {
  DAY_LIMIT,
  DAY_MS,
  affinityOf,
  bestFutureDate,
  buildDays,
  countUpcomingInPlan,
  defaultSelection,
  detailHeadline,
  formatDayHeading,
  formatShortDay,
  interestLabel,
  isForYou,
  laterReleases,
  localTodayUtc,
  monthReleases,
  ownershipIndex,
  ownershipOf,
  platformList,
  railYears,
  relativeDay,
} from '../upcomingView';

const TODAY = Date.UTC(2026, 10, 23);
const ALL = new Set<UpcomingPlatform>(['pc', 'switch', 'switch2', 'ps5', 'xbox']);

const day = (offset: number): number => TODAY + offset * DAY_MS;

const date = (
  platform: UpcomingPlatform,
  at: number | null,
  extra: Partial<UpcomingPlatformDate> = {},
): UpcomingPlatformDate => ({
  platform,
  date: at,
  precision: at === null ? 'tba' : 'day',
  source: 'igdb',
  port: false,
  ...extra,
});

const release = (id: string, extra: Partial<UpcomingRelease> = {}): UpcomingRelease => ({
  id,
  igdbId: Number(id.replace(/\D/g, '')) || null,
  steamAppId: null,
  title: id,
  coverUrl: null,
  summary: null,
  developer: null,
  collection: null,
  genres: [],
  steamTags: [],
  dates: [date('pc', day(0))],
  firstReleaseAt: null,
  hype: 10,
  steamWishlistRank: null,
  rating: null,
  ratingCount: 0,
  steamReviews: null,
  hasDemo: false,
  trailerVideoId: null,
  steamOnly: false,
  interest: 30,
  ...extra,
});

const feedOf = (releases: UpcomingRelease[], extra: Partial<UpcomingFeed> = {}): UpcomingFeed => ({
  ...EMPTY_UPCOMING_FEED,
  generatedAt: TODAY,
  releases,
  windowIds: releases.map((r) => r.id),
  ...extra,
});

const options = {
  today: TODAY,
  active: ALL,
  hidePorts: false,
  range: { earlier: false, ahead: false },
};

describe('buildDays', () => {
  it('groups by day, from today to 14 days ahead by default', () => {
    const feed = feedOf([
      release('igdb:1', { dates: [date('pc', day(-2))] }),
      release('igdb:2', { dates: [date('pc', day(0))] }),
      release('igdb:3', { dates: [date('pc', day(13))] }),
      release('igdb:4', { dates: [date('pc', day(14))] }),
    ]);
    assert.deepEqual(
      buildDays(feed, options).map((row) => row.offset),
      [0, 13],
    );
    assert.deepEqual(
      buildDays(feed, { ...options, range: { earlier: true, ahead: true } }).map((r) => r.offset),
      [-2, 0, 13, 14],
    );
  });

  it('lists only the active platforms of that day and drops what has no interest', () => {
    const feed = feedOf([
      release('igdb:1', { dates: [date('pc', day(1)), date('ps5', day(1)), date('xbox', day(3))] }),
      release('igdb:2', { hype: 0, ratingCount: 0, dates: [date('pc', day(1))] }),
    ]);
    const rows = buildDays(feed, { ...options, active: new Set(['pc', 'xbox']) });
    assert.equal(rows.length, 2);
    assert.deepEqual(
      rows[0].items.map((i) => [i.release.id, i.platforms]),
      [['igdb:1', ['pc']]],
    );
    assert.deepEqual(rows[1].items[0].platforms, ['xbox']);
  });

  it('puts ports last, hides them on request and caps a day at eight', () => {
    const many = Array.from({ length: 11 }, (_, i) =>
      release(`igdb:${i + 10}`, { interest: 100 - i, dates: [date('pc', day(2))] }),
    );
    const port = release('igdb:99', {
      interest: 1000,
      dates: [date('switch', day(2), { port: true })],
    });
    const feed = feedOf([...many, port]);
    const [row] = buildDays(feed, options);
    assert.equal(row.total, 12);
    assert.equal(row.items.length, DAY_LIMIT);
    assert.equal(row.items[0].release.id, 'igdb:10');
    assert.ok(!row.items.some((i) => i.port));
    const hidden = buildDays(feed, { ...options, hidePorts: true })[0];
    assert.equal(hidden.total, 11);
    const few = feedOf([release('igdb:1', { dates: [date('pc', day(2))] }), port]);
    assert.deepEqual(
      buildDays(few, options)[0].items.map((i) => i.port),
      [false, true],
    );
  });
});

describe('labels', () => {
  it('says the relative day and the heading in UTC', () => {
    assert.equal(relativeDay(0), 'Today');
    assert.equal(relativeDay(1), 'Tomorrow');
    assert.equal(relativeDay(-1), 'Yesterday');
    assert.equal(relativeDay(5), 'In 5 days');
    assert.equal(relativeDay(-4), '4 days ago');
    // INT-H2: the app's date order; a day heading keeps its weekday.
    assert.equal(formatDayHeading(TODAY), 'Mon 23 Nov');
    assert.equal(formatShortDay(TODAY), '23 Nov');
    assert.equal(formatUpcomingDate(Date.UTC(2026, 11, 1), 'day'), '1 Dec 2026');
  });

  it('prefers the wishlist rank, then hype, under a cover', () => {
    assert.equal(interestLabel(release('a', { steamWishlistRank: 167 })), '#167 wishlisted');
    assert.equal(interestLabel(release('a', { hype: 62 })), 'Hype 62');
    assert.equal(interestLabel(release('a', { hype: 0 })), null);
  });

  it('joins platforms in their canonical order', () => {
    assert.equal(platformList(['xbox', 'pc', 'switch2']), 'PC · Switch 2 · Xbox');
  });

  it('takes the local calendar day as today', () => {
    const local = new Date(2026, 10, 23, 0, 30).getTime();
    assert.equal(localTodayUtc(local), TODAY);
  });
});

describe('months and further out', () => {
  it('groups the rail by year and caps a month at ten on the active platforms', () => {
    const ids = Array.from({ length: 12 }, (_, i) => `igdb:${i + 1}`);
    const releases = ids.map((id, i) =>
      release(id, { dates: [date(i === 0 ? 'ps5' : 'pc', day(-100))] }),
    );
    const feed = feedOf(releases, {
      months: [
        { month: Date.UTC(2025, 11, 1), releaseIds: [] },
        { month: Date.UTC(2026, 0, 1), releaseIds: ids },
      ],
    });
    assert.deepEqual(railYears(feed), [
      { year: 2025, months: [Date.UTC(2025, 11, 1)] },
      { year: 2026, months: [Date.UTC(2026, 0, 1)] },
    ]);
    const shown = monthReleases(feed, Date.UTC(2026, 0, 1), new Set(['pc']));
    assert.equal(shown.length, 10);
    assert.equal(shown[0].id, 'igdb:2');
  });

  it('shows the most precise future date and treats an old one as TBA', () => {
    assert.deepEqual(
      bestFutureDate(
        [
          date('pc', Date.UTC(2027, 11, 31), { precision: 'year' }),
          date('ps5', Date.UTC(2027, 1, 23)),
        ],
        TODAY,
      ),
      { label: '23 Feb 2027', kind: 'day' },
    );
    assert.deepEqual(
      bestFutureDate([date('pc', Date.UTC(2027, 5, 30), { precision: 'quarter' })], TODAY),
      { label: 'Q2 2027', kind: 'vague' },
    );
    assert.deepEqual(bestFutureDate([date('pc', day(-400))], TODAY), {
      label: 'To be announced',
      kind: 'tba',
    });
  });

  it('keeps further out to the active platforms', () => {
    const feed = feedOf([], {
      releases: [
        release('igdb:1', { dates: [date('ps5', null)] }),
        release('igdb:2', { dates: [date('pc', null)] }),
      ],
      laterIds: ['igdb:1', 'igdb:2'],
    });
    assert.deepEqual(
      laterReleases(feed, new Set(['pc'])).map((r) => r.id),
      ['igdb:2'],
    );
  });
});

describe('detail', () => {
  it('counts down to the next firm day, or gives the score once out', () => {
    assert.deepEqual(
      detailHeadline(
        release('a', { dates: [date('switch2', day(10)), date('pc', day(12))] }),
        TODAY,
      ),
      { kind: 'countdown', days: 10, date: day(10), platform: 'switch2' },
    );
    assert.deepEqual(
      detailHeadline(
        release('a', { dates: [date('pc', day(-5))], rating: 86, ratingCount: 40 }),
        TODAY,
      ),
      { kind: 'scored', rating: 86, ratingCount: 40 },
    );
    assert.deepEqual(detailHeadline(release('a', { dates: [date('pc', null)] }), TODAY), {
      kind: 'vague',
      label: 'To be announced',
    });
  });

  it('opens on the most awaited release still to come', () => {
    const feed = feedOf([
      release('igdb:1', { interest: 500, dates: [date('pc', day(-3))] }),
      release('igdb:2', { interest: 200, dates: [date('pc', day(4))] }),
      release('igdb:3', { interest: 100, dates: [date('pc', day(2))] }),
    ]);
    assert.equal(defaultSelection(feed, TODAY), 'igdb:2');
  });
});

describe('ownership and affinity', () => {
  it('matches the plan and the library by IGDB id or Steam appid', () => {
    const index = ownershipIndex(
      [{ igdbId: 1, steamAppId: null }],
      [{ igdbId: null, steamAppId: 730 }],
    );
    assert.equal(ownershipOf(release('igdb:1'), index), 'plan');
    assert.equal(
      ownershipOf(release('steam:730', { igdbId: null, steamAppId: 730 }), index),
      'library',
    );
    assert.equal(ownershipOf(release('igdb:5'), index), null);
    const feed = feedOf([release('igdb:1', { dates: [date('pc', day(3))] })]);
    assert.equal(countUpcomingInPlan(feed, index, TODAY), 1);
  });

  it('flags shared tags and your sagas', () => {
    const affinity = affinityOf(
      release('a', { steamTags: ['Roguelike', 'Co-op'], collection: { id: 7, name: 'Saga' } }),
      new Set(['Co-op']),
      new Set([7]),
    );
    assert.deepEqual(affinity, { tagHits: ['Co-op'], saga: true });
    assert.equal(isForYou(affinityOf(release('b'), new Set(['Co-op']), new Set())), false);
  });
});

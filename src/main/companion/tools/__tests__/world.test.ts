import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import type { UpcomingFeed } from '../../../../shared/upcoming';
import {
  openQueryDb,
  seedCatalog,
  seedGame,
  seedPlaythrough,
  seedRadarGame,
  seedSession,
  seedSpendEvent,
  seedStateEvent,
  seedUnlock,
  type QueryFixture,
} from '../../../db/v2/queries/common/__tests__/fixtures';
import { getGames } from '../../../db/v2/queries/library';
import { getAllSpendEvents } from '../../../db/v2/queries/playthroughs';
import { getSessionStats } from '../../../db/v2/queries/stats';
import { yearTotals } from '../../../../shared/domain/statsTotals';
import { formatHours, formatMoney } from '../../../../shared/format';
import { fixedCatalog, setCompanionCatalog, type CatalogDetail } from '../../catalog';
import { TurnRecorder } from '../../engine/recorder';
import { runCompanionTool, TOOL_OUTPUT_MAX_CHARS } from '../registry';
import { setUpcomingFeedSource } from '../world';

// QUÉ BLINDA: lo que el compañero ve fuera de la biblioteca, con el catálogo
// SIMULADO (nunca sale a la red): buscar y la ficha de un juego con «ya lo
// tienes», la saga con lo que tiene de ella, lo que está por salir, los logros
// sin destripar los que faltan, las cifras de un periodo y `show_games`, que
// pone delante del jugador los juegos de los que se habla. Sin catálogo, un
// error que el modelo lee. Títulos inventados.

const DAY = 24 * 60 * 60 * 1000;
let fx: QueryFixture;

const card = (
  igdbId: number,
  title: string,
  extra: Partial<CatalogDetail> = {},
): CatalogDetail => ({
  igdbId,
  title,
  year: 2024,
  genres: ['Adventure'],
  platforms: ['PC (Microsoft Windows)'],
  summary: `${title}: an invented game.`,
  coverUrl: `https://images.example.invalid/${igdbId}.jpg`,
  release: { date: new Date(Date.UTC(2024, 2, 1)), precision: 'day' },
  series: [],
  similar: [],
  developer: 'Invented Studio',
  publisher: null,
  criticScore: 81,
  userScore: null,
  timeToBeat: { main: 12, mainPlusExtras: 18, completionist: null },
  ...extra,
});

const CATALOG = [
  card(101, 'Invented Saltmarsh', {
    series: [{ id: 9, name: 'Invented Tides' }],
    similar: [{ igdbId: 102, title: 'Invented Kiln', year: 2021 }],
  }),
  card(102, 'Invented Kiln', { series: [{ id: 9, name: 'Invented Tides' }] }),
  card(103, 'Invented Saltmarsh Two', {
    series: [{ id: 9, name: 'Invented Tides' }],
    year: 2027,
    release: null,
    coverUrl: null,
  }),
];

beforeEach(() => {
  fx = openQueryDb();
  fx.wall.set(Date.UTC(2026, 5, 15, 12));
  setCompanionCatalog(fixedCatalog({ games: CATALOG }));
  setUpcomingFeedSource(async () => null);
});
afterEach(() => {
  setCompanionCatalog(null);
  fx.close();
});

const ago = (days: number): Date => new Date(fx.ctx.now().getTime() - days * DAY);

async function ok(name: string, input: unknown = {}): Promise<Record<string, unknown>> {
  const outcome = await runCompanionTool(fx.ctx, name, input);
  assert.ok(outcome.ok, `${name}: ${outcome.text}`);
  assert.ok(outcome.text.length <= TOOL_OUTPUT_MAX_CHARS);
  assert.doesNotMatch(outcome.text, /[A-Z]:\\\\|\/Users\//, 'sin rutas de este PC');
  return JSON.parse(outcome.text) as Record<string, unknown>;
}

async function errorCode(name: string, input: unknown): Promise<string | null> {
  const outcome = await runCompanionTool(fx.ctx, name, input);
  return outcome.ok ? null : outcome.error.code;
}

describe('el catálogo', () => {
  it('buscar: id externo, datos y si ya lo tiene (biblioteca o Plan)', async () => {
    const kiln = seedGame(fx.ctx, { title: 'Invented Kiln', igdbId: 102 });
    const found = (await ok('search_catalog', { query: 'invented' })) as {
      games: { id: string; title: string; inAfterplay: { where: string; id: string } | null }[];
    };
    assert.deepEqual(
      found.games.map((game) => [game.id, game.title, game.inAfterplay?.where ?? null]),
      [
        ['igdb:101', 'Invented Saltmarsh', null],
        ['igdb:102', 'Invented Kiln', 'library'],
        ['igdb:103', 'Invented Saltmarsh Two', null],
      ],
    );
    assert.equal(found.games[1]!.inAfterplay!.id, kiln);
  });

  it('la ficha: saga, parecidos (con «ya lo tienes»), salida, notas y lo que se tarda', async () => {
    seedGame(fx.ctx, { title: 'Invented Kiln', igdbId: 102, planned: true });
    const game = await ok('catalog_game', { game: 'igdb:101' });
    assert.equal(game.title, 'Invented Saltmarsh');
    assert.equal(game.released, '2024-03-01');
    assert.deepEqual(game.series, ['Invented Tides']);
    assert.deepEqual(game.timeToBeatHours, { main: 12, mainPlusExtras: 18, completionist: null });
    assert.deepEqual(game.similar, [
      {
        id: 'igdb:102',
        title: 'Invented Kiln',
        year: 2021,
        inAfterplay: {
          where: 'plan',
          id: (game.similar as { inAfterplay: { id: string } }[])[0]!.inAfterplay.id,
        },
      },
    ]);
    assert.equal(await errorCode('catalog_game', { game: 'igdb:999' }), 'not_found');
    assert.equal(await errorCode('catalog_game', { game: 'kiln' }), 'not_found');
  });

  it('sin catálogo (sin claves o sin red): un error legible, no una excepción', async () => {
    setCompanionCatalog(fixedCatalog({ games: CATALOG, unavailable: true }));
    const outcome = await runCompanionTool(fx.ctx, 'search_catalog', { query: 'invented' });
    assert.equal(outcome.ok, false);
    assert.equal(outcome.ok ? null : outcome.error.code, 'unavailable');
    assert.match(outcome.text, /catalogue is unavailable/);
  });

  it('la saga, por id de Afterplay o externo, en orden y con lo que tiene', async () => {
    const kiln = seedGame(fx.ctx, {
      title: 'Invented Kiln',
      igdbId: 102,
      metadata: { igdbCollections: [{ id: 9, name: 'Invented Tides' }] },
    });
    const pt = seedPlaythrough(fx.ctx, { gameId: kiln });
    seedStateEvent(fx.ctx, { playthroughId: pt, type: 'completed', occurredAt: ago(30) });
    const mine = (await ok('saga', { game: kiln })) as {
      series: string[];
      games: { title: string; inAfterplay: { status?: string } | null }[];
    };
    assert.deepEqual(mine.series, ['Invented Tides']);
    assert.deepEqual(
      mine.games.map((game) => [game.title, game.inAfterplay?.status ?? null]),
      [
        ['Invented Saltmarsh', null],
        ['Invented Kiln', 'finished'],
        ['Invented Saltmarsh Two', null],
      ],
    );
    const outside = (await ok('saga', { game: 'igdb:101' })) as { games: unknown[] };
    assert.equal(outside.games.length, 3);
    const lonely = seedGame(fx.ctx, { title: 'Invented Alone' });
    assert.deepEqual((await ok('saga', { game: lonely })).games, []);
  });
});

describe('lo que está por salir', () => {
  it('del Plan sin salir, del radar y del calendario de este PC', async () => {
    const at = (days: number): Date => new Date(fx.ctx.now().getTime() + days * DAY);
    seedGame(fx.ctx, {
      title: 'Invented Soon',
      planned: true,
      metadata: { releaseDate: at(10), releaseDatePrecision: 'day' },
    });
    seedGame(fx.ctx, {
      title: 'Invented Out',
      planned: true,
      metadata: { releaseDate: ago(10), releaseDatePrecision: 'day' },
    });
    seedRadarGame(fx.ctx, {
      igdbId: 555,
      title: 'Invented Sequel',
      collectionName: 'Invented Tides',
      releaseDate: at(40),
      releaseDatePrecision: 'month',
    });
    const feed: UpcomingFeed = {
      generatedAt: fx.ctx.now().getTime(),
      releases: [
        {
          id: 'igdb:777',
          igdbId: 777,
          steamAppId: null,
          title: 'Invented Popular',
          coverUrl: null,
          summary: null,
          developer: null,
          collection: null,
          genres: ['Shooter'],
          steamTags: [],
          dates: [{ platform: 'pc', date: at(5).getTime(), precision: 'day', source: 'igdb' }],
          firstReleaseAt: null,
          hype: 10,
          steamWishlistRank: null,
          rating: null,
          ratingCount: 0,
        } as unknown as UpcomingFeed['releases'][number],
      ],
      windowIds: ['igdb:777'],
      windowTotal: 1,
      months: [],
      laterIds: [],
    };
    setUpcomingFeedSource(async () => feed);
    const coming = (await ok('coming_up')) as {
      fromPlan: { title: string; releases: string }[];
      fromRadar: { title: string; releases: string; series: string }[];
      alsoComingOut: { id: string; title: string }[];
      upcomingCalendarLoaded: boolean;
    };
    assert.deepEqual(
      coming.fromPlan.map((game) => game.title),
      ['Invented Soon'],
    );
    assert.equal(coming.fromRadar[0]!.series, 'Invented Tides');
    assert.match(coming.fromRadar[0]!.releases, /^\d{4}-\d{2}$/);
    assert.deepEqual(
      coming.alsoComingOut.map((game) => game.id),
      ['igdb:777'],
    );
    assert.equal(coming.upcomingCalendarLoaded, true);
  });
});

describe('logros', () => {
  it('cuántos, cuáles tiene (nombre, fecha, rareza) y los que faltan solo en número', async () => {
    const gameId = seedGame(fx.ctx, { title: 'Invented Kiln' });
    seedCatalog(fx.ctx, {
      gameId,
      items: [
        { apiName: 'A', displayName: 'First Light', globalPercent: 71.234 },
        { apiName: 'B', displayName: 'The Last Door', description: 'Reach the ending.' },
        { apiName: 'C', displayName: 'Secret', hidden: true },
      ],
    });
    seedUnlock(fx.ctx, { gameId, apiName: 'A', unlockedAt: ago(3) });
    const got = await ok('achievements', { gameId });
    assert.equal(got.total, 3);
    assert.equal(got.unlocked, 1);
    assert.equal(got.locked, 2);
    assert.deepEqual(got.unlockedList, [
      { name: 'First Light', description: null, unlocked: '2026-06-12', rarityPercent: 71.2 },
    ]);
    assert.equal('lockedList' in got, false);
    assert.doesNotMatch(JSON.stringify(got), /The Last Door|ending/);
    const all = await ok('achievements', { gameId, includeLocked: true });
    assert.deepEqual(all.lockedList, [
      { name: 'The Last Door', description: 'Reach the ending.', rarityPercent: null },
      { name: 'Hidden achievement', rarityPercent: null },
    ]);
    assert.equal(await errorCode('achievements', { gameId: 'missing' }), 'not_found');
  });
});

describe('mis cifras', () => {
  it('horas, sesiones, días, juegos, terminados, dejados, gasto y coste por hora del periodo', async () => {
    const kiln = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const pt = seedPlaythrough(fx.ctx, { gameId: kiln });
    // Dos de las sesiones caen en el mismo día de juego (de 06:00 a 06:00) en
    // cualquier zona: a 2 h 24 m una de otra, a media mañana de UTC.
    for (const days of [3, 3.1, 10]) {
      seedSession(fx.ctx, {
        playthroughId: pt,
        startedAt: ago(days),
        endedAt: new Date(ago(days).getTime() + 2 * 60 * 60 * 1000),
      });
    }
    seedStateEvent(fx.ctx, { playthroughId: pt, type: 'completed', occurredAt: ago(2) });
    seedSpendEvent(fx.ctx, { gameId: kiln, amount: 30, occurredAt: ago(5) });
    seedSpendEvent(fx.ctx, { gameId: kiln, amount: 99, occurredAt: ago(60) });
    const month = await ok('my_numbers', { from: '2026-06-01', to: '2026-06-30' });
    assert.equal(month.hoursMeasuredByAfterplay, '6h');
    assert.equal(month.sessions, 3);
    assert.equal(month.daysPlayed, 2);
    assert.equal(month.gamesFinished, 1);
    assert.deepEqual(month.finished, ['Invented Kiln']);
    assert.deepEqual(month.dropped, []);
    assert.equal(month.spent, '€30.00');
    assert.match(String(month.costPerHour), /only by year or all time/);
    assert.equal(
      await errorCode('my_numbers', { from: '2026-06-30', to: '2026-06-01' }),
      'invalid_input',
    );
    assert.equal(await errorCode('my_numbers', {}), 'invalid_input');
    assert.equal(
      await errorCode('my_numbers', { year: 2026, from: '2026-06-01', to: '2026-06-30' }),
      'invalid_input',
    );
  });

  it('TLK-H4: por año o de siempre, las MISMAS cifras que la cabecera de Stats (horas a mano incluidas)', async () => {
    const kiln = seedGame(fx.ctx, { title: 'Invented Kiln' });
    // 10 h 30 m escritas a mano, más 2 h medidas.
    const pt = seedPlaythrough(fx.ctx, { gameId: kiln, manualHours: 10.5 });
    seedSession(fx.ctx, {
      playthroughId: pt,
      startedAt: ago(3),
      endedAt: new Date(ago(3).getTime() + 2 * 60 * 60 * 1000),
    });
    const marsh = seedGame(fx.ctx, { title: 'Invented Marsh' });
    const marshPt = seedPlaythrough(fx.ctx, { gameId: marsh });
    // Terminado tres veces: es UN juego terminado, como en Stats (STA-H6).
    for (const days of [20, 10, 5]) {
      seedStateEvent(fx.ctx, { playthroughId: marshPt, type: 'completed', occurredAt: ago(days) });
    }
    seedStateEvent(fx.ctx, { playthroughId: pt, type: 'completed', occurredAt: ago(2) });
    seedSpendEvent(fx.ctx, { gameId: kiln, amount: 9.99, occurredAt: ago(5) });

    const all = await ok('my_numbers', { allTime: true });
    // Lo que da Stats con las mismas funciones compartidas.
    const stats = yearTotals(
      getGames(fx.ctx),
      getSessionStats(fx.ctx),
      getAllSpendEvents(fx.ctx),
      'all',
    );
    assert.equal(all.hours, formatHours(stats.totalHours));
    assert.equal(all.hours, '12h 30m', 'medidas y a mano, no solo las medidas');
    assert.equal(all.hoursMeasuredByAfterplay, '2h');
    assert.equal(all.hoursEnteredByHand, '10h 30m');
    assert.equal(all.gamesFinished, 2);
    assert.equal(all.spent, '€9.99', 'con la moneda');
    assert.equal(all.costPerHour, formatMoney(9.99 / 12.5));
    assert.equal(all.costPerHour, '€0.80');
    assert.equal(all.sameAsStats, true);

    const year = await ok('my_numbers', { year: 2026 });
    assert.equal(year.period, '2026');
    assert.equal(year.gamesFinished, 2);
    assert.equal(year.spent, '€9.99');
  });
});

describe('show_games', () => {
  it('pone delante biblioteca, Plan y de fuera, con dónde está cada uno; el recorder lo guarda', async () => {
    const kiln = seedGame(fx.ctx, { title: 'Invented Kiln', igdbId: 102 });
    const harbor = seedGame(fx.ctx, { title: 'Invented Harbor', planned: true });
    const input = {
      games: [
        { game: kiln, why: 'You finished it in four evenings.' },
        { game: harbor, why: 'First in your Plan.' },
        { game: 'igdb:101', why: 'Short chapters, like the ones you finish.' },
        { game: 'igdb:102', why: 'Same as the first, by its catalogue id.' },
        { game: 'igdb:103', why: 'No cover yet.' },
      ],
    };
    const outcome = await runCompanionTool(fx.ctx, 'show_games', input);
    assert.ok(outcome.ok);
    const recorder = new TurnRecorder(() => undefined);
    recorder.record('show_games', input, true, outcome.output);
    const [entry] = recorder.toolsUsed;
    assert.equal(entry?.summary, 'Showed you 5 games');
    assert.deepEqual(
      entry?.shown?.map((game) => [game.where, game.title, game.coverUrl, game.why]),
      [
        ['library', 'Invented Kiln', null, 'You finished it in four evenings.'],
        ['plan', 'Invented Harbor', null, 'First in your Plan.'],
        [
          'outside',
          'Invented Saltmarsh',
          'https://images.example.invalid/101.jpg',
          'Short chapters, like the ones you finish.',
        ],
        ['outside', 'Invented Saltmarsh Two', null, 'No cover yet.'],
      ],
      'el mismo juego por los dos ids sale una vez',
    );
    assert.deepEqual(entry?.games, [
      { id: kiln, title: 'Invented Kiln' },
      { id: harbor, title: 'Invented Harbor' },
    ]);
  });

  it('acotado: ocho como mucho y una razón de 140 caracteres', async () => {
    const many = Array.from({ length: 9 }, () => ({ game: 'igdb:101', why: 'x' }));
    assert.equal(await errorCode('show_games', { games: many }), 'invalid_input');
    assert.equal(
      await errorCode('show_games', { games: [{ game: 'igdb:101', why: 'x'.repeat(141) }] }),
      'invalid_input',
    );
    assert.equal(await errorCode('show_games', { games: [] }), 'invalid_input');
  });

  it('sin catálogo, los de fuera no se pueden poner; los suyos sí', async () => {
    setCompanionCatalog(fixedCatalog({ games: CATALOG, unavailable: true }));
    const kiln = seedGame(fx.ctx, { title: 'Invented Kiln' });
    const shown = (await ok('show_games', {
      games: [
        { game: kiln, why: 'Yours.' },
        { game: 'igdb:101', why: 'Not reachable.' },
      ],
    })) as { shown: { where?: string; error?: string }[] };
    assert.equal(shown.shown[0]!.where, 'library');
    assert.match(shown.shown[1]!.error!, /catalogue is unavailable/);
  });
});

describe('record_call con solo el id de catálogo', () => {
  it('fuera de Afterplay toma el título del catálogo; si ya está, se engancha al juego', async () => {
    const outside = (await ok('record_call', {
      externalId: 'igdb:101',
      stance: 'will_like',
      statement: 'Short chapters you will finish.',
    })) as { title: string; gameId: string | null };
    assert.equal(outside.title, 'Invented Saltmarsh');
    assert.equal(outside.gameId, null);
    const kiln = seedGame(fx.ctx, { title: 'Invented Kiln', igdbId: 102 });
    const owned = (await ok('record_call', {
      externalId: 'igdb:102',
      stance: 'unsure',
      statement: 'Could go either way.',
    })) as { gameId: string };
    assert.equal(owned.gameId, kiln);
    setCompanionCatalog(fixedCatalog({ games: CATALOG, unavailable: true }));
    assert.equal(
      await errorCode('record_call', { externalId: 'igdb:101', stance: 'unsure', statement: 'x' }),
      'not_found',
    );
    assert.equal(
      await errorCode('record_call', { stance: 'unsure', statement: 'x' }),
      'invalid_input',
    );
  });
});

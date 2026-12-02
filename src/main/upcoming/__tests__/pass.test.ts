import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EMPTY_UPCOMING_CACHE,
  parseUpcomingCache,
  serializeUpcomingCache,
  type UpcomingCache,
} from '../cacheFormat';
import {
  createUpcomingPass,
  isUpcomingPassDue,
  sourceFailureOf,
  upcomingErrorMessage,
  UPCOMING_AUTO_MIN_AGE_MS,
  UPCOMING_RETRY_AFTER_MS,
  type UpcomingPassDeps,
} from '../pass';
import type { UpcomingTransport } from '../sources';
import {
  COMING_SOON,
  NOW,
  RANKS,
  TAG_NAMES,
  laterGames,
  octoberGames,
  steamItemMap,
  windowRows,
} from './fixtures';

// La pasada entera contra un transporte falso: sin red. Comprueba qué se pide
// (y qué NO se vuelve a pedir), el candado, lo último bueno cuando una fuente
// falla y el estado.

const HOUR = 3_600_000;
const OCTOBER_2026 = Date.UTC(2026, 9, 1);

const logo = (appId: number): string =>
  `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/capsule_sm_120.jpg`;

/** Las páginas del orden de deseados: RANKS en su puesto y relleno (bundles) en el resto, hasta el 1.500. */
const wishlistPage = (start: number): { items: { name: string; logo: string }[] } => {
  const byRank = new Map(RANKS.map(([appId, rank]) => [rank, appId]));
  const items: { name: string; logo: string }[] = [];
  for (let rank = start + 1; rank <= Math.min(start + 100, 1500); rank += 1) {
    const appId = byRank.get(rank);
    items.push({
      name: `#${rank}`,
      logo: appId ? logo(appId) : `https://cdn.example/steam/bundles/${rank}/x.jpg`,
    });
  }
  return { items };
};

type Fake = {
  transport: UpcomingTransport;
  igdb: string[];
  steam: string[];
  failIgdb: boolean;
  failSteam: boolean;
  // Only the store SEARCH fails, with this error (INT-H3).
  failSearchWith: Error | null;
  // V14-4: every IGDB call fails with this error, or answers this instead.
  failIgdbWith: Error | null;
  igdbAnswers: unknown;
  // V14-4: every store call (API and search) fails with this error.
  failSteamWith: Error | null;
};

const fakeTransport = (): Fake => {
  const fake: Fake = {
    igdb: [],
    steam: [],
    failIgdb: false,
    failSteam: false,
    failSearchWith: null,
    failIgdbWith: null,
    igdbAnswers: undefined,
    failSteamWith: null,
    transport: {
      igdb: async (endpoint, body) => {
        fake.igdb.push(
          endpoint === 'release_dates'
            ? 'window'
            : body.includes('hypes >= 45')
              ? 'later'
              : 'month',
        );
        if (fake.failIgdb) throw new Error('IGDB down');
        if (fake.failIgdbWith) throw fake.failIgdbWith;
        if (fake.igdbAnswers !== undefined) return fake.igdbAnswers;
        if (endpoint === 'release_dates') return body.includes('offset 0;') ? windowRows : [];
        if (body.includes('hypes >= 45')) return laterGames;
        const from = Number(/first_release_date >= (\d+)/.exec(body)?.[1]) * 1000;
        return from === OCTOBER_2026 ? octoberGames : [];
      },
      steam: async (url, params) => {
        const kind = url.includes('GetTagList')
          ? 'tags'
          : url.includes('GetItems')
            ? 'items'
            : String(params.filter);
        fake.steam.push(kind);
        if (fake.failSteam) throw new Error('Steam down');
        if (fake.failSteamWith) throw fake.failSteamWith;
        if (fake.failSearchWith && kind !== 'tags' && kind !== 'items') throw fake.failSearchWith;
        if (kind === 'tags')
          return { response: { tags: [...TAG_NAMES].map(([tagid, name]) => ({ tagid, name })) } };
        if (kind === 'items') {
          const ids = (JSON.parse(String(params.input_json)) as { ids: { appid: number }[] }).ids;
          return {
            response: {
              store_items: ids.flatMap(({ appid }) => {
                const item = steamItemMap.get(appid);
                return item ? [item] : [];
              }),
            },
          };
        }
        if (kind === 'popularwishlist') return wishlistPage(Number(params.start));
        return {
          items:
            Number(params.start) === 0
              ? COMING_SOON.map((id) => ({ name: 'x', logo: logo(id) }))
              : [],
        };
      },
      pause: async () => {},
    },
  };
  return fake;
};

const setup = (
  initial: UpcomingCache = EMPTY_UPCOMING_CACHE,
  overrides: Partial<UpcomingPassDeps> = {},
): {
  fake: Fake;
  disk: { cache: UpcomingCache; writes: number };
  clock: { now: number };
  deps: UpcomingPassDeps;
} => {
  const fake = fakeTransport();
  const disk = { cache: initial, writes: 0 };
  const clock = { now: NOW };
  const deps: UpcomingPassDeps = {
    transport: fake.transport,
    // Por el formato del fichero, como en la app.
    readCache: () => parseUpcomingCache(serializeUpcomingCache(disk.cache)),
    writeCache: (cache) => {
      disk.cache = cache;
      disk.writes += 1;
    },
    now: () => clock.now,
    hasCredentials: () => true,
    ...overrides,
  };
  return { fake, disk, clock, deps };
};

const count = (list: string[], kind: string): number => list.filter((item) => item === kind).length;

describe('upcoming: la pasada', () => {
  it('la primera pasada lo pide todo y arma el feed', async () => {
    const { fake, disk, deps } = setup();
    const pass = createUpcomingPass(deps);
    assert.equal(await pass.run(), true);

    // IGDB: ventana (1 página), further out y los doce meses.
    assert.equal(count(fake.igdb, 'window'), 1);
    assert.equal(count(fake.igdb, 'later'), 1);
    assert.equal(count(fake.igdb, 'month'), 12);
    // Steam: deseados hasta una página incompleta (el falso acaba en el 1.500:
    // 15 llenas y una vacía), próximamente, etiquetas y fichas.
    assert.equal(count(fake.steam, 'popularwishlist'), 16);
    assert.equal(count(fake.steam, 'popularcomingsoon'), 1);
    assert.equal(count(fake.steam, 'tags'), 1);
    assert.equal(count(fake.steam, 'items'), 1);

    const feed = disk.cache.feed;
    assert.deepEqual(feed.windowIds, [
      'igdb:414958',
      'igdb:349302',
      'igdb:404939',
      'igdb:399408',
      'steam:4877420', // 24-nov
      'steam:1752080', // 3-dic
    ]);
    assert.equal(feed.windowTotal, 8);
    assert.deepEqual(feed.months[11].releaseIds, ['igdb:248643', 'igdb:305160']);
    assert.equal(feed.laterIds[0], 'igdb:81249');
    assert.equal(disk.cache.lastSuccessAt, NOW);
    assert.equal(disk.cache.lastAttemptAt, NOW);
    assert.equal(disk.cache.wishlist?.fetchedAt, NOW);
    // Completos: todos los pedidos menos el mes anterior al actual.
    assert.equal(disk.cache.completeMonths.length, 11);
    assert.ok(!disk.cache.completeMonths.includes(OCTOBER_2026));
    assert.deepEqual(pass.getStatus(), {
      state: 'idle',
      lastSuccessAt: NOW,
      error: null,
      missingCredentials: false,
    });
  });

  it('la siguiente pasada solo pide la ventana, further out y el mes anterior; el orden de deseados espera 3 días', async () => {
    const first = setup();
    await createUpcomingPass(first.deps).run();

    const second = setup(first.disk.cache);
    second.clock.now = NOW + 21 * HOUR;
    await createUpcomingPass(second.deps).run();
    assert.deepEqual(second.fake.igdb, ['window', 'later', 'month']);
    assert.equal(count(second.fake.steam, 'popularwishlist'), 0);
    assert.equal(second.disk.cache.wishlist?.fetchedAt, NOW);
    // Los meses viejos siguen ahí, sin pedirlos.
    assert.equal(second.disk.cache.feed.months.length, 12);

    const third = setup(second.disk.cache);
    third.clock.now = NOW + 73 * HOUR;
    await createUpcomingPass(third.deps).run();
    assert.equal(count(third.fake.steam, 'popularwishlist'), 16);
  });

  it('al cambiar de mes pide el que acaba de terminar y da por completo el anterior', async () => {
    const first = setup();
    await createUpcomingPass(first.deps).run();
    const december = setup(first.disk.cache);
    december.clock.now = Date.UTC(2026, 11, 2, 12);
    await createUpcomingPass(december.deps).run();
    // Octubre (aún no completo) y noviembre (el nuevo anterior).
    assert.equal(count(december.fake.igdb, 'month'), 2);
    assert.ok(december.disk.cache.completeMonths.includes(OCTOBER_2026));
    assert.ok(!december.disk.cache.completeMonths.includes(Date.UTC(2025, 10, 1)));
    assert.ok(!december.disk.cache.completeMonths.includes(Date.UTC(2026, 10, 1)));
  });

  it('candado: una sola pasada a la vez, y el estado dice running desde el primer momento', async () => {
    const { fake, deps } = setup();
    const pass = createUpcomingPass(deps);
    const running = pass.run();
    assert.equal(pass.isRunning(), true);
    assert.equal(pass.getStatus().state, 'running');
    assert.equal(await pass.run(), false);
    assert.equal(await running, true);
    assert.equal(count(fake.igdb, 'window'), 1);
    assert.equal(pass.isRunning(), false);
  });

  it('sin claves de IGDB no sale a la red y lo dice', async () => {
    const { fake, disk, deps } = setup(EMPTY_UPCOMING_CACHE, { hasCredentials: () => false });
    const pass = createUpcomingPass(deps);
    assert.equal(await pass.run(), false);
    assert.equal(fake.igdb.length + fake.steam.length, 0);
    assert.equal(disk.writes, 0);
    assert.equal(pass.getStatus().missingCredentials, true);
  });

  it('si IGDB falla: deja de llamarle, conserva lo último bueno y marca el error', async () => {
    const first = setup();
    await createUpcomingPass(first.deps).run();
    const good = first.disk.cache;

    const failing = setup(good);
    failing.fake.failIgdb = true;
    failing.clock.now = NOW + 21 * HOUR;
    const pass = createUpcomingPass(failing.deps);
    await pass.run();
    assert.equal(failing.fake.igdb.length, 1);
    assert.deepEqual(failing.disk.cache.feed, good.feed);
    assert.equal(failing.disk.cache.lastSuccessAt, NOW);
    assert.equal(failing.disk.cache.lastAttemptAt, NOW + 21 * HOUR);
    assert.deepEqual(pass.getStatus(), {
      state: 'error',
      lastSuccessAt: NOW,
      // INT-H5: «showing what was saved …» is said once, by the screen.
      error: "Couldn't reach IGDB.",
      missingCredentials: false,
    });
  });

  it('si Steam falla: IGDB se actualiza y lo de Steam se conserva de la vez anterior', async () => {
    const first = setup();
    await createUpcomingPass(first.deps).run();

    const failing = setup(first.disk.cache);
    failing.fake.failSteam = true;
    // Un día después: la ventana empieza el 3-nov y Cat Secretary (4-nov
    // según IGDB) caería dentro si se perdiera su fecha de Steam.
    failing.clock.now = NOW + 21 * HOUR;
    const pass = createUpcomingPass(failing.deps);
    await pass.run();
    // El buscador de la tienda y la API de fichas son fuentes distintas: cada
    // una deja de llamarse tras SU primer fallo, no tras el de la otra.
    assert.equal(failing.fake.steam.length, 2);
    const feed = failing.disk.cache.feed;
    const cat = feed.releases.find((release) => release.id === 'igdb:292419');
    // Cat Secretary sigue fuera de la ventana: su fecha de Steam se conservó.
    assert.ok(!feed.windowIds.includes('igdb:292419'));
    assert.equal(cat, undefined);
    assert.ok(feed.windowIds.includes('igdb:404939'));
    // Crymelight conserva su demo de Steam.
    assert.equal(feed.releases.find((release) => release.id === 'igdb:399408')?.hasDemo, true);
    assert.ok(!feed.windowIds.includes('igdb:414958'));
    // Los estrenos solo de Steam de la vez anterior siguen en la ventana.
    assert.ok(feed.windowIds.includes('steam:1752080'));
    // El orden de deseados viejo se sigue usando (Crymelight sigue con su puesto).
    assert.equal(feed.releases.find((r) => r.id === 'igdb:399408')?.steamWishlistRank, 467);
    assert.equal(failing.disk.cache.wishlist?.fetchedAt, NOW);
    assert.equal(failing.disk.cache.feed.generatedAt, NOW + 21 * HOUR);
    assert.equal(
      pass.getStatus().error,
      "Couldn't reach the Steam store. Steam dates, tags and wishlist ranks may be out of date.",
    );
    assert.equal(failing.disk.cache.lastSuccessAt, NOW);
  });

  // INT-H3: a refused connection to the store is not rate limiting.
  for (const [label, error, expected] of [
    [
      'a 429',
      Object.assign(new Error('Request failed with status code 429'), {
        response: { status: 429 },
      }),
      'The Steam store is limiting requests. Wishlist ranks may be out of date until the next load.',
    ],
    [
      'a refused connection',
      Object.assign(new Error('connect ECONNREFUSED 10.0.0.9:443'), { code: 'ECONNREFUSED' }),
      "Couldn't reach the Steam store. Wishlist ranks may be out of date.",
    ],
  ] as const) {
    it(`the store search failing with ${label} says so`, async () => {
      const { deps, fake } = setup();
      fake.failSearchWith = error;
      const pass = createUpcomingPass(deps);
      await pass.run();
      assert.equal(pass.getStatus().error, expected);
    });
  }

  // V14-4: the message names only what failed, and «couldn't reach» only when
  // there was no HTTP answer at all.
  const refused = (): Error =>
    Object.assign(new Error('connect ECONNREFUSED 10.0.0.9:443'), { code: 'ECONNREFUSED' });
  const httpError = (status: number): Error =>
    Object.assign(new Error(`Request failed with status code ${status}`), {
      response: { status },
    });

  it('V14-4: with both Steam hosts blocked and IGDB answering, IGDB is not named', async () => {
    const { deps, fake } = setup();
    fake.failSteamWith = refused();
    const pass = createUpcomingPass(deps);
    await pass.run();
    assert.ok(fake.igdb.length > 1);
    assert.equal(
      pass.getStatus().error,
      "Couldn't reach the Steam store. Steam dates, tags and wishlist ranks may be out of date.",
    );
  });

  for (const [label, arrange, expected] of [
    [
      'an HTTP error',
      (fake: Fake) => (fake.failIgdbWith = httpError(500)),
      'IGDB answered with an error.',
    ],
    [
      'an answer that does not fit the schema',
      (fake: Fake) => (fake.igdbAnswers = { message: 'not a list' }),
      'IGDB answered with an error.',
    ],
    ['a 429', (fake: Fake) => (fake.failIgdbWith = httpError(429)), 'IGDB is limiting requests.'],
    [
      'a timeout (no answer)',
      (fake: Fake) =>
        (fake.failIgdbWith = Object.assign(new Error('timeout of 10000ms exceeded'), {
          code: 'ECONNABORTED',
          request: {},
        })),
      "Couldn't reach IGDB.",
    ],
  ] as const) {
    it(`V14-4: IGDB failing with ${label} says so`, async () => {
      const { deps, fake } = setup();
      arrange(fake);
      const pass = createUpcomingPass(deps);
      await pass.run();
      assert.equal(pass.getStatus().error, expected);
    });
  }

  it('V14-4: IGDB answering with an error and the store unreachable are told apart', async () => {
    const { deps, fake } = setup();
    fake.failIgdbWith = httpError(500);
    fake.failSteamWith = refused();
    const pass = createUpcomingPass(deps);
    await pass.run();
    assert.equal(
      pass.getStatus().error,
      "IGDB answered with an error. Couldn't reach the Steam store.",
    );
  });

  it('V14-4: both unreachable keeps the short sentence', () => {
    assert.equal(
      upcomingErrorMessage(
        new Map([
          ['IGDB', 'unreachable'],
          ['Steam', 'unreachable'],
        ]),
      ),
      "Couldn't reach IGDB or the Steam store.",
    );
    assert.equal(sourceFailureOf(new Error('getaddrinfo ENOTFOUND api.igdb.com')), 'unreachable');
    assert.equal(upcomingErrorMessage(new Map()), null);
  });

  it('una pasada que revienta no rechaza nunca y queda en error', async () => {
    let calls = 0;
    const { deps } = setup(EMPTY_UPCOMING_CACHE, {
      now: () => {
        calls += 1;
        throw new Error('boom');
      },
    });
    const pass = createUpcomingPass(deps);
    assert.equal(await pass.run(), true);
    assert.equal(calls, 2); // la pasada y el apunte del intento
    assert.equal(pass.isRunning(), false);
    assert.equal(pass.getStatus().state, 'error');
    assert.equal(pass.getStatus().error, 'Upcoming could not refresh. It will try again later.');
  });

  it('el intento fallido queda apuntado', async () => {
    let first = true;
    const { disk, deps } = setup(EMPTY_UPCOMING_CACHE, {
      now: () => {
        if (first) {
          first = false;
          throw new Error('boom');
        }
        return NOW;
      },
    });
    await createUpcomingPass(deps).run();
    assert.equal(disk.cache.lastAttemptAt, NOW);
    assert.equal(disk.cache.lastSuccessAt, null);
  });
});

describe('upcoming: cuándo toca la pasada automática', () => {
  const cache = (lastSuccessAt: number | null, lastAttemptAt: number | null): UpcomingCache => ({
    ...EMPTY_UPCOMING_CACHE,
    lastSuccessAt,
    lastAttemptAt,
  });

  it('nunca cargada: toca', () => {
    assert.equal(isUpcomingPassDue(cache(null, null), NOW), true);
  });

  it('una carga buena de hace menos de 20 horas: no toca', () => {
    assert.equal(isUpcomingPassDue(cache(NOW - 19 * HOUR, NOW - 19 * HOUR), NOW), false);
    assert.equal(
      isUpcomingPassDue(cache(NOW - UPCOMING_AUTO_MIN_AGE_MS, NOW - UPCOMING_AUTO_MIN_AGE_MS), NOW),
      true,
    );
  });

  it('tras un intento fallido espera antes de volver a probar', () => {
    assert.equal(isUpcomingPassDue(cache(null, NOW - HOUR), NOW), false);
    assert.equal(
      isUpcomingPassDue(cache(NOW - 30 * HOUR, NOW - UPCOMING_RETRY_AFTER_MS), NOW),
      true,
    );
  });

  it('runIfDue respeta la regla', async () => {
    const { fake, deps } = setup({
      ...EMPTY_UPCOMING_CACHE,
      lastSuccessAt: NOW - HOUR,
      lastAttemptAt: NOW - HOUR,
    });
    assert.equal(await createUpcomingPass(deps).runIfDue(), false);
    assert.equal(fake.igdb.length, 0);
  });
});

describe('upcoming: el fichero de caché', () => {
  it('ida y vuelta', async () => {
    const { disk, deps } = setup();
    await createUpcomingPass(deps).run();
    const again = parseUpcomingCache(serializeUpcomingCache(disk.cache));
    assert.deepEqual(again, disk.cache);
  });

  it('roto, de otra versión o con un feed que no valida = vacío', () => {
    assert.deepEqual(parseUpcomingCache('{"version":1,"feed":'), EMPTY_UPCOMING_CACHE);
    assert.deepEqual(parseUpcomingCache(''), EMPTY_UPCOMING_CACHE);
    assert.deepEqual(
      parseUpcomingCache(JSON.stringify({ version: 99, feed: EMPTY_UPCOMING_CACHE.feed })),
      EMPTY_UPCOMING_CACHE,
    );
    assert.deepEqual(
      parseUpcomingCache(
        JSON.stringify({ version: 1, feed: { ...EMPTY_UPCOMING_CACHE.feed, windowIds: [1] } }),
      ),
      EMPTY_UPCOMING_CACHE,
    );
  });

  it('la semilla mínima de un e2e se lee, con su estado forzado', () => {
    const seeded = parseUpcomingCache(
      JSON.stringify({
        version: 1,
        feed: { ...EMPTY_UPCOMING_CACHE.feed, generatedAt: NOW },
        e2eStatus: { missingCredentials: true },
      }),
    );
    assert.equal(seeded.feed.generatedAt, NOW);
    assert.equal(seeded.lastSuccessAt, null);
    assert.deepEqual(seeded.completeMonths, []);
    assert.deepEqual(seeded.e2eStatus, { missingCredentials: true });
    // Y no se vuelve a escribir.
    assert.ok(!serializeUpcomingCache(seeded).includes('e2eStatus'));
  });
});

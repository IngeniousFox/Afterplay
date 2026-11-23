import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EMPTY_UPCOMING_FEED,
  sanitizeUpcomingPlatforms,
  upcomingInterest,
  type UpcomingRelease,
} from '../../../shared/upcoming';
import {
  appIdFromLogo,
  assembleUpcomingFeed,
  applySteamSnapshot,
  completeRelease,
  igdbPrecision,
  markPorts,
  periodDate,
  pickWindowCandidates,
  ranksFromSearchPage,
  releaseFromIgdbGame,
  steamAppIdOfGame,
  steamOnlyCandidates,
  steamOnlyRelease,
  steamSnapshot,
  upcomingPastMonths,
  upcomingWindowBounds,
  windowFromRows,
  wishlistRanks,
} from '../build';
import {
  COMING_SOON,
  NOW,
  RANKS,
  TAG_NAMES,
  crymelight,
  earlyAccess,
  elderScrolls,
  fable,
  gearsEDay,
  laterGames,
  octoberGames,
  steamItemMap,
  witcher4,
  windowRows,
} from './fixtures';

const DAY = 86_400_000;
const bounds = upcomingWindowBounds(NOW);
const ranks = wishlistRanks(RANKS);
const day = (y: number, m: number, d: number): number => Date.UTC(y, m - 1, d);

const byId = (releases: UpcomingRelease[], id: string): UpcomingRelease => {
  const found = releases.find((release) => release.id === id);
  assert.ok(found, `falta ${id}`);
  return found;
};

const completeAll = (releases: UpcomingRelease[]): UpcomingRelease[] =>
  releases.map((release) => {
    const item = release.steamAppId === null ? undefined : steamItemMap.get(release.steamAppId);
    return completeRelease(release, {
      ranks,
      steam: item ? steamSnapshot(item, TAG_NAMES) : undefined,
    });
  });

describe('upcoming: ventana y meses', () => {
  it('la ventana va de 21 días atrás a 35 adelante, incluido el último día', () => {
    assert.equal(bounds.from, day(2026, 11, 2));
    assert.equal(bounds.to, day(2026, 12, 29));
  });

  it('los doce meses anteriores al actual, del más antiguo al más reciente', () => {
    const months = upcomingPastMonths(NOW);
    assert.equal(months.length, 12);
    assert.equal(months[0], day(2025, 11, 1));
    assert.equal(months[11], day(2026, 10, 1));
    // En enero, el mes anterior es diciembre del año pasado.
    assert.equal(upcomingPastMonths(day(2027, 1, 10)).at(-1), day(2026, 12, 1));
  });
});

describe('upcoming: fechas con su precisión', () => {
  it('traduce date_format de IGDB', () => {
    assert.equal(igdbPrecision(0), 'day');
    assert.equal(igdbPrecision(1), 'month');
    assert.equal(igdbPrecision(2), 'year');
    assert.equal(igdbPrecision(3), 'quarter');
    assert.equal(igdbPrecision(6), 'quarter');
    assert.equal(igdbPrecision(7), 'tba');
    assert.equal(igdbPrecision(undefined), 'tba');
  });

  it('nunca finge un día: guarda el último día del periodo', () => {
    const mid = day(2027, 5, 14) / 1000;
    assert.equal(periodDate(mid + 3600, 'day', 0), day(2027, 5, 14));
    assert.equal(periodDate(mid, 'month', 1), day(2027, 5, 31));
    assert.equal(periodDate(mid, 'quarter', 4), day(2027, 6, 30));
    assert.equal(periodDate(mid, 'quarter', 6), day(2027, 12, 31));
    assert.equal(periodDate(mid, 'year', 2), day(2027, 12, 31));
    assert.equal(periodDate(mid, 'tba', 7), null);
  });
});

describe('upcoming: la ventana desde release_dates', () => {
  const base = windowFromRows(windowRows, bounds);

  it('un lanzamiento por juego, sin ediciones, DLC ni fechas que no son de día', () => {
    assert.deepEqual(base.releases.map((release) => release.id).sort(), [
      'igdb:292419',
      'igdb:349302',
      'igdb:399408',
      'igdb:404939',
      'igdb:414958',
      'igdb:500001',
    ]);
    assert.equal(base.total, 6);
  });

  it('una fecha por plataforma, en el orden del calendario, ignorando plataformas que no cubre', () => {
    const cry = byId(base.releases, 'igdb:399408');
    assert.deepEqual(
      cry.dates.map((date) => [date.platform, date.date, date.precision, date.source]),
      [
        ['pc', day(2026, 12, 1), 'day', 'igdb'],
        ['switch2', day(2026, 11, 5), 'day', 'igdb'],
        ['ps5', day(2026, 11, 5), 'day', 'igdb'],
      ],
    );
    assert.deepEqual(
      byId(base.releases, 'igdb:414958').dates.map((date) => date.platform),
      ['pc', 'xbox'],
    );
  });

  it('normaliza el juego: portada de IGDB, saga, estudio, tráiler y appid sin playtests', () => {
    const grav = byId(base.releases, 'igdb:414958');
    assert.equal(
      grav.coverUrl,
      'https://images.igdb.com/igdb/image/upload/t_cover_big/cocrh5.webp',
    );
    assert.equal(grav.trailerVideoId, 'gp1'); // el diario de desarrollo no
    assert.deepEqual(grav.genres, ['Strategy', 'Indie']);
    assert.equal(grav.firstReleaseAt, day(2026, 11, 2));
    const cry = byId(base.releases, 'igdb:399408');
    assert.deepEqual(cry.collection, { id: 9001, name: 'Cry' });
    assert.equal(cry.steamAppId, 3891160);
    assert.equal(steamAppIdOfGame(crymelight), 3891160);
    assert.equal(byId(base.releases, 'igdb:292419').developer, 'Good Story Guild');
    assert.equal(byId(base.releases, 'igdb:404939').rating, 78);
  });

  it('los appids de IGDB incluyen los de lo que no se pinta', () => {
    assert.ok(base.igdbAppIds.has(777001));
    assert.ok(base.igdbAppIds.has(2783280));
  });

  it('se pintan solo los que tienen algún interés (el puesto en deseados cuenta)', () => {
    const candidates = pickWindowCandidates(base.releases, ranks);
    const ids = candidates.map((release) => release.id);
    assert.ok(!ids.includes('igdb:500001'));
    // Crymelight solo tiene hype 1, pero es el #467 en deseados.
    assert.equal(byId(candidates, 'igdb:399408').steamWishlistRank, 467);
    assert.ok(!pickWindowCandidates(base.releases, new Map()).some((r) => r.id === 'igdb:399408'));
  });
});

describe('upcoming: Steam completa lo de PC', () => {
  const base = windowFromRows(windowRows, bounds);
  const done = completeAll(pickWindowCandidates(base.releases, ranks));

  it('la fecha firme de Steam manda en PC mientras no ha salido', () => {
    const cat = byId(done, 'igdb:292419');
    const pc = cat.dates.find((date) => date.platform === 'pc');
    assert.deepEqual(pc, {
      platform: 'pc',
      date: day(2027, 1, 20),
      precision: 'day',
      source: 'steam',
      port: false,
    });
    assert.equal(cat.hasDemo, true);
    assert.deepEqual(cat.steamTags, ['Cozy', 'Cats']);
    // El primer estreno de IGDB era esa fecha de PC: se recalcula, y el
    // retraso no la convierte en port de sí misma.
    assert.equal(cat.firstReleaseAt, day(2027, 1, 20));
  });

  it('si el primer estreno fue en otra plataforma, se queda', () => {
    const fab = completeAll([releaseFromIgdbGame(fable)!])[0];
    assert.equal(fab.firstReleaseAt, day(2027, 2, 23));
    assert.ok(fab.dates.every((date) => !date.port));
  });

  it('un «coming soon» sin día no toca la fecha de IGDB', () => {
    const cry = byId(done, 'igdb:399408');
    assert.equal(cry.dates.find((date) => date.platform === 'pc')?.source, 'igdb');
    assert.equal(cry.hasDemo, true);
  });

  it('etiquetas con nombre (máximo 6), reseñas solo si hay y portada de IGDB primero', () => {
    const grav = byId(done, 'igdb:414958');
    assert.deepEqual(grav.steamTags, [
      'Online Co-Op',
      'Tower Defense',
      'Base Building',
      'Action',
      'Survival',
      'Roguelike',
    ]);
    assert.deepEqual(grav.steamReviews, { percentPositive: 90, count: 512 });
    assert.match(grav.coverUrl ?? '', /images\.igdb\.com/);
    assert.equal(byId(done, 'igdb:349302').steamReviews, null);
  });

  it('marca los ports: más de 60 días después del primer estreno', () => {
    const solo = byId(done, 'igdb:349302');
    assert.ok(solo.dates.every((date) => date.port));
    assert.ok(byId(done, 'igdb:414958').dates.every((date) => !date.port));
    const edge = markPorts({
      ...solo,
      firstReleaseAt: day(2026, 9, 4),
      dates: [
        { platform: 'ps5', date: day(2026, 11, 3), precision: 'day', source: 'igdb', port: false },
      ],
    });
    assert.equal(edge.dates[0].port, false); // 60 días justos no es port
  });

  it('el interés es la fórmula del contrato', () => {
    for (const release of done) assert.equal(release.interest, upcomingInterest(release));
    assert.equal(byId(done, 'igdb:399408').interest, Math.round(1 * 3 + (3000 - 467) / 12));
  });

  it('lo guardado de Steam se aplica igual que lo recién pedido (lo último bueno)', () => {
    const raw = byId(base.releases, 'igdb:292419');
    const snapshot = JSON.parse(
      JSON.stringify(steamSnapshot(steamItemMap.get(2783280)!, TAG_NAMES)),
    ) as ReturnType<typeof steamSnapshot>;
    assert.deepEqual(snapshot, {
      pcDay: day(2027, 1, 20),
      tags: ['Cozy', 'Cats'],
      reviews: null,
      hasDemo: true,
      capsuleUrl: null,
    });
    const carried = applySteamSnapshot(raw, snapshot);
    assert.deepEqual(
      carried,
      applySteamSnapshot(raw, steamSnapshot(steamItemMap.get(2783280)!, TAG_NAMES)),
    );
    assert.equal(carried.dates.find((d) => d.platform === 'pc')?.source, 'steam');
    // Sin portada de IGDB, la de Steam.
    const hunger = steamSnapshot(steamItemMap.get(1752080)!, TAG_NAMES);
    assert.match(
      applySteamSnapshot({ ...raw, coverUrl: null }, hunger).coverUrl ?? '',
      /library_600x900/,
    );
  });
});

describe('upcoming: estrenos solo de Steam', () => {
  const base = windowFromRows(windowRows, bounds);

  it('candidatos: entre los 1.200 más deseados y sin ficha de IGDB', () => {
    assert.deepEqual(
      steamOnlyCandidates(COMING_SOON, ranks, base.igdbAppIds),
      [1752080, 4877420, 888001, 888002, 888003],
    );
  });

  it('entran los juegos con día firme dentro de la ventana', () => {
    const made = [1752080, 4877420, 888001, 888002, 888003].flatMap((appId) => {
      const release = steamOnlyRelease(appId, steamItemMap.get(appId)!, TAG_NAMES, bounds);
      return release ? [release] : [];
    });
    assert.deepEqual(
      made.map((release) => release.id),
      ['steam:1752080', 'steam:4877420'],
    );
    const hunger = made[0];
    assert.equal(hunger.steamOnly, true);
    assert.equal(hunger.igdbId, null);
    assert.equal(hunger.developer, 'GOOD FUN CORP');
    assert.equal(
      hunger.coverUrl,
      'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1752080/library_600x900.jpg?t=2',
    );
    assert.deepEqual(hunger.dates, [
      { platform: 'pc', date: day(2026, 12, 3), precision: 'day', source: 'steam', port: false },
    ]);
    assert.deepEqual(hunger.steamTags, ['Survival']);
  });
});

describe('upcoming: meses pasados y «further out»', () => {
  it('further out: TBA sin fecha, plataformas anunciadas sin fila y fechas pasadas como TBA', () => {
    const today = Date.UTC(2026, 10, 23);
    const made = laterGames.map((game) =>
      releaseFromIgdbGame(game, { pastAsTbaBefore: today, undatedPlatformsAsTba: true }),
    );
    const [tes, fab, early, witcher] = made;
    assert.deepEqual(
      tes?.dates.map((d) => [d.platform, d.precision, d.date]),
      [
        ['pc', 'tba', null],
        ['xbox', 'tba', null],
      ],
    );
    assert.equal(tes?.developer, 'Bethesda Game Studios');
    // La fecha de día gana a la de «solo año» de otra región.
    assert.deepEqual(
      fab?.dates.map((d) => [d.platform, d.date, d.precision]),
      [
        ['pc', day(2027, 2, 18), 'day'],
        ['ps5', day(2027, 2, 23), 'day'],
        ['xbox', day(2027, 2, 23), 'day'],
      ],
    );
    assert.deepEqual(
      early?.dates.map((d) => [d.platform, d.date, d.precision]),
      [
        ['pc', null, 'tba'],
        ['ps5', day(2027, 6, 30), 'quarter'],
      ],
    );
    assert.deepEqual(
      witcher?.dates.map((d) => [d.platform, d.date, d.precision]),
      [
        ['pc', day(2028, 12, 31), 'year'],
        ['ps5', day(2028, 12, 31), 'year'],
        ['xbox', null, 'tba'],
      ],
    );
    assert.equal(witcher4.platforms?.length, 3);
  });

  it('un juego sin nombre o sin ninguna de las cinco plataformas no entra', () => {
    assert.equal(releaseFromIgdbGame({ ...fable, name: undefined }), null);
    assert.equal(
      releaseFromIgdbGame({
        id: 1,
        name: 'PS4 only',
        release_dates: [{ platform: 48, date: 1, date_format: 0 }],
      }),
      null,
    );
    assert.equal(releaseFromIgdbGame(elderScrolls)?.dates.length, 2);
    assert.ok(releaseFromIgdbGame(earlyAccess));
  });

  it('un mes pasado conserva sus fechas reales (las previas al primer estreno no son port)', () => {
    const gears = releaseFromIgdbGame(gearsEDay);
    const done = completeAll(gears ? [gears] : []);
    assert.deepEqual(
      done[0].dates.map((d) => [d.platform, d.date, d.port]),
      [
        ['pc', day(2026, 10, 1), false],
        ['xbox', day(2026, 10, 1), false],
      ],
    );
    assert.equal(done[0].rating, 79);
    assert.equal(done[0].ratingCount, 26);
  });
});

describe('upcoming: el orden de deseados', () => {
  it('saca el appid de la URL del logo y el puesto de start + índice + 1', () => {
    assert.equal(
      appIdFromLogo(
        'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2769570/capsule_sm_120.jpg?t=1',
      ),
      2769570,
    );
    assert.equal(appIdFromLogo('https://cdn/steam/bundles/123/x.jpg'), null);
    assert.equal(appIdFromLogo(undefined), null);
    assert.deepEqual(
      ranksFromSearchPage(['/apps/10/a.jpg', '/bundles/5/b.jpg', undefined, '/apps/30/c.jpg'], 200),
      [
        [10, 201],
        [30, 204],
      ],
    );
  });

  it('un appid repetido se queda con su mejor puesto', () => {
    assert.equal(
      wishlistRanks([
        [1, 50],
        [1, 7],
        [1, 90],
      ]).get(1),
      7,
    );
  });
});

describe('upcoming: el feed', () => {
  const base = windowFromRows(windowRows, bounds);
  const window = {
    releases: completeAll([...pickWindowCandidates(base.releases, ranks)]),
    total: base.total,
  };
  const later = completeAll(
    laterGames.flatMap(
      (game) =>
        releaseFromIgdbGame(game, {
          pastAsTbaBefore: Date.UTC(2026, 10, 23),
          undatedPlatformsAsTba: true,
        }) ?? [],
    ),
  );
  const october = completeAll(octoberGames.flatMap((game) => releaseFromIgdbGame(game) ?? []));
  const feed = assembleUpcomingFeed({
    now: NOW,
    window,
    later,
    months: new Map([[day(2026, 10, 1), october]]),
    previous: EMPTY_UPCOMING_FEED,
  });

  it('la ventana: por día y, dentro del día, por interés; lo que Steam sacó de la ventana, fuera', () => {
    assert.deepEqual(feed.windowIds, [
      'igdb:414958', // 2-nov
      'igdb:349302', // 3-nov, hype 6
      'igdb:404939', // 3-nov, hype 5
      'igdb:399408', // 5-nov
    ]);
    // Cat Secretary salía el 4-nov según IGDB; Steam la lleva a enero.
    assert.ok(!feed.windowIds.includes('igdb:292419'));
    assert.equal(feed.windowTotal, 6);
    assert.equal(feed.generatedAt, NOW);
  });

  it('los doce meses, con los pedidos rellenos y los demás vacíos', () => {
    assert.equal(feed.months.length, 12);
    assert.deepEqual(feed.months[11], {
      month: day(2026, 10, 1),
      releaseIds: ['igdb:248643', 'igdb:305160'],
    });
    assert.deepEqual(feed.months[0], { month: day(2025, 11, 1), releaseIds: [] });
  });

  it('further out por hype y sin repetir la ventana; releases sin duplicados', () => {
    assert.deepEqual(feed.laterIds, ['igdb:81249', 'igdb:92550', 'igdb:600001', 'igdb:194662']);
    const ids = feed.releases.map((release) => release.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of [
      ...feed.windowIds,
      ...feed.laterIds,
      ...feed.months.flatMap((m) => m.releaseIds),
    ])
      assert.ok(ids.includes(id), id);
    // Fable: la fecha de Steam manda en PC también aquí.
    assert.equal(byId(feed.releases, 'igdb:92550').dates[0].source, 'steam');
  });

  it('si IGDB no contestó, conserva la ventana, los meses y «further out» anteriores', () => {
    const next = assembleUpcomingFeed({
      now: NOW + DAY,
      window: null,
      later: null,
      months: new Map(),
      previous: feed,
    });
    assert.deepEqual(next.windowIds, feed.windowIds);
    assert.equal(next.windowTotal, feed.windowTotal);
    assert.deepEqual(next.laterIds, feed.laterIds);
    assert.deepEqual(next.months[11], feed.months[11]);
    assert.deepEqual(next.releases.map((r) => r.id).sort(), feed.releases.map((r) => r.id).sort());
  });

  it('al cambiar de mes, el más antiguo sale y el nuevo entra vacío si no se pidió', () => {
    const december = assembleUpcomingFeed({
      now: Date.UTC(2026, 11, 2),
      window: null,
      later: null,
      months: new Map(),
      previous: feed,
    });
    assert.equal(december.months[0].month, day(2025, 12, 1));
    assert.deepEqual(december.months[10].releaseIds, ['igdb:248643', 'igdb:305160']);
    assert.deepEqual(december.months[11], { month: day(2026, 11, 1), releaseIds: [] });
  });

  it('un estreno solo de Steam entra en la ventana por sí mismo', () => {
    const hunger = steamOnlyRelease(1752080, steamItemMap.get(1752080)!, TAG_NAMES, bounds)!;
    const withSteamOnly = assembleUpcomingFeed({
      now: NOW,
      window: { releases: [...window.releases, ...completeAll([hunger])], total: 7 },
      later: [],
      months: new Map(),
      previous: EMPTY_UPCOMING_FEED,
    });
    assert.equal(withSteamOnly.windowIds.at(-1), 'steam:1752080');
    assert.equal(byId(withSteamOnly.releases, 'steam:1752080').steamWishlistRank, 43);
  });
});

describe('upcoming: preferencia de plataformas', () => {
  it('sanea: solo las conocidas, sin repetir, en orden; vacía = todas', () => {
    assert.deepEqual(sanitizeUpcomingPlatforms(['xbox', 'pc', 'pc', 'ps4']), ['pc', 'xbox']);
    assert.deepEqual(sanitizeUpcomingPlatforms([]), ['pc', 'switch', 'switch2', 'ps5', 'xbox']);
    assert.deepEqual(sanitizeUpcomingPlatforms('pc'), ['pc', 'switch', 'switch2', 'ps5', 'xbox']);
    assert.deepEqual(sanitizeUpcomingPlatforms(undefined), [
      'pc',
      'switch',
      'switch2',
      'ps5',
      'xbox',
    ]);
  });
});

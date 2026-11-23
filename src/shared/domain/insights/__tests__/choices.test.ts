// QUÉ BLINDA: el capítulo B fuera de las etiquetas.
// - B2: terminado o dejado frente a la crítica, con la nota de referencia en
//   cascada (crítica → público → Steam), los endless fuera y la influencia
//   en palabras; tu nota solo con bastantes notas.
// - B3: primera partida = lo más temprano entre sesión y `started` fechado
//   (sin `year`/`unknown`), tramos y veredicto.
// - B4: sagas con dos entregas en la biblioteca, jugadas, terminadas y
//   dejadas a medias, y la próxima entrega.
// - B5: estudios con dos juegos, horas y tasa sin endless.
// - B6: embudo anidado y espera solo con entradas posteriores a la importación.
// - B7: compra frente a primera partida al día; lo jugado antes y lo aún sin
//   jugar van aparte.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { at, closed, ev, libGame, pt, session, times } from './fixtures';
import { B2_MIN_CLOSED, consensusOf, criticsVsYou, describeCriticsVsYou } from '../critics';
import { B3_MIN_GAMES, describeReleaseDelay, firstPlayByGame, releaseDelay } from '../releaseDelay';
import { describeSagas, sagas } from '../sagas';
import { describeStudios, studios } from '../studios';
import { describePlanFunnel, planFunnel } from '../planFunnel';
import { describePurchaseToPlay, purchaseToPlay } from '../purchaseToPlay';
import type { InsightPlanEntry } from '../types';

describe('B2 criticsVsYou', () => {
  it('nota de referencia: crítica, luego público, luego Steam con reseñas suficientes', () => {
    assert.deepEqual(consensusOf(pt({ ratingCritics: 90, ratingUsers: 50 })), {
      score: 90,
      source: 'critics',
    });
    assert.deepEqual(consensusOf(pt({ ratingUsers: 70 })), { score: 70, source: 'users' });
    assert.deepEqual(consensusOf(pt({ steamPositive: 80, steamNegative: 20 })), {
      score: 80,
      source: 'steam',
    });
    assert.equal(consensusOf(pt({ steamPositive: 8, steamNegative: 2 })), null);
  });

  const data = [
    ...times(6, () => closed('completed', { ratingCritics: 90 })),
    ...times(4, () => closed('dropped', { ratingCritics: 92, title: 'Starfold' })),
    ...times(6, () => closed('completed', { ratingCritics: 75 })),
    ...times(4, () => closed('dropped', { ratingCritics: 70 })),
    closed('completed', { ratingCritics: 62, title: 'Hollow Pines' }),
    closed('completed', { ratingCritics: 80, hours: 30, hltbMain: 10, title: 'Devoted' }),
    closed('dropped', { ratingCritics: 99, endless: true }),
  ];

  it('compara la tasa de terminados de los muy valorados con el resto, sin endless', () => {
    const c = criticsVsYou(data);
    assert.equal(c.high.n, 10);
    assert.equal(c.high.finishRate, 0.6);
    assert.equal(c.rest.n, 12);
    assert.equal(c.endlessExcluded, 1);
    assert.equal(c.influence, 'little');
    assert.equal(
      describeCriticsVsYou(c),
      'You finish 60% of games scored 85+ and 67% of the rest: critics barely sway you.',
    );
  });

  it('lista los muy valorados que dejaste y los poco valorados que terminaste o exprimiste', () => {
    const c = criticsVsYou(data);
    assert.equal(c.lovedButDropped[0]!.title, 'Starfold');
    const titles = c.finishedAnyway.map((i) => i.title);
    assert.equal(titles[0], 'Hollow Pines');
    assert.ok(titles.includes('Devoted'));
  });

  it('tu nota solo entra con al menos 10 notas', () => {
    assert.equal(criticsVsYou(data).yourRating, null);
    const rated = times(10, (i) =>
      closed('completed', { ratingCritics: 50 + i * 5, rating: 1 + (i % 5) }),
    );
    assert.equal(criticsVsYou(rated).yourRating!.n, 10);
  });

  it('sin muestra, una línea', () => {
    assert.equal(
      describeCriticsVsYou(criticsVsYou(data.slice(0, 3))),
      `${B2_MIN_CLOSED - 3} more finished or dropped games with a critic score to see this.`,
    );
  });
});

describe('B3 releaseDelay', () => {
  it('primera partida = lo más temprano entre sesión y started fechado; year y unknown no valen', () => {
    const p = pt({ gameId: 'g', events: [ev('started', at(2020, 5, 1))] });
    const imprecise = pt({ gameId: 'h', events: [ev('started', at(2010, 1, 1), 'year')] });
    const first = firstPlayByGame([p, imprecise], [session('s', 'g', at(2020, 3, 1), 60)]);
    assert.deepEqual(first.get('g'), { at: at(2020, 3, 1), source: 'measured' });
    assert.equal(first.has('h'), false);
  });

  it('reparte en tramos, con el acceso anticipado en el mes de salida', () => {
    const games = [
      pt({ releaseDate: at(2020, 6, 10), events: [ev('started', at(2020, 5, 1))] }),
      pt({ releaseDate: at(2020, 6, 10), events: [ev('started', at(2020, 6, 30))] }),
      pt({ releaseDate: at(2020, 1, 1), events: [ev('started', at(2020, 8, 1))] }),
      pt({ releaseDate: at(2015, 1, 1), events: [ev('started', at(2018, 1, 1))] }),
      pt({ releaseDate: at(2005, 1, 1), events: [ev('started', at(2018, 1, 1))] }),
      pt({ releaseDate: null, events: [ev('started', at(2018, 1, 1))] }),
    ];
    const r = releaseDelay(games, []);
    assert.deepEqual(
      r.buckets.map((b) => b.count),
      [2, 1, 1, 1],
    );
    assert.equal(r.verdict, null);
    assert.equal(
      describeReleaseDelay(r),
      `${B3_MIN_GAMES - 5} more games with a release date and a dated start to see this.`,
    );
  });

  it('con muestra, la mediana en años y el veredicto', () => {
    const games = times(20, () =>
      pt({ releaseDate: at(2010, 1, 1), events: [ev('started', at(2016, 1, 1))] }),
    );
    const r = releaseDelay(games, []);
    assert.equal(r.verdict, 'archaeologist');
    assert.equal(
      describeReleaseDelay(r),
      "You're more of an archaeologist than a day-one player: a median of 6.0 years between release and your first session.",
    );
    assert.equal(r.byYear[0]!.year, 2016);
  });
});

describe('B4 sagas', () => {
  const library = [
    libGame('e1', { igdbCollections: ['Echo'], title: 'Echo 1' }),
    libGame('e2', { igdbCollections: ['Echo'], title: 'Echo 2' }),
    libGame('i1', { igdbCollections: ['Iron'] }),
    libGame('i2', { igdbCollections: ['Iron'] }),
    libGame('i3', { igdbCollections: ['Iron'] }),
    libGame('solo', { igdbCollections: ['Solo'] }),
    libGame('c1', { igdbCollections: ['Cinder'] }),
    libGame('c2', { igdbCollections: ['Cinder'] }),
  ];
  const plays = [
    closed('completed', { gameId: 'e1', hours: 30, releaseDate: at(2015, 1, 1) }),
    closed('completed', { gameId: 'e2', hours: 31, releaseDate: at(2018, 1, 1) }),
    closed('completed', { gameId: 'i1', hours: 20 }),
    closed('dropped', { gameId: 'i2', hours: 18 }),
    closed('completed', { gameId: 'solo', hours: 5 }),
    closed('dropped', { gameId: 'c1', hours: 12 }),
  ];

  it('solo sagas con dos entregas en la biblioteca; cuenta jugadas, terminadas y abandonadas', () => {
    const s = sagas(plays, library, [
      { collection: 'Echo', title: 'Echo 3', releaseDate: at(2027, 2, 1) },
    ]);
    assert.deepEqual(
      s.sagas.map((x) => x.collection),
      ['Echo', 'Iron', 'Cinder'],
    );
    const iron = s.sagas[1]!;
    assert.deepEqual(
      [iron.entries.length, iron.played, iron.completed, iron.dropped],
      [3, 2, 1, 1],
    );
    assert.equal(s.sagas[0]!.next!.title, 'Echo 3');
    assert.deepEqual(
      s.sagas[0]!.entries.map((e) => e.title),
      ['Echo 1', 'Echo 2'],
    );
    assert.equal(s.mostLoyal!.collection, 'Echo');
    assert.deepEqual(
      s.halfway.map((x) => x.collection),
      ['Cinder'],
    );
    assert.equal(
      describeSagas(s),
      'Your most loyal series: Echo, 2 of 2 finished. Cinder was left halfway.',
    );
  });

  it('un endless jugado no cuenta como terminado ni abandonado', () => {
    const s = sagas(
      [closed('dropped', { gameId: 'c1', endless: true })],
      library.filter((g) => g.gameId.startsWith('c')),
    );
    assert.equal(s.sagas[0]!.dropped, 0);
    assert.equal(s.sagas[0]!.played, 1);
    assert.equal(s.sample.enough, false);
  });
});

describe('B5 studios', () => {
  it('horas y tasa por estudio con dos juegos o más; mejor y peor con tres', () => {
    const plays = [
      ...times(3, (i) =>
        closed('completed', { gameId: `t${i}`, developer: 'Tiny Orbit', hours: 17 }),
      ),
      ...times(3, (i) => closed('dropped', { gameId: `r${i}`, developer: 'Rook', hours: 10 })),
      ...times(2, (i) => closed('completed', { gameId: `p${i}`, developer: 'Pale', hours: 71 })),
      closed('completed', { gameId: 'x', developer: 'Single', hours: 500 }),
      closed('dropped', { gameId: 'e', developer: 'Pale', endless: true, hours: 1 }),
    ];
    const s = studios(plays);
    assert.deepEqual(
      s.studios.map((x) => x.developer),
      ['Pale', 'Tiny Orbit', 'Rook'],
    );
    assert.equal(s.studios[0]!.rate.n, 2); // el endless no entra en la tasa
    assert.equal(s.best!.developer, 'Tiny Orbit');
    assert.equal(s.worst!.developer, 'Rook');
    assert.equal(
      describeStudios(s),
      'Pale has your most hours: 143 h. Tiny Orbit: 3 of 3 finished. Rook: 0 of 3.',
    );
  });
});

describe('B6 planFunnel', () => {
  const imported = at(2026, 3, 1);
  const entry = (gameId: string, over: Partial<InsightPlanEntry> = {}): InsightPlanEntry => ({
    gameId,
    plannedAt: imported,
    pinnedAt: null,
    promotedAt: null,
    ...over,
  });

  it('embudo anidado: empezado solo si se promocionó; terminado sin endless', () => {
    const entries = [
      ...times(6, (i) => entry(`plan${i}`)),
      entry('a', { promotedAt: at(2026, 4, 1) }),
      entry('b', { promotedAt: at(2026, 4, 1) }),
      entry('c', { promotedAt: at(2026, 4, 1) }),
      entry('loose'),
    ];
    const plays = [
      closed('completed', { gameId: 'a' }),
      closed('completed', { gameId: 'b', endless: true }),
      closed('completed', { gameId: 'loose' }),
    ];
    const f = planFunnel(entries, plays, [], at(2026, 11, 1), imported);
    assert.deepEqual(
      f.steps.map((s) => s.count),
      [10, 3, 2, 1],
    );
    assert.equal(f.wait.sample.n, 0); // todo es de la importación
    assert.equal(describePlanFunnel(f), '20% of what you plan gets started.');
  });

  it('la espera y Up next solo cuentan entradas posteriores a la importación', () => {
    const entries = [
      ...times(5, (i) =>
        entry(`w${i}`, {
          plannedAt: at(2026, 5, 1),
          promotedAt: at(2026, 5, 11 + i),
          pinnedAt: at(2026, 5, 1),
        }),
      ),
      ...times(5, (i) => entry(`old${i}`)),
      entry('fresh', { plannedAt: at(2026, 10, 25), pinnedAt: at(2026, 10, 25) }),
    ];
    const plays = times(4, (i) =>
      pt({ gameId: `w${i}`, events: [ev('started', at(2026, 5, 20))] }),
    );
    const f = planFunnel(entries, plays, [], at(2026, 11, 1), imported);
    assert.equal(f.wait.sample.n, 5);
    assert.equal(f.wait.medianDays, 12);
    assert.equal(f.upNext.sample.n, 5); // la fijada hace una semana aún no se juzga
    assert.equal(f.upNext.rate, 0.8);
    assert.equal(f.waitingNow.n, 1);
  });
});

describe('B7 purchaseToPlay', () => {
  const now = at(2026, 11, 1);

  it('primera compra frente a primera partida al día; lo jugado antes y lo pendiente van aparte', () => {
    const plays = [
      pt({
        gameId: 'a',
        spend: [{ amount: 20, at: at(2020, 1, 1) }],
        events: [ev('started', at(2020, 1, 11))],
      }),
      pt({
        gameId: 'b',
        spend: [{ amount: 5, at: at(2020, 6, 1) }],
        events: [ev('started', at(2019, 1, 1))],
      }),
      pt({ gameId: 'c', spend: [{ amount: 5, at: at(2026, 10, 25) }] }),
      pt({ gameId: 'd', spend: [{ amount: 5, at: at(2025, 1, 1) }] }),
      pt({
        gameId: 'e',
        spend: [{ amount: 5, at: at(2020, 1, 1) }],
        events: [ev('started', at(2020, 3, 1), 'month')],
      }),
    ];
    const p = purchaseToPlay(plays, [], now);
    assert.deepEqual(
      p.played.map((x) => [x.gameId, x.days]),
      [['a', 10]],
    );
    assert.deepEqual(
      p.playedBefore.map((x) => x.gameId),
      ['b'],
    );
    assert.deepEqual(
      p.notYet.map((x) => x.gameId).sort(),
      ['c', 'd', 'e'], // e solo tiene un started de mes: no vale para días
    );
    assert.equal(p.withinShare, null);
  });

  it('el % en 30 días no castiga lo comprado ayer', () => {
    const plays = [
      ...times(20, (i) =>
        pt({
          gameId: `p${i}`,
          spend: [{ amount: 10, at: at(2024, 1, 1) }],
          events: [ev('started', at(2024, 1, i < 15 ? 5 : 31 + i))],
        }),
      ),
      pt({ gameId: 'yesterday', spend: [{ amount: 10, at: at(2026, 10, 31) }] }),
      ...times(5, (i) => pt({ gameId: `never${i}`, spend: [{ amount: 10, at: at(2024, 1, 1) }] })),
    ];
    const p = purchaseToPlay(plays, [session('s', 'p0', at(2024, 1, 2), 60)], now);
    assert.equal(p.played.find((x) => x.gameId === 'p0')!.days, 1);
    assert.equal(p.withinShare, 15 / 25);
    assert.equal(
      describePurchaseToPlay(p),
      'You play 60% of what you buy within 30 days; the median wait is 4 days.',
    );
  });
});

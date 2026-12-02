// QUÉ BLINDA: el capítulo C.
// - C1: Kaplan-Meier sobre el avance de HLTB; terminadas siguen vivas,
//   en curso censuradas, endless fuera; mediana de abandono y punto seguro.
// - C8: frecuencia de terminar las que llegaron a ese avance, «unknown» sin
//   casos parecidos o sin HLTB, y el parón medido de A4 encima.
// - C2: duraciones solo con fechas al día; densidad y clases.
// - C3: ratio horas / Main por género (mínimo 3) y tramo más cercano.
// - C4, C7, C10: tasas por grupo con mínimos, endless aparte.
// - C5: destino de cada pausa y espera con fechas precisas; endless aparte.
// - C6: rejugadas; años entre partidas solo con fechas precisas.
// - C9: días hasta el siguiente started al día y si es más corto.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { at, closed, ev, pt, session, times } from './fixtures';
import {
  C1_MIN_CLOSED,
  describeFinishChance,
  describeSurvivalCurve,
  finishChances,
  survivalCurve,
} from '../survival';
import { returns } from '../returns';
import { describePace, pace } from '../pace';
import { describeHltbRatio, hltbRatio, nearestTier } from '../hltbRatio';
import {
  describeDropRates,
  describeFinishByLength,
  describeFinishByOriginAndPrice,
  dropRates,
  finishByLength,
  finishByOriginAndPrice,
} from '../finishRates';
import { describePauseFlow, pauseFlow } from '../pauses';
import { describeReplays, replays } from '../replays';
import { describeHangover, hangover } from '../hangover';

describe('C1 survivalCurve', () => {
  const data = [
    closed('dropped', { hours: 1, hltbMain: 10 }), // 10 %
    closed('dropped', { hours: 2, hltbMain: 10 }), // 20 %
    closed('completed', { hours: 9, hltbMain: 10 }),
    closed('completed', { hours: 12, hltbMain: 10 }),
    pt({ hours: 1.5, hltbMain: 10, events: [ev('started', at(2026, 1, 1))] }), // 15 %, censurada
    closed('dropped', { hours: 0.5, hltbMain: 10, endless: true }),
    closed('dropped', { hours: 3 }), // sin HLTB
  ];

  it('Kaplan-Meier: terminadas siguen en riesgo, en curso se censuran', () => {
    const c = survivalCurve(data);
    assert.equal(c.subjects.length, 5);
    assert.equal(c.endlessExcluded, 1);
    assert.deepEqual(
      c.steps.map((s) => [Math.round(s.progress), s.atRisk, s.drops]),
      [
        [0, 5, 0],
        [10, 5, 1],
        [20, 3, 1], // la censurada del 15 % ya salió
      ],
    );
    assert.ok(Math.abs(c.steps[2]!.survival - 0.8 * (2 / 3)) < 1e-9);
    assert.equal(c.medianDropProgress, 15);
    assert.equal(c.censored, 1);
  });

  it('el punto seguro: desde ahí terminas casi todo lo que llega', () => {
    const many = [
      ...times(10, (i) => closed('dropped', { hours: 1 + (i % 3), hltbMain: 10 })),
      ...times(15, () => closed('completed', { hours: 10, hltbMain: 10 })),
    ];
    const c = survivalCurve(many);
    assert.ok(c.sample.enough);
    assert.equal(c.safePoint, 35);
    assert.equal(
      describeSurvivalCurve(c),
      'Half of your drops happen before 20% of the story. Past 35%, you almost always finish.',
    );
  });

  it('sin muestra, una línea', () => {
    assert.equal(
      describeSurvivalCurve(survivalCurve(data)),
      `${C1_MIN_CLOSED - 4} more finished or dropped games with an HLTB time to see this.`,
    );
  });
});

describe('C8 finishChances', () => {
  const history = [
    ...times(8, () => closed('completed', { hours: 10, hltbMain: 10 })),
    ...times(2, () => closed('dropped', { hours: 6, hltbMain: 10 })),
    ...times(6, () => closed('dropped', { hours: 1, hltbMain: 10 })),
  ];
  const now = at(2026, 11, 1);

  it('frecuencia de terminar las que llegaron a ese avance', () => {
    const playing = pt({
      gameId: 'cinder',
      title: 'Cinder Vale',
      hours: 5,
      hltbMain: 10,
      events: [ev('started', at(2026, 9, 1))],
    });
    const f = finishChances([...history, playing], [], null, now);
    const item = f.items[0]!;
    assert.equal(item.similar, 10); // 8 terminadas + 2 abandonadas al 60 %
    assert.equal(item.finishRate, 0.8);
    assert.equal(item.verdict, 'likely');
    assert.equal(
      describeFinishChance(item),
      "Cinder Vale: You're at 50% of the story. You finish 8 in 10 that get this far.",
    );
  });

  it('sin HLTB, sin casos parecidos o endless: unknown o fuera', () => {
    const noHltb = pt({ title: 'Mystery', hours: 5, events: [ev('started', at(2026, 9, 1))] });
    const endless = pt({
      endless: true,
      hours: 5,
      hltbMain: 10,
      events: [ev('started', at(2026, 9, 1))],
    });
    const lonely = pt({ hours: 5, hltbMain: 10, events: [ev('started', at(2026, 9, 1))] });
    const f = finishChances([...history.slice(0, 3), noHltb, endless, lonely], [], null, now);
    assert.equal(f.items.length, 2);
    assert.ok(f.items.every((i) => i.verdict === 'unknown'));
    assert.equal(
      describeFinishChance(f.items[0]!),
      'Mystery: not sure yet, too few games like it.',
    );
  });

  it('cuenta JUEGOS: uno con dos partidas abiertas es un juego, con la más avanzada', () => {
    const first = pt({
      gameId: 'twin',
      title: 'Twin Harbor',
      hours: 2,
      hltbMain: 10,
      events: [ev('started', at(2026, 8, 1))],
    });
    const second = pt({
      gameId: 'twin',
      title: 'Twin Harbor',
      hours: 5,
      hltbMain: 10,
      events: [ev('started', at(2026, 9, 1))],
    });
    const other = pt({ hours: 1, hltbMain: 10, events: [ev('started', at(2026, 9, 1))] });
    const f = finishChances([...history, first, second, other], [], null, now);
    assert.equal(f.items.length, 2, 'dos juegos, no tres partidas');
    assert.equal(f.sample.n, 2);
    const twin = f.items.find((item) => item.gameId === 'twin');
    assert.equal(twin?.playthroughId, second.playthroughId, 'la partida más avanzada');
  });

  it('con un parón medido largo, multiplica por la probabilidad de volver (A4)', () => {
    const playing = pt({
      gameId: 'tide',
      title: 'Tidebreaker',
      hours: 5,
      hltbMain: 10,
      events: [ev('started', at(2026, 9, 1))],
    });
    const sessions = [
      session('t', 'tide', at(2026, 10, 1, 20), 60),
      ...times(5, (i) => session(`a${i}`, `back${i}`, at(2026, 1, 1), 60)),
      ...times(5, (i) => session(`b${i}`, `back${i}`, at(2026, 2, 15), 60)),
      ...times(5, (i) => session(`c${i}`, `gone${i}`, at(2026, 2, 15), 60)),
    ];
    const r = returns(sessions, now);
    const f = finishChances([...history, playing], sessions, r, now);
    const item = f.items[0]!;
    assert.equal(Math.floor(item.idleDays!), 30);
    assert.ok(item.returnRate !== null && item.returnRate < 1);
    assert.ok(Math.abs(item.chance! - 0.8 * item.returnRate!) < 1e-9);
    assert.match(describeFinishChance(item), /and 30 days away/);
  });
});

describe('C2 pace', () => {
  it('solo fechas al día; el mismo día cuenta como 1 día', () => {
    const sprint = pt({
      hours: 6,
      hltbMain: 5,
      events: [ev('started', at(2020, 1, 1)), ev('completed', at(2020, 1, 1))],
    });
    const monthly = pt({
      hours: 6,
      events: [ev('started', at(2020, 1, 1), 'month'), ev('completed', at(2020, 3, 1))],
    });
    const p = pace([sprint, monthly]);
    assert.equal(p.points.length, 1);
    assert.equal(p.points[0]!.days, 1);
    assert.equal(p.points[0]!.pace, 'sprint');
  });

  it('clasifica por densidad y compara cortos con largos', () => {
    const short = times(5, () =>
      pt({
        hours: 10,
        hltbMain: 8,
        events: [ev('started', at(2020, 1, 1)), ev('completed', at(2020, 1, 4))],
      }),
    );
    const long = times(5, () =>
      pt({
        hours: 40,
        hltbMain: 50,
        events: [ev('started', at(2020, 1, 1)), ev('completed', at(2021, 1, 1))],
      }),
    );
    const p = pace([...short, ...long, closed('completed', { endless: true })]);
    assert.deepEqual(p.counts, { sprint: 5, steady: 0, slow: 5 });
    assert.ok(p.sample.enough);
    assert.equal(describePace(p), 'You finish short games in a sprint and games over 40 h slowly.');
  });
});

describe('C3 hltbRatio', () => {
  it('tramo más cercano en escala logarítmica', () => {
    const base = { hltbMain: 10, hltbMainExtras: 14, hltbCompletionist: 30 };
    assert.equal(nearestTier(pt({ ...base, hours: 11 })), 'main');
    assert.equal(nearestTier(pt({ ...base, hours: 22 })), 'completionist');
    assert.equal(nearestTier(pt({ ...base, hours: 13 })), 'mainExtras');
  });

  it('mediana por género con mínimo 3, solo terminadas y sin endless', () => {
    const rpg = times(4, (i) =>
      closed('completed', { genres: ['RPG'], hltbMain: 10, hours: 15 + i }),
    );
    const plat = times(3, () =>
      closed('completed', { genres: ['Platform'], hltbMain: 10, hours: 8 }),
    );
    const puzzle = times(2, () =>
      closed('completed', { genres: ['Puzzle'], hltbMain: 10, hours: 30 }),
    );
    const extra = [
      closed('dropped', { genres: ['RPG'], hltbMain: 10, hours: 1 }),
      closed('completed', { genres: ['RPG'], hltbMain: 10, hours: 100, endless: true }),
      closed('completed', { genres: ['Misc'], hltbMain: 10, hours: 10 }),
    ];
    const h = hltbRatio([...rpg, ...plat, ...puzzle, ...extra]);
    assert.equal(h.items.length, 10);
    assert.deepEqual(
      h.genres.map((g) => [g.genre, g.medianRatio]),
      [
        ['RPG', 1.65],
        ['Platform', 0.8],
      ],
    );
    assert.equal(describeHltbRatio(h), 'In RPG you take 1.7× the main story; in Platform, 0.8×.');
  });
});

describe('C4, C7 y C10: tasas por grupo', () => {
  const mix = [
    ...times(6, () =>
      closed('dropped', { genres: ['Open World'], origin: 'Purchased', playedPlatform: 'Steam' }),
    ),
    ...times(2, () =>
      closed('completed', { genres: ['Open World'], origin: 'Purchased', playedPlatform: 'Steam' }),
    ),
    ...times(12, () =>
      closed('completed', { genres: ['Platformer'], origin: 'Gift', playedPlatform: 'Steam' }),
    ),
    ...times(2, () => closed('dropped', { genres: ['Platformer'], origin: 'Pirate' })),
    closed('dropped', { genres: ['Open World'], endless: true }),
  ];

  it('C4: tasa de abandono por género, origen y plataforma frente a tu media', () => {
    const d = dropRates(mix);
    assert.equal(d.sample.n, 22);
    assert.equal(d.endlessExcluded, 1);
    assert.ok(Math.abs(d.meanDropRate - 8 / 22) < 1e-9);
    assert.equal(d.worst!.key, 'Open World');
    assert.equal(d.worst!.dimension, 'genre');
    assert.equal(d.smallGroups, 1); // Pirate, 2 partidas
    assert.ok(d.worst!.interval.lo < d.worst!.dropRate);
    assert.equal(
      describeDropRates(d),
      'You drop Open World more than twice as often as your average (75% vs 36%).',
    );
  });

  it('C7: tasa de terminados por tramo de HLTB, con lo que sigue en curso aparte', () => {
    const data = [
      ...times(5, () => closed('completed', { hltbMain: 5 })),
      closed('dropped', { hltbMain: 5 }),
      ...times(2, () => closed('completed', { hltbMain: 60 })),
      ...times(8, () => closed('dropped', { hltbMain: 60 })),
      ...times(4, () => closed('dropped', { hltbMain: 30 })),
      pt({ hltbMain: 60, hours: 3, events: [ev('started', at(2026, 1, 1))] }),
      closed('completed', { hltbMain: null }),
      closed('completed', { hltbMain: 5, endless: true }),
    ];
    const f = finishByLength(data);
    assert.deepEqual(
      f.bands.map((b) => [b.n, b.enough, b.ongoing]),
      [
        [6, true, 0],
        [0, false, 0],
        [4, false, 0],
        [10, true, 1],
      ],
    );
    assert.equal(f.noHltb, 1);
    assert.equal(f.endlessExcluded, 1);
    assert.equal(
      describeFinishByLength(f),
      'You finish 83% of games under 10h; over 50h, only 2 in 10.',
    );
  });

  it('C10: por origen y por precio del juego (una rejugada costó lo mismo)', () => {
    const buy = (amount: number): { amount: number; at: number }[] => [
      { amount, at: at(2020, 1, 1) },
    ];
    const data = [
      ...times(5, (i) =>
        closed('dropped', { gameId: `cheap${i}`, origin: 'Purchased', spend: buy(3) }),
      ),
      ...times(5, (i) =>
        closed('completed', { gameId: `dear${i}`, origin: 'Purchased', spend: buy(40) }),
      ),
      closed('completed', { gameId: 'dear0', origin: 'Purchased' }), // rejugada sin compra propia
      ...times(9, () => closed('completed', { origin: 'Gift' })),
    ];
    const f = finishByOriginAndPrice(data);
    assert.equal(f.byPrice[3]!.n, 6);
    assert.equal(f.byPrice[0]!.finishRate, 0);
    assert.equal(f.unpriced, 9);
    assert.deepEqual(
      f.byOrigin.map((o) => [o.key, o.n]),
      [
        ['Purchased', 11],
        ['Gift', 9],
      ],
    );
    assert.equal(
      describeFinishByOriginAndPrice(f),
      'The more you pay, the more you finish: 100% over 30 vs 0% under 5.',
    );
  });
});

describe('C5 pauseFlow', () => {
  const now = at(2026, 11, 1);

  it('destino de cada pausa: vuelve, se abandona o sigue; los endless aparte', () => {
    const back = pt({
      events: [
        ev('started', at(2020, 1, 1)),
        ev('on_hold', at(2020, 2, 1)),
        ev('resting', at(2020, 2, 10)),
        ev('started', at(2020, 3, 2)),
      ],
    });
    const gone = pt({
      events: [
        ev('started', at(2020, 1, 1)),
        ev('on_hold', at(2020, 2, 1)),
        ev('dropped', at(2020, 6, 1)),
      ],
    });
    const still = pt({ events: [ev('started', at(2020, 1, 1)), ev('resting', at(2026, 10, 1))] });
    const vague = pt({
      events: [ev('on_hold', at(2019, 1, 1), 'unknown'), ev('completed', at(2020, 1, 1))],
    });
    const endless = pt({
      endless: true,
      events: [ev('resting', at(2020, 1, 1)), ev('started', at(2020, 5, 1))],
    });
    const f = pauseFlow([back, gone, still, vague, endless], now);
    assert.deepEqual(
      [f.flows.returned.count, f.flows.dropped.count, f.flows.paused.count],
      [3, 1, 1],
    );
    assert.deepEqual(
      f.pauses.filter((p) => p.fate === 'returned').map((p) => p.days),
      [30, 21, null],
    );
    assert.equal(f.pauses.find((p) => p.fate === 'paused')!.days, 31);
    assert.deepEqual(f.endless, { pauses: 1, returned: 1 });
    assert.equal(f.medianWaitDays, 25.5);
    assert.equal(describePauseFlow(f), '3 more pauses to see this.');
  });
});

describe('C6 replays', () => {
  it('juegos con varias partidas; años entre ellas solo con fechas precisas', () => {
    const moss = [2019, 2022, 2025].map((y) =>
      pt({ gameId: 'moss', title: 'Moss Kingdom', hours: 5, events: [ev('started', at(y, 1, 1))] }),
    );
    const vague = [
      pt({
        gameId: 'v',
        title: 'Vague',
        hours: 50,
        events: [ev('started', at(2015, 1, 1), 'year')],
      }),
      pt({ gameId: 'v', title: 'Vague', hours: 50, events: [ev('started', at(2020, 1, 1))] }),
    ];
    const r = replays([...moss, ...vague, pt({ gameId: 'once' })]);
    assert.deepEqual(
      r.games.map((g) => g.title),
      ['Moss Kingdom', 'Vague'],
    );
    assert.equal(Math.round(r.games[0]!.yearsBetween!), 3);
    assert.equal(r.games[1]!.yearsBetween, null);
    assert.deepEqual(
      r.games[1]!.runs.map((x) => x.year),
      [2015, 2020],
    );
    assert.equal(
      describeReplays(r),
      'Moss Kingdom is your home: 3 playthroughs, one every 3 years.',
    );
    assert.equal(describeReplays(replays(moss)), '1 more game played more than once to see this.');
  });
});

describe('C9 hangover', () => {
  it('días hasta el siguiente started al día y si eliges algo más corto', () => {
    const pairs = times(10, (i) => {
      const day = at(2020, 1 + i, 1);
      return [
        pt({
          hltbMain: 50,
          genres: ['RPG'],
          events: [ev('started', at(2019, 1, 1)), ev('completed', day)],
        }),
        pt({
          hltbMain: i < 7 ? 8 : 80,
          genres: [i < 5 ? 'Puzzle' : 'RPG'],
          events: [ev('started', day + (i % 3) * 86_400_000)],
        }),
      ];
    }).flat();
    const vague = pt({ events: [ev('completed', at(2018, 1, 1), 'month')] });
    const h = hangover([...pairs, vague]);
    assert.equal(h.pairs.length, 10);
    assert.equal(h.medianDays, 1);
    assert.equal(h.afterLong.shorterShare, 0.7);
    assert.equal(h.genreChangeShare, 0.5);
    assert.equal(
      describeHangover(h),
      'A median of 1 day between finishing a game and starting the next. After a game over 40 h, you pick a shorter one 7 times in 10.',
    );
  });

  it('un endless terminado no abre resaca', () => {
    const h = hangover([
      pt({ endless: true, events: [ev('completed', at(2020, 1, 1))] }),
      pt({ events: [ev('started', at(2020, 1, 2))] }),
    ]);
    assert.equal(h.pairs.length, 0);
  });
});

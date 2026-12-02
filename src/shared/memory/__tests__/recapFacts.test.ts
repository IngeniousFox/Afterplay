import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Chapter, ChapterStateEvent, ChapterUnlock } from '../chapters';
import { buildChapter } from '../chapters';
import { buildJourneyTimeline } from '../journeyMonths';
import type { MemorySession } from '../moments';
import {
  allFacts,
  buildMonthFacts,
  buildQuietFacts,
  buildYearFacts,
  computeYearAwards,
  listQuietMonths,
  quietSignature,
  renderFactSheet,
  trimSummary,
  type RecapGameInfo,
  type RecapWorld,
} from '../recapFacts';

// Datos inventados (Hollow Pines, Moss Kingdom…): nada personal.

let nextId = 1;
const session = (gameId: string, startedAt: string, hours: number): MemorySession<string> => {
  const start = new Date(startedAt);
  return {
    id: `s${nextId++}`,
    gameId,
    startedAt: start,
    endedAt: new Date(start.getTime() + hours * 3_600_000),
    durationSec: Math.round(hours * 3600),
    isManual: false,
  };
};

const event = (gameId: string, type: string, at: string): ChapterStateEvent<string> => ({
  gameId,
  type,
  occurredAt: new Date(at),
  datePrecision: 'day',
});

const unlock = (
  gameId: string,
  name: string,
  at: string,
  globalPercent: number | null,
): ChapterUnlock<string> => ({
  gameId,
  name,
  description: `Do ${name}`,
  globalPercent,
  unlockedAt: new Date(at),
});

const game = (
  gameId: string,
  title: string,
  extra: Partial<RecapGameInfo> = {},
): RecapGameInfo => ({
  gameId,
  title,
  summary: null,
  genres: [],
  tags: [],
  releaseDate: null,
  releasePrecision: null,
  collections: [],
  hltbMain: null,
  endless: false,
  origin: 'Purchased',
  ...extra,
});

const GAMES = new Map<string, RecapGameInfo>([
  [
    'pines',
    game('pines', 'Hollow Pines', {
      summary:
        'A folk-horror detective story set in a mountain town where hikers keep disappearing. You follow the trail through the pines. Every clue matters.',
      genres: ['Adventure'],
      tags: ['Detective', 'Folk Horror', 'Atmospheric'],
      releaseDate: new Date(2019, 2, 1),
      releasePrecision: 'day',
      collections: ['Pines'],
      hltbMain: 12,
    }),
  ],
  [
    'pines2',
    game('pines2', 'Hollow Pines II', {
      collections: ['Pines'],
      releaseDate: new Date(2023, 5, 1),
      releasePrecision: 'day',
    }),
  ],
  ['moss', game('moss', 'Moss Kingdom', { endless: true })],
  ['nest', game('nest', 'Iron Nest')],
]);

const world = (overrides: Partial<RecapWorld> = {}): RecapWorld => ({
  sessions: [],
  events: [],
  titlesByGame: new Map([...GAMES.values()].map((info) => [info.gameId, info.title])),
  manualBlocks: [],
  unlocks: [],
  games: GAMES,
  purchases: [],
  ...overrides,
});

const NOW = new Date('2026-11-23T12:00');

const monthChapter = (w: RecapWorld, year: number, month: number): Chapter<string> => {
  const chapter = buildChapter(
    { type: 'month', year, month },
    w.sessions,
    w.events,
    w.titlesByGame,
    [],
    NOW,
    w.manualBlocks,
    w.unlocks,
  );
  assert.ok(chapter, 'el mes de prueba tiene capítulo');
  return chapter;
};

describe('buildMonthFacts (J1)', () => {
  const base = world({
    sessions: [session('pines', '2026-08-02T20:00', 4), session('pines', '2026-08-05T20:00', 5)],
    events: [
      event('pines', 'started', '2026-08-01T10:00'),
      event('pines', 'completed', '2026-08-09T22:00'),
      event('nest', 'started', '2026-08-17T10:00'),
      event('nest', 'completed', '2026-03-10T10:00'),
    ],
    unlocks: [
      unlock('pines', 'Every hiker found', '2026-08-09T21:00', 6),
      unlock('pines', 'First clue', '2026-08-04T21:00', 80),
      unlock('pines', 'Second clue', '2026-08-04T21:10', 70),
      unlock('pines', 'Third clue', '2026-08-04T21:20', 60),
    ],
    purchases: [
      { gameId: 'pines', amount: 19.99, currency: 'EUR', occurredAt: new Date('2026-08-01T09:00') },
    ],
  });

  it('etiqueta los destacados con premisa, géneros, salida, saga, compra, HLTB y desenlace', () => {
    const sheet = buildMonthFacts(monthChapter(base, 2026, 7), base);
    const facts = new Map(allFacts(sheet).map((fact) => [fact.id, fact]));
    assert.deepEqual(
      sheet.featured.map((f) => [f.key, f.title]),
      [
        ['g1', 'Hollow Pines'],
        ['g2', 'Iron Nest'],
      ],
    );
    assert.match(facts.get('g1.about')?.text ?? '', /Premise: A folk-horror detective story/);
    assert.match(
      facts.get('g1.genres')?.text ?? '',
      /Genres: Adventure; tags: Detective, Folk Horror/,
    );
    assert.match(
      facts.get('g1.release')?.text ?? '',
      /Released on 1 Mar 2019; you played it 7 years after release/,
    );
    assert.match(facts.get('g1.saga')?.text ?? '', /the 1st of the 2 games/);
    assert.match(facts.get('g1.bought')?.text ?? '', /on 1 Aug 2026, for €19\.99/);
    // 9 h registradas frente a 12 de HLTB: 75 %.
    assert.equal(facts.get('g1.hltb')?.figure?.value, '75%');
    assert.match(facts.get('g1.outcome')?.text ?? '', /finished \(since 9 Aug 2026\)/);
    assert.match(facts.get('g2.outcome')?.text ?? '', /still in progress/);
  });

  it('agrupa los logros por juego con el más raro y la ráfaga', () => {
    const sheet = buildMonthFacts(monthChapter(base, 2026, 7), base);
    const facts = new Map(allFacts(sheet).map((fact) => [fact.id, fact]));
    assert.match(facts.get('ach.total')?.text ?? '', /4 total, 1 of them rare/);
    assert.match(
      facts.get('ach.1')?.text ?? '',
      /In Hollow Pines: 4 achievements over 2 days; 3 of them on 4 Aug 2026/,
    );
    assert.equal(facts.get('ach.1.rarest')?.figure?.value, '6%');
  });

  it('precalcula el contexto: ordinal del año, primer final y comparaciones', () => {
    const sheet = buildMonthFacts(monthChapter(base, 2026, 7), base);
    const facts = new Map(allFacts(sheet).map((fact) => [fact.id, fact]));
    // Iron Nest se terminó en marzo: Hollow Pines es el 2.º final del año.
    assert.match(facts.get('finish.1')?.text ?? '', /your 2nd finish of 2026/);
    assert.equal(facts.has('ctx.firstFinish'), false);
    assert.match(facts.get('ctx.prev')?.text ?? '', /July 2026, had no recorded activity/);
    assert.match(facts.get('ctx.yearFinishes')?.text ?? '', /2026 had 2 finishes/);
    assert.match(facts.get('buy.total')?.text ?? '', /€19\.99 on 1 game/);
  });

  it('un mes sin sesiones (antes de julio de 2026) no enseña horas ni ceros', () => {
    const w = world({ events: [event('pines', 'completed', '2019-04-09T10:00')] });
    const sheet = buildMonthFacts(monthChapter(w, 2019, 3), w);
    const ids = allFacts(sheet).map((fact) => fact.id);
    assert.equal(ids.includes('period.hours'), false);
    assert.equal(ids.includes('period.sessions'), false);
    assert.equal(ids.includes('g1.hltb'), false);
    assert.match(
      renderFactSheet(sheet),
      /ctx\.firstFinish\] Hollow Pines was your first finish of 2019/,
    );
    assert.doesNotMatch(renderFactSheet(sheet), /0 hours/);
  });

  it('no contrasta con HLTB cuando las horas registradas son contabilidad', () => {
    const w = world({
      sessions: [session('pines', '2026-08-02T20:00', 1)],
      events: [event('pines', 'completed', '2026-08-09T22:00')],
    });
    const ids = allFacts(buildMonthFacts(monthChapter(w, 2026, 7), w)).map((fact) => fact.id);
    assert.equal(ids.includes('g1.hltb'), false);
  });

  it('P3-H5: el día de un hecho es el de su chip, con la fecha de la casa', () => {
    // Twin Harbor: la primera sesión arranca a la 01:30 del 25 de octubre y
    // escribe su `started` en ese instante: es la noche del 24, como dice el
    // chip «Started Twin Harbor · 24 Oct». Nunca «October 25».
    const w = world({
      sessions: [session('nest', '2026-10-25T01:30', 2)],
      events: [
        {
          gameId: 'nest',
          type: 'started',
          occurredAt: new Date('2026-10-25T01:30'),
          datePrecision: 'datetime',
        },
        // Uno tecleado con hora y sin sesión que arranque con él: su fecha.
        {
          gameId: 'pines',
          type: 'dropped',
          occurredAt: new Date('2026-10-26T01:00'),
          datePrecision: 'datetime',
        },
      ],
    });
    const text = renderFactSheet(buildMonthFacts(monthChapter(w, 2026, 9), w));
    assert.match(text, /Started Iron Nest \(24 Oct 2026\)/);
    assert.match(text, /Dropped Hollow Pines \(26 Oct 2026\)/);
    // «October 2026» is the period's name; a day is never «October 25».
    assert.doesNotMatch(text, /October \d{1,2}(?!\d)/);
  });

  it('elige cifras por defecto que tienen figura', () => {
    const sheet = buildMonthFacts(monthChapter(base, 2026, 7), base);
    assert.deepEqual(sheet.defaultNumbers, ['period.hours', 'period.finishes', 'ach.total']);
  });

  it('el render cita cada hecho por id y lista los destacados', () => {
    const text = renderFactSheet(buildMonthFacts(monthChapter(base, 2026, 7), base));
    assert.match(text, /^Period: August 2026 \(one month\)/);
    assert.match(
      text,
      /Featured games \(use these ids for vignettes\): g1 = Hollow Pines; g2 = Iron Nest/,
    );
    assert.match(
      text,
      /\[period\.hours\] Time this month: tracked play 9h across 2 sessions\. {2}\{figure: 9h played\}/,
    );
  });
});

describe('buildYearFacts y premios (J4)', () => {
  const w = world({
    sessions: [session('pines', '2026-08-02T20:00', 4), session('moss', '2026-09-02T20:00', 30)],
    events: [
      event('pines', 'started', '2026-08-01T10:00'),
      event('pines', 'completed', '2026-08-10T10:00'),
      event('nest', 'started', '2026-01-01T10:00'),
      event('nest', 'completed', '2026-03-01T10:00'),
    ],
    unlocks: [unlock('moss', 'Arena master', '2026-09-03T10:00', 0.8)],
    purchases: [
      { gameId: 'moss', amount: 3, currency: 'EUR', occurredAt: new Date('2026-09-01T10:00') },
      { gameId: 'pines', amount: 20, currency: 'EUR', occurredAt: new Date('2026-08-01T10:00') },
    ],
  });

  it('elige los premios en código', () => {
    const awards = new Map(computeYearAwards(2026, w).map((award) => [award.id, award]));
    assert.equal(awards.get('most_played')?.subject, 'Moss Kingdom');
    assert.equal(awards.get('most_played')?.value, '30h');
    assert.equal(awards.get('rarest_feat')?.value, '0.8%');
    assert.equal(awards.get('fastest_finish')?.subject, 'Hollow Pines');
    assert.equal(awards.get('fastest_finish')?.value, '9 days');
    assert.equal(awards.get('best_buy')?.subject, 'Moss Kingdom');
    assert.equal(awards.get('best_buy')?.value, '€0.10/h');
  });

  it('el año trae totales, mes a mes y cinco cifras por defecto como mucho', () => {
    const chapter = buildChapter(
      { type: 'year', year: 2026 },
      w.sessions,
      w.events,
      w.titlesByGame,
      [],
      NOW,
      [],
      w.unlocks,
    );
    assert.ok(chapter);
    const sheet = buildYearFacts(chapter, w);
    const ids = allFacts(sheet).map((fact) => fact.id);
    assert.ok(ids.includes('year.finishes'));
    assert.ok(ids.includes('month.8'));
    assert.ok(ids.includes('award.most_played'));
    assert.ok(sheet.defaultNumbers.length <= 5);
    assert.equal(sheet.defaultNumbers[0], 'year.hours');
  });
});

describe('meses tranquilos (J3)', () => {
  const w = world({
    unlocks: [
      unlock('moss', 'Arena master', '2019-02-03T10:00', 4),
      unlock('moss', 'Arena novice', '2019-02-03T11:00', 40),
    ],
    purchases: [
      { gameId: 'nest', amount: 9.99, currency: 'EUR', occurredAt: new Date('2019-05-10T10:00') },
    ],
    events: [event('pines', 'completed', '2019-05-20T10:00')],
  });

  it('lista los meses con logros o compras sin capítulo, y solo cerrados', () => {
    const quiet = listQuietMonths(w, new Set(['2019-05']), NOW);
    assert.deepEqual(
      quiet.map((entry) => entry.key),
      ['2019-02'],
    );
  });

  it('sus hechos son logros agrupados y compras', () => {
    const sheet = buildQuietFacts(2019, 1, w);
    assert.equal(sheet.scope, 'quiet');
    assert.match(renderFactSheet(sheet), /In Moss Kingdom: 2 achievements over 1 day/);
  });

  it('la firma no depende de la rareza (la mueve un servidor ajeno)', () => {
    const before = quietSignature(2019, 1, w);
    const rescored = { ...w, unlocks: w.unlocks.map((u) => ({ ...u, globalPercent: 50 })) };
    assert.equal(quietSignature(2019, 1, rescored), before);
    const more = { ...w, unlocks: [...w.unlocks, unlock('moss', 'Third', '2019-02-04T10:00', 30)] };
    assert.notEqual(quietSignature(2019, 1, more), before);
  });
});

describe('buildJourneyTimeline (J2/J5/J7)', () => {
  it('reúne eventos, compras, logros, calor, mes en curso y eras', () => {
    const w = world({
      sessions: [session('pines', '2026-11-02T20:00', 3)],
      events: [
        event('nest', 'started', '2018-01-05T10:00'),
        event('nest', 'completed', '2018-04-01T10:00'),
        event('pines', 'dropped', '2019-01-10T10:00'),
      ],
      unlocks: [unlock('moss', 'Arena master', '2019-02-03T10:00', 4)],
      purchases: [
        { gameId: 'nest', amount: 9.99, currency: 'EUR', occurredAt: new Date('2018-01-02T10:00') },
      ],
    });
    const timeline = buildJourneyTimeline(w, NOW);
    const byKey = new Map(timeline.months.map((month) => [month.key, month]));
    assert.equal(timeline.months[0].key, '2026-11');
    assert.equal(byKey.get('2026-11')?.current, true);
    assert.deepEqual(
      byKey.get('2018-01')?.events.map((e) => e.kind),
      ['bought', 'started'],
    );
    assert.equal(byKey.get('2019-02')?.narratable, false);
    assert.equal(byKey.get('2019-02')?.achievementGroups[0]?.rarest?.percent, 4);
    assert.equal(byKey.get('2018-04')?.narratable, true);
    assert.ok(timeline.months.every((month) => month.heat >= 1));
    assert.deepEqual(
      timeline.eras.map((era) => [era.title, era.outcome]),
      [['Iron Nest', 'finished']],
    );
  });

  it('V13-5: el «Started» que escribió una primera sesión va por su día de juego', () => {
    // La primera sesión de Iron Nest arranca a las 00:32 del 2 de noviembre y
    // escribe su `started` en ese instante: es la noche del 1. Un `started`
    // tecleado (con hora, sin sesión que arranque con él) se queda en su fecha.
    const w = world({
      sessions: [session('nest', '2026-11-02T00:32', 1)],
      events: [
        {
          gameId: 'nest',
          type: 'started',
          occurredAt: new Date('2026-11-02T00:32'),
          datePrecision: 'datetime',
        },
        {
          gameId: 'pines',
          type: 'started',
          occurredAt: new Date('2026-11-03T01:00'),
          datePrecision: 'datetime',
        },
      ],
    });
    const november = buildJourneyTimeline(w, NOW).months.find((month) => month.key === '2026-11');
    const days = new Map(
      november?.events.map((e) => [e.title, `${e.day.getMonth() + 1}-${e.day.getDate()}`]),
    );
    assert.equal(days.get('Iron Nest'), '11-1');
    assert.equal(days.get('Hollow Pines'), '11-3');
  });
});

describe('trimSummary', () => {
  it('corta a frase completa', () => {
    const text = 'One sentence here. '.repeat(40);
    const trimmed = trimSummary(text, 60);
    assert.ok(trimmed.length <= 60);
    assert.ok(trimmed.endsWith('.'));
  });
});

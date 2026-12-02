import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  finishesHeadline,
  leaderShareHeadline,
  longestSessionHeadline,
  peakMonthHeadline,
  spendHeadline,
} from '../headlineCandidates';
import {
  rarityOfMultiple,
  rarityVsHistory,
  topHeadlines,
  type HeadlineCandidate,
} from '../headlineScore';
import { dayParam, formatRatio, formatShare, measuredCoverageLabel } from '../format';
import { fill, listPhrase, plural, versusHistory } from '../phrases';
import { hasEnough, insufficientLine, sampleLabel } from '../sample';

// El kit de tarjetas de Stats sin React: frases, muestras, rareza y los
// primeros candidatos a titular.

describe('frases', () => {
  it('plurales, listas y plantillas', () => {
    assert.equal(plural(1, 'game'), '1 game');
    assert.equal(plural(1013, 'game'), '1,013 games');
    assert.equal(plural(2, 'story', 'stories'), '2 stories');
    assert.equal(listPhrase(['Hades']), 'Hades');
    assert.equal(listPhrase(['Hades', 'Celeste', 'Balatro']), 'Hades, Celeste and Balatro');
    assert.equal(
      fill('You finish {rate} of {what}.', { rate: '42%' }),
      'You finish 42% of {what}.',
    );
  });

  it('compara con tu historia en palabras', () => {
    assert.equal(versusHistory(9, []), null);
    assert.equal(versusHistory(9, [3, 4, 8]), 'your most in any year');
    assert.equal(versusHistory(1, [3, 4, 8]), 'your fewest in any year');
    assert.equal(versusHistory(5, [3, 4, 8]), 'more than in 2 of your 3 other years');
  });
});

describe('muestras', () => {
  it('dice su n y, sin mínimo, una sola línea', () => {
    const sample = { n: 7, unit: 'finished game', min: 10 };
    assert.equal(hasEnough(sample), false);
    assert.equal(sampleLabel(sample), 'n = 7 finished games');
    assert.equal(insufficientLine(sample), 'Needs 3 more finished games to show this.');
    assert.equal(
      insufficientLine({ ...sample, n: 0, min: 1 }),
      'Needs 1 finished game to show this.',
    );
    assert.equal(hasEnough({ ...sample, n: 10 }), true);
  });
});

describe('formato', () => {
  it('cifras, días de URL y cobertura de lo medido', () => {
    assert.equal(formatShare(0.4166), '42%');
    assert.equal(formatRatio(1.26), '1.3×');
    assert.equal(dayParam(new Date(2026, 10, 4)), '2026-11-04');
    assert.equal(measuredCoverageLabel([]), 'No measured sessions yet');
    assert.equal(
      measuredCoverageLabel([
        { dayMs: new Date(2026, 9, 2).getTime(), closed: 1 },
        { dayMs: new Date(2026, 6, 14).getTime(), closed: 2 },
        { dayMs: new Date(2026, 5, 1).getTime(), closed: 0 },
      ]),
      'Measured sessions only, since Jul 2026',
    );
  });
});

describe('rareza frente a tu historia', () => {
  it('sin historia no hay rareza; un récord largo puntúa más que uno corto', () => {
    assert.equal(rarityVsHistory(10, [3]), 0);
    const short = rarityVsHistory(10, [3, 4]);
    const long = rarityVsHistory(10, [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.ok(long > short && short > 0);
    assert.ok(rarityVsHistory(5, [3, 4, 8, 9]) < short);
    assert.equal(rarityVsHistory(1, [3, 4], { direction: 'low' }) > 0, true);
    assert.equal(rarityOfMultiple(1), 0);
    assert.equal(rarityOfMultiple(10, 6), 1);
  });

  it('el hero enseña los tres más raros, sin los de rareza cero', () => {
    const make = (id: string, rarity: number): HeadlineCandidate => ({
      id,
      rarity,
      source: 'x',
      text: { before: '', emphasis: id, after: '' },
    });
    const top = topHeadlines([
      make('a', 0.2),
      make('b', 0.9),
      make('c', 0),
      make('d', 0.5),
      make('e', 0.6),
    ]);
    assert.deepEqual(
      top.map((candidate) => candidate.id),
      ['b', 'e', 'd'],
    );
  });
});

describe('candidatos a titular', () => {
  const completed = (
    year: number,
    precision: 'day' | 'unknown' = 'day',
    gameId = `g${++gameCounter}`,
  ): {
    type: 'completed';
    occurredAt: Date;
    datePrecision: 'day' | 'unknown';
    gameId: string;
  } => ({
    type: 'completed',
    occurredAt: new Date(year, 3, 1),
    datePrecision: precision,
    gameId,
  });
  let gameCounter = 0;

  it('terminados del año frente a los demás años, sin el papeleo unknown', () => {
    const events = [
      ...[2019, 2019, 2020, 2021].map((year) => completed(year)),
      ...Array.from({ length: 5 }, () => completed(2026)),
      completed(2026, 'unknown'),
    ];
    const candidate = finishesHeadline(events, 2026)!;
    assert.equal(candidate.text.emphasis, '5 games');
    assert.equal(candidate.text.after, ', your most in any year.');
    assert.ok(candidate.rarity > 0.5);
    assert.equal(finishesHeadline(events, 2018), null);
    assert.equal(finishesHeadline(events, 'all')!.text.emphasis, '2026');
  });

  it('P2-H1: cuenta juegos, como la tarjeta «Games finished»: un juego terminado dos veces es uno', () => {
    const events = [
      completed(2025, 'day', 'replayed'),
      completed(2025, 'day', 'replayed'),
      completed(2025, 'day', 'other'),
      completed(2024, 'day', 'a'),
      completed(2024, 'day', 'b'),
      completed(2024, 'day', 'c'),
    ];
    assert.equal(finishesHeadline(events, 2025)!.text.emphasis, '2 games');
    // El mejor año por juegos es 2024 (3), no 2025 (3 finales en 2 juegos).
    assert.equal(finishesHeadline(events, 'all')!.text.emphasis, '2024');
  });

  it('gasto, sesión más larga, mes punta y cuota del líder', () => {
    const spend = [
      { amount: 100, occurredAt: new Date(2024, 1, 1), currency: 'EUR' },
      { amount: 80, occurredAt: new Date(2025, 1, 1), currency: 'EUR' },
      { amount: 10, occurredAt: new Date(2026, 1, 1), currency: 'EUR' },
    ];
    const cheap = spendHeadline(spend, 2026)!;
    assert.equal(cheap.text.emphasis, '€10.00');
    assert.equal(cheap.text.after, ', your least in any year.');
    assert.equal(spendHeadline(spend, 'all'), null);
    // P2-H5: dos monedas en el año, dos importes y ninguna comparación.
    const mixed = spendHeadline(
      [...spend, { amount: 12.99, occurredAt: new Date(2026, 5, 1), currency: 'USD' }],
      2026,
    )!;
    assert.equal(mixed.text.emphasis, '€10.00 + $12.99');
    assert.equal(mixed.text.after, '.');

    const longest = longestSessionHeadline({ durationSec: 4 * 3600, gameTitle: 'Hades' }, 3600)!;
    assert.equal(longest.text.emphasis, '4h');
    assert.match(longest.text.after, /Hades, 4× your usual session/);
    assert.equal(longestSessionHeadline({ durationSec: 3600, gameTitle: 'Hades' }, 3600), null);

    const day = (
      month: number,
      hours: number,
    ): { dayMs: number; closed: number; seconds: number } => ({
      dayMs: new Date(2026, month, 3).getTime(),
      closed: 1,
      seconds: hours * 3600,
    });
    const peak = peakMonthHeadline([day(6, 2), day(7, 3), day(8, 40), day(9, 4)], 2026)!;
    assert.equal(peak.text.emphasis, 'Sep 2026');
    assert.ok(peak.rarity > 0);

    const leader = leaderShareHeadline({ title: 'Hades', share: 0.62 }, [0.3, 0.4], 2026)!;
    assert.equal(leader.text.emphasis, '62%');
    assert.match(leader.text.after, /your deepest dive in any year/);
    assert.equal(leaderShareHeadline({ title: 'Hades', share: 0.1 }, [0.3], 2026), null);
  });
});

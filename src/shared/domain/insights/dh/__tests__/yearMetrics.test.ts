import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  compareYears,
  H1_MIN_SHARED_METRICS,
  isNightHour,
  YEAR_METRICS,
  yearMetrics,
  yearPhrases,
  yearsWithData,
  type DhYearInput,
} from '../yearMetrics';
import { at, buy, ev, pt, session } from './fixtures';

const NOW = at('2026-11-23T12:00:00Z');
const UTC = { timeZone: 'UTC', now: NOW };

// Un año «reconstruido» típico: partidas con estados y horas manuales.
const yearOfPlay = (
  year: number,
  finished: number,
  dropped: number,
  hours = 20,
): DhYearInput['playthroughs'] => [
  ...Array.from({ length: finished }, (_, i) =>
    pt({
      gameId: `${year}f${i}`,
      manualHours: hours,
      manualYear: year,
      hltbMainHours: hours / 2,
      releaseYear: year - 2,
      genres: ['RPG'],
      events: [ev('started', `${year}-02-01`), ev('completed', `${year}-05-01`)],
    }),
  ),
  ...Array.from({ length: dropped }, (_, i) =>
    pt({
      gameId: `${year}d${i}`,
      manualHours: 2,
      manualYear: year,
      genres: ['Strategy'],
      events: [ev('started', `${year}-03-01`), ev('dropped', `${year}-04-01`)],
    }),
  ),
];

describe('H1 · métricas de un año', () => {
  it('un año sin datos sale con todo no disponible', () => {
    const metrics = yearMetrics({ playthroughs: [], sessions: [], purchases: [] }, 2019, UTC);
    for (const def of YEAR_METRICS) assert.equal(metrics[def.key].available, false, def.key);
  });

  it('calcula lo reconstruido y deja lo medido sin dato si no hay sesiones', () => {
    const input: DhYearInput = {
      playthroughs: yearOfPlay(2015, 4, 1),
      sessions: [],
      purchases: [buy('2015f0', 40, '2015-01-10')],
    };
    const m = yearMetrics(input, 2015, UTC);
    assert.equal(m.hours.value, 4 * 20 + 2);
    assert.equal(m.games.value, 5);
    assert.equal(m.finished.value, 4);
    assert.equal(m.dropRate.value, 0.2);
    assert.equal(m.releaseLag.value, 2);
    assert.equal(m.costPerHour.value, 40 / 82);
    assert.equal(m.topGenre.category, 'RPG');
    assert.equal(m.hltbRatio.value, 2);
    assert.equal(m.medianSession.available, false);
    assert.equal(m.nightShare.available, false);
    assert.equal(m.activeDays.available, false);
  });

  it('V14-3: «Games played» es la regla de Overview, no un cambio de estado suelto', () => {
    const m = yearMetrics(
      {
        playthroughs: [
          // Solo un cambio de estado en el año: no es haberlo jugado.
          pt({ gameId: 'moved', events: [ev('started', '2026-05-01')] }),
          // Terminado en el año, sin sesiones ni horas: tampoco.
          pt({ gameId: 'logged', events: [ev('completed', '2026-06-01')] }),
          pt({ gameId: 'left', events: [ev('dropped', '2026-07-01')] }),
          // Horas a mano atribuidas al año: sí.
          pt({ gameId: 'hand', manualHours: 3, manualYear: 2026 }),
          // Horas a mano negativas de datos viejos (cuentan 0): no.
          pt({ gameId: 'legacy', manualHours: 0, manualYear: 2026 }),
        ],
        sessions: [
          session('timed', '2026-03-01T20:00:00Z', 60),
          // Abierta y de 0 s: sentarse a jugarlo es jugarlo.
          session('open', '2026-04-01T20:00:00Z', 0, { durationSec: null }),
          session('zero', '2026-04-02T20:00:00Z', 0),
          // De otro año: no.
          session('old', '2025-04-02T20:00:00Z', 60),
        ],
        purchases: [],
      },
      2026,
      UTC,
    );
    assert.equal(m.games.value, 4);
    assert.equal(m.games.n, 4);
    // Los cambios de estado siguen contando en lo suyo.
    assert.equal(m.finished.value, 1);
  });

  it('terminados = 0 es una cifra si el año tiene datos; la tasa de abandono pide 5 cierres', () => {
    const m = yearMetrics(
      { playthroughs: yearOfPlay(2016, 0, 2), sessions: [], purchases: [] },
      2016,
      UTC,
    );
    assert.equal(m.finished.available, true);
    assert.equal(m.finished.value, 0);
    assert.equal(m.dropRate.available, false);
  });

  it('los infinitos no cuentan en terminados ni abandonos', () => {
    const m = yearMetrics(
      {
        playthroughs: [pt({ gameId: 'e', endless: true, events: [ev('completed', '2017-01-05')] })],
        sessions: [],
        purchases: [],
      },
      2017,
      UTC,
    );
    // Un cambio de estado solo no es haberlo jugado (V14-3, la regla de Overview).
    assert.equal(m.games.value, null);
    assert.equal(m.finished.value, 0);
  });

  it('lo medido: mediana, noche y días activos solo con sesiones medidas', () => {
    const sessions = [
      session('a', '2026-08-01T23:00:00Z', 60),
      session('a', '2026-08-02T23:00:00Z', 60),
      session('a', '2026-08-03T10:00:00Z', 120),
      session('a', '2026-08-04T10:00:00Z', 120),
      session('a', '2026-08-05T10:00:00Z', 120),
      session('a', '2026-08-06T10:00:00Z', 600, { measured: false }), // legacy_manual
    ];
    const m = yearMetrics({ playthroughs: [], sessions, purchases: [] }, 2026, UTC);
    assert.equal(m.medianSession.value, 2);
    assert.equal(m.nightShare.value, 120 / 480);
    // 5 días activos de 327 transcurridos hasta el 23 de noviembre.
    assert.equal(m.activeDays.value, 5 / 327);
    // El total de horas sí suma lo registrado de la 1.x.
    assert.equal(m.hours.value, 18);
  });

  it('la noche depende de la zona del que mira', () => {
    assert.equal(isNightHour(22), true);
    assert.equal(isNightHour(6), false);
    const sessions = Array.from({ length: 5 }, (_, i) =>
      session('a', `2026-08-0${i + 1}T21:30:00Z`, 60),
    );
    const input = { playthroughs: [], sessions, purchases: [] };
    assert.equal(yearMetrics(input, 2026, UTC).nightShare.value, 0);
    assert.equal(
      yearMetrics(input, 2026, { timeZone: 'Europe/Madrid', now: NOW }).nightShare.value,
      1,
    );
  });

  it('años con datos', () => {
    assert.deepEqual(
      yearsWithData({
        playthroughs: [...yearOfPlay(2014, 1, 0), ...yearOfPlay(2016, 1, 0)],
        sessions: [],
        purchases: [],
      }),
      [2014, 2016],
    );
  });
});

describe('H1 · compara dos años', () => {
  const input: DhYearInput = {
    playthroughs: [...yearOfPlay(2020, 2, 3, 10), ...yearOfPlay(2023, 8, 1, 30)],
    sessions: [],
    purchases: [buy('x', 50, '2020-03-01'), buy('y', 50, '2023-03-01')],
  };

  it('cada métrica dice su disponibilidad por año y salen las 3 mayores diferencias', () => {
    const result = compareYears(input, 2020, 2023, UTC);
    assert.equal(result.enough, true);
    const hours = result.metrics.find((metric) => metric.key === 'hours');
    assert.equal(hours?.a.display, '26h');
    assert.equal(hours?.b.display, '242h');
    const median = result.metrics.find((metric) => metric.key === 'medianSession');
    assert.equal(median?.a.available, false);
    assert.equal(median?.score, null);
    assert.equal(result.differences.length, 3);
    assert.ok(
      result.differences.every((item, i, all) => i === 0 || all[i - 1].score >= item.score),
    );
    assert.equal(result.differences[0].sentence.text.length > 0, true);
    assert.ok(result.sentence.text.includes(result.differences[0].sentence.text));
  });

  it('el género top se compara como categoría', () => {
    const result = compareYears(input, 2020, 2023, UTC);
    const genre = result.metrics.find((metric) => metric.key === 'topGenre');
    assert.equal(genre?.a.display, 'RPG');
    assert.equal(genre?.score, 0);
  });

  it('un año sin datos lo dice en vez de comparar con ceros', () => {
    const result = compareYears(input, 2018, 2023, UTC);
    assert.equal(result.enough, false);
    assert.equal(result.n, 0);
    assert.equal(result.missing, H1_MIN_SHARED_METRICS);
    assert.equal(result.sentence.text, 'No data for 2018 yet.');
    assert.equal(
      compareYears(input, 2010, 2011, UTC).sentence.text,
      'No data for 2010 or 2011 yet.',
    );
  });

  it('dos años idénticos no inventan diferencias', () => {
    const same = {
      playthroughs: [...yearOfPlay(2020, 3, 0), ...yearOfPlay(2021, 3, 0)],
      sessions: [],
      purchases: [],
    };
    const result = compareYears(same, 2020, 2021, UTC);
    assert.equal(result.differences.length, 0);
    assert.equal(result.sentence.text, '2020 and 2021 look almost the same.');
  });
});

describe('H4 · la frase del año', () => {
  it('con poca historia dice cuántos años faltan', () => {
    const result = yearPhrases(
      {
        playthroughs: [...yearOfPlay(2020, 2, 0), ...yearOfPlay(2021, 2, 0)],
        sessions: [],
        purchases: [],
      },
      2021,
      UTC,
    );
    assert.equal(result.enough, false);
    assert.equal(result.sentence.text, 'Needs 2 more years of history to show this.');
  });

  it('elige lo más extremo frente a tu historia, con plantilla de récord', () => {
    const playthroughs = [
      ...yearOfPlay(2018, 2, 0),
      ...yearOfPlay(2019, 3, 0),
      ...yearOfPlay(2020, 2, 0),
      ...yearOfPlay(2021, 3, 0),
      ...yearOfPlay(2022, 9, 0),
    ];
    const result = yearPhrases({ playthroughs, sessions: [], purchases: [] }, 2022, UTC);
    assert.equal(result.enough, true);
    assert.deepEqual(result.historyYears, [2018, 2019, 2020, 2021]);
    assert.ok(result.phrases.length > 0 && result.phrases.length <= 3);
    const finished = result.phrases.find((phrase) => phrase.key === 'finished');
    assert.equal(finished?.record, true);
    assert.equal(finished?.sentence.text, 'You finished 9 games, your record.');
  });

  it('un año normal no fuerza frases', () => {
    const playthroughs = [2018, 2019, 2020, 2021, 2022].flatMap((year) => yearOfPlay(year, 3, 0));
    const result = yearPhrases({ playthroughs, sessions: [], purchases: [] }, 2022, UTC);
    assert.equal(result.phrases.length, 0);
    assert.equal(result.sentence.text, '2022 looked a lot like your other years.');
  });
});

// QUÉ BLINDA: la regla única del día de juego (de 06:00 a 06:00 hora local)
// que comparten Sessions, Stats, la Home, la ficha y el main. Una sesión de
// madrugada se queda en el día, el mes y el año de la noche en que empezó;
// una de solo día va por su fecha; el corte por días cae a las 06:00 y
// sobrevive a los cambios de hora de la zona de la máquina.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  lastPlayedDayOf,
  playDayMsOf,
  playDayOf,
  playDaysBetween,
  playMonthKeyOf,
  playWeekdayMonOf,
  playWeekStartOf,
  playYearOf,
  sessionDayOf,
  splitByPlayDay,
} from '../playDay';
import {
  buildSessionStats,
  recordsFor,
  secondsByMonthOf,
  type StatsSessionRow,
} from '../domain/sessionStats';
import { sessionActivity } from '../domain/sessionActivity';

const at = (y: number, m: number, d: number, h = 0, min = 0): Date => new Date(y, m - 1, d, h, min);

describe('el día de juego', () => {
  it('V13-5: un «last played» sin fila: con hora, su día de juego; a medianoche en punto, su fecha', () => {
    // El fin de una sentada a las 03:07 del miércoles 2 es del martes 1.
    assert.equal(lastPlayedDayOf(at(2026, 12, 2, 3, 7)).getTime(), at(2026, 12, 1).getTime());
    assert.equal(lastPlayedDayOf(at(2026, 12, 2, 10, 4)).getTime(), at(2026, 12, 2).getTime());
    // Un evento con solo el día (o una sesión a mano) se guarda a medianoche: su fecha.
    assert.equal(lastPlayedDayOf(at(2026, 12, 2)).getTime(), at(2026, 12, 2).getTime());
  });

  it('a las 02:00 del primero de un mes la sesión es del último día del mes anterior', () => {
    const night = at(2026, 3, 1, 2);
    assert.equal(playDayMsOf(night), at(2026, 2, 28).getTime());
    assert.equal(playMonthKeyOf(night), 2026 * 12 + 1);
  });

  it('a las 02:00 del 1 de enero la sesión es de Nochevieja y del año anterior', () => {
    const night = at(2027, 1, 1, 2);
    assert.equal(playDayMsOf(night), at(2026, 12, 31).getTime());
    assert.equal(playYearOf(night), 2026);
    assert.equal(playMonthKeyOf(night), 2026 * 12 + 11);
  });

  it('el día empieza justo a las 06:00', () => {
    assert.equal(playDayMsOf(at(2026, 6, 10, 5, 59)), at(2026, 6, 9).getTime());
    assert.equal(playDayMsOf(at(2026, 6, 10, 6, 0)), at(2026, 6, 10).getTime());
  });

  it('el día de la semana y el lunes van por el día de juego', () => {
    // Sábado 13 de junio de 2026 a las 02:00: todavía es viernes por la noche.
    const night = at(2026, 6, 13, 2);
    assert.equal(playWeekdayMonOf(night), 4);
    // Lunes 15 de junio a las 03:00: todavía es el domingo de la semana anterior.
    assert.equal(playWeekStartOf(at(2026, 6, 15, 3)).getTime(), at(2026, 6, 8).getTime());
  });

  it('cuenta días de juego, no tramos de 24 h', () => {
    assert.equal(playDaysBetween(at(2026, 6, 9, 23), at(2026, 6, 10, 2)), 0);
    assert.equal(playDaysBetween(at(2026, 6, 9, 23), at(2026, 6, 10, 7)), 1);
  });

  it('una sesión de solo día (guardada a medianoche) va por su fecha', () => {
    assert.equal(
      sessionDayOf({ startedAt: at(2026, 3, 1), datePrecision: 'day' }).getTime(),
      at(2026, 3, 1).getTime(),
    );
    assert.equal(sessionDayOf({ startedAt: at(2026, 1, 1), isManual: true }).getFullYear(), 2026);
    assert.equal(
      sessionDayOf({ startedAt: at(2026, 1, 1, 1), datePrecision: 'datetime' }).getFullYear(),
      2025,
    );
  });
});

describe('cortar por días de juego', () => {
  it('una noche de 23:00 a 02:00 es un solo trozo, del día en que empezó', () => {
    const chunks = splitByPlayDay(at(2026, 6, 9, 23).getTime(), at(2026, 6, 10, 2).getTime());
    assert.deepEqual(chunks, [{ day: at(2026, 6, 9).getTime(), ms: 3 * 3600_000 }]);
  });

  it('una sesión que cruza las 06:00 se reparte entre los dos días', () => {
    const chunks = splitByPlayDay(at(2026, 6, 10, 5).getTime(), at(2026, 6, 10, 7).getTime());
    assert.deepEqual(chunks, [
      { day: at(2026, 6, 9).getTime(), ms: 3600_000 },
      { day: at(2026, 6, 10).getTime(), ms: 3600_000 },
    ]);
  });

  it('en el cambio de hora el corte sigue a las 06:00 locales y no se pierde tiempo', () => {
    // Busca los dos cambios de hora del año en la zona de la máquina.
    const changes: number[] = [];
    for (let t = at(2026, 1, 1).getTime(); t < at(2027, 1, 1).getTime(); t += 3600_000) {
      if (new Date(t + 3600_000).getTimezoneOffset() !== new Date(t).getTimezoneOffset()) {
        changes.push(t + 3600_000);
      }
    }
    for (const change of changes) {
      const start = change - 12 * 3600_000;
      const end = change + 36 * 3600_000;
      const chunks = splitByPlayDay(start, end);
      assert.equal(
        chunks.reduce((sum, chunk) => sum + chunk.ms, 0),
        end - start,
      );
      for (const chunk of chunks.slice(1)) {
        // Cada trozo después del primero empieza a las 06:00 de su día.
        const first = new Date(chunk.day);
        assert.equal(first.getHours(), 0);
      }
      // Todos los días de juego son medianoches locales distintas y seguidas.
      const days = chunks.map((chunk) => playDayOf(chunk.day + 12 * 3600_000).getTime());
      assert.equal(new Set(days).size, days.length);
    }
  });
});

describe('Stats con el día de juego', () => {
  const row = (id: string, startedAt: Date, minutes: number): StatsSessionRow<string> => ({
    id,
    gameId: 'g',
    iterationId: 'p',
    gameTitle: 'Game',
    startedAt,
    endedAt: new Date(startedAt.getTime() + minutes * 60_000),
    durationSec: minutes * 60,
    isManual: false,
    datePrecision: 'datetime',
  });

  it('una noche que pasa al 1 de enero cuenta en el día, el mes y el año en que empezó', () => {
    const stats = buildSessionStats(
      [row('b', at(2027, 1, 1, 2), 60), row('a', at(2026, 12, 31, 22), 60)],
      at(2027, 1, 2, 12),
    );
    assert.deepEqual(stats.years, [2026]);
    assert.equal(stats.days.length, 1);
    assert.equal(stats.days[0]?.dayMs, at(2026, 12, 31).getTime());
    assert.equal(secondsByMonthOf(stats).get(2026 * 12 + 11), 7200);
    assert.equal(recordsFor(stats, 2026).biggestDay?.seconds, 7200);
    assert.equal(stats.gameYearSeconds[0]?.year, 2026);
  });

  it('GameStats agrupa el récord del día con la misma regla', () => {
    const activity = sessionActivity([
      row('b', at(2026, 3, 1, 2), 30),
      row('a', at(2026, 2, 28, 21), 30),
    ]);
    assert.equal(activity.daysPlayed, 1);
    assert.equal(activity.biggestDay?.dayMs, at(2026, 2, 28).getTime());
    assert.equal(activity.busiestMonth?.monthKey, 2026 * 12 + 1);
  });
});

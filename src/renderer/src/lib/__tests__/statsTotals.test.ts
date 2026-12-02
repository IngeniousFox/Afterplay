import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GameListItem, SpendEventSummary } from '../../../../shared/types';
import { buildSessionStats, type StatsSessionRow } from '../../../../shared/domain/sessionStats';
import { finishedGamesIn, yearTotals } from '../statsTotals';

// yearTotals ya no tiene su propia regla de "horas de un año": la pide a
// hoursByGameInYear (src/shared/domain/hours.ts), la misma que usa el Worker,
// sobre los segundos por juego y año que arma el main (buildSessionStats, F-41).
// Estos casos fijan lo que daba la copia que había aquí, para que el cambio no
// mueva ni una cifra de Stats ni del modo TV. Todas las fechas son LOCALES (sin
// 'Z'): el escritorio lee el año con el reloj del que mira.

const juego = (
  id: number,
  totalHours: number,
  manual: { hours: number; year: number | null }[] = [],
): GameListItem =>
  ({
    id: String(id),
    totalHours,
    manualIterations: manual.map((m, i) => ({ iterationId: String(id * 100 + i), ...m })),
  }) as unknown as GameListItem;

const sesion = (
  gameId: number,
  startedAt: Date,
  durationSec: number | null,
): StatsSessionRow<string> => ({
  id: `s${gameId}-${startedAt.getTime()}`,
  gameId: String(gameId),
  iterationId: String(gameId * 100),
  gameTitle: `Juego ${gameId}`,
  startedAt,
  endedAt: durationSec === null ? null : startedAt,
  durationSec,
  isManual: false,
});

const gasto = (amount: number, occurredAt: Date): SpendEventSummary =>
  ({ amount, occurredAt }) as unknown as SpendEventSummary;

const juegos = [
  juego(1, 300, [
    { hours: 10, year: 2025 },
    { hours: 200, year: 2019 },
  ]),
  juego(2, 4, [{ hours: 3, year: null }]),
  juego(3, 1),
];

const filas = [
  sesion(1, new Date(2025, 5, 1, 12), 7200),
  // Las 23:30 del 31 de diciembre en hora local siguen siendo 2025, y las 00:30
  // del 1 de enero también: el día de juego va de 06:00 a 06:00.
  sesion(1, new Date(2025, 11, 31, 23, 30), 1800),
  sesion(1, new Date(2026, 0, 1, 0, 30), 3600),
  // Las 07:00 del 1 de enero ya son 2026.
  sesion(1, new Date(2026, 0, 1, 7, 0), 900),
  // Una sesión abierta existe pero no aporta tiempo.
  sesion(3, new Date(2025, 2, 1, 12), null),
  // Un juego fuera de la población no suma.
  sesion(9, new Date(2025, 2, 1, 12), 3600),
];

const sesiones = buildSessionStats(filas, new Date(2026, 5, 1));

const gastos = [gasto(20, new Date(2025, 3, 1, 12)), gasto(30, new Date(2019, 3, 1, 12))];

describe('yearTotals: las cifras de cabecera de Stats', () => {
  it('un año suma las sesiones de sus días de juego (hora local) y las manuales de ese año', () => {
    const totales = yearTotals(juegos, sesiones, gastos, 2025);
    assert.deepEqual(
      [...totales.hoursByGame],
      [
        ['1', 13.5],
        ['2', 0],
        ['3', 0],
      ],
    );
    // GAMES PLAYED: solo los que se jugaron ese año (gamesPlayedIn, V13-6): el
    // 1 y el 3, cuya sesión sigue abierta (sin tiempo aún, pero jugándose).
    assert.equal(totales.totalGames, 2);
    assert.equal(totales.totalHours, 13.5);
    assert.equal(totales.totalSpent, 20);
    assert.equal(totales.costPerHour, 20 / 13.5);
  });

  it('un playthrough manual de 200 h terminado en 2019 cuenta en 2019', () => {
    const totales = yearTotals(juegos, sesiones, gastos, 2019);
    assert.equal(totales.hoursByGame.get('1'), 200);
    assert.equal(totales.totalSpent, 30);
  });

  it('"All Time" usa totalHours de cada juego y cuenta la biblioteca entera', () => {
    const totales = yearTotals(juegos, sesiones, gastos, 'all');
    assert.deepEqual(
      [...totales.hoursByGame],
      [
        ['1', 300],
        ['2', 4],
        ['3', 1],
      ],
    );
    assert.equal(totales.totalGames, 3);
    assert.equal(totales.totalHours, 305);
    assert.equal(totales.totalSpent, 50);
  });

  it('sin horas no hay coste por hora', () => {
    assert.equal(yearTotals(juegos, sesiones, gastos, 2030).costPerHour, null);
  });
});

describe('finishedGamesIn (STA-H6)', () => {
  type DoneEvent = Parameters<typeof finishedGamesIn>[0][number];
  const done = (gameId: string, at: Date, datePrecision: 'day' | 'unknown' = 'day'): DoneEvent => ({
    type: 'completed' as const,
    gameId: gameId as GameListItem['id'],
    occurredAt: at,
    datePrecision,
  });

  it('cuenta juegos, no finales: tres finales de un juego son un juego', () => {
    const events = [
      done('b', new Date(2026, 11, 1)),
      done('b', new Date(2026, 10, 3)),
      done('b', new Date(2026, 9, 3)),
      done('a', new Date(2026, 4, 3)),
      done('c', new Date(2025, 4, 3)),
      done('d', new Date(2026, 4, 3), 'unknown'),
    ];
    assert.equal(finishedGamesIn(events, 2026), 2);
    assert.equal(finishedGamesIn(events, 'all'), 3);
  });
});

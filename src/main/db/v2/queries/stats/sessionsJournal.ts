import { startOfDay } from '../../../../../shared/dateMath';
import { playDayOf, playDayStartOf } from '../../../../../shared/playDay';
import {
  buildSessionsSummary,
  type SessionsSummary,
} from '../../../../../shared/domain/sessionsSummary';
import type {
  SessionsFilter,
  SessionsJournalPage,
  SessionsJournalRequest,
} from '../../../../../shared/types';
import type { QueryContext } from '../common';
import { countAllSessions, getAllSessions, type GetAllSessionsOptions } from '../sessions/read';
import { momentsOfPage } from './sessionsPage';

// EL DIARIO DE SESIONES (pestaña Sessions): lecturas de solo lectura sobre las
// mismas consultas de `sessions/read`, con los filtros del diario (juego,
// dispositivo y ventana de inicio).
//
// - `getSessionsJournal`: el diario por días, a tramos. Cada tramo trae al
//   menos `minSessions` y siempre el día entero de la última, así que la
//   pantalla nunca pinta un día a medias (su total y su regla de 24 h salen
//   del día completo). El cursor es la medianoche de ese último día.
// - `getSessionsSummary`: las cifras, los insights y el calendario de un
//   filtro, con la regla compartida (`shared/domain/sessionsSummary`). Lo que
//   cruza el IPC es del orden de los días jugados, no de las sesiones.

type FilterOptions = Pick<
  GetAllSessionsOptions,
  'gameId' | 'deviceId' | 'startedFrom' | 'startedBefore' | 'floorWindow'
>;

// Con `floors` (la pestaña Sessions), la ventana va por la regla de los pisos
// y no por `startedFrom`/`startedBefore`, que quedan libres para el cursor.
const filterOptions = (filter: SessionsFilter<string>): FilterOptions => ({
  ...(filter.gameId === null ? {} : { gameId: filter.gameId }),
  ...(filter.deviceId === null ? {} : { deviceId: filter.deviceId }),
  ...(filter.floors
    ? { floorWindow: { from: filter.from, to: filter.to, ...filter.floors } }
    : {
        ...(filter.from === null ? {} : { startedFrom: filter.from }),
        ...(filter.to === null ? {} : { startedBefore: filter.to }),
      }),
});

/** Las 06:00 del día de juego de un instante (el día va de 06:00 a 06:00, `shared/playDay`). */
const floorStartOf = (at: Date): Date => playDayStartOf(playDayOf(at));

const earliest = (a: Date | undefined, b: Date | null): Date | undefined => {
  if (b === null) return a;
  if (a === undefined) return b;
  return a.getTime() <= b.getTime() ? a : b;
};

export function getSessionsJournal(
  ctx: QueryContext,
  request: SessionsJournalRequest<string>,
): SessionsJournalPage<string> {
  const filter = filterOptions(request);
  const total = countAllSessions(ctx, filter);
  const upper = earliest(filter.startedBefore, request.before);
  const head = getAllSessions(ctx, {
    ...filter,
    startedBefore: upper,
    limit: Math.max(1, request.minSessions),
  });
  const last = head.at(-1);
  if (!last) return { items: [], moments: [], nextBefore: null, total };

  // El día entero de la última: desde su medianoche (o el borde del filtro,
  // si cae dentro del día) hasta el cursor.
  // Con la regla del día de juego, el día de una sesión con hora empieza a las
  // 06:00: cortar a medianoche partía un día entre dos tramos. Las de solo el
  // día (o mes, o año) van por su fecha.
  const dayStart =
    last.datePrecision === 'datetime' ? floorStartOf(last.startedAt) : startOfDay(last.startedAt);
  const dayIsEdge =
    filter.startedFrom !== undefined && filter.startedFrom.getTime() >= dayStart.getTime();
  const items = getAllSessions(ctx, {
    ...filter,
    startedFrom: dayIsEdge ? filter.startedFrom : dayStart,
    startedBefore: upper,
  });
  const remaining = dayIsEdge
    ? 0
    : getAllSessions(ctx, { ...filter, startedBefore: dayStart, limit: 1 }).length;

  return {
    items,
    moments: momentsOfPage(ctx, new Set(items.map((item) => item.id))),
    nextBefore: remaining > 0 ? dayStart : null,
    total,
  };
}

export function getSessionsSummary(
  ctx: QueryContext,
  filter: SessionsFilter<string>,
  now: Date = ctx.now(),
): SessionsSummary<string> {
  return buildSessionsSummary(getAllSessions(ctx, filterOptions(filter)), now);
}

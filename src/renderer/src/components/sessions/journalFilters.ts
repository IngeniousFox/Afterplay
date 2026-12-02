import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { addDays, startOfDay } from '../../../../shared/dateMath';
import { formatDayMonth, formatMonthYear } from '../../../../shared/format';
import { parseEntityId, type GameId } from '../../../../shared/entityIds';
import type { SessionsFilter } from '../../../../shared/types';

// LOS FILTROS DEL DIARIO DE SESIONES, en la URL para poder enlazarlos:
//
//   /sessions?game=<id>&device=<id>&period=month&day=2026-11-14
//
// · game    el de siempre (Ctrl K y el enlace de la ficha ya lo ponen).
// · device  un dispositivo concreto (solo se ofrece con más de uno).
// · period  week | month | year | all (por defecto, all): la ventana de las
//           cifras, los insights y el diario.
// · day     un día del calendario: el diario se queda en ese día.

export type JournalPeriod = 'week' | 'month' | 'year' | 'all';

export const PERIODS: readonly { value: JournalPeriod; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
  { value: 'all', label: 'All time' },
];

const isPeriod = (value: string | null): value is JournalPeriod =>
  value === 'week' || value === 'month' || value === 'year' || value === 'all';

/** El lunes de la semana de `date`, a medianoche. */
export const startOfWeek = (date: Date): Date => {
  const day = startOfDay(date);
  return addDays(day, -((day.getDay() + 6) % 7));
};

export const startOfMonth = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), 1);

/** La ventana `[from, to)` del periodo que contiene `now`; `all` sin bordes. */
export const periodRange = (
  period: JournalPeriod,
  now: Date,
): { from: Date | null; to: Date | null } => {
  switch (period) {
    case 'week': {
      const from = startOfWeek(now);
      return { from, to: addDays(from, 7) };
    }
    case 'month':
      return {
        from: startOfMonth(now),
        to: new Date(now.getFullYear(), now.getMonth() + 1, 1),
      };
    case 'year':
      return { from: new Date(now.getFullYear(), 0, 1), to: new Date(now.getFullYear() + 1, 0, 1) };
    case 'all':
      return { from: null, to: null };
  }
};

/** "16 Nov – 22 Nov", "Nov 2026", "2026" o "Every session you have logged". */
export const periodLabel = (period: JournalPeriod, now: Date): string => {
  switch (period) {
    case 'week': {
      const from = startOfWeek(now);
      const to = addDays(from, 6);
      return `${formatDayMonth(from)} – ${formatDayMonth(to)}`;
    }
    case 'month':
      return formatMonthYear(now);
    case 'year':
      return String(now.getFullYear());
    case 'all':
      return 'Every session you have logged';
  }
};

export const periodTitle: Record<JournalPeriod, string> = {
  week: 'This week',
  month: 'This month',
  year: 'This year',
  all: 'All time',
};

// "2026-11-14" ⇄ medianoche local de ese día.
export const toDayParam = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;

export const parseDayParam = (value: string | null): Date | null => {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  const date = new Date(year, month, day);
  // Un día imposible («2026-02-31») no se convierte en otro (el 3 de marzo):
  // se rechaza (SES-H6).
  if (Number.isNaN(date.getTime()) || date.getMonth() !== month || date.getDate() !== day) {
    return null;
  }
  return date;
};

export type JournalParams = {
  gameId: GameId | null;
  deviceId: string | null;
  period: JournalPeriod;
  day: Date | null;
  /** Hay un `day` en la URL que no es una fecha válida (la pantalla lo quita). */
  invalidDay: boolean;
  /** Cambia unos filtros y deja el resto. null quita el parámetro. */
  update: (patch: {
    game?: GameId | null;
    device?: string | null;
    period?: JournalPeriod;
    day?: Date | null;
  }) => void;
};

/** Unos parámetros con este cambio aplicado (los que no se nombran se quedan). Puro. */
export const applyJournalPatch = (
  params: URLSearchParams,
  patch: Parameters<JournalParams['update']>[0],
): URLSearchParams => {
  const next = new URLSearchParams(params);
  const set = (key: string, value: string | null | undefined): void => {
    if (value === undefined) return;
    if (value === null) next.delete(key);
    else next.set(key, value);
  };
  set('game', patch.game === undefined ? undefined : (patch.game ?? null));
  set('device', patch.device);
  set(
    'period',
    patch.period === undefined ? undefined : patch.period === 'all' ? null : patch.period,
  );
  set(
    'day',
    patch.day === undefined ? undefined : patch.day === null ? null : toDayParam(patch.day),
  );
  return next;
};

export const useJournalParams = (): JournalParams => {
  const [searchParams, setSearchParams] = useSearchParams();
  const gameParam = searchParams.get('game');
  const gameId = gameParam ? parseEntityId(gameParam) : null;
  const deviceId = searchParams.get('device') || null;
  const periodParam = searchParams.get('period');
  const period = isPeriod(periodParam) ? periodParam : 'all';
  const dayParam = searchParams.get('day');
  const day = useMemo(() => parseDayParam(dayParam), [dayParam]);

  // Los últimos parámetros ESCRITOS, no los del último render: el `previous`
  // de setSearchParams es la foto del render, así que dos cambios seguidos
  // antes de que la pantalla vuelva a pintar (pulsar «All time» y elegir un
  // juego a la vez) construían el segundo sobre la foto vieja y devolvían el
  // periodo de antes a la URL. Con esto los cambios se encadenan; una
  // navegación de fuera (un enlace) los pone al día en cuanto se pinta.
  const latest = useRef(searchParams);
  useEffect(() => {
    latest.current = searchParams;
  }, [searchParams]);

  const update = useCallback<JournalParams['update']>(
    (patch) => {
      const next = applyJournalPatch(latest.current, patch);
      latest.current = next;
      setSearchParams(next, { replace: true });
    },
    [setSearchParams],
  );

  return { gameId, deviceId, period, day, invalidDay: dayParam !== null && day === null, update };
};

/** Un filtro de un enlace que no se puede aplicar (SES-H6). */
export type DroppedFilter = 'day' | 'game' | 'device';

const DROPPED_WORDS: Record<DroppedFilter, string> = {
  day: 'a day with no sessions',
  game: 'a game that is no longer here',
  device: 'a device that is no longer here',
};

/**
 * La línea que lo dice, una sola: «That link pointed to a day with no
 * sessions.» (y lo demás que no se pudo aplicar, con «and»). La pantalla
 * quita esos filtros y enseña la vista sin ellos. Null si nada.
 */
export const droppedFilterLine = (dropped: readonly DroppedFilter[]): string | null => {
  const words = (['day', 'game', 'device'] as const)
    .filter((kind) => dropped.includes(kind))
    .map((kind) => DROPPED_WORDS[kind]);
  if (words.length === 0) return null;
  const list =
    words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
  return `That link pointed to ${list}.`;
};

/** El filtro del diario: con día, ese día; si no, el periodo. */
export const journalFilter = (
  params: Pick<JournalParams, 'gameId' | 'deviceId' | 'period' | 'day'>,
  now: Date,
): SessionsFilter => {
  if (params.day) {
    return {
      gameId: params.gameId,
      deviceId: params.deviceId,
      from: params.day,
      to: addDays(params.day, 1),
    };
  }
  return { gameId: params.gameId, deviceId: params.deviceId, ...periodRange(params.period, now) };
};

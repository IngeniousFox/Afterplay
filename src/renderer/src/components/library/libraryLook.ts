import type { GameListItem } from '../../../../shared/types';
import { sessionDayMsOf, type SessionDateLike } from '../../../../shared/playDay';
import type { StatusKey } from '../../../../shared/gameStatus';

// LO QUE PINTA LA BIBLIOTECA ADEMÁS DE LA CARÁTULA (puro): el color de cada
// estado, las doce semanas de cada juego, lo que lleva hacia su duración y la
// fila de torres de la cabecera.

/**
 * El color de cada estado: los --color-st-* de Fósforo, como el LED. On Hold
 * va en un ámbar apagado (su LED es el de Playing, hueco) y Plan, como Backlog.
 */
export const STATUS_TONE: Record<StatusKey, string> = {
  playing: '#ffb347',
  on_hold: '#c9923a',
  resting: '#b9a6ff',
  beaten: '#9bd67a',
  dropped: '#8a9496',
  unplayed: '#5fd3e0',
  plan: '#5fd3e0',
};

/** El orden de los estados en el panel de filtros y en la fila de torres. */
export const STATUS_ORDER: StatusKey[] = [
  'playing',
  'on_hold',
  'resting',
  'beaten',
  'dropped',
  'unplayed',
];

export const WEEKS = 12;
const DAY_MS = 86_400_000;

/** Las sesiones que hacen falta para las doce semanas: de hoy hacia atrás, en días de juego. */
export const weeksRange = (todayMs: number): { from: Date; to: Date } => {
  const today = new Date(todayMs);
  const [y, m, d] = [today.getFullYear(), today.getMonth(), today.getDate()];
  return { from: new Date(y, m, d - (WEEKS * 7 - 1)), to: new Date(y, m, d + 1, 6) };
};

export type WeekSession = SessionDateLike & { gameId: string; durationSec: number | null };

/**
 * Los segundos jugados a cada juego en cada una de las últimas doce semanas
 * (bloques de siete días de juego que acaban hoy; la última es la de hoy).
 * Solo salen los juegos con algo jugado en esas semanas.
 */
export const weeklyPlayByGame = (
  sessions: readonly WeekSession[],
  todayMs: number,
): Map<string, number[]> => {
  const out = new Map<string, number[]>();
  for (const session of sessions) {
    const seconds = session.durationSec ?? 0;
    if (seconds <= 0) continue;
    const days = Math.round((todayMs - sessionDayMsOf(session)) / DAY_MS);
    if (days < 0 || days >= WEEKS * 7) continue;
    let weeks = out.get(session.gameId);
    if (!weeks) {
      weeks = new Array<number>(WEEKS).fill(0);
      out.set(session.gameId, weeks);
    }
    weeks[WEEKS - 1 - Math.floor(days / 7)] += seconds;
  }
  return out;
};

/**
 * Cuánto lleva hacia la duración habitual (Main Story de HowLongToBeat), la
 * misma cuenta que la ficha («NN% of the way»): horas entre horas. Null sin
 * duración o en un juego sin final.
 */
export const progressOf = (
  game: Pick<GameListItem, 'totalHours' | 'hltbMain' | 'endless'>,
): number | null =>
  !game.endless && game.hltbMain !== null && game.hltbMain > 0
    ? game.totalHours / game.hltbMain
    : null;

/** «82% of the way», solo mientras el juego va de camino (ni empezado sin horas, ni pasado, ni terminado). */
export const wayWords = (status: StatusKey, progress: number | null): string | null => {
  if (progress === null || progress <= 0 || progress >= 1) return null;
  if (status === 'beaten' || status === 'unplayed' || status === 'plan') return null;
  return `${Math.max(1, Math.min(99, Math.round(progress * 100)))}% of the way`;
};

/** El ancho de la barra al pie de la carátula, de 0 a 1 (null: sin barra). */
export const progressBar = (status: StatusKey, progress: number | null): number | null => {
  if (status === 'beaten') return 1;
  if (progress === null || progress <= 0 || status === 'unplayed' || status === 'plan') return null;
  return Math.min(1, progress);
};

export type SkylineTower = { id: string; status: StatusKey; hours: number };

/** La fila de torres: agrupada por estado (el orden del panel) y, dentro, de más a menos horas. */
export const skylineOf = (
  games: readonly { id: string; status: StatusKey; hours: number }[],
): SkylineTower[] => {
  const rank = (status: StatusKey): number => {
    const index = STATUS_ORDER.indexOf(status);
    return index === -1 ? STATUS_ORDER.length : index;
  };
  return [...games].sort((a, b) => rank(a.status) - rank(b.status) || b.hours - a.hours);
};

/** El alto de una torre (px): raíz de las horas frente a la más alta, para que se lean las pequeñas. */
export const towerHeight = (hours: number, maxHours: number, tallest: number): number => {
  if (hours <= 0 || maxHours <= 0) return 2;
  return Math.max(3, Math.round(tallest * Math.sqrt(Math.min(1, hours / maxHours))));
};

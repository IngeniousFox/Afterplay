import { createContext, useContext } from 'react';
import { dayParam } from './format';

// EL DESGLOSE: tipos, contexto y el hook con el que una tarjeta lo abre. El
// panel (DrilldownProvider) está en DrilldownPanel.tsx.

export type DrilldownItem = {
  /** Único en la lista (gameId, o gameId + día). */
  key: string;
  gameId: string;
  title: string;
  coverUrl: string | null;
  /** La cifra con la que entra en el total: «42h», «€19.99», «3 finishes». */
  value?: string;
  /** Una línea de contexto: «Finished Mar 2024», «Dropped at 22% of HLTB». */
  detail?: string;
  /**
   * Enlace a Sessions. `true` = las sesiones del juego; `{ day }` = las de ese
   * día (ms). Sin él no hay enlace (la cifra no sale de sesiones).
   */
  sessions?: true | { day: number };
};

export type DrilldownRequest = {
  title: string;
  /** Qué suma la lista y con qué regla: «Measured sessions in 2026». */
  subtitle?: string;
  items: readonly DrilldownItem[];
};

export type DrilldownApi = { open: (request: DrilldownRequest) => void; close: () => void };

export const DrilldownContext = createContext<DrilldownApi | null>(null);

const NOOP: DrilldownApi = { open: () => undefined, close: () => undefined };

/** Abre el desglose desde una tarjeta. Fuera de un `DrilldownProvider` no hace nada. */
export const useDrilldown = (): DrilldownApi => useContext(DrilldownContext) ?? NOOP;

/** `/sessions?game=<id>` (y `&day=YYYY-MM-DD` si se pide un día): ver sessions/journalFilters.ts. */
export const sessionsHref = (gameId: string, sessions: DrilldownItem['sessions']): string => {
  const params = new URLSearchParams({ game: gameId });
  if (sessions && sessions !== true) params.set('day', dayParam(sessions.day));
  return `/sessions?${params.toString()}`;
};

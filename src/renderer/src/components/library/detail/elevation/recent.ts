// LAS ÚLTIMAS SESIONES DEL OVERVIEW, como filas de tabla. Puro: cuáles (las
// cinco más nuevas), qué marcas lleva cada una (añadida a mano, sin hora,
// cerrada sola, casi toda con mando) y hasta qué hora llevó su playthrough
// («Reached»; nada para una escrita a mano sin hora).

import { isOwnLiveSession, openSessionSeconds } from '../../../../../../shared/liveSession';
import { sessionDayMsOf } from '../../../../../../shared/playDay';

export const RECENT_ROWS = 5;

export type RecentSessionInput = {
  id: string;
  startedAt: Date;
  endedAt: Date | null;
  durationSec: number | null;
  datePrecision: string;
  isManual: boolean;
  note: string | null;
  closedBy?: string | null;
  controllerSec?: number | null;
  /** Para una abierta: de qué dispositivo y su última señal (P3-H2). */
  deviceId?: string;
  lastHeartbeatAt?: Date | null;
};

/** Quién mira y cuándo: una abierta de otro dispositivo no corre con este reloj. */
export type RecentClock = { thisDeviceId: string | null; now: number };

export type RecentMark = { key: 'hand' | 'untimed' | 'auto' | 'controller'; text: string };

export type RecentRow = {
  id: string;
  start: number;
  /**
   * El día en que se jugó (medianoche local): el día de juego de 06:00 a 06:00
   * si lleva hora (`shared/playDay`), su fecha si no. Es el que se escribe: una
   * sentada de las 03:05 del miércoles es del martes, como en Sessions.
   */
  day: number;
  seconds: number;
  /** Tiene hora del reloj: se dice de cuándo a cuándo. */
  timed: boolean;
  live: boolean;
  /**
   * Abierta en OTRO dispositivo, su id: `seconds` es hasta su última señal y
   * no corre con el reloj de este PC (P3-H2). Null en las demás.
   */
  elsewhere: string | null;
  note: string | null;
  marks: RecentMark[];
  achievements: number;
  /** Horas de su playthrough al acabar esta sentada, o null (a mano, sin hora). */
  reached: number | null;
};

export function recentRows(
  sessions: readonly RecentSessionInput[],
  unlockedBySession: ReadonlyMap<string, number>,
  max = RECENT_ROWS,
  reached: ReadonlyMap<string, number> = new Map(),
  clock: RecentClock | null = null,
): RecentRow[] {
  return [...sessions]
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
    .slice(0, max)
    .map((session) => {
      const elsewhere =
        session.endedAt === null &&
        clock !== null &&
        session.deviceId !== undefined &&
        !isOwnLiveSession({ deviceId: session.deviceId }, clock.thisDeviceId);
      const seconds =
        elsewhere && clock !== null && session.deviceId !== undefined
          ? Math.max(
              0,
              openSessionSeconds(
                {
                  startedAt: session.startedAt,
                  lastHeartbeatAt: session.lastHeartbeatAt ?? null,
                  deviceId: session.deviceId,
                },
                clock.thisDeviceId,
                clock.now,
              ),
            )
          : Math.max(0, session.durationSec ?? 0);
      const timed = !session.isManual && session.datePrecision === 'datetime';
      const marks: RecentMark[] = [];
      if (session.isManual) marks.push({ key: 'hand', text: 'Added by hand' });
      else if (!timed) marks.push({ key: 'untimed', text: 'No time recorded' });
      if (session.closedBy === 'janitor') marks.push({ key: 'auto', text: 'Closed automatically' });
      if (
        session.controllerSec !== null &&
        session.controllerSec !== undefined &&
        seconds > 0 &&
        session.controllerSec / seconds > 0.5
      )
        marks.push({ key: 'controller', text: 'Controller' });
      return {
        id: session.id,
        start: session.startedAt.getTime(),
        day: sessionDayMsOf(session),
        seconds,
        timed,
        live: session.endedAt === null,
        elsewhere: elsewhere ? (session.deviceId as string) : null,
        note: session.note?.trim() ? session.note : null,
        marks,
        achievements: unlockedBySession.get(session.id) ?? 0,
        reached: timed ? (reached.get(session.id) ?? null) : null,
      };
    });
}

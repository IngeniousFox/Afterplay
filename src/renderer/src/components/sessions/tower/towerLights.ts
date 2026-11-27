import type { PendingSession, SessionLight } from '../../../../../shared/types';
import { isOwnLiveSession } from '../../../../../shared/liveSession';
import type { LightPrecision, TowerLight } from './towerModel';

// DE LO QUE LLEGA DEL MAIN A LAS LUCES DEL EDIFICIO. Puro.
//
// Una sesión abierta llega hasta «ahora» (su luz crece); una de otro PC se
// marca como ajena; las de emulador sin asignar llegan de la bandeja de
// pendientes con el id de su emulador en el sitio del juego.

/** El id de juego con que se pintan las de un emulador sin asignar. */
export const pendingGameId = (emulatorId: string): string => `pending:${emulatorId}`;

export function lightsFromSessions(
  sessions: readonly Pick<
    SessionLight,
    | 'id'
    | 'gameId'
    | 'startedAt'
    | 'endedAt'
    | 'durationSec'
    | 'datePrecision'
    | 'hasNote'
    | 'isManual'
    | 'deviceId'
  >[],
  unlocks: readonly { sessionId: string; at: Date }[],
  now: number,
  thisDeviceId: string | null,
): TowerLight[] {
  const bySession = new Map<string, number[]>();
  for (const unlock of unlocks) {
    const list = bySession.get(unlock.sessionId) ?? [];
    list.push(unlock.at.getTime());
    bySession.set(unlock.sessionId, list);
  }
  return sessions.map((session) => {
    const start = session.startedAt.getTime();
    const live = session.endedAt === null;
    const end = live ? Math.max(start, now) : (session.endedAt as Date).getTime();
    const seconds = live
      ? Math.max(0, (now - start) / 1000)
      : (session.durationSec ?? Math.max(0, (end - start) / 1000));
    const times = (bySession.get(session.id) ?? [])
      .map((at) => Math.min(Math.max(at, start), end))
      .sort((a, b) => a - b);
    return {
      id: session.id,
      gameId: session.gameId,
      start,
      end,
      seconds,
      precision: session.datePrecision as LightPrecision,
      live,
      remote: live && !isOwnLiveSession(session, thisDeviceId),
      pending: false,
      note: session.hasNote,
      unlocks: times,
      manual: session.isManual,
      deviceId: session.deviceId,
    };
  });
}

export function lightsFromPending(pending: readonly PendingSession[], now: number): TowerLight[] {
  return pending.map((session) => {
    const start = session.startedAt.getTime();
    const live = session.endedAt === null;
    const end = live ? Math.max(start, now) : (session.endedAt as Date).getTime();
    return {
      id: session.id,
      gameId: pendingGameId(session.emulatorId),
      start,
      end,
      seconds: live ? (now - start) / 1000 : (session.durationSec ?? (end - start) / 1000),
      precision: 'datetime',
      live,
      remote: false,
      pending: true,
      note: false,
      unlocks: [],
      manual: false,
      deviceId: '',
    };
  });
}

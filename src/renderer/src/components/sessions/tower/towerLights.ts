import type {
  GameListItem,
  PendingSession,
  SessionLight,
  StateEventSummary,
} from '../../../../../shared/types';
import { isOwnLiveSession } from '../../../../../shared/liveSession';
import { manualHoursAnchor } from '../../../../../shared/playthroughState';
import type { LightPrecision, TowerLight } from './towerModel';
import { dateOfKey, floorKeyOf } from './towerTime';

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

// ── Las horas apuntadas a mano en un playthrough (SES-H12) ──────────────────
//
// «Hours played · outside the app» (Edit) no crea sesiones: vive en el
// playthrough (`manualHours`). El edificio las coloca con la misma fecha que
// les da el resto de la app (`manualHoursAnchor`, la de Stats y el Journey: el
// fin del playthrough y, si no, su principio, sin el papeleo del alta), con la
// precisión de esa fecha: con día (o con hora), una marca rayada en ese piso
// que suma en su total; con solo el mes o el año, la línea «Also in…» al pie
// de ese mes; sin fecha (o de un juego sin final), la frase de la calle,
// «before it». Nunca cuentan como sesión.

export type ManualHoursLights = {
  /** Las que tienen fecha, como luces escritas a mano. */
  lights: TowerLight[];
  /** Las que no: la frase de la calle. */
  undated: { seconds: number; games: number };
};

export function lightsFromManualHours(
  games: readonly Pick<
    GameListItem,
    'id' | 'endless' | 'addedAt' | 'promotedAt' | 'manualIterations'
  >[],
  events: readonly Pick<
    StateEventSummary,
    'iterationId' | 'type' | 'occurredAt' | 'datePrecision'
  >[],
): ManualHoursLights {
  const byIteration = new Map<string, (typeof events)[number][]>();
  for (const event of events) {
    const list = byIteration.get(event.iterationId) ?? [];
    list.push(event);
    byIteration.set(event.iterationId, list);
  }
  const lights: TowerLight[] = [];
  let undatedSeconds = 0;
  const undatedGames = new Set<string>();
  for (const game of games) {
    for (const manual of game.manualIterations) {
      if (!(manual.hours > 0)) continue;
      const seconds = manual.hours * 3600;
      const own = byIteration.get(manual.iterationId) ?? [];
      const anchor = game.endless
        ? null
        : manualHoursAnchor(own, game.addedAt, game.promotedAt, 'datePrecision');
      const precision = anchor
        ? own.find((event) => event.occurredAt.getTime() === anchor.getTime())?.datePrecision
        : undefined;
      if (!anchor || !precision || precision === 'unknown') {
        undatedSeconds += seconds;
        undatedGames.add(game.id);
        continue;
      }
      // Con hora, al piso de esa hora (la regla de las 06:00); se guarda como
      // «solo el día» a mediodía de ese piso, que es lo que es: sin ventana.
      const start =
        precision === 'datetime'
          ? dateOfKey(floorKeyOf(anchor.getTime())).getTime() + 12 * 3_600_000
          : anchor.getTime();
      lights.push({
        id: `hours:${manual.iterationId}`,
        gameId: game.id,
        start,
        end: start,
        seconds,
        precision: precision === 'datetime' ? 'day' : precision,
        live: false,
        remote: false,
        pending: false,
        note: false,
        unlocks: [],
        manual: true,
        deviceId: '',
        written: true,
      });
    }
  }
  return { lights, undated: { seconds: undatedSeconds, games: undatedGames.size } };
}

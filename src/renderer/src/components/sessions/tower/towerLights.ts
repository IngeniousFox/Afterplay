import type {
  GameListItem,
  PendingSession,
  SessionLight,
  StateEventSummary,
} from '../../../../../shared/types';
import { isOwnLiveSession, openSessionEndMs } from '../../../../../shared/liveSession';
import { manualHoursAnchor } from '../../../../../shared/playthroughState';
import { countedManualHours, handLoggedHoursOnDays } from '../../../../../shared/domain/hours';
import { stateEventDayOf } from '../../../../../shared/eventDay';
import type { LightPrecision, TowerLight } from './towerModel';
import { dateOfKey, dayKeyOf, floorKeyOf, type DayKey } from './towerTime';

// DE LO QUE LLEGA DEL MAIN A LAS LUCES DEL EDIFICIO. Puro.
//
// Una sesión abierta de este PC llega hasta «ahora» (su luz crece); una de otro
// PC se marca como ajena y llega hasta su última señal; las de emulador sin asignar llegan de la bandeja de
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
    | 'lastHeartbeatAt'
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
    // Abierta: la de este PC hasta ahora; la de otro, hasta su última señal
    // (P3-H2, `openSessionEndMs`): nunca crece con el reloj de este PC.
    const end = live
      ? openSessionEndMs(session, thisDeviceId, now)
      : (session.endedAt as Date).getTime();
    const seconds = live
      ? Math.max(0, (end - start) / 1000)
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

/**
 * El piso del cartel «Finished» de un final (P3-H5): el día de su calendario,
 * con hora o sin ella, con la regla de `shared/eventDay` (solo un `started`
 * escrito por una sesión va por el día de juego; un final nunca lo es). Así el
 * cartel de un final a las 02:00 del 1 de septiembre está el 1, como en Stats y
 * en la ficha. Sin día (mes, año o desconocido), sin cartel.
 */
export const finishKeyOf = (
  event: Pick<StateEventSummary, 'type' | 'occurredAt' | 'datePrecision'>,
): DayKey | null => {
  if (event.type !== 'completed') return null;
  if (event.datePrecision !== 'datetime' && event.datePrecision !== 'day') return null;
  return dayKeyOf(stateEventDayOf(event, []));
};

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
  const written = (
    id: string,
    gameId: string,
    start: number,
    seconds: number,
    precision: 'day' | 'month' | 'year',
  ): TowerLight => ({
    id,
    gameId,
    start,
    end: start,
    seconds,
    precision,
    live: false,
    remote: false,
    pending: false,
    note: false,
    unlocks: [],
    manual: true,
    deviceId: '',
    written: true,
  });

  // Con día (o con hora): el día que les da la regla compartida con el hub
  // (`handLoggedHoursOnDays`, shared/domain/hours). Con hora, al piso de esa
  // hora (la regla de las 06:00), guardado como «solo el día» a mediodía de
  // ese piso, que es lo que es: sin ventana. Son de ese día, pero no son jugar
  // ese día: ni encienden el piso ni hacen récords (P3-H3, towerModel).
  handLoggedHoursOnDays(games, events).forEach((block, index) => {
    const at = block.startedAt.getTime();
    const start =
      block.datePrecision === 'datetime'
        ? dateOfKey(floorKeyOf(at)).getTime() + 12 * 3_600_000
        : at;
    lights.push(
      written(`hours:${block.gameId}:${index}`, block.gameId, start, block.durationSec, 'day'),
    );
  });

  // Con solo el mes o el año: la línea «Also in…» al pie de ese mes; sin
  // fecha (o de un juego sin final): la calle.
  let undatedSeconds = 0;
  const undatedGames = new Set<string>();
  for (const game of games) {
    for (const manual of game.manualIterations) {
      const hours = countedManualHours(manual.hours);
      if (hours <= 0) continue;
      const seconds = hours * 3600;
      const own = byIteration.get(manual.iterationId) ?? [];
      const anchor = game.endless
        ? null
        : manualHoursAnchor(own, game.addedAt, game.promotedAt, 'datePrecision');
      const precision = anchor
        ? own.find((event) => event.occurredAt.getTime() === anchor.getTime())?.datePrecision
        : undefined;
      if (precision === 'day' || precision === 'datetime') continue;
      if (!anchor || (precision !== 'month' && precision !== 'year')) {
        undatedSeconds += seconds;
        undatedGames.add(game.id);
        continue;
      }
      lights.push(
        written(`hours:${manual.iterationId}`, game.id, anchor.getTime(), seconds, precision),
      );
    }
  }
  return { lights, undated: { seconds: undatedSeconds, games: undatedGames.size } };
}

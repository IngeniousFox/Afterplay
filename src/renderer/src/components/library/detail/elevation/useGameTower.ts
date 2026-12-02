import { useMemo } from 'react';
import type { AchievementEntry, Session } from '../../../../../../shared/types';
import { useDeviceContext } from '../../../../hooks/devices';
import { lightsFromSessions } from '../../../sessions/tower/towerLights';
import { gameDays, spellsOf, type TowerLight } from '../../../sessions/tower/towerModel';

// LAS LUCES DE UN JUEGO tal como las pinta su pestaña Sessions («Its
// lights»): las mismas luces, días y temporadas, para el hueco «When you
// played it» del Overview y para saber a qué piso lleva cada frase.

export const useGameTower = (
  gameId: string,
  sessions: readonly Session[],
  achievements: readonly AchievementEntry[] | undefined,
  now: number,
): {
  days: ReturnType<typeof gameDays>;
  spells: ReturnType<typeof spellsOf>;
} => {
  const { thisDeviceId } = useDeviceContext();
  return useMemo(() => {
    const unlocks: { sessionId: string; at: Date }[] = [];
    for (const entry of achievements ?? []) {
      if (entry.sessionId !== null && entry.unlockedAt !== null)
        unlocks.push({ sessionId: entry.sessionId, at: entry.unlockedAt });
    }
    const lights: TowerLight[] = lightsFromSessions(
      sessions.map((session) => ({
        id: session.id,
        gameId,
        startedAt: session.startedAt,
        endedAt: session.endedAt,
        durationSec: session.durationSec,
        datePrecision: session.datePrecision,
        hasNote: Boolean(session.note?.trim()),
        isManual: session.isManual,
        deviceId: session.deviceId,
        lastHeartbeatAt: session.lastHeartbeatAt,
      })),
      unlocks,
      now,
      thisDeviceId,
    );
    const days = gameDays(lights);
    return { days, spells: spellsOf(days) };
  }, [gameId, sessions, achievements, now, thisDeviceId]);
};

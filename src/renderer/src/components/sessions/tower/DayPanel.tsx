import { useMemo } from 'react';
import type { TimeFormat } from '../../../../../shared/dateTypes';
import type { AchievementId, SessionId } from '../../../../../shared/entityIds';
import { momentsBySession } from '../../../../../shared/memory/moments';
import type { PendingSession, SessionUnlock, SessionWithGame } from '../../../../../shared/types';
import { useSessionsJournal } from '../../../hooks/sessions';
import type { PendingActions } from '../PendingActions';
import { BlipsLine, PendingLine, SessionLine } from './SessionLine';
import { isBlip, type TowerFloor, type TowerLight } from './towerModel';
import { addDaysTo, dateOfKey, DAY_EDGE_HOUR } from './towerTime';
import { longDay, longDuration, plural } from './towerWords';

// EL DÍA ELEGIDO, al lado del edificio: la fecha, lo que sumó y sus sesiones,
// la más nueva arriba, cada una con todo lo suyo. Los arranques de menos de dos
// minutos sin nada se pliegan en una línea. El detalle (notas, dispositivo,
// momentos) se pide para ese día con el diario de siempre: del día de
// calendario a las 06:00 del siguiente, que es lo que abarca un piso.

const NO_DETAIL: SessionWithGame[] = [];

export const DayPanel = ({
  floor,
  deviceId,
  today,
  todayKey,
  timeFormat,
  titleOf,
  coverOf,
  colorOf,
  unlocks,
  pending,
  pendingActions,
  onOpenGame,
  onOpenAchievement,
  onDelete,
}: {
  floor: TowerFloor;
  deviceId: string | null;
  today: Date;
  todayKey: string;
  timeFormat: TimeFormat;
  titleOf: (gameId: string) => string;
  coverOf: (gameId: string) => string | null;
  colorOf: (gameId: string) => string;
  unlocks: ReadonlyMap<SessionId, SessionUnlock[]>;
  pending: readonly PendingSession[];
  pendingActions: PendingActions;
  onOpenGame: (gameId: string) => void;
  onOpenAchievement: (gameId: string, achievementId: AchievementId) => void;
  onDelete: (session: SessionWithGame) => void;
}): React.JSX.Element => {
  const filter = useMemo(() => {
    const from = dateOfKey(floor.key);
    const to = addDaysTo(from, 1);
    to.setHours(DAY_EDGE_HOUR);
    return { gameId: null, deviceId, from, to };
  }, [floor.key, deviceId]);
  const journal = useSessionsJournal(filter, 200);
  const detail = journal.data?.pages[0]?.items ?? NO_DETAIL;
  const moments = useMemo(
    () => momentsBySession(journal.data?.pages[0]?.moments ?? []),
    [journal.data],
  );
  const byId = useMemo(() => new Map(detail.map((session) => [session.id, session])), [detail]);
  const pendingById = useMemo(
    () => new Map(pending.map((session) => [session.id, session])),
    [pending],
  );

  const all: TowerLight[] = [...floor.lights, ...floor.hand].sort((a, b) => b.start - a.start);
  const shown = all.filter((light) => !isBlip(light));
  const blips = all.filter(isBlip);
  const games = new Set(all.filter((light) => !light.pending).map((light) => light.gameId)).size;

  return (
    <section aria-label="The day you picked" aria-live="polite" data-day-panel={floor.key}>
      <h2 className="font-display text-[27px] leading-[1.05] font-bold tracking-[0.3px] text-bone">
        {longDay(floor.key, today)}
      </h2>
      <p className="mt-1 text-[14.5px] text-dust">
        {all.length === 0
          ? floor.key === todayKey
            ? 'No lights yet today.'
            : 'No lights that day.'
          : `${longDuration(floor.seconds)} in ${plural(all.length, 'session')}${games > 1 ? `, ${games} games` : ''}`}
      </p>
      {all.length > 0 && (
        <ol className="mt-3.5 flex flex-col gap-4">
          {shown.map((light) => {
            const waiting = pendingById.get(light.id);
            if (light.pending && waiting) {
              return (
                <PendingLine
                  key={light.id}
                  light={light}
                  session={waiting}
                  timeFormat={timeFormat}
                  onAssign={() => pendingActions.assign(waiting)}
                  onDiscard={() => pendingActions.discard(waiting)}
                />
              );
            }
            const session = byId.get(light.id) ?? null;
            return (
              <SessionLine
                key={light.id}
                light={light}
                session={session}
                moments={moments.get(light.id) ?? []}
                achievements={(unlocks.get(light.id) ?? []).map((unlock) => ({
                  achievementId: unlock.achievementId,
                  displayName: unlock.displayName,
                  iconUrl: unlock.iconUrl,
                  globalPercent: unlock.globalPercent,
                }))}
                timeFormat={timeFormat}
                showGame
                title={titleOf(light.gameId)}
                coverUrl={coverOf(light.gameId)}
                color={colorOf(light.gameId)}
                onOpenGame={() => onOpenGame(light.gameId)}
                onOpenAchievement={(achievementId) =>
                  onOpenAchievement(light.gameId, achievementId)
                }
                onDelete={session ? () => onDelete(session) : undefined}
              />
            );
          })}
          <BlipsLine blips={blips} timeFormat={timeFormat} />
        </ol>
      )}
    </section>
  );
};

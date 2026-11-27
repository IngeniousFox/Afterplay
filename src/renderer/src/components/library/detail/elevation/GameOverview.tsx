import { Gamepad2, Keyboard } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { controllerVerdictOf } from '../../../../../../shared/domain/insights/controllerShare';
import type {
  AchievementEntry,
  GameDetail,
  IterationDetail,
  Session,
} from '../../../../../../shared/types';
import type { IterationId } from '../../../../../../shared/entityIds';
import { useTimeFormat } from '../../../../hooks/settings';
import { useLiveTimer } from '../../../../hooks/useLiveTimer';
import { textLinkClass } from '../../../shell/controls';
import { SeeInJourneyLink } from '../../../stats/journey/GameFollow';
import { LazyTalkGameEntry } from '../../../talk/LazyTalkGameEntry';
import { Tip, TipBody } from '../../../ui/tip';
import { ConcurrentPlaythroughsNotice } from '../ConcurrentPlaythroughsNotice';
import { EndlessBadge } from '../EndlessBadge';
import { InstalledOnPanel } from '../InstallNotice';
import { NotesSection } from '../NotesSection';
import { PlaythroughPanel } from '../PlaythroughPanel';
import { HowLongToBeatCard } from '../HowLongToBeatCard';
import { StatusCard } from '../StatusCard';
import { SectionTitle, WhatItIs, WhatPeopleSay } from './AboutSections';
import { gameFigures } from './figures';
import { PanelFigures, type FigureItem } from './PanelFigures';
import { RecentRows } from './RecentRows';
import { Building } from './Building';
import { GameForYouNote } from './ForYouNote';
import {
  finishedHoursOf,
  playthroughsOf,
  ratingOf,
  rarestOf,
  stateOfGame,
  timedSessionsOf,
  unlocksOf,
} from './fromGame';
import { formatPercent, type ElevationInput } from './model';
import { PlanPlotSection } from './PlanOverview';
import { Says, type SaysRow } from './Says';
import { gameFacts, headline, spellsOf } from './sentences';
import type { Pace } from './usePlaceData';
import { DEFAULT_LIGHT } from './drawing';
import { GameLights } from './GameLights';
import { floorOfNamedDay, type NamedDay } from './lightsSlot';
import { useGameTower } from './useGameTower';
import type { DayKey } from '../../../sessions/tower/towerTime';
import { useSettledGameLight } from '../../../sessions/tower/useGameLights';
import { dur, longDay } from './words';

// EL OVERVIEW DE UN JUEGO QUE TIENES (B2). Arriba, su edificio en alzado a la
// izquierda y lo que dice a la derecha, alineado con la calle. Bajo el pliegue:
// cuándo lo jugaste (sus luces, como en su pestaña Sessions), tus notas, el playthrough con lo que se edita (nota, cambiar de
// playthrough, dónde está instalado), el historial entero y lo que es el
// juego y lo que dice la gente. Un juego sin jugar todavía no tiene edificio:
// se ve su solar, como uno del Plan.

/** Notas de sesión que se ven en «Your notes» antes de mandar a la pestaña Notes. */
const SESSION_NOTES_SHOWN = 3;

const ControllerRow = ({ game }: { game: GameDetail }): SaysRow | null => {
  // Con mando o con teclado (§10.9): solo con 3 sesiones que lo midieron.
  const controller = controllerVerdictOf(
    game.iterations.flatMap((iteration) => iteration.sessions),
  );
  if (!controller) return null;
  return {
    key: 'hands',
    label: 'In your hands',
    value: (
      <Tip
        align="start"
        label={
          <TipBody
            title={`From ${controller.sessions} sessions measured for controller use`}
            detail="Keyboard and mouse is the time without controller activity."
          />
        }
      >
        <span className="afterplay-detail-controller inline-flex items-center gap-1.5">
          {controller.mostly === 'controller' ? (
            <Gamepad2 size={14} aria-hidden className="flex-none text-phosphor" />
          ) : (
            <Keyboard size={14} aria-hidden className="flex-none text-dust" />
          )}
          {`Mostly on ${controller.mostly === 'controller' ? 'controller' : 'keyboard and mouse'}: ${Math.round(controller.share * 100)}%`}
        </span>
      </Tip>
    ),
  };
};

/** «Sitting down now: 42 min.» mientras hay una sesión en marcha. */
const LiveLine = ({ since }: { since: Date }): React.JSX.Element => {
  const seconds = useLiveTimer(since);
  return (
    <p data-elevation-live className="mt-4 text-[15.5px] leading-[23px] text-phosphor-hi">
      Sitting down now, {dur(Math.max(60, seconds))} into it.
    </p>
  );
};

export const GameOverview = ({
  game,
  sessions,
  achievements,
  pace,
  liveSince,
  selectedIteration,
  onSelectIteration,
  onEditNotes,
  onOpenNotes,
  history,
  onGoToDay,
  onSeeAllSessions,
  onOpenAchievements,
  focusStatus,
}: {
  game: GameDetail;
  /** Todas las sesiones, la más nueva primero. */
  sessions: Session[];
  achievements: readonly AchievementEntry[] | undefined;
  pace: Pace;
  liveSince: Date | null;
  selectedIteration: IterationDetail | undefined;
  onSelectIteration: (id: IterationId) => void;
  onEditNotes: () => void;
  onOpenNotes: () => void;
  history: React.ReactNode;
  /** Ir a la pestaña Sessions con ese día elegido y a la vista. */
  onGoToDay: (key: DayKey) => void;
  onSeeAllSessions: () => void;
  onOpenAchievements: () => void;
  /** Cambia cada vez que la cabecera pide el formulario de estado. */
  focusStatus: number;
}): React.JSX.Element => {
  const { data: timeFormat = '24h' } = useTimeFormat();
  // El instante en que se abrió la ficha (se remonta por juego): las fechas relativas.
  const [now] = useState(() => Date.now());

  const hasSessions = sessions.length > 0;
  // Las luces del juego (las de su pestaña Sessions) y su color, ya definitivo.
  const tower = useGameTower(game.id, sessions, achievements, now);
  const today = useMemo(() => {
    const at = new Date(now);
    return new Date(at.getFullYear(), at.getMonth(), at.getDate());
  }, [now]);
  const light = useSettledGameLight(game.id, game.coverUrl);
  const floorOf = (day: NamedDay | null | undefined): DayKey | null =>
    floorOfNamedDay(day, tower.days);
  const finishedKeys = new Set(
    game.stateHistory
      .filter((event) => event.type === 'completed')
      .map((event) =>
        floorOfNamedDay(
          { at: event.occurredAt.getTime(), precision: event.datePrecision },
          tower.days,
        ),
      )
      .filter((key): key is DayKey => key !== null),
  );
  const state = stateOfGame(game, hasSessions);
  const unlocked = achievements?.filter((entry) => entry.unlockedAt !== null) ?? [];

  const input = useMemo((): Omit<ElevationInput, 'labelWidth'> | null => {
    if (state === 'unplayed') return null;
    return {
      now,
      endless: game.endless,
      state,
      hltb: { main: game.hltbMain, extras: game.hltbMainExtras, full: game.hltbCompletionist },
      ratio: pace.ratio,
      playthroughs: playthroughsOf(game, now),
      unlocks: unlocksOf(achievements),
    };
  }, [state, now, game, pace.ratio, achievements]);

  // Con varios playthroughs, el titular habla del de ahora (el edificio enseña todos).
  const again = !game.endless && game.iterations.length > 1;
  const [big, second] = headline({
    state,
    endless: game.endless,
    hours: again ? (game.iterations.at(-1)?.hours ?? game.totalHours) : game.totalHours,
    again,
    finishedHours: finishedHoursOf(game),
    main: game.hltbMain,
    ratio: pace.ratio,
  });
  const facts = gameFacts({
    now,
    endless: game.endless,
    finished: state === 'finished',
    sessions: timedSessionsOf(game),
    sessionCount: sessions.length,
    hltb: { main: game.hltbMain, extras: game.hltbMainExtras, full: game.hltbCompletionist },
    achievements:
      achievements && achievements.length > 0
        ? { unlocked: unlocked.length, total: achievements.length, rarest: rarestOf(achievements) }
        : null,
    rating: ratingOf(game),
    spend: game.totalSpend,
    hours: game.totalHours,
  });
  const controller = ControllerRow({ game });
  const rows: SaysRow[] = [
    ...facts.map((fact): SaysRow => {
      const key = fact.at === undefined ? null : floorOf({ at: fact.at, precision: 'datetime' });
      return key ? { ...fact, onGo: () => onGoToDay(key) } : fact;
    }),
    ...(controller ? [controller] : []),
  ];
  // «For you» no repite la estimación cuando la segunda línea ya habla de tu ritmo.
  const paceSaid = second.includes('at your pace');
  const sessionNotes = sessions.filter((session) => session.note?.trim());

  const drawn = input !== null && (game.totalHours > 0 || liveSince !== null);

  // El atajo «Change status» de la cabecera: el formulario del panel, a la vista y enfocado.
  useEffect(() => {
    if (focusStatus === 0) return;
    const form = document.getElementById('status-form');
    form?.scrollIntoView({ block: 'center' });
    form?.querySelector<HTMLButtonElement>('[data-status-form] button')?.focus();
  }, [focusStatus]);

  // Las cifras, justo bajo el titular, con lo que cada frase añadía debajo.
  const timed = timedSessionsOf(game).sort((x, y) => x.start - y.start);
  const sittings = timed.filter((session) => session.seconds >= 120);
  const lastSitting = sittings.at(-1) ?? timed.at(-1);
  const lastKey = lastSitting ? floorOf({ at: lastSitting.start, precision: 'datetime' }) : null;
  const spells = spellsOf(timed);
  const rarest = rarestOf(achievements);
  const figures: FigureItem[] = gameFigures({
    now,
    hours: game.totalHours,
    sessions: sessions.length,
    days: spells.reduce((sum, spell) => sum + spell.days, 0),
    spells: spells.length,
    averageSeconds: sittings.length
      ? sittings.reduce((sum, session) => sum + session.seconds, 0) / sittings.length
      : null,
    achievements:
      achievements && achievements.length > 0
        ? {
            unlocked: unlocked.length,
            total: achievements.length,
            rarest: rarest ? { name: rarest.name, percent: formatPercent(rarest.percent) } : null,
          }
        : null,
    spent: game.totalSpend,
    last: lastSitting ? { at: lastSitting.start, seconds: lastSitting.seconds } : null,
  }).map((figure) => ({
    key: figure.key,
    label: figure.label,
    value: figure.value,
    format: figure.format,
    sub: figure.sub,
    still: figure.key === 'last',
    action:
      figure.goes === 'sessions'
        ? { tip: 'Open its sessions', onPress: onSeeAllSessions }
        : figure.goes === 'achievements'
          ? { tip: 'Open its achievements', onPress: onOpenAchievements }
          : figure.goes === 'spend'
            ? { spendGameId: game.id }
            : figure.goes === 'day' && lastKey
              ? { tip: 'Open that day in Sessions', onPress: () => onGoToDay(lastKey) }
              : undefined,
  }));
  void rows;
  const unlockedBySession = new Map<string, number>();
  for (const entry of unlocked)
    if (entry.sessionId)
      unlockedBySession.set(entry.sessionId, (unlockedBySession.get(entry.sessionId) ?? 0) + 1);

  return (
    <div className="flex flex-col">
      {/* ── El edificio y el panel de trabajo, los dos desde arriba ── */}
      <div className="mt-3 grid grid-cols-1 items-start gap-x-12 gap-y-8 min-[1360px]:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
        <div className="min-w-0 overflow-x-auto pb-1">
          {drawn && input ? (
            <Building
              input={input}
              title={game.title}
              coverUrl={game.coverUrl}
              timeFormat={timeFormat}
              light={light}
              floorOf={floorOf}
              onGoToDay={onGoToDay}
            />
          ) : (
            <PlanPlotSection game={game} ratio={pace.ratio} />
          )}
        </div>

        <div
          data-working-panel
          className="flex min-w-0 flex-col gap-5 min-[1360px]:col-start-2 min-[1360px]:row-span-2 min-[1360px]:row-start-1"
        >
          <Says headline={big} second={second} rows={[]} tight>
            {liveSince && <LiveLine since={liveSince} />}
          </Says>
          <div className="flex flex-col gap-2">
            <PanelFigures items={figures} />
            {/* Lo que no tiene cifra de la que colgar: una sola línea. */}
            {controller && (
              <p data-fact="hands" className="text-small text-dust">
                {controller.value}
              </p>
            )}
          </div>
          {/* Dos columnas cuando el panel va a todo el ancho; junto al edificio
              (1360 px y más) una sola, para que el lado de trabajo baje tanto
              como el edificio con sus luces y no deje un hueco debajo. */}
          <div className="grid grid-cols-1 items-start gap-5 min-[1100px]:grid-cols-2 min-[1360px]:grid-cols-1">
            <div className="flex min-w-0 flex-col gap-5">
              <section
                id="status-form"
                aria-label="This playthrough"
                className="scroll-mt-40 rounded-md border border-line bg-[rgb(12_16_18/0.72)]"
              >
                <h3 className="px-4.5 pt-3.5 pb-1 text-[13.5px] font-bold text-bone">
                  Playthrough
                </h3>
                <div className="px-4.5 empty:hidden">
                  <ConcurrentPlaythroughsNotice gameId={game.id} />
                </div>
                <StatusCard game={game} bare />
                <div className="border-t border-line px-4.5 pt-3.5 pb-4">
                  {game.endless ? (
                    <EndlessBadge />
                  ) : (
                    selectedIteration && (
                      <PlaythroughPanel
                        game={game}
                        selectedIteration={selectedIteration}
                        onSelectIteration={onSelectIteration}
                        bare
                      />
                    )
                  )}
                </div>
              </section>
            </div>
            <div className="flex min-w-0 flex-col gap-5">
              <section aria-labelledby="your-notes" className="min-w-0">
                <h3 id="your-notes" className="mb-2 text-small font-semibold text-dust">
                  Your notes
                </h3>
                <NotesSection notes={game.notes} onEdit={onEditNotes} variant="margin" />
                {sessionNotes.length > 0 && (
                  <ul className="mt-4 flex flex-col gap-3">
                    {sessionNotes.slice(0, SESSION_NOTES_SHOWN).map((session) => (
                      <li key={session.id}>
                        <p className="max-w-[60ch] border-l-2 border-phosphor pl-3 text-body leading-6 text-bone italic [overflow-wrap:anywhere]">
                          {session.note}
                        </p>
                        <p className="mt-0.5 pl-3.5 text-small text-dust">
                          {session.datePrecision === 'datetime'
                            ? `${longDay(session.startedAt.getTime(), now)}, after ${dur(session.durationSec ?? 0)}`
                            : longDay(session.startedAt.getTime(), now)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
                {sessionNotes.length > SESSION_NOTES_SHOWN && (
                  <button
                    type="button"
                    onClick={onOpenNotes}
                    className={cn(textLinkClass, 'mt-2 inline-flex min-h-9 items-center')}
                  >
                    See all {sessionNotes.length} session notes
                  </button>
                )}
              </section>
              <HowLongToBeatCard
                game={game}
                markerHours={
                  game.endless ? game.totalHours : (selectedIteration?.hours ?? game.totalHours)
                }
                markerScope={game.endless ? 'total' : 'playthrough'}
              />
              <GameForYouNote gameId={game.id} skip={paceSaid ? ['estimate'] : []} />
              <InstalledOnPanel gameId={game.id} isEmulated={game.isEmulated} />
            </div>
          </div>
        </div>

        {/* ── Sus luces y sus últimas sesiones: bajo el edificio a 1700 px y
            más (la columna no se queda medio vacía junto al panel), a todo el
            ancho por debajo; lado a lado cuando su caja es ancha. ── */}
        <section
          aria-labelledby="when-you-played-it"
          data-overview-slot="when-you-played-it"
          className="@container mt-4 min-w-0 min-[1360px]:col-start-1 min-[1360px]:mt-2"
        >
          <SectionTitle id="when-you-played-it">When you played it</SectionTitle>
          <div className="grid grid-cols-1 items-start gap-x-12 gap-y-6 @min-[1000px]:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
            {tower.spells.length > 0 ? (
              <GameLights
                days={tower.days}
                spells={tower.spells}
                color={light ?? DEFAULT_LIGHT}
                today={today}
                timeFormat={timeFormat}
                finishedKeys={finishedKeys}
                title={game.title}
                onPickDay={onGoToDay}
              />
            ) : (
              <p className="text-body text-dust">
                {hasSessions
                  ? 'Its sessions were written down by hand, without a time, so they have no floor yet.'
                  : 'No sessions yet. Its first light goes on the first evening you play it.'}
              </p>
            )}
            <RecentRows
              sessions={sessions}
              unlockedBySession={unlockedBySession}
              title={game.title}
              timeFormat={timeFormat}
              now={now}
              onSeeAll={onSeeAllSessions}
            />
          </div>
        </section>
      </div>

      {/* ── Todo lo que pasó, la entrada a Talk y el Journey ── */}
      <div className="mt-12 grid grid-cols-1 items-start gap-x-12 gap-y-10 min-[1200px]:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
        <section aria-labelledby="every-change" className="min-w-0">
          <SectionTitle id="every-change">History</SectionTitle>
          {history}
        </section>
        <div className="flex min-w-0 flex-col gap-5 min-[1200px]:pt-11">
          <LazyTalkGameEntry gameId={game.id} />
          <SeeInJourneyLink gameId={game.id} />
        </div>
      </div>

      <div className="mt-12 grid grid-cols-1 items-start gap-x-14 gap-y-12 border-t border-line pt-8 min-[1200px]:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
        <WhatItIs game={game} owned />
        <WhatPeopleSay game={game} />
      </div>
    </div>
  );
};

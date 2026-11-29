import { Gamepad2, Keyboard } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { controllerVerdictOf } from '../../../../../../shared/domain/insights/controllerShare';
import type {
  AchievementEntry,
  GameDetail,
  IterationDetail,
  Session,
} from '../../../../../../shared/types';
import type { IterationId } from '../../../../../../shared/entityIds';
import { useGames } from '../../../../hooks/games';
import { useTimeFormat } from '../../../../hooks/settings';
import { useLiveTimer } from '../../../../hooks/useLiveTimer';
import { lastIteration } from '../../../../lib/iterations';
import { textLinkClass } from '../../../shell/controls';
import { LazyTalkGameEntry } from '../../../talk/LazyTalkGameEntry';
import { Tip, TipBody } from '../../../ui/tip';
import { ConcurrentPlaythroughsNotice } from '../ConcurrentPlaythroughsNotice';
import { EndlessBadge } from '../EndlessBadge';
import { InstalledOnPanel } from '../InstallNotice';
import { NotesSection } from '../NotesSection';
import { PlaythroughPanel } from '../PlaythroughPanel';
import { WhatItIs, WhatPeopleSay } from './AboutSections';
import { DEFAULT_LIGHT } from './drawing';
import { gameFigures } from './figures';
import { GameForYouNote } from './ForYouNote';
import { useGameForYouLines } from './useGameForYouLines';
import {
  finishedHoursOf,
  playthroughsOf,
  rarestOf,
  stateOfGame,
  timedSessionsOf,
  unlocksOf,
} from './fromGame';
import { GameLights } from './GameLights';
import { HistorySection } from './HistorySection';
import { LengthChooser } from './LengthChooser';
import { defaultLength, lengthsOf, lengthSub } from './lengths';
import { floorOfNamedDay, type NamedDay } from './lightsSlot';
import {
  buildElevation,
  crossingOf,
  formatPercent,
  reachedOf,
  type ElevBand,
  type ElevationInput,
} from './model';
import { neighboursOf } from './neighbours';
import { PanelFigures, type FigureItem } from './PanelFigures';
import { recentRows } from './recent';
import { RecentRows } from './RecentRows';
import { Says } from './Says';
import { Scene } from './Scene';
import { headline, spellsOf, type LengthKey } from './sentences';
import type { Pace } from './usePlaceData';
import { useGameTower } from './useGameTower';
import type { DayKey } from '../../../sessions/tower/towerTime';
import { useSettledGameLight } from '../../../sessions/tower/useGameLights';
import { dur, hrs, longDay, plural } from './words';

// EL OVERVIEW DE UN JUEGO QUE TIENES, PARA UNA PANTALLA DE ESCRITORIO. Tres
// zonas con un trabajo cada una, que llenan el ancho:
//   · izquierda, cuánto llevas: la calle de noche con su edificio, las tres
//     duraciones como líneas en su eje y los vecinos de la Library;
//   · centro, lo que ha pasado: el titular, las cifras, sus últimas sesiones
//     como tabla y cuándo lo jugaste;
//   · derecha, lo que haces: un solo panel con el playthrough, tus notas, For
//     you y el historial.
// Una sesión se enciende a la vez en el edificio, en la tabla y en el
// calendario (un solo estado, aquí). Debajo, a todo el ancho, lo que es el
// juego y lo que dice la gente.

/** Notas de sesión que se ven en «Your notes» antes de mandar a la pestaña Notes. */
const SESSION_NOTES_SHOWN = 4;

/** «Sitting down now, 42m into it.» mientras hay una sesión en marcha. */
const LiveLine = ({ since }: { since: Date }): React.JSX.Element => {
  const seconds = useLiveTimer(since);
  return (
    <p data-elevation-live className="mt-3 text-[15.5px] leading-[23px] text-phosphor-hi">
      Sitting down now, {dur(Math.max(60, seconds))} into it.
    </p>
  );
};

/** Con mando o con teclado (§10.9): solo con 3 sesiones que lo midieron. */
const ControllerLine = ({ game }: { game: GameDetail }): React.JSX.Element | null => {
  const controller = controllerVerdictOf(
    game.iterations.flatMap((iteration) => iteration.sessions),
  );
  if (!controller) return null;
  return (
    <p data-fact="hands" className="text-small text-dust">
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
    </p>
  );
};

/** El título de una sección del panel, con su enlace a la derecha. */
const PanelHeading = ({
  id,
  children,
  link,
}: {
  id: string;
  children: React.ReactNode;
  link?: React.ReactNode;
}): React.JSX.Element => (
  <div className="mb-2.5 flex min-h-6 items-center justify-between gap-3">
    <h3 id={id} className="text-[13.5px] font-semibold text-bone">
      {children}
    </h3>
    {link}
  </div>
);

/**
 * ¿Cabe la columna de la calle entera bajo la cabecera pegada? Entonces se
 * queda a la vista mientras las otras dos bajan; si no, baja con ellas.
 */
const useStickyFits = (): [React.RefObject<HTMLDivElement | null>, boolean] => {
  const ref = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(false);
  useEffect(() => {
    const node = ref.current;
    const scroller = node?.closest('[role="tabpanel"]')?.parentElement;
    if (!node || !scroller) return;
    const check = (): void => {
      const top = parseFloat(getComputedStyle(scroller).getPropertyValue('--detail-sticky')) || 0;
      setFits(node.offsetHeight + top + 24 <= scroller.clientHeight);
    };
    const observer = new ResizeObserver(check);
    observer.observe(node);
    observer.observe(scroller);
    check();
    return () => observer.disconnect();
  }, []);
  return [ref, fits];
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
  onGoToDay,
  onSeeAllSessions,
  onOpenAchievements,
  emptyActions,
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
  /** Ir a la pestaña Sessions con ese día elegido y a la vista. */
  onGoToDay: (key: DayKey) => void;
  onSeeAllSessions: () => void;
  onOpenAchievements: () => void;
  /** Las dos acciones de un juego sin sesiones (Play y apuntar horas a mano). */
  emptyActions: React.ReactNode;
}): React.JSX.Element => {
  const { data: timeFormat = '24h' } = useTimeFormat();
  // El instante en que se abrió la ficha (se remonta por juego): las fechas relativas.
  const [now] = useState(() => Date.now());
  // La sesión encendida en las tres vistas (edificio, tabla y calendario).
  const [hot, setHot] = useState<string | null>(null);

  const hasSessions = sessions.length > 0;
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

  // Las duraciones y cuál se eligió (vista de esta ficha: no se guarda).
  const hltb = { main: game.hltbMain, extras: game.hltbMainExtras, full: game.hltbCompletionist };
  const lengths = game.endless ? [] : lengthsOf(hltb);
  const [picked, setPicked] = useState<LengthKey | null>(null);
  const chosenKey =
    picked && lengths.some((length) => length.key === picked) ? picked : defaultLength(lengths);
  const chosen = lengths.find((length) => length.key === chosenKey) ?? null;

  const playthroughs = useMemo(() => playthroughsOf(game, now), [game, now]);
  const input = useMemo((): ElevationInput | null => {
    if (state === 'unplayed') return null;
    return {
      now,
      endless: game.endless,
      state,
      hltb,
      ratio: pace.ratio,
      playthroughs,
      unlocks: unlocksOf(achievements),
      goal: chosen?.hours ?? null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, now, game, pace.ratio, achievements, playthroughs, chosen?.hours]);
  const drawn = input !== null && (game.totalHours > 0 || liveSince !== null);
  const elevation = useMemo(() => (drawn && input ? buildElevation(input) : null), [drawn, input]);

  // Con varios playthroughs, el titular habla del de ahora (el edificio enseña todos).
  const again = !game.endless && game.iterations.length > 1;
  const [big, second] = headline({
    state: drawn ? state : 'unplayed',
    endless: game.endless,
    hours: again ? (game.iterations.at(-1)?.hours ?? game.totalHours) : game.totalHours,
    again,
    finishedHours: finishedHoursOf(game),
    main: chosen?.hours ?? null,
    ratio: pace.ratio,
    length: chosen?.key,
  });
  // «For you» no repite la estimación cuando la segunda línea ya habla de tu ritmo.
  const paceSaid = second.includes('at your pace');
  const forYouSkip = paceSaid ? ['estimate'] : [];
  const forYou = useGameForYouLines(game.id, forYouSkip);

  // Las cifras, justo bajo el titular.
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
    addedAt: game.addedAt.getTime(),
  }).map((figure) => ({
    key: figure.key,
    label: figure.label,
    value: figure.value,
    format: figure.format,
    sub: figure.sub,
    still: figure.key === 'last' || figure.key === 'since',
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

  // La tabla: las sesiones del playthrough de ahora, con hasta dónde llegó cada una.
  const unlockedBySession = new Map<string, number>();
  for (const entry of unlocked)
    if (entry.sessionId)
      unlockedBySession.set(entry.sessionId, (unlockedBySession.get(entry.sessionId) ?? 0) + 1);
  const reached = useMemo(() => reachedOf(playthroughs), [playthroughs]);
  const current = lastIteration(game.iterations);
  const currentSessions = game.endless || !current ? sessions : current.sessions;
  const rows = recentRows(currentSessions, unlockedBySession, undefined, reached);
  const earlierIterations = again ? game.iterations.slice(0, -1) : [];
  const earlierSessions = earlierIterations.reduce((sum, it) => sum + it.sessions.length, 0);
  const earlierHours = earlierIterations.reduce((sum, it) => sum + it.hours, 0);
  const earlierLine = earlierIterations.length > 0 && (
    <p data-earlier-playthroughs className="mt-1 text-small text-dust">
      {earlierIterations.length === 1
        ? 'Your first time'
        : `${earlierIterations.length} earlier playthroughs`}
      {': '}
      {earlierSessions > 0 ? `${plural(earlierSessions, 'session')}, ` : ''}
      {earlierHours > 0 ? hrs(earlierHours) : 'no hours'}
      {earlierSessions === 0 && earlierHours > 0 ? ', written down by hand' : ''}.{' '}
      <button type="button" onClick={onSeeAllSessions} className={textLinkClass}>
        See them in Sessions
      </button>
    </p>
  );

  // Las duraciones: lo que dice cada botón bajo su cifra.
  const thisTime = elevation ? elevation.hours - elevation.base : 0;
  const subOf = (length: { hours: number }): string =>
    lengthSub({
      now,
      unplayed: !drawn,
      finished: state === 'finished',
      hours: thisTime,
      target: length.hours,
      crossing: crossingOf(playthroughs, length.hours),
      ratio: pace.ratio,
    });

  const { data: games } = useGames();
  const neighbours = useMemo(
    () => (games ? neighboursOf(games, game.id) : { prev: null, next: null }),
    [games, game.id],
  );
  const legend = [
    elevation
      ? elevation.caption
      : 'The dashed outline is its plot, as tall as the length you picked.',
    neighbours.prev || neighbours.next
      ? 'The buildings beside it are the games next to it in your library.'
      : null,
  ]
    .filter(Boolean)
    .join(' ');

  const pickBand = (band: ElevBand): void => {
    const key = floorOf({ at: band.start, precision: 'datetime' });
    if (key) onGoToDay(key);
  };

  const sessionNotes = sessions.filter((session) => session.note?.trim());
  const [sceneRef, sceneFits] = useStickyFits();

  return (
    <div className="flex flex-col">
      <div
        data-overview-grid
        className={cn(
          'grid grid-cols-[minmax(340px,400px)_minmax(0,1fr)] items-start gap-x-8 gap-y-8',
          'min-[1400px]:grid-cols-[minmax(380px,440px)_minmax(0,1fr)_minmax(330px,370px)]',
          'min-[2200px]:grid-cols-[minmax(460px,520px)_minmax(0,1fr)_minmax(390px,440px)] min-[2200px]:gap-x-12',
        )}
      >
        {/* ── Izquierda: cuánto llevas ── */}
        <div
          ref={sceneRef}
          data-overview-street
          className={cn(
            'flex min-w-0 flex-col gap-2.5',
            // Solo con las tres zonas: con el panel debajo, la calle lo pisaría.
            sceneFits &&
              'min-[1400px]:sticky min-[1400px]:top-[calc(var(--detail-sticky,0px)+16px)]',
          )}
        >
          <h2 className="sr-only">How far you are</h2>
          <Scene
            title={game.title}
            coverUrl={game.coverUrl}
            light={light}
            now={now}
            timeFormat={timeFormat}
            elevation={elevation}
            plot={drawn ? undefined : { hltb, hours: chosen?.hours ?? null }}
            chosen={chosen?.key ?? null}
            neighbours={neighbours}
            hot={hot}
            onHot={setHot}
            onPickBand={pickBand}
          />
          {!game.endless && (
            <LengthChooser
              gameId={game.id}
              lengths={lengths}
              chosen={chosen?.key ?? null}
              onChoose={setPicked}
              subOf={subOf}
            />
          )}
          <p data-overview-legend className="text-small text-dust">
            {legend}
          </p>
        </div>

        {/* ── Centro: lo que ha pasado ── */}
        <div data-overview-centre className="flex min-w-0 flex-col gap-3">
          <div>
            <Says headline={big} second={second} rows={[]} tight>
              {liveSince && <LiveLine since={liveSince} />}
            </Says>
          </div>
          <div className="flex flex-col gap-2">
            <PanelFigures items={figures} dense />
            <ControllerLine game={game} />
          </div>
          {hasSessions ? (
            <>
              <RecentRows
                rows={rows}
                total={sessions.length}
                title={game.title}
                timeFormat={timeFormat}
                now={now}
                hot={hot}
                onHot={setHot}
                onSeeAll={onSeeAllSessions}
                after={earlierLine}
              />
              <section
                aria-labelledby="when-you-played-it"
                data-overview-slot="when-you-played-it"
                className="min-w-0"
              >
                <h3
                  id="when-you-played-it"
                  className="mb-0.5 text-[13.5px] font-semibold text-bone"
                >
                  When you played it
                </h3>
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
                    hot={hot}
                    onHot={setHot}
                  />
                ) : (
                  <p className="text-body text-dust">
                    Its sessions were written down by hand, without a time, so they have no day on
                    the calendar.
                  </p>
                )}
              </section>
            </>
          ) : (
            <section
              data-overview-empty
              aria-labelledby="no-sessions"
              className="rounded-md border border-dashed border-line-strong px-5.5 py-5"
            >
              <h3
                id="no-sessions"
                className="font-display text-[22px] leading-[1.1] font-bold text-bone"
              >
                No sessions yet
              </h3>
              <p className="mt-1 max-w-[70ch] text-body text-dust">
                Its first light goes on the first evening you play it. If you played it before
                Afterplay, write those hours down in Edit and they become the base of its building.
              </p>
              <div className="mt-3.5 flex flex-wrap items-center gap-2">{emptyActions}</div>
            </section>
          )}
        </div>

        {/* ── Derecha: lo que haces ── */}
        <aside
          data-working-panel
          aria-label="What you do"
          className={cn(
            'col-span-2 grid min-w-0 grid-cols-2 rounded-md border border-line bg-[rgb(11_15_20/0.82)]',
            'min-[1400px]:col-span-1 min-[1400px]:grid-cols-1',
            '[&>section]:border-line [&>section]:px-4 [&>section]:pt-3.5 [&>section]:pb-4',
            'max-[1399px]:[&>section:nth-child(n+3)]:border-t max-[1399px]:[&>section:nth-child(even)]:border-l',
            'min-[1400px]:[&>section+section]:border-t',
          )}
        >
          <section id="status-form" aria-labelledby="this-playthrough" className="min-w-0">
            <PanelHeading id="this-playthrough">This playthrough</PanelHeading>
            <div className="mb-2.5 empty:hidden">
              <ConcurrentPlaythroughsNotice gameId={game.id} />
            </div>
            {selectedIteration ? (
              <PlaythroughPanel
                game={game}
                selectedIteration={selectedIteration}
                onSelectIteration={onSelectIteration}
                now={now}
              />
            ) : null}
            {game.endless && (
              <div className="mt-3">
                <EndlessBadge />
              </div>
            )}
            <div className="mt-3.5 empty:hidden">
              <InstalledOnPanel gameId={game.id} isEmulated={game.isEmulated} />
            </div>
          </section>

          <section aria-labelledby="your-notes" className="min-w-0">
            <PanelHeading
              id="your-notes"
              link={
                <button type="button" onClick={onOpenNotes} className={textLinkClass}>
                  Open Notes
                </button>
              }
            >
              Your notes
            </PanelHeading>
            <NotesSection notes={game.notes} onEdit={onEditNotes} variant="margin" />
            {sessionNotes.length > 0 && (
              <ul className="mt-3 flex flex-col gap-2.5">
                {sessionNotes.slice(0, SESSION_NOTES_SHOWN).map((session) => (
                  <li key={session.id} className="border-l-2 border-phosphor pl-3">
                    <p className="text-[14px] leading-5 text-bone italic [overflow-wrap:anywhere]">
                      {session.note}
                    </p>
                    <p className="text-micro text-dust">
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
                className={cn(textLinkClass, 'mt-1.5 inline-flex min-h-9 items-center')}
              >
                See all {sessionNotes.length} session notes
              </button>
            )}
          </section>

          <section aria-labelledby="for-you-panel" className="min-w-0">
            <PanelHeading id="for-you-panel">For you</PanelHeading>
            <GameForYouNote gameId={game.id} skip={forYouSkip} inPanel />
            {forYou.length === 0 && (
              <p className="text-small text-dust">
                Nothing to say about it yet. It needs a few more finished games like it.
              </p>
            )}
            <LazyTalkGameEntry gameId={game.id} className="mt-3" />
          </section>

          <section data-panel-ratings className="min-w-0">
            <WhatPeopleSay game={game} inPanel />
          </section>
        </aside>
      </div>

      {/* ── La segunda pantalla: su historia a la izquierda; lo que es el
          juego a la derecha ── */}
      <div
        data-overview-second
        className="mt-14 grid grid-cols-1 items-start gap-x-14 gap-y-12 border-t border-line pt-9 min-[1200px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
      >
        <HistorySection game={game} now={now} />
        <WhatItIs game={game} owned />
      </div>
    </div>
  );
};

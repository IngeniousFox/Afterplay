import { Gamepad2, Keyboard } from 'lucide-react';
import { playDayOf, sessionDayMsOf } from '../../../../../../shared/playDay';
import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { controllerVerdictOf } from '../../../../../../shared/domain/insights/controllerShare';
import type {
  AchievementEntry,
  GameDetail,
  IterationDetail,
  Session,
} from '../../../../../../shared/types';
import type { IterationId } from '../../../../../../shared/entityIds';
import { useDeviceContext } from '../../../../hooks/devices';
import { useGames } from '../../../../hooks/games';
import { useTimeFormat } from '../../../../hooks/settings';
import { useLiveTimer } from '../../../../hooks/useLiveTimer';
import { useNow } from '../../../../hooks/useNow';
import { useDayNow } from '../../../../hooks/useDayNow';
import { useSavesStatus } from '../../../../hooks/saves';
import { lastIteration } from '../../../../lib/iterations';
import { textLinkClass } from '../../../shell/controls';
import { LazyTalkGameEntry } from '../../../talk/LazyTalkGameEntry';
import { Tip, TipBody } from '../../../ui/tip';
import { AchievementsSection } from '../AchievementsSection';
import { ConcurrentPlaythroughsNotice } from '../ConcurrentPlaythroughsNotice';
import { goToSection } from '../sections';
import { EndlessBadge } from '../EndlessBadge';
import { InstalledOnPanel } from '../InstallNotice';
import { NoAchievements } from '../NoAchievements';
import { NotesSection } from '../NotesSection';
import { PlaythroughPanel } from '../PlaythroughPanel';
import { SavesSection } from '../SavesSection';
import { SessionsTab } from '../SessionHistoryList';
import { ThingsAboutIt, WhatItIs, WhatPeopleSay } from './AboutSections';
import { DEFAULT_LIGHT } from './drawing';
import { gameFigures } from './figures';
import { GameForYouNote } from './ForYouNote';
import { useGameForYouLines } from './useGameForYouLines';
import {
  finishedHoursOf,
  noLightsLine,
  playthroughsOf,
  rarestOf,
  stateOfGame,
  timedSessionsOf,
  unlocksOf,
} from './fromGame';
import { GameLights } from './GameLights';
import { HistorySection } from './HistorySection';
import { LastTime } from './LastTime';
import {
  Deferred,
  OverviewGrid,
  PageSection,
  PanelHeading,
  RailCard,
  StreetColumn,
} from './OverviewParts';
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
import { SavesCard } from './SavesCard';
import { Says } from './Says';
import { Scene } from './Scene';
import { handHoursLine, headline, spellsOf, type LengthKey } from './sentences';
import { countedManualHours } from '../../../../../../shared/domain/hours';
import { getGameStatusMeta } from '../../../../lib/gameStatus';
import type { Pace } from './usePlaceData';
import { useGameTower } from './useGameTower';
import { finishKeyOf } from '../../../sessions/tower/towerLights';
import type { DayKey } from '../../../sessions/tower/towerTime';
import { useSettledGameLight } from '../../../sessions/tower/useGameLights';
import { dur, hrs, longDay, plural } from './words';

// LA PÁGINA DE UN JUEGO QUE TIENES, ENTERA (maqueta C, «everything on one
// page»): sin pestañas. La franja de arriba salta a cada parte.
//   · El carril, a la izquierda y a la vista si cabe: lo que no es lista. Su
//     edificio en alzado con las tres duraciones, la partida de ahora, los
//     guardados y lo que costó.
//   · Arriba a la derecha, el titular; bajo él, en una línea, lo que dice la
//     gente y la entrada a Talk; las cifras; y «Last time».
//   · Luego las listas de verdad, una al lado de la otra: los logros enteros
//     con sus filtros | tus notas y sus últimas sesiones (con su nota en la
//     fila y Edit/Delete a la vista) y cuándo lo jugaste.
//   · Debajo, a todo el ancho: todas sus sesiones (sus luces y su diario), los
//     guardados, lo que es (con el arte al final, como siempre), For you y la
//     historia.
// Una sesión se enciende a la vez en el edificio, en la tabla y en el
// calendario (un solo estado, aquí). Lo que vivía en su pestaña (logros,
// sesiones, guardados) se monta después del primer pintado o al acercarse.

/** Cada cuánto avanza la ficha con una sesión en marcha. */
const LIVE_TICK_MS = 30_000;

/** Notas de sesión que se ven en «Your notes» antes de desplegarlas. */
const SESSION_NOTES_SHOWN = 4;

/** Las cifras de lo que costó: van en su tarjeta del carril, no bajo el titular. */
const COST_FIGURES = new Set(['spent', 'perHour']);

/** «Sitting down now, 42m into it.» mientras hay una sesión en marcha. */
const LiveLine = ({ since }: { since: Date }): React.JSX.Element => {
  const seconds = useLiveTimer(since);
  return (
    <p data-elevation-live className="mt-3 text-[15.5px] leading-[23px] text-phosphor-hi">
      Sitting down now, {dur(Math.max(1, seconds))} into it.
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

/**
 * La entrada a Talk, pequeña, al final de la línea de lo que dice la gente:
 * la misma entrada de siempre (con lo que dijo el compañero, si dijo algo),
 * con el botón a tamaño de línea.
 */
export const SmallTalkEntry = ({ gameId }: { gameId: string }): React.JSX.Element => (
  <LazyTalkGameEntry
    gameId={gameId}
    className="flex-row-reverse flex-wrap items-center justify-end gap-3 min-[1180px]:ml-auto [&_button]:h-8 [&_button]:px-3 [&_button]:text-small"
  />
);

/** Las notas de sus sesiones bajo las del juego: cuatro, y el resto desplegando aquí. */
const SessionNotes = ({
  sessions,
  now,
}: {
  sessions: readonly Session[];
  now: number;
}): React.JSX.Element | null => {
  const [open, setOpen] = useState(false);
  const notes = sessions.filter((session) => session.note?.trim());
  if (notes.length === 0) return null;
  const shown = open ? notes : notes.slice(0, SESSION_NOTES_SHOWN);
  return (
    <section aria-labelledby="session-notes" data-session-notes className="mt-5">
      <h3 id="session-notes" className="mb-2 text-small font-semibold text-dust">
        Session notes
        <span className="ml-2 font-normal tabular-nums">{notes.length}</span>
      </h3>
      <ul className="flex flex-col gap-2.5">
        {shown.map((session) => (
          <li key={session.id} className="border-l-2 border-phosphor pl-3">
            <p className="text-[14px] leading-5 whitespace-pre-line text-bone italic [overflow-wrap:anywhere]">
              {session.note}
            </p>
            <p className="text-micro text-dust">
              {session.datePrecision === 'datetime'
                ? `${longDay(sessionDayMsOf(session), now)}, after ${dur(session.durationSec ?? 0)}`
                : longDay(sessionDayMsOf(session), now)}
            </p>
          </li>
        ))}
      </ul>
      {notes.length > SESSION_NOTES_SHOWN && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className={cn(textLinkClass, 'mt-1.5 inline-flex min-h-9 items-center')}
        >
          {open ? 'Show fewer session notes' : `Show all ${notes.length} session notes`}
        </button>
      )}
    </section>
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
  emptyActions,
  writeHoursAction,
  landOn,
  onGoToDay,
  forceAchievements,
  forceSessions,
}: {
  game: GameDetail;
  /** Todas las sesiones, la más nueva primero. */
  sessions: Session[];
  /** Sus logros (undefined mientras se piden). */
  achievements: readonly AchievementEntry[] | undefined;
  pace: Pace;
  liveSince: Date | null;
  selectedIteration: IterationDetail | undefined;
  onSelectIteration: (id: IterationId) => void;
  onEditNotes: () => void;
  /** Las dos acciones de un juego sin sesiones (Play y apuntar horas a mano). */
  emptyActions: React.ReactNode;
  /** Solo apuntar horas a mano: lo que se ofrece a un juego ya terminado o dejado. */
  writeHoursAction?: React.ReactNode;
  /** El día al que se pidió ir: «Its lights» lo elige y lo pone a la vista. */
  landOn: { key: DayKey; at: number } | null;
  /** Ir a ese día en «Its lights». */
  onGoToDay: (key: DayKey) => void;
  /** Montar ya los logros (un aterrizaje en uno de ellos). */
  forceAchievements: boolean;
  /** Montar ya todas las sesiones (un aterrizaje en una de ellas). */
  forceSessions: boolean;
}): React.JSX.Element => {
  const { data: timeFormat = '24h' } = useTimeFormat();
  // El instante en que se abrió la ficha (se remonta por juego): las fechas
  // relativas. Con una sesión en marcha avanza cada 30 s, y con él crecen el
  // edificio, su placa, el titular y «Reached» (BIB-H14: se quedaban en la hora
  // de abrir la ficha mientras el cronómetro corría).
  // Y sin sesión en marcha, al menos cambia de día de juego a las 06:00 con la
  // ficha abierta («Played today», «Started …, N days ago»).
  const liveNow = useNow(liveSince !== null, LIVE_TICK_MS);
  const dayNow = useDayNow('play');
  const now = Math.max(liveNow, dayNow);
  // La sesión encendida en las tres vistas (edificio, tabla y calendario).
  const [hot, setHot] = useState<string | null>(null);
  const { data: savesStatus } = useSavesStatus();

  const hasSessions = sessions.length > 0;
  const tower = useGameTower(game.id, sessions, achievements, now);
  // «Hoy» es el piso de ahora (de 06:00 a 06:00, `shared/playDay`), como las luces.
  const today = useMemo(() => playDayOf(now), [now]);
  const light = useSettledGameLight(game.id, game.coverUrl);
  const floorOf = (day: NamedDay | null | undefined): DayKey | null =>
    floorOfNamedDay(day, tower.days);
  // El cartel «Finished» va al día de calendario del final, como en Sessions y
  // en Stats (P3-H5, `finishKeyOf`); y solo si el juego tiene ese piso.
  const firstDay = tower.days[0]?.key;
  const lastDay = tower.days.at(-1)?.key;
  const finishedKeys = new Set(
    game.stateHistory
      .map((event) => finishKeyOf(event))
      .filter(
        (key): key is DayKey =>
          key !== null &&
          firstDay !== undefined &&
          lastDay !== undefined &&
          key >= firstDay &&
          key <= lastDay,
      ),
  );
  // Las horas escritas a mano (y las sesiones sin hora): la base del edificio.
  // REC-H3: un juego sin sesiones y con horas a mano seguía «Not started yet»
  // y sin edificio; ahora esas horas cuentan como haber jugado.
  const handHours = game.iterations.reduce(
    (sum, iteration) => sum + countedManualHours(iteration.manualTotalPlayed),
    0,
  );
  const state = stateOfGame(game, hasSessions || handHours > 0);
  const statusMeta = getGameStatusMeta(game.currentState);
  const ended = state === 'finished' || state === 'dropped' || state === 'resting';
  const unlocked = achievements?.filter((entry) => entry.unlockedAt !== null) ?? [];

  // Las duraciones y cuál se eligió (vista de esta ficha: no se guarda).
  const hltb = { main: game.hltbMain, extras: game.hltbMainExtras, full: game.hltbCompletionist };
  const lengths = game.endless ? [] : lengthsOf(hltb);
  const [picked, setPicked] = useState<LengthKey | null>(null);
  const chosenKey =
    picked && lengths.some((length) => length.key === picked) ? picked : defaultLength(lengths);
  const chosen = lengths.find((length) => length.key === chosenKey) ?? null;

  const { thisDeviceId } = useDeviceContext();
  const playthroughs = useMemo(
    () => playthroughsOf(game, now, thisDeviceId),
    [game, now, thisDeviceId],
  );
  // Lo que lleva la sentada en marcha: totalHours solo suma sesiones cerradas.
  const liveHoursOf = (playthroughId?: string): number =>
    playthroughs
      .filter((playthrough) => playthroughId === undefined || playthrough.id === playthroughId)
      .flatMap((playthrough) => playthrough.sessions)
      .filter((session) => session.live)
      .reduce((sum, session) => sum + session.seconds / 3600, 0);
  const totalHours = game.totalHours + liveHoursOf();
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
  const drawn = input !== null && (totalHours > 0 || liveSince !== null);
  const elevation = useMemo(() => (drawn && input ? buildElevation(input) : null), [drawn, input]);

  // Con varios playthroughs, el titular habla del de ahora (el edificio enseña todos).
  const again = !game.endless && game.iterations.length > 1;
  const newest = game.iterations.at(-1);
  const [big, second] = headline({
    // Sin horas, el estado tal cual (REC-H2): «Finished, with no hours
    // recorded.», no «Not started yet.».
    state,
    endless: game.endless,
    hours: again && newest ? newest.hours + liveHoursOf(newest.id) : totalHours,
    again,
    finishedHours: finishedHoursOf(game),
    main: chosen?.hours ?? null,
    ratio: pace.ratio,
    length: chosen?.key,
  });
  const handLine = handHoursLine(totalHours, handHours);
  // «For you» no repite la estimación cuando la segunda línea ya habla de tu ritmo.
  const paceSaid = second.includes('at your pace');
  const forYouSkip = paceSaid ? ['estimate'] : [];
  const forYou = useGameForYouLines(game.id, forYouSkip);

  const seeSessions = (): void => goToSection('sessions');
  const seeAchievements = (): void => goToSection('achievements');

  // Las cifras, justo bajo el titular; las de lo que costó, en su tarjeta.
  const timed = timedSessionsOf(game).sort((x, y) => x.start - y.start);
  const sittings = timed.filter((session) => session.seconds >= 120);
  const lastSitting = sittings.at(-1) ?? timed.at(-1);
  const lastKey = lastSitting ? floorOf({ at: lastSitting.start, precision: 'datetime' }) : null;
  const spells = spellsOf(timed);
  const rarest = rarestOf(achievements);
  const figures: FigureItem[] = gameFigures({
    now,
    hours: totalHours,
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
    spent: game.spentBy,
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
        ? { tip: 'See all its sessions', onPress: seeSessions }
        : figure.goes === 'achievements'
          ? { tip: 'See its achievements', onPress: seeAchievements }
          : figure.goes === 'spend'
            ? { spendGameId: game.id }
            : figure.goes === 'day' && lastKey
              ? { tip: 'Open that day in its lights', onPress: () => onGoToDay(lastKey) }
              : undefined,
  }));
  const headFigures = figures.filter((figure) => !COST_FIGURES.has(figure.key));
  const costFigures = figures.filter((figure) => COST_FIGURES.has(figure.key));

  // La tabla: las sesiones del playthrough de ahora, con hasta dónde llegó cada una.
  const unlockedBySession = new Map<string, number>();
  for (const entry of unlocked)
    if (entry.sessionId)
      unlockedBySession.set(entry.sessionId, (unlockedBySession.get(entry.sessionId) ?? 0) + 1);
  const reached = useMemo(() => reachedOf(playthroughs), [playthroughs]);
  const current = lastIteration(game.iterations);
  const currentSessions = game.endless || !current ? sessions : current.sessions;
  const clock = { thisDeviceId, now };
  const rows = recentRows(currentSessions, unlockedBySession, undefined, reached, clock);
  // «Last time»: la sesión más nueva de todas, sea del playthrough que sea.
  const lastRow = recentRows(sessions, unlockedBySession, 1, reached, clock)[0] ?? null;
  const lastRowKey =
    lastRow && lastRow.timed ? floorOf({ at: lastRow.start, precision: 'datetime' }) : null;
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
      {earlierSessions > 0 && (
        <button type="button" onClick={seeSessions} className={textLinkClass}>
          See them in its sessions
        </button>
      )}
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

  const achievementCount =
    achievements && achievements.length > 0 ? `${unlocked.length} of ${achievements.length}` : null;

  // Sin sesiones: la tarjeta de arriba a la derecha dice cómo empieza, con su acción.
  const emptyCard = (
    <RailCard
      id="no-sessions"
      title={ended ? 'No sessions recorded' : 'No sessions yet'}
      data-overview-empty=""
    >
      {!ended && (
        <p className="font-display text-[26px] leading-[1.05] font-bold text-bone">
          Nothing built yet
        </p>
      )}
      <p className="mt-1.5 max-w-[70ch] text-body text-dust">
        {ended
          ? `It is ${statusMeta.label} without any time measured here. `
          : 'Its first light goes on the first evening you play it. '}
        {handHours > 0
          ? `The ${hrs(handHours)} you wrote down by hand are the hatched base of its building.`
          : 'If you played it before Afterplay, write those hours down in Edit and they become the base of its building.'}
      </p>
      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        {/* REC-H2: un juego ya terminado o dejado no ofrece «Play» como si
            no hubiera empezado; solo apuntar sus horas. */}
        {ended ? (writeHoursAction ?? emptyActions) : emptyActions}
      </div>
    </RailCard>
  );

  return (
    <div className="flex flex-col">
      <OverviewGrid>
        {/* ── El carril: lo que no es lista ── */}
        <StreetColumn
          label="How far you are"
          street={
            <>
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
            </>
          }
        >
          <div id="status-form" className="scroll-mt-[calc(var(--detail-sticky,0px)+16px)]">
            <RailCard id="this-playthrough" title="This playthrough" data-working-panel="">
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
            </RailCard>
          </div>
          {savesStatus && <SavesCard gameId={game.id} />}
          {costFigures.length > 0 && (
            <RailCard id="what-it-cost" title="What it cost" data-cost-card="">
              <PanelFigures items={costFigures} dense />
            </RailCard>
          )}
        </StreetColumn>

        {/* ── La página: el titular, y las listas de verdad ── */}
        <div className="flex min-w-0 flex-col gap-10">
          <div data-overview-centre className="@container/top min-w-0">
            <div className="grid items-start gap-x-8 gap-y-5 @min-[820px]/top:grid-cols-[minmax(0,1fr)_minmax(280px,380px)]">
              <div className="flex min-w-0 flex-col gap-3">
                <Says headline={big} second={second} rows={[]} tight>
                  {handLine && (
                    <p data-hand-hours className="mt-2 text-small text-dust">
                      {handLine}
                    </p>
                  )}
                  {liveSince && <LiveLine since={liveSince} />}
                </Says>
                <WhatPeopleSay game={game}>
                  <SmallTalkEntry gameId={game.id} />
                </WhatPeopleSay>
                <div className="flex flex-col gap-2">
                  <PanelFigures items={headFigures} dense />
                  <ControllerLine game={game} />
                </div>
              </div>
              {lastRow ? (
                <LastTime
                  row={lastRow}
                  now={now}
                  timeFormat={timeFormat}
                  onOpenDay={lastRowKey ? () => onGoToDay(lastRowKey) : null}
                />
              ) : (
                emptyCard
              )}
            </div>
          </div>

          <div className="@container/lists min-w-0">
            <div className="grid items-start gap-x-10 gap-y-12 @min-[860px]/lists:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <PageSection anchor="achievements" title="Achievements" count={achievementCount}>
                <Deferred
                  mode="idle"
                  force={forceAchievements}
                  placeholderClassName="min-h-[420px]"
                >
                  {achievements && achievements.length === 0 ? (
                    <NoAchievements steamAppId={game.steamAppId} />
                  ) : (
                    <AchievementsSection gameId={game.id} />
                  )}
                </Deferred>
              </PageSection>

              <div className="flex min-w-0 flex-col gap-12">
                <PageSection anchor="notes" title="Your notes">
                  <NotesSection notes={game.notes} onEdit={onEditNotes} variant="margin" />
                  <SessionNotes sessions={sessions} now={now} />
                </PageSection>

                {hasSessions && (
                  <div className="flex min-w-0 flex-col gap-8">
                    <RecentRows
                      rows={rows}
                      total={sessions.length}
                      title={game.title}
                      timeFormat={timeFormat}
                      now={now}
                      hot={hot}
                      onHot={setHot}
                      onSeeAll={seeSessions}
                      after={earlierLine}
                    />
                    <section
                      aria-labelledby="when-you-played-it"
                      data-overview-slot="when-you-played-it"
                      className="min-w-0"
                    >
                      <PanelHeading id="when-you-played-it">When you played it</PanelHeading>
                      {tower.spells.length > 0 ? (
                        <GameLights
                          now={now}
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
                        <p className="text-body text-dust">{noLightsLine(sessions)}</p>
                      )}
                    </section>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </OverviewGrid>

      {/* ── A todo el ancho: todas sus sesiones, sus guardados, lo que es, For
          you y su historia ── */}
      <div
        data-overview-second
        className="mt-16 flex flex-col gap-16 border-t border-line pt-10 [&>section+section]:border-t [&>section+section]:border-line [&>section+section]:pt-10"
      >
        {hasSessions && (
          <PageSection anchor="sessions" title="Sessions" count={String(sessions.length)}>
            <Deferred
              mode="near"
              force={forceSessions || landOn !== null}
              placeholderClassName="min-h-[640px]"
            >
              <SessionsTab gameId={game.id} iterations={game.iterations} landOn={landOn} />
            </Deferred>
          </PageSection>
        )}

        {savesStatus && (
          <PageSection anchor="saves" title="Saves">
            <Deferred mode="near" placeholderClassName="min-h-[280px]">
              {/* PARTIDAS-GUARDADAS.md §10.4 — el único sitio de la app desde
                  el que se restaura una partida. No hay restauración automática. */}
              <SavesSection
                gameId={game.id}
                gameTitle={game.title}
                runningHere={liveSince !== null}
              />
            </Deferred>
          </PageSection>
        )}

        <PageSection anchor="about" title="About">
          <div className="flex flex-col gap-10">
            <WhatItIs game={game} owned wide titled={false} />
            <ThingsAboutIt gameId={game.id} />
          </div>
        </PageSection>

        <PageSection anchor="for-you" title="For you">
          <GameForYouNote gameId={game.id} skip={forYouSkip} inPanel />
          {forYou.length === 0 && (
            <p className="text-body text-dust">
              Nothing to say about it yet. It needs a few more finished games like it.
            </p>
          )}
        </PageSection>

        <HistorySection game={game} now={now} />
      </div>
    </div>
  );
};

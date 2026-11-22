import { ArrowRight, CalendarSearch, Gamepad2, Loader2, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { startOfDayMs } from '../../../shared/dateMath';
import { EMPTY_SESSIONS_SUMMARY } from '../../../shared/domain/sessionsSummary';
import { momentsBySession } from '../../../shared/memory/moments';
import type { SessionUnlock, SessionWithGame } from '../../../shared/types';
import type { SessionId } from '../../../shared/entityIds';
import { ActivityCalendar } from '../components/sessions/ActivityCalendar';
import { DeleteSessionDialog } from '../components/sessions/DeleteSessionDialog';
import { JournalDay, type DayBeaten, type JournalDayData } from '../components/sessions/JournalDay';
import { JournalFilterBar } from '../components/sessions/JournalFilterBar';
import {
  journalFilter,
  periodLabel,
  periodRange,
  periodTitle,
  startOfMonth,
  useJournalParams,
} from '../components/sessions/journalFilters';
import { MonthStoryCard } from '../components/sessions/MonthStoryCard';
import { PendingSessionsSection } from '../components/sessions/PendingSessionsSection';
import { PeriodInsights } from '../components/sessions/PeriodInsights';
import { PeriodSummary } from '../components/sessions/PeriodSummary';
import { SessionsHero } from '../components/sessions/SessionsHero';
import { GlowText, ScanLines, Stagger } from '../components/fx';
import { buttonSize, secondaryButtonClass } from '../components/shell/controls';
import { useSessionUnlocks } from '../hooks/achievements';
import { useDeviceContext } from '../hooks/devices';
import { useGames } from '../hooks/games';
import { useMemories } from '../hooks/memories';
import {
  useOpenSessions,
  usePendingSessions,
  useSessionsJournal,
  useSessionsSummary,
} from '../hooks/sessions';
import { useStateEvents } from '../hooks/stateEvents';
import { useNearViewport } from '../hooks/useNearViewport';
import { requestAchievementFlash } from '../lib/achievementFlash';
import { formatDateOnly, formatHours, pluralize } from '../lib/format';
import { getSessionGroup } from '../lib/sessionGroups';

// Sesiones por tramo del diario: al menos estas y siempre el día entero.
const JOURNAL_CHUNK = 40;
const NO_SESSIONS: SessionWithGame[] = [];

// Entrada escalonada de los bloques de la pantalla, la misma de Home.
const enter = (index: number): React.CSSProperties => ({
  animationDelay: `${Math.min(index, 5) * 40}ms`,
});

// Las sesiones (más reciente primero) en días. Con hora o con día, por día
// local; una manual con precisión de mes o año forma su propio "día" con la
// fecha que se sabe, sin inventar un número de día.
const groupDays = (sessions: readonly SessionWithGame[], currentYear: number): JournalDayData[] => {
  const days: JournalDayData[] = [];
  for (const session of sessions) {
    const date = session.startedAt;
    const precision = session.datePrecision;
    const coarse = precision === 'datetime' || precision === 'day' ? null : precision;
    const key =
      coarse === null
        ? `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
        : `${coarse}-${formatDateOnly(date, coarse)}`;
    const last = days.at(-1);
    if (last && last.key === key) {
      last.sessions.push(session);
      continue;
    }
    days.push(
      coarse === null
        ? {
            key,
            dayStart: new Date(date.getFullYear(), date.getMonth(), date.getDate()),
            weekday: date.toLocaleDateString('en-US', { weekday: 'long' }),
            dayNumber: String(date.getDate()),
            caption: date.toLocaleDateString('en-US', {
              month: 'long',
              ...(date.getFullYear() === currentYear ? {} : { year: 'numeric' }),
            }),
            sessions: [session],
          }
        : {
            key,
            dayStart: null,
            weekday: null,
            dayNumber: null,
            caption: formatDateOnly(date, coarse),
            sessions: [session],
          },
    );
  }
  return days;
};

// LA PESTAÑA SESSIONS: el diario de juego de la app.
//
// · Cabecera viva: la sesión en marcha (o la última) y, al lado, el marcador
//   del periodo elegido.
// · Filtros en la URL (journalFilters.ts): periodo, juego, dispositivo y día.
// · El diario por días (JournalDay), a tramos que se cargan al acercarse al
//   final; cada tramo trae días enteros (sessions:getJournal).
// · Al lado, el calendario del mes (con su propio rango: nunca la historia
//   entera) y los insights del periodo.
// · Se mantiene todo lo de antes: la bandeja de pendientes con Assign, borrar,
//   las notas, las sesiones en directo de otros PCs y la tarjeta del mes.
export const Sessions = (): React.JSX.Element => {
  const navigate = useNavigate();
  const params = useJournalParams();
  const { gameId, deviceId, period, day, update } = params;

  // "Hoy" estable durante el día: los rangos (y con ellos las claves de las
  // consultas) no cambian en cada render.
  const todayMs = startOfDayMs(new Date());
  const journal = useMemo(
    () => journalFilter({ gameId, deviceId, period, day }, new Date(todayMs)),
    [gameId, deviceId, period, day, todayMs],
  );
  const periodFilter = useMemo(
    () => ({ gameId, deviceId, ...periodRange(period, new Date(todayMs)) }),
    [gameId, deviceId, period, todayMs],
  );

  // El mes del calendario: el del día elegido o el actual. Si el día de la URL
  // cambia a otro mes, el calendario lo sigue ("estado ajustado en render").
  const [month, setMonth] = useState(() => startOfMonth(day ?? new Date(todayMs)));
  const [seenDay, setSeenDay] = useState(day);
  if (day !== seenDay) {
    setSeenDay(day);
    if (day && startOfMonth(day).getTime() !== month.getTime()) setMonth(startOfMonth(day));
  }
  const calendarFilter = useMemo(
    () => ({
      gameId,
      deviceId,
      from: month,
      to: new Date(month.getFullYear(), month.getMonth() + 1, 1),
    }),
    [gameId, deviceId, month],
  );

  const journalQuery = useSessionsJournal(journal, JOURNAL_CHUNK);
  const { data: summary = EMPTY_SESSIONS_SUMMARY } = useSessionsSummary(periodFilter);
  const calendarQuery = useSessionsSummary(calendarFilter);
  const { data: openSessions = NO_SESSIONS } = useOpenSessions();
  const { data: pending = [] } = usePendingSessions();
  const { data: games = [] } = useGames();
  const { devices, hasSeveral, thisDeviceId } = useDeviceContext();
  const { data: memories = [] } = useMemories();
  const { data: stateEvents = [] } = useStateEvents();
  const { data: sessionUnlocks = [] } = useSessionUnlocks();

  const pages = journalQuery.data?.pages;
  const items = useMemo(() => pages?.flatMap((page) => page.items) ?? NO_SESSIONS, [pages]);
  const momentsIndex = useMemo(
    () => momentsBySession(pages?.flatMap((page) => page.moments) ?? []),
    [pages],
  );
  const total = pages?.[0]?.total ?? 0;

  const recapByMonth = useMemo(
    () =>
      new Map(
        memories
          .filter((memory) => memory.scopeType === 'month')
          .map((memory) => [memory.scopeKey, memory]),
      ),
    [memories],
  );

  // Los trofeos de cada sesión, de UNA consulta global, indexados por sesión.
  const unlocksBySession = useMemo(() => {
    const map = new Map<SessionId, SessionUnlock[]>();
    for (const unlock of sessionUnlocks) {
      const list = map.get(unlock.sessionId) ?? [];
      list.push(unlock);
      map.set(unlock.sessionId, list);
    }
    return map;
  }, [sessionUnlocks]);

  const gamesById = useMemo(() => new Map(games.map((game) => [game.id, game])), [games]);
  const selectedGame = gameId === null ? null : (gamesById.get(gameId) ?? null);

  // Juegos terminados por día (eventos «completed» con día de verdad), para
  // los momentos del diario. Con filtro de juego, solo los de ese juego.
  const beatenByDay = useMemo(() => {
    const map = new Map<number, DayBeaten[]>();
    for (const event of stateEvents) {
      if (event.type !== 'completed') continue;
      if (event.datePrecision !== 'day' && event.datePrecision !== 'datetime') continue;
      if (gameId !== null && event.gameId !== gameId) continue;
      const key = startOfDayMs(event.occurredAt);
      const list = map.get(key) ?? [];
      if (list.some((entry) => entry.gameId === event.gameId)) continue;
      list.push({
        gameId: event.gameId,
        gameTitle: gamesById.get(event.gameId)?.title ?? 'a game',
      });
      map.set(key, list);
    }
    return map;
  }, [stateEvents, gameId, gamesById]);

  const currentYear = new Date(todayMs).getFullYear();
  // Los días agrupados por tramo (Today, This Week, Last Month, October…),
  // con la tarjeta del recap en los meses cerrados.
  const sections = useMemo(() => {
    const now = new Date();
    const result: { label: string; monthScopeKey: string | null; days: JournalDayData[] }[] = [];
    for (const journalDay of groupDays(items, currentYear)) {
      const bucket = getSessionGroup(journalDay.sessions[0].startedAt, now);
      const last = result.at(-1);
      if (last && last.label === bucket.label) last.days.push(journalDay);
      else result.push({ ...bucket, days: [journalDay] });
    }
    return result;
  }, [items, currentYear]);

  // La cabecera viva: una sesión en marcha que encaje con los filtros (la de
  // este PC antes que la de otro) o, si no, la más reciente del diario.
  const liveSession =
    openSessions
      .filter((session) => gameId === null || session.gameId === gameId)
      .filter((session) => deviceId === null || session.deviceId === deviceId)
      .sort(
        (a, b) => Number(b.deviceId === thisDeviceId) - Number(a.deviceId === thisDeviceId),
      )[0] ?? null;
  const heroSession = liveSession ?? items[0] ?? null;

  // Carga progresiva: el siguiente tramo se pide al acercarse al final.
  const { observe: observeEnd, near: nearEnd } = useNearViewport();
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = journalQuery;
  useEffect(() => {
    if (nearEnd && hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [nearEnd, hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Cambiar de filtro lleva arriba: el diario nuevo empieza por su principio.
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [gameId, deviceId, period]);

  const [pendingDelete, setPendingDelete] = useState<SessionWithGame | null>(null);

  const hasFilters = gameId !== null || deviceId !== null || period !== 'all' || day !== null;
  const longestSessionId = summary.longest?.sessionId ?? null;
  const maxDurationSec = summary.longest?.durationSec ?? 0;

  const caption = periodLabel(period, new Date(todayMs));
  // Ni una sesión en toda la historia: en vez de un tablero a ceros, una sola
  // bienvenida (los filtros no aplican; todavía no hay nada que filtrar).
  const noHistory = !journalQuery.isLoading && !journalQuery.isError && !hasFilters && total === 0;

  // Elegir un día en el calendario lleva al diario, que ya es solo ese día.
  const diaryRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (day === null) return;
    const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    diaryRef.current?.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
  }, [day]);

  const calendar = (
    <ActivityCalendar
      month={month}
      days={calendarQuery.data?.days ?? []}
      loading={calendarQuery.isLoading}
      selectedDay={day}
      onSelectDay={(next) => update({ day: next })}
      onMonthChange={setMonth}
    />
  );

  const diary = journalQuery.isLoading ? (
    <p className="text-body text-dust">Loading sessions…</p>
  ) : journalQuery.isError ? (
    <div className="flex flex-col items-start gap-3">
      <p className="text-body text-live">
        Something went wrong loading your sessions. Try again in a moment.
      </p>
      <button
        type="button"
        onClick={() => void journalQuery.refetch()}
        className={cn(secondaryButtonClass, buttonSize.md)}
      >
        <RefreshCw aria-hidden size={14} />
        Try again
      </button>
    </div>
  ) : total === 0 ? (
    <div className="flex flex-col items-center justify-center gap-3 rounded-md border border-dashed border-line-strong px-6 py-16 text-center">
      <CalendarSearch aria-hidden size={28} strokeWidth={1.5} className="text-dust/70" />
      <p className="text-lead font-semibold text-bone">
        {hasFilters ? 'Nothing here for these filters' : 'No sessions yet'}
      </p>
      <p className="max-w-md text-small text-dust">
        {hasFilters
          ? 'Try another period, game or device, or clear the filters to see your whole diary.'
          : selectedGame
            ? 'Sessions you play (or log manually) for this game will show up here.'
            : 'Play a game with the watcher running, or log one manually, to see it here.'}
      </p>
      {hasFilters && (
        <button
          type="button"
          onClick={() => update({ game: null, device: null, period: 'all', day: null })}
          className={cn(secondaryButtonClass, buttonSize.md, 'mt-1')}
        >
          Clear filters
        </button>
      )}
    </div>
  ) : (
    <div className="flex flex-col gap-9">
      {sections.map((section, sectionIndex) => {
        const sectionSeconds = section.days.reduce(
          (sum, journalDay) =>
            sum +
            journalDay.sessions.reduce(
              (daySum, session) =>
                session.endedAt !== null ? daySum + (session.durationSec ?? 0) : daySum,
              0,
            ),
          0,
        );
        const sessionsInSection = section.days.reduce(
          (sum, journalDay) => sum + journalDay.sessions.length,
          0,
        );
        // La tarjeta del recap, solo en el diario global y en meses cerrados.
        const recap =
          gameId === null && deviceId === null && section.monthScopeKey !== null
            ? recapByMonth.get(section.monthScopeKey)
            : undefined;
        return (
          <section
            key={`${section.label}-${sectionIndex}`}
            aria-label={section.label}
            className="flex flex-col gap-5"
          >
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-line pb-2">
              <h2 className="font-display text-title font-bold text-bone">{section.label}</h2>
              <span className="text-small text-dust tabular-nums">
                {pluralize(sessionsInSection, 'session')}
                {sectionSeconds > 0 && ` · ${formatHours(sectionSeconds / 3600)}`}
              </span>
            </div>
            {recap && (
              <MonthStoryCard
                recap={recap}
                onOpen={() => navigate(`/stats?view=journey&month=${section.monthScopeKey}`)}
              />
            )}
            <Stagger step={50} max={6} className="flex flex-col gap-8">
              {section.days.map((journalDay) => (
                <JournalDay
                  key={journalDay.key}
                  day={journalDay}
                  moments={momentsIndex}
                  unlocks={unlocksBySession}
                  beaten={
                    journalDay.dayStart
                      ? (beatenByDay.get(journalDay.dayStart.getTime()) ?? [])
                      : []
                  }
                  maxDurationSec={maxDurationSec}
                  longestSessionId={longestSessionId}
                  // Cada trofeo es un enlace: se pide el parpadeo ANTES de
                  // navegar; la ficha lee el pendiente al montar.
                  onOpenAchievement={(session, achievementId) => {
                    requestAchievementFlash(achievementId);
                    navigate(`/games/${session.gameId}`);
                  }}
                  onDelete={setPendingDelete}
                />
              ))}
            </Stagger>
          </section>
        );
      })}

      <div ref={observeEnd} className="flex min-h-10 items-center justify-center">
        {hasNextPage ? (
          <button
            type="button"
            disabled={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
            className={cn(secondaryButtonClass, buttonSize.md)}
          >
            {isFetchingNextPage && <Loader2 aria-hidden size={14} className="animate-spin" />}
            {isFetchingNextPage ? 'Loading older days…' : 'Show older days'}
          </button>
        ) : (
          <span className="text-small text-dust">
            {total > 0 && `That's all · ${pluralize(total, 'session')}`}
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div ref={scrollRef} className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-[2400px] flex-col gap-6 px-7 pt-5 pb-12">
        <header
          className="flex animate-screen-in flex-wrap items-end justify-between gap-x-6 gap-y-3"
          style={enter(0)}
        >
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 className="font-display text-page font-bold text-bone">
              {selectedGame ? selectedGame.title : 'Sessions'}
            </h1>
            <span className="text-small text-dust">
              {selectedGame
                ? `${formatHours(selectedGame.totalHours)} played in total`
                : 'Your play diary'}
            </span>
          </div>
          {selectedGame && (
            <div className="flex flex-none flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => navigate(`/games/${selectedGame.id}`)}
                className={cn(secondaryButtonClass, buttonSize.md)}
              >
                Open game
                <ArrowRight aria-hidden size={15} />
              </button>
              <button
                type="button"
                onClick={() => update({ game: null })}
                className={cn(secondaryButtonClass, buttonSize.md)}
              >
                All sessions
              </button>
            </div>
          )}
        </header>

        <div className="animate-screen-in" style={enter(1)}>
          <JournalFilterBar
            period={period}
            onPeriodChange={(next) => update({ period: next, day: null })}
            games={games}
            selectedGame={selectedGame}
            onGameChange={(next) => update({ game: next })}
            devices={hasSeveral ? devices : []}
            deviceId={deviceId}
            onDeviceChange={(next) => update({ device: next })}
            day={day}
            onClearDay={() => update({ day: null })}
          />
        </div>

        {/* Bandeja de sesiones de emulador sin asignar (EMULADORES.md §6) —
            solo en la vista global: una pendiente no pertenece a ningún juego
            todavía. */}
        {gameId === null && (
          <div
            className={cn('animate-screen-in', pending.length === 0 && 'hidden')}
            style={enter(2)}
          >
            <PendingSessionsSection />
          </div>
        )}

        {noHistory ? (
          <div className="relative isolate flex min-h-96 animate-screen-in flex-col items-center justify-center gap-3 overflow-hidden rounded-md border border-dashed border-line-strong bg-panel/60 px-8 py-16 text-center">
            <ScanLines className="-z-10 opacity-70" />
            <span
              aria-hidden
              className="absolute top-1/2 left-1/2 -z-10 size-96 -translate-1/2 rounded-full bg-phosphor/6 blur-3xl"
            />
            <Gamepad2 aria-hidden size={40} strokeWidth={1.3} className="text-phosphor" />
            <GlowText as="h2" tone="bone" className="font-display text-page font-bold text-bone">
              Your diary starts with your first session
            </GlowText>
            <p className="max-w-lg text-body text-dust">
              {selectedGame
                ? 'Sessions you play (or log manually) for this game will show up here.'
                : 'Play a game with the watcher running, or log one manually. Afterplay writes each session here: when, for how long, on which PC and what happened.'}
            </p>
          </div>
        ) : (
          <>
            <div
              className="grid animate-screen-in gap-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]"
              style={enter(3)}
            >
              {heroSession ? (
                <SessionsHero
                  session={heroSession}
                  heroUrl={gamesById.get(heroSession.gameId)?.heroUrl ?? null}
                />
              ) : (
                <div className="flex min-h-64 flex-col items-start justify-center gap-2 rounded-md border border-dashed border-line-strong bg-panel/50 px-8 py-8">
                  <CalendarSearch
                    aria-hidden
                    size={30}
                    strokeWidth={1.4}
                    className="text-phosphor/70"
                  />
                  <p className="font-display text-title font-bold text-bone">
                    No session in this view
                  </p>
                  <p className="max-w-md text-small text-dust">
                    Try another period, game or device to bring your sessions back.
                  </p>
                </div>
              )}
              <PeriodSummary title={periodTitle[period]} caption={caption} summary={summary} />
            </div>

            {/* Los insights del periodo y, hasta xl, el calendario a su lado. */}
            <div className="animate-screen-in" style={enter(4)}>
              <PeriodInsights
                summary={summary}
                leading={<div className="xl:hidden">{calendar}</div>}
              />
            </div>

            {/* El diario y, desde xl, el calendario pegado a su lado mientras
                se baja: siempre a mano para saltar a un día. */}
            <div
              className="grid animate-screen-in gap-x-8 gap-y-6 xl:grid-cols-[minmax(0,1fr)_23rem] 2xl:grid-cols-[minmax(0,1fr)_26rem]"
              style={enter(5)}
            >
              <div ref={diaryRef} className="min-w-0 scroll-mt-5">
                {diary}
              </div>
              <aside aria-label="Calendar" className="hidden xl:block">
                <div className="sticky top-5">{calendar}</div>
              </aside>
            </div>
          </>
        )}
      </div>

      <DeleteSessionDialog
        session={
          pendingDelete
            ? {
                id: pendingDelete.id,
                label: `${pendingDelete.gameTitle} — ${pendingDelete.startedAt.toLocaleDateString(
                  'en-US',
                  { month: 'short', day: 'numeric', year: 'numeric' },
                )} · ${formatHours((pendingDelete.durationSec ?? 0) / 3600)}`,
              }
            : null
        }
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
};

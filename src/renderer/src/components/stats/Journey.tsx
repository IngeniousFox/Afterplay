import { Route } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import type { JourneyEntrySummary } from '../../../../shared/domain/journeyEntries';
import { groupEntriesByYearMonth, YEAR_ONLY_MONTH } from '../../../../shared/domain/journeyEntries';
import { playDayOf } from '../../../../shared/playDay';
import { EMPTY_SESSION_STATS } from '../../../../shared/domain/sessionStats';
import type { PlayedFigures, StatsYear } from '../../../../shared/domain/statsTotals';
import { formatMoneyTotals } from '../../../../shared/format';
import type {
  JourneyMonth,
  JourneyTimeline,
  JourneyYearOnly,
} from '../../../../shared/memory/journeyMonths';
import { isRecapV6 } from '../../../../shared/memory/payload';
import type { GeneratedMemorySummary } from '../../../../shared/types';
import type { GameId } from '../../../../shared/entityIds';
import { useGames } from '../../hooks/games';
import { useMemories } from '../../hooks/memories';
import { useDayNow } from '../../hooks/useDayNow';
import { useJourneyEntries, useJourneyTimeline, useSessionStats } from '../../hooks/stats';
import { useSpendEvents } from '../../hooks/spend';
import { useStateEvents } from '../../hooks/stateEvents';
import { formatHours } from '../../lib/format';
import {
  finishedGamesIn,
  gamesPlayedIn,
  notLinkedNote,
  playedIn,
  spentIn,
} from '../../lib/statsTotals';
import { getGameStatusMeta } from '../../lib/gameStatus';
import { navigateJourney } from '../../lib/journeyNavigation';
import { revealClass, revealStyle } from '../../lib/styles';
import { cn } from '../../lib/utils';
import { chartGroup, growX, useInView } from '../fx/chart';
import { monthLong, monthNodeKey, plural, scopeKeyFor } from './journey/format';
import { GameFilterChip } from './journey/GameFollow';
import { JourneyIndex, type IndexYear } from './journey/JourneyIndex';
import { LiveMonth, MonthPage, QuietMonthRow, YearOnlyRow } from './journey/MonthPages';
import { useGameArt } from './journey/useGameArt';
import { YearCover } from './journey/RecapBlocks';
import { ShareButton } from './journey/ShareCard';

// La otra vista de Stats: no cifras, sino el recorrido. Cada mes es una PÁGINA
// (J2): mosaico de portadas según las horas, su recap (v6 completo o v5 con lo
// que tenga), las viñetas de cada juego, la línea de eventos en chips y las
// cifras del mes. Los meses tranquilos (solo logros o una compra) son una
// línea fina desplegable (J3); el mes en curso, una página viva arriba (J7);
// cada año abre con su portada (J4); el margen derecho es una tira de calor
// con un mes por celda y la cinta de eras (J5); `?follow=<id>` sigue a un solo
// juego (J6) y cada página se puede guardar como imagen (J9).
//
// Las carátulas siguen siendo playthroughs colocados por su fecha de FIN (un
// playthrough de diciembre a marzo se recuerda como "el de marzo"); los
// hechos del mes (compras, logros, eventos) llegan aparte, de los mismos
// datos que los recaps (stats:getJourneyTimeline).

// El año como hito: llega apagado y se enciende (parpadeo de tubo y bloom)
// la primera vez que entra en vista al bajar; la regla de al lado se
// extiende a la vez. Una sola vez por año. Reduced motion: encendido fijo.
const YearMilestone = ({
  year,
  games,
  hours,
}: {
  year: number;
  games: number;
  hours: number;
}): React.JSX.Element => {
  const { observe, inView } = useInView();
  return (
    <div
      ref={observe}
      data-inview={inView || undefined}
      className={cn('mb-4 flex items-baseline gap-4', chartGroup)}
    >
      <span
        className={cn(
          'afterplay-journey-year font-display text-[84px] leading-[0.9] font-bold text-bone tabular-nums',
          'opacity-30 transition-[opacity,text-shadow] duration-500 motion-reduce:opacity-100',
          'group-data-inview/chart:opacity-100 group-data-inview/chart:animate-glow-flicker motion-reduce:animate-none',
          'group-data-inview/chart:[text-shadow:0_0_1px_rgb(255_179_71/0.4),0_0_26px_rgb(255_179_71/0.3)]',
        )}
      >
        {year}
      </span>
      {games > 0 && (
        <span className="text-small text-dust tabular-nums">
          <strong className="font-semibold text-bone">
            {games} {games === 1 ? 'game' : 'games'}
          </strong>
          {hours > 0 && <>, {formatHours(hours)}</>}
        </span>
      )}
      <span
        className={cn(
          'h-px min-w-8 flex-1 self-center bg-[linear-gradient(90deg,var(--color-phosphor),var(--color-line)_45%)]',
          growX,
        )}
        style={{ animationDelay: '220ms' }}
      />
    </div>
  );
};

type JourneyProps = {
  onOpenGame: (gameId: GameId) => void;
  // Hueco de la cabecera fija de Stats donde van las tres cifras globales.
  headerSlot?: HTMLElement | null;
};

// Un mes del recorrido. `page` = página completa (tiene carátulas o
// capítulo); `quiet` = solo logros o compras.
type MonthBlock = {
  kind: 'page' | 'quiet';
  year: number;
  month: number;
  nodeKey: string;
  scopeKey: string;
  entries: JourneyEntrySummary[];
  facts: JourneyMonth | null;
};

// What the year holds that is dated by the year alone (2026-12-02).
type YearOnly = { facts: JourneyYearOnly | null; entries: JourneyEntrySummary[] };

type YearBlock = { year: number; months: MonthBlock[]; yearOnly: YearOnly | null };

// Alto aproximado de una página de mes para el hueco de content-visibility.
// No tiene que acertar: en cuanto un mes se pinta una vez, `auto` recuerda su
// alto real, y navigateJourney materializa los meses antes de viajar.
const monthIntrinsicHeight = (
  block: MonthBlock,
  recap: GeneratedMemorySummary | undefined,
): number => {
  let height = 40 + 176 + 40; // cabecera, mosaico y márgenes
  if (recap) {
    const v6 = isRecapV6(recap.payload);
    height += v6 ? 520 : 260;
  } else if (block.facts?.narratable) {
    height += 56;
  }
  if (block.facts) {
    const chips = block.facts.events.length + Math.min(4, block.facts.achievementGroups.length);
    height += chips > 0 ? 36 * Math.ceil(chips / 3) : 0;
    height += 40;
  }
  return Math.max(260, height);
};

const MONTH_PAGE_CLASS = cn(
  'group/month grid grid-cols-[8.5rem_1fr] gap-x-5 [content-visibility:auto] motion-reduce:animate-none',
  revealClass,
);

const JourneyLoaded = ({
  entries,
  timeline,
  onOpenGame,
  headerSlot,
}: JourneyProps & {
  entries: JourneyEntrySummary[];
  timeline: JourneyTimeline;
}): React.JSX.Element => {
  const art = useGameArt();
  // Los nodos del DOM de cada año y cada mes, para poder hacerles scroll y
  // para observarlos. En refs y no en estado: cambiarlos no repinta nada.
  const yearRefs = useRef(new Map<number, HTMLElement>());
  const monthRefs = useRef(new Map<string, HTMLElement>());
  // Las líneas de los meses tranquilos: destino de navegación, pero no se
  // virtualizan (son una línea) y por eso no van con los meses.
  const quietRefs = useRef(new Map<string, HTMLElement>());
  // El candado del scroll programático (ver los dos observers de abajo).
  const navigationTargetRef = useRef<{ year: number; month?: string } | null>(null);
  // La navegación en vuelo: empezar un viaje nuevo cancela el anterior, y
  // desmontar la pantalla no puede dejar scroll vivo ni meses materializados.
  const settleCancelRef = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      navigationTargetRef.current = null;
      settleCancelRef.current?.();
    },
    [],
  );
  const [activeYear, setActiveYear] = useState<number | null>(null);
  const [activeMonth, setActiveMonth] = useState<string | null>(null);

  const { data: memories = [] } = useMemories();
  const recapByScope = useMemo(
    () =>
      new Map<string, GeneratedMemorySummary>(
        memories.map((memory) => [`${memory.scopeType}:${memory.scopeKey}`, memory]),
      ),
    [memories],
  );

  // J6: seguir a un juego.
  const [searchParams, setSearchParams] = useSearchParams();
  const focusGameId = searchParams.get('follow');

  // El mes en curso es el del día de juego (de 06:00 a 06:00, `shared/playDay`):
  // la madrugada del día 1 sigue siendo del mes que acaba.
  // REL-H2: cambia a las 06:00 con la pantalla abierta (antes se quedaba en el
  // día en que se montó y el mes cerrado seguía «So far, live»).
  const dayNow = useDayNow('play');
  const now = useMemo(() => playDayOf(dayNow), [dayNow]);
  const currentKey = monthNodeKey(now.getFullYear(), now.getMonth());
  // STA-H2: la página viva del mes en curso también es un destino de ?month=.
  const liveRef = useRef<HTMLDivElement | null>(null);

  // El recorrido entero: carátulas por mes (con el recorte de futuro de
  // groupEntriesByYearMonth, compartido con TV) unidas a los hechos de cada
  // mes. El mes en curso sale aparte (página viva).
  const { years, live } = useMemo(() => {
    const factsByKey = new Map(
      timeline.months.map((month) => [monthNodeKey(month.year, month.month), month]),
    );
    const blocks = new Map<string, MonthBlock>();
    // Dated by the year only (2026-12-02): under the year, in no month.
    const yearOnlyEntries = new Map<number, JourneyEntrySummary[]>();
    for (const [year, months] of groupEntriesByYearMonth(entries, now)) {
      for (const [month, monthEntries] of months) {
        if (month === YEAR_ONLY_MONTH) {
          yearOnlyEntries.set(year, monthEntries);
          continue;
        }
        const nodeKey = monthNodeKey(year, month);
        blocks.set(nodeKey, {
          kind: 'page',
          year,
          month,
          nodeKey,
          scopeKey: scopeKeyFor(year, month),
          entries: monthEntries,
          facts: factsByKey.get(nodeKey) ?? null,
        });
      }
    }
    for (const facts of timeline.months) {
      const nodeKey = monthNodeKey(facts.year, facts.month);
      if (blocks.has(nodeKey)) continue;
      blocks.set(nodeKey, {
        kind: facts.narratable ? 'page' : 'quiet',
        year: facts.year,
        month: facts.month,
        nodeKey,
        scopeKey: facts.key,
        entries: [],
        facts,
      });
    }
    const liveBlock = blocks.get(currentKey) ?? null;
    blocks.delete(currentKey);
    const follows = (block: MonthBlock): boolean =>
      !focusGameId ||
      block.entries.some((entry) => entry.gameId === focusGameId) ||
      Boolean(block.facts?.games.some((game) => game.gameId === focusGameId)) ||
      Boolean(block.facts?.events.some((event) => event.gameId === focusGameId));
    const byYear = new Map<number, MonthBlock[]>();
    for (const block of blocks.values()) {
      if (!follows(block)) continue;
      const list = byYear.get(block.year) ?? [];
      list.push(block);
      byYear.set(block.year, list);
    }
    const yearOnlyFacts = new Map(timeline.yearOnly.map((facts) => [facts.year, facts]));
    const yearOnlyOf = (year: number): YearOnly | null => {
      const facts = yearOnlyFacts.get(year) ?? null;
      const list = (yearOnlyEntries.get(year) ?? []).filter(
        (entry) => !focusGameId || entry.gameId === focusGameId,
      );
      const followed =
        !focusGameId ||
        list.length > 0 ||
        Boolean(facts?.events.some((event) => event.gameId === focusGameId));
      if (!followed || (list.length === 0 && (facts?.events.length ?? 0) === 0)) return null;
      return { facts, entries: list };
    };
    for (const year of new Set([...yearOnlyEntries.keys(), ...yearOnlyFacts.keys()])) {
      if (!byYear.has(year) && yearOnlyOf(year)) byYear.set(year, []);
    }
    const yearBlocks: YearBlock[] = [...byYear.entries()]
      .sort(([a], [b]) => b - a)
      .map(([year, months]) => ({
        year,
        months: months.sort((a, b) => b.month - a.month),
        yearOnly: yearOnlyOf(year),
      }));
    return { years: yearBlocks, live: liveBlock && follows(liveBlock) ? liveBlock : null };
  }, [entries, timeline, currentKey, focusGameId, now]);

  const pageBlocks = useMemo(
    () => years.flatMap(({ months }) => months.filter((block) => block.kind === 'page')),
    [years],
  );

  // One lifecycle for year/month clicks and links from recap notifications.
  // The destination stays highlighted for the whole trip, and cancellation
  // hands the date indicator back to what is actually on screen immediately.
  const navigateTo = useCallback(
    (year: number, month?: string): void => {
      const monthElement = month
        ? month === currentKey
          ? (liveRef.current ?? undefined)
          : (monthRefs.current.get(month) ?? quietRefs.current.get(month))
        : undefined;
      const target = monthElement ?? yearRefs.current.get(year);
      if (!target) return;
      settleCancelRef.current?.();
      const destination = monthElement && month ? { year, month } : { year };
      navigationTargetRef.current = destination;
      setActiveYear(year);
      const firstMonth = years.find((entry) => entry.year === year)?.months[0];
      setActiveMonth(monthElement && month ? month : firstMonth ? firstMonth.nodeKey : null);
      settleCancelRef.current = navigateJourney(
        target,
        monthRefs.current.values(),
        (cancelled, trigger) => {
          // Cleanup after unmount or an older trip must not update the new route.
          if (navigationTargetRef.current !== destination) return;
          navigationTargetRef.current = null;
          settleCancelRef.current = null;
          if (!cancelled) return;
          // The next date click has not fired yet on mousedown/Enter/Space.
          const activatingDate =
            trigger?.target instanceof Element &&
            trigger.target.closest('nav[aria-label="Journey date navigation"]') &&
            (trigger.type === 'touchstart' ||
              (trigger instanceof MouseEvent &&
                trigger.type === 'mousedown' &&
                trigger.button === 0) ||
              (trigger instanceof KeyboardEvent &&
                (trigger.key === 'Enter' || trigger.key === ' ')));
          if (activatingDate) return;
          const visible = years.find(({ year: candidate }) => {
            const rect = yearRefs.current.get(candidate)?.getBoundingClientRect();
            return rect && rect.bottom > 140 && rect.top < window.innerHeight * 0.38;
          });
          if (!visible) return;
          setActiveYear(visible.year);
          const visibleMonth = visible.months.find((candidate) => {
            const rect = (
              monthRefs.current.get(candidate.nodeKey) ?? quietRefs.current.get(candidate.nodeKey)
            )?.getBoundingClientRect();
            return rect && rect.bottom > 140 && rect.top < window.innerHeight * 0.28;
          });
          if (visibleMonth) setActiveMonth(visibleMonth.nodeKey);
        },
      );
    },
    [years, currentKey],
  );

  // Scroll-spy del año: banda estrecha arriba (ver el porqué en la historia
  // de este fichero); mientras hay viaje programático (el candado) se ignora.
  useEffect(() => {
    const visibleYears = new Set<number>();
    const observer = new IntersectionObserver(
      (observed) => {
        for (const entry of observed) {
          const year = Number((entry.target as HTMLElement).dataset.year);
          if (entry.isIntersecting) visibleYears.add(year);
          else visibleYears.delete(year);
        }
        if (navigationTargetRef.current) return;
        const visibleYear = years.find(({ year }) => visibleYears.has(year))?.year;
        if (visibleYear !== undefined) setActiveYear(visibleYear);
      },
      { rootMargin: '-140px 0px -62% 0px' },
    );
    for (const element of yearRefs.current.values()) observer.observe(element);
    return () => observer.disconnect();
  }, [years]);

  const highlightedYear = years.some(({ year }) => year === activeYear)
    ? activeYear
    : (years[0]?.year ?? null);
  const highlightedMonth =
    activeMonth?.startsWith(`${highlightedYear}-`) === true
      ? activeMonth
      : (years.find(({ year }) => year === highlightedYear)?.months[0]?.nodeKey ?? null);

  // El mismo scroll-spy para el mes (banda más estrecha).
  useEffect(() => {
    const visibleMonths = new Set<string>();
    const observer = new IntersectionObserver(
      (observed) => {
        for (const entry of observed) {
          const key =
            (entry.target as HTMLElement).dataset.monthKey ??
            (entry.target as HTMLElement).dataset.quietKey;
          if (!key) continue;
          if (entry.isIntersecting) visibleMonths.add(key);
          else visibleMonths.delete(key);
        }
        if (navigationTargetRef.current) return;
        const visibleMonth = years
          .flatMap(({ months }) => months.map((block) => block.nodeKey))
          .find((key) => visibleMonths.has(key));
        if (visibleMonth) setActiveMonth(visibleMonth);
      },
      { rootMargin: '-140px 0px -72% 0px' },
    );
    for (const element of monthRefs.current.values()) observer.observe(element);
    for (const element of quietRefs.current.values()) observer.observe(element);
    return () => observer.disconnect();
  }, [years]);

  // Aterrizaje desde el toast de "Your June story is ready" (§3.3): ?month=
  // o ?year= se convierten en el mismo scroll con candado y se borran de la
  // URL. ?follow= se queda (es el filtro, J6) hasta que lo quita su chip.
  const focusMonthParam = searchParams.get('month');
  const focusYearParam = searchParams.get('year');
  useEffect(() => {
    if (!focusMonthParam && !focusYearParam) return;
    if (years.length === 0) return;
    let year: number;
    let monthKey: string | null = null;
    if (focusMonthParam) {
      const [rawYear, rawMonth] = focusMonthParam.split('-').map(Number);
      year = rawYear;
      if (Number.isFinite(rawMonth)) monthKey = monthNodeKey(rawYear, rawMonth - 1);
    } else {
      year = Number(focusYearParam);
    }
    navigateTo(year, monthKey ?? undefined);
    const next = new URLSearchParams(searchParams);
    next.delete('month');
    next.delete('year');
    next.delete('view');
    setSearchParams(next, { replace: true });
  }, [focusMonthParam, focusYearParam, years, searchParams, setSearchParams, navigateTo]);

  const clearFocus = (): void => {
    const next = new URLSearchParams(searchParams);
    next.delete('follow');
    next.delete('view');
    setSearchParams(next, { replace: true });
  };

  // LAS CIFRAS DEL RECORRIDO salen de la regla de Overview (`playedIn`,
  // P2-H15/H6), no de sumar carátulas: un año dice las horas y los juegos que
  // Overview da para ese año. La cabecera es la de una LÍNEA TEMPORAL
  // (`dated`): las horas a mano sin fecha no son de ningún mes, así que no
  // entran ni en sus horas ni en sus juegos (antes contaba sus juegos: «372
  // games» con las horas de 352), y se dice cuántas son (STA-H13). Siguiendo a
  // un juego, sus horas y ese juego o ninguno.
  const { data: games = [] } = useGames();
  const { data: sessionStats = EMPTY_SESSION_STATS } = useSessionStats();
  const { data: stateEvents = [] } = useStateEvents();
  const { data: spendEvents = [] } = useSpendEvents();
  // Every period the screen shows: all time and each year on it.
  const playedByPeriod = useMemo(() => {
    const periods: StatsYear[] = [
      'all',
      ...years.map(({ year }) => year),
      ...(live ? [live.year] : []),
    ];
    return new Map<StatsYear, PlayedFigures>(
      periods.map((period) => [period, playedIn(games, sessionStats, period, { dated: true })]),
    );
  }, [games, sessionStats, years, live]);
  const playedOf = (period: StatsYear): PlayedFigures =>
    playedByPeriod.get(period) ?? playedIn(games, sessionStats, period, { dated: true });
  const allTime = playedOf('all');
  const undatedHours = allTime.undatedHours;
  const focusPlayed = (period: StatsYear): { hours: number; games: number } => {
    const figures = playedOf(period);
    if (!focusGameId) return { hours: figures.hours, games: figures.games };
    const hours =
      [...figures.hoursByGame].find(([gameId]) => String(gameId) === focusGameId)?.[1] ?? 0;
    const played = gamesPlayedIn(games, sessionStats, period, { dated: true });
    return {
      hours,
      games: [...played].some((gameId) => String(gameId) === focusGameId) ? 1 : 0,
    };
  };

  // Las sesiones de la tira: las de lo que de verdad se PINTA.
  const visibleEntries = [
    ...years.flatMap(({ months }) => months.flatMap((block) => block.entries)),
    ...(live?.entries ?? []),
  ];
  const totalSessions = visibleEntries.reduce((sum, entry) => sum + entry.sessionCount, 0);
  const { hours: totalHours, games: gamesTouched } = focusPlayed('all');

  const indexYears: IndexYear[] = years.map(({ year, months }) => ({
    year,
    months: months.map((block) => ({
      month: block.month,
      heat: block.facts?.heat ?? (block.entries.length > 0 ? 1 : 0),
      quiet: block.kind === 'quiet',
      count: block.entries.length,
    })),
  }));

  const focusTitle =
    focusGameId &&
    (art.get(focusGameId)?.title ??
      entries.find((entry) => entry.gameId === focusGameId)?.title ??
      'this game');

  if (years.length === 0 && !live) {
    return (
      <div className="flex min-h-80 flex-col items-center justify-center text-center">
        {focusGameId && focusTitle && (
          <GameFilterChip title={focusTitle} months={0} onClear={clearFocus} />
        )}
        <div className="flex h-13 w-13 items-center justify-center rounded-full bg-raised">
          <Route size={23} strokeWidth={1.5} className="text-dust" />
        </div>
        <div className="mt-3 text-lead font-semibold text-bone">Your journey starts here</div>
        <div className="mt-1 text-small text-dust">
          Played and logged games will become part of it.
        </div>
      </div>
    );
  }

  const followedMonths = years.reduce((sum, { months }) => sum + months.length, 0) + (live ? 1 : 0);

  return (
    <div className="scroll-mt-6">
      {headerSlot &&
        createPortal(
          <>
            <span className="text-small text-dust">
              <strong className="mr-1.5 font-display text-[34px] leading-none font-bold text-phosphor tabular-nums">
                {gamesTouched}
              </strong>
              {gamesTouched === 1 ? 'game played' : 'games played'}
            </span>
            <span className="text-small text-dust">
              <strong className="mr-1.5 font-display text-[34px] leading-none font-bold text-bone tabular-nums">
                {formatHours(totalHours)}
              </strong>
              played
            </span>
            <span className="text-small text-dust">
              <strong className="mr-1.5 font-display text-[34px] leading-none font-bold text-bone tabular-nums">
                {totalSessions}
              </strong>
              sessions
            </span>
          </>,
          headerSlot,
        )}

      {focusGameId && focusTitle && (
        <GameFilterChip title={focusTitle} months={followedMonths} onClear={clearFocus} />
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_12.5rem] items-start gap-8 min-[1300px]:gap-10">
        <div className="flex min-w-0 flex-col gap-4">
          {!focusGameId &&
            (allTime.handLoggedHours >= 1 ||
              undatedHours >= 1 ||
              notLinkedNote(allTime.pendingHours) !== null) && (
              // What the header counts, said once (P2-H6): Sessions and the
              // Journey give the same dated time; Overview's All time adds the
              // undated hours.
              <p
                className="-mt-1 text-small text-dust"
                data-undated-hours={Math.round(undatedHours)}
                data-hand-logged-hours={Math.round(allTime.handLoggedHours)}
              >
                {allTime.handLoggedHours >= 1 && (
                  <>
                    The {formatHours(allTime.hours)} played include{' '}
                    <strong className="font-semibold text-bone tabular-nums">
                      {formatHours(allTime.handLoggedHours)}
                    </strong>{' '}
                    logged by hand with a date.{' '}
                  </>
                )}
                {/* P3-H4: emulator time not linked to a game yet is in them too. */}
                {notLinkedNote(allTime.pendingHours) !== null && (
                  <span data-not-linked>
                    They also include{' '}
                    <strong className="font-semibold text-bone tabular-nums">
                      {formatHours(allTime.pendingHours)}
                    </strong>{' '}
                    of emulator time not linked to a game yet.{' '}
                  </span>
                )}
                {undatedHours >= 1 && (
                  <>
                    <strong className="font-semibold text-bone tabular-nums">
                      {formatHours(Math.round(undatedHours))}
                    </strong>{' '}
                    of hand-logged time have no date, so no month holds them and the journey leaves
                    them out, with their games. Overview&apos;s All time counts them.
                  </>
                )}
              </p>
            )}
          {live && (
            <div ref={liveRef} data-live-key={live.nodeKey} className="scroll-mt-4">
              <LiveMonth
                facts={live.facts}
                entries={live.entries}
                art={art}
                onOpenGame={onOpenGame}
                now={now}
              />
            </div>
          )}
          {years.map(({ year, months, yearOnly }, yearIndex) => {
            // STA-H3: el año cuenta también su mes en curso (la página viva de
            // arriba), así sus cifras son las de Overview para ese año.
            const yearMonths = live && live.year === year ? [live, ...months] : months;
            const yearFacts = yearMonths
              .map((block) => block.facts)
              .filter((facts): facts is JourneyMonth => facts !== null);
            // P2-H15: las horas y los juegos del año son los de Overview
            // (`playedIn`), lo medido y lo escrito a mano con fecha de ese año.
            const { hours: yearHours, games: yearGames } = focusPlayed(year);
            const yearRecap = recapByScope.get(`year:${year}`);
            // P2-H1: «games finished» con la regla de la tarjeta de Overview
            // (`finishedGamesIn`): juegos, no finales (un juego rejugado es uno).
            const finished = focusGameId
              ? finishedGamesIn(
                  stateEvents.filter((event) => String(event.gameId) === focusGameId),
                  year,
                )
              : finishedGamesIn(stateEvents, year);
            const achievements = yearFacts.reduce((sum, facts) => sum + facts.achievements, 0);
            // P2-H5/H14: todo lo pagado ese año (compras, DLC, dentro del juego),
            // por moneda, la misma cifra que «Spent in» de Overview.
            const spent = focusGameId
              ? spentIn(
                  spendEvents.filter((event) => String(event.gameId) === focusGameId),
                  year,
                )
              : spentIn(spendEvents, year);
            // P3-H4: lo de emulador sin juego está dentro, y se dice.
            const yearNotLinked = focusGameId ? null : notLinkedNote(playedOf(year).pendingHours);
            const figures = [
              ...(yearHours > 0
                ? [
                    {
                      value: formatHours(yearHours),
                      label: yearNotLinked ? `played, ${yearNotLinked}` : 'played',
                    },
                  ]
                : []),
              ...(finished > 0
                ? [
                    {
                      value: String(finished),
                      label: finished === 1 ? 'game finished' : 'games finished',
                    },
                  ]
                : []),
              ...(yearGames > 0
                ? [
                    {
                      value: String(yearGames),
                      label: yearGames === 1 ? 'game played' : 'games played',
                    },
                  ]
                : []),
              ...(achievements > 0 ? [{ value: String(achievements), label: 'achievements' }] : []),
              ...(spent.length > 0 ? [{ value: formatMoneyTotals(spent), label: 'spent' }] : []),
            ].slice(0, 5);
            const closed = year < now.getFullYear();
            return (
              <section
                key={year}
                data-year={year}
                ref={(element) => {
                  if (element) yearRefs.current.set(year, element);
                  else yearRefs.current.delete(year);
                }}
                className="scroll-mt-4"
              >
                <YearMilestone year={year} games={yearGames} hours={yearHours} />
                {!focusGameId && (
                  <YearCover
                    year={year}
                    closed={closed}
                    recap={yearRecap}
                    figures={figures}
                    onOpenGame={onOpenGame}
                    actions={
                      <ShareButton
                        art={art}
                        content={() => ({
                          fileName: `Afterplay ${year}`,
                          title: String(year),
                          headline: yearRecap?.payload.headline ?? null,
                          standfirst:
                            yearRecap &&
                            isRecapV6(yearRecap.payload) &&
                            yearRecap.payload.kind === 'year'
                              ? yearRecap.payload.standfirst || null
                              : null,
                          figures: figures
                            .slice(0, 3)
                            .map((figure) => `${figure.value} ${figure.label}`),
                          games: yearFacts
                            .flatMap((facts) => facts.games)
                            .reduce<JourneyMonth['games']>((list, game) => {
                              const existing = list.find(
                                (candidate) => candidate.gameId === game.gameId,
                              );
                              if (existing) {
                                existing.hours += game.hours;
                                existing.weight += game.weight;
                              } else list.push({ ...game });
                              return list;
                            }, [])
                            .sort((a, b) => b.hours - a.hours || b.weight - a.weight),
                        })}
                      />
                    }
                  />
                )}
                {yearOnly && (
                  <YearOnlyRow
                    year={year}
                    facts={yearOnly.facts}
                    entries={yearOnly.entries}
                    onOpenGame={onOpenGame}
                    focusGameId={focusGameId}
                  />
                )}
                {months.map((block, monthIndex) => {
                  if (block.kind === 'quiet' && block.facts) {
                    return (
                      <div
                        key={block.nodeKey}
                        data-quiet-key={block.nodeKey}
                        ref={(element) => {
                          if (element) quietRefs.current.set(block.nodeKey, element);
                          else quietRefs.current.delete(block.nodeKey);
                        }}
                        className="scroll-mt-4 pb-3"
                      >
                        <QuietMonthRow
                          month={block.facts}
                          recap={recapByScope.get(`month:${block.scopeKey}`)}
                          onOpenGame={onOpenGame}
                        />
                      </div>
                    );
                  }
                  const recap = recapByScope.get(`month:${block.scopeKey}`);
                  const featured = block.entries.reduce<JourneyEntrySummary | null>(
                    (best, candidate) => (!best || candidate.hours > best.hours ? candidate : best),
                    null,
                  );
                  const nodeColor = featured?.state
                    ? getGameStatusMeta(featured.state).color
                    : 'rgba(233,228,216,.22)';
                  // The month's hours are its facts' alone (P3-H1): a cover
                  // carries its playthrough's whole time.
                  const monthHours = block.facts?.hours ?? 0;
                  return (
                    <div
                      key={block.nodeKey}
                      data-month-key={block.nodeKey}
                      ref={(element) => {
                        if (element) monthRefs.current.set(block.nodeKey, element);
                        else monthRefs.current.delete(block.nodeKey);
                      }}
                      // content-visibility:auto: el Journey monta el viaje
                      // ENTERO (138 meses con la biblioteca real) y de eso
                      // caben dos en pantalla. Solo se maqueta lo que se ve;
                      // navigateJourney materializa antes de viajar.
                      className={MONTH_PAGE_CLASS}
                      style={{
                        ...revealStyle(Math.min(8, yearIndex + monthIndex + 1)),
                        containIntrinsicSize: `auto var(--journey-measured-height, ${monthIntrinsicHeight(block, recap)}px)`,
                      }}
                    >
                      <div className="relative border-r border-line-strong pr-5 text-right">
                        <div className="sticky top-21 pt-1">
                          <div className="font-display text-[26px] leading-none font-bold text-bone">
                            {monthLong(block.month)}
                          </div>
                          {monthHours > 0 && (
                            <div className="mt-1 text-small text-dust tabular-nums">
                              {formatHours(monthHours)}
                            </div>
                          )}
                          {/* P3-H4: lo de emulador sin juego va dentro, y se dice. */}
                          {monthHours > 0 && notLinkedNote(block.facts?.pendingHours ?? 0) && (
                            <div data-not-linked className="text-micro text-dust">
                              {notLinkedNote(block.facts?.pendingHours ?? 0)}
                            </div>
                          )}
                          {block.facts && block.facts.finishes > 0 && (
                            <div className="text-small text-dust">
                              {plural(block.facts.finishes, 'finish', 'finishes')}
                            </div>
                          )}
                        </div>
                        <span
                          className="absolute top-2.5 -right-[7px] size-3 rounded-full border-2 bg-cabinet transition-[scale] duration-200 group-hover/month:scale-125 motion-reduce:transition-none"
                          style={{ borderColor: nodeColor, boxShadow: `0 0 8px ${nodeColor}80` }}
                        >
                          {highlightedMonth === block.nodeKey && (
                            <span
                              aria-hidden
                              className="absolute -inset-0.5 animate-led-ring rounded-full border-2 motion-reduce:hidden"
                              style={{ borderColor: nodeColor }}
                            />
                          )}
                        </span>
                      </div>
                      <MonthPage
                        year={block.year}
                        month={block.month}
                        scopeKey={block.scopeKey}
                        entries={block.entries}
                        facts={block.facts}
                        recap={recap}
                        art={art}
                        closed={block.nodeKey !== currentKey}
                        focusGameId={focusGameId}
                        onOpenGame={onOpenGame}
                      />
                    </div>
                  );
                })}
              </section>
            );
          })}

          {/* El remate del recorrido: solo lo ve quien llega. */}
          {pageBlocks.length > 0 && (
            <div className="mb-4 flex flex-col items-center gap-2 pt-2">
              <span className="h-10 w-px bg-gradient-to-b from-line-strong to-transparent" />
              <span className="size-2 rounded-full bg-edge" />
              <span className="text-small font-semibold text-dust">Where it all began</span>
            </div>
          )}
        </div>

        <JourneyIndex
          years={indexYears}
          eras={timeline.eras}
          activeYear={highlightedYear}
          activeMonth={highlightedMonth}
          onYear={(year) => navigateTo(year)}
          onMonth={(year, month) => navigateTo(year, monthNodeKey(year, month))}
        />
      </div>
    </div>
  );
};

// La pantalla solo se monta cuando han llegado las carátulas Y los hechos de
// los meses: así arranca con todos sus meses y la navegación por scroll no se
// encuentra con un archivo que crece a mitad de viaje.
export const Journey = ({ onOpenGame, headerSlot }: JourneyProps): React.JSX.Element | null => {
  const { data: entries } = useJourneyEntries();
  const { data: timeline } = useJourneyTimeline();
  return entries && timeline ? (
    <JourneyLoaded
      entries={entries}
      timeline={timeline}
      onOpenGame={onOpenGame}
      headerSlot={headerSlot}
    />
  ) : null;
};

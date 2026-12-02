import { cn } from '../../lib/utils';
import { CircleCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameListItem, StateEventSummary, TimeFormat } from '../../../../shared/types';
import { useTimeFormat } from '../../hooks/settings';
import { useImageSrc } from '../../hooks/useImageSrc';
import { formatByPrecision, formatHours, formatTypedDate } from '../../lib/format';
import { useDayNow } from '../../hooks/useDayNow';
import { eventInPeriod, eventYearOf, isAfterToday } from '../../../../shared/domain/statsTotals';
import { STATUS_META } from '../../lib/gameStatus';
import { floatingPanelClass } from '../../lib/styles';
import { Stagger } from '../fx/Stagger';
import { TiltCover, TiltGlare } from '../fx/TiltCover';
import { GameCover } from '../GameCover';
import {
  COMPLETED_CAPTION_HEIGHT,
  COMPLETED_FEATURE_GAP,
  COMPLETED_MIN_COLUMN_GAP,
  COMPLETED_ROW_GAP,
  fitCompletedLayout,
  type CompletedLayout,
} from './completedLayout';
import { ChartHeading, StatCard } from './StatCard';
import { StatCardEmpty } from './StatCardEmpty';
import { StatsPager } from './StatsPager';
import { usePagedYear } from './usePagedYear';
import type { Year } from './YearPicker';
import { compareByCreation, type GameId } from '../../../../shared/entityIds';

type CompletedGalleryProps = {
  stateEvents: StateEventSummary[];
  games: GameListItem[];
  year: Year;
  onOpenGame: (gameId: GameId) => void;
};

type Completion = { event: StateEventSummary; game: GameListItem };

// El cuerpo de la tarjeta mide lo que le dé la fila (ver completedLayout.ts):
// el ancho y el alto reales, observados. Null hasta la primera medida, que
// llega en el mismo commit (ref de callback + setState en fase de layout).
const useBodySize = (): {
  attach: (element: HTMLElement | null) => void;
  size: { width: number; height: number } | null;
} => {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const observer = useRef<ResizeObserver | null>(null);

  const attach = useCallback((element: HTMLElement | null) => {
    observer.current?.disconnect();
    if (!element) return;
    const measure = (width: number, height: number): void =>
      setSize((current) =>
        current && current.width === Math.floor(width) && current.height === Math.floor(height)
          ? current
          : { width: Math.floor(width), height: Math.floor(height) },
      );
    const rect = element.getBoundingClientRect();
    measure(rect.width, rect.height);
    observer.current = new ResizeObserver(([entry]) =>
      measure(entry.contentRect.width, entry.contentRect.height),
    );
    observer.current.observe(element);
  }, []);

  useEffect(() => () => observer.current?.disconnect(), []);

  return { attach, size };
};

// «17 Apr 2024»; con un año elegido, «17 Apr» (el año ya está dicho). Con la
// precisión que se dijo (P3-H13): «2025» para un final de año, «Feb» o
// «Feb 2025» de mes, y nada para uno sin fecha.
const completionDate = (event: StateEventSummary, year: Year): string | null =>
  formatTypedDate(event.occurredAt, event.datePrecision, year !== 'all');

// El orden del muro: lo ya ocurrido, de más reciente a más antiguo; después lo
// fechado en el futuro (un Beaten tecleado en 2030 no es «el último», P3-H12)
// y al final lo que no tiene fecha.
const completionRank = (event: StateEventSummary, now: Date): number =>
  eventYearOf(event) === null ? 2 : isAfterToday(event.occurredAt, now) ? 1 : 0;

// Galería de completados ("muro de trofeos"): una carátula por cada evento
// 'completed' — un juego rejugado y completado dos veces sale dos veces, por
// eso el tooltip dice QUÉ playthrough se completó. Con "All Time" enseña los
// más recientes; con un año concreto, los completados ESE año.
//
// Es la pieza que manda en «What you played»: va sola, de lado a lado, con un
// cuerpo alto (min-h 340 px), así que la rejilla sale como una tira de
// portadas grandes junto al último completado. Si alguna vez comparte fila,
// LLENA el alto de la vecina:
// el último completado va destacado a la izquierda (arte, fecha, horas y
// título entero) y a su lado una rejilla de portadas tan grandes como permita
// el alto, con tantas filas y columnas como quepan (completedLayout.ts). El
// destacado es siempre el más reciente (si es el único, ocupa todo el cuerpo);
// el paginador recorre el resto con un
// tamaño de página de columnas × filas. Sola en su fila (ventanas estrechas),
// el cuerpo tiene un alto mínimo propio.
//
// El contenido del cuerpo va en absoluto: así la galería no empuja la fila
// (la decide la vecina) y solo se adapta a ella.
export const CompletedGallery = ({
  stateEvents,
  games,
  year,
  onOpenGame,
}: CompletedGalleryProps): React.JSX.Element => {
  const { data: timeFormat = '24h' } = useTimeFormat();
  const { page, direction, goToPage } = usePagedYear(year);
  const { attach, size } = useBodySize();

  const now = new Date(useDayNow('play'));
  const gamesById = new Map(games.map((game) => [game.id, game]));

  // Los finales del periodo con la regla de la cabecera (`eventInPeriod`): uno
  // sin fecha (`unknown`) es de All time y de ningún año (P3-H13: «Paperwork
  // Beaten · 14 Feb» se contaba en 2025 y la cabecera no).
  const completions: Completion[] = stateEvents
    .filter(
      (event) =>
        event.type === 'completed' &&
        eventInPeriod(event, year) &&
        // Un evento cuyo juego ya no está en la biblioteca (borrado entre
        // queries, o casos raros) no tiene carátula que enseñar.
        gamesById.has(event.gameId),
    )
    .sort(
      (a, b) =>
        completionRank(a, now) - completionRank(b, now) ||
        b.occurredAt.getTime() - a.occurredAt.getTime() ||
        compareByCreation(b.id, a.id),
    )
    .flatMap((event) => {
      const game = gamesById.get(event.gameId);
      return game ? [{ event, game }] : [];
    });

  const layout: CompletedLayout | null = size
    ? fitCompletedLayout(size.width, size.height, completions.length)
    : null;
  const featured = layout && layout.featuredWidth > 0 ? completions[0] : null;
  const rest = featured ? completions.slice(1) : completions;
  const pageSize = layout ? Math.max(1, layout.columns * layout.rows) : 1;

  // Acotada, no confiada al estado: borrar eventos (o agrandar la ventana,
  // que agranda la página) puede dejar `page` fuera de rango sin que ningún
  // click lo haya pedido.
  const totalPages = Math.max(1, Math.ceil(rest.length / pageSize));
  const currentPage = Math.min(page, totalPages - 1);
  const shown = layout ? rest.slice(currentPage * pageSize, (currentPage + 1) * pageSize) : [];
  const beatenColor = STATUS_META.beaten.color;

  return (
    <StatCard className="afterplay-completed-card flex h-full flex-col border-line-strong px-7 py-6 max-[1279px]:px-5.5 max-[1279px]:py-5">
      <ChartHeading
        className="mb-4"
        title="Finished"
        right={
          <div className="flex items-center gap-2.5">
            {completions.length > 0 && (
              // Finishes, not games: a game finished twice shows twice (the
              // header's «Games finished» counts games).
              <span>
                <strong>{completions.length}</strong>{' '}
                {completions.length === 1 ? 'finish' : 'finishes'}
                {year === 'all' ? ', newest first' : ` in ${year}`}
              </span>
            )}
            <StatsPager
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={goToPage}
              prevLabel="Newer completions"
              nextLabel="Older completions"
            />
          </div>
        }
      />

      {completions.length === 0 ? (
        <StatCardEmpty>
          {year === 'all' ? 'Nothing finished yet.' : `Nothing finished in ${year}.`}
        </StatCardEmpty>
      ) : (
        <div ref={attach} className="afterplay-completed-body relative min-h-[340px] flex-1">
          {layout && (
            <div className="absolute inset-0 flex" style={{ gap: COMPLETED_FEATURE_GAP }}>
              {featured && (
                <LatestCompleted
                  completion={featured}
                  year={year}
                  width={layout.featuredWidth}
                  beatenColor={beatenColor}
                  onOpenGame={onOpenGame}
                />
              )}
              {/* key={currentPage} remonta la rejilla en cada cambio de
                  página para repetir la entrada: el sentido (desde la derecha
                  al avanzar, desde la izquierda al retroceder) sale de
                  `direction`, y las portadas además se reparten con un pop
                  escalonado (fx/Stagger). */}
              {shown.length > 0 && (
                <Stagger
                  key={currentPage}
                  variant="pop"
                  step={50}
                  replayKey={`${year}:${currentPage}:${pageSize}`}
                  className={cn(
                    'afterplay-completed-grid grid min-w-0 flex-1 content-start justify-between',
                    'duration-300 animate-in fade-in-0 motion-reduce:animate-none',
                    direction > 0 ? 'slide-in-from-right-3' : 'slide-in-from-left-3',
                  )}
                  style={{
                    gridTemplateColumns: `repeat(${layout.columns}, ${layout.coverWidth}px)`,
                    gridAutoRows: layout.coverHeight + COMPLETED_CAPTION_HEIGHT,
                    columnGap: COMPLETED_MIN_COLUMN_GAP,
                    rowGap: COMPLETED_ROW_GAP,
                  }}
                >
                  {shown.map(({ event, game }) => (
                    <CompletedCover
                      key={event.id}
                      event={event}
                      game={game}
                      year={year}
                      beatenColor={beatenColor}
                      timeFormat={timeFormat}
                      onOpenGame={onOpenGame}
                    />
                  ))}
                </Stagger>
              )}
            </div>
          )}
        </div>
      )}
    </StatCard>
  );
};

// El último completado, destacado: arte arriba (el banner del juego con un
// Ken Burns lento; sin banner, su portada sobre un fondo desenfocado de sí
// misma) y debajo el título entero, la fecha, el playthrough y las horas. Se
// inclina hacia el puntero como el resto de portadas (fx/TiltCover).
const LatestCompleted = ({
  completion: { event, game },
  year,
  width,
  beatenColor,
  onOpenGame,
}: {
  completion: Completion;
  year: Year;
  width: number;
  beatenColor: string;
  onOpenGame: (gameId: GameId) => void;
}): React.JSX.Element => {
  const heroSrc = useImageSrc(game.heroUrl, 'heroes');
  const coverSrc = useImageSrc(game.coverUrl, 'covers');

  return (
    <TiltCover className="h-full flex-none rounded-md">
      <button
        type="button"
        onClick={() => onOpenGame(game.id)}
        style={{ width }}
        className={cn(
          'afterplay-completed-latest relative flex h-full flex-col overflow-hidden rounded-md border border-line-strong bg-cabinet text-left',
          'transition-[border-color] duration-150 hover:border-line-hover group-data-tilting/tilt:border-phosphor/45',
          'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor',
        )}
        aria-label={`Open ${game.title}`}
      >
        <span className="afterplay-completed-latest-art relative block min-h-24 flex-1 overflow-hidden bg-inset">
          {heroSrc ? (
            <img
              src={heroSrc}
              alt=""
              className="absolute inset-0 size-full animate-ken-burns object-cover motion-reduce:animate-none"
            />
          ) : (
            <>
              {coverSrc && (
                <img
                  src={coverSrc}
                  alt=""
                  className="absolute inset-0 size-full scale-125 object-cover opacity-40 blur-xl"
                />
              )}
              <GameCover
                url={game.coverUrl}
                className="absolute inset-y-3 left-1/2 aspect-[2/3] -translate-x-1/2 overflow-hidden rounded-sm border border-line-strong shadow-float"
                iconSize={28}
              />
            </>
          )}
          <span
            className="pointer-events-none absolute inset-0 bg-(image:--scan) opacity-50"
            aria-hidden="true"
          />
          <span
            className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-[linear-gradient(180deg,transparent,rgb(3_6_7/0.55))]"
            aria-hidden="true"
          />
          <CircleCheck
            size={16}
            aria-hidden="true"
            className="absolute top-2.5 right-2.5 rounded-full bg-cabinet/80 p-px"
            style={{ color: beatenColor }}
          />
          <TiltGlare />
        </span>
        <span className="block border-t border-line px-4 pt-3 pb-3.5">
          <span className="block text-micro font-semibold text-phosphor">Latest finished</span>
          <span className="afterplay-completed-latest-title mt-0.5 block text-lead font-semibold text-bone">
            {game.title}
          </span>
          <span className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <span className="text-small text-dust">
              {[completionDate(event, year), event.iterationLabel].filter(Boolean).join(' · ')}
            </span>
            {game.totalHours > 0 && (
              <span className="font-display text-figure font-bold text-bone tabular-nums">
                {formatHours(game.totalHours)}
              </span>
            )}
          </span>
        </span>
      </button>
    </TiltCover>
  );
};

// Una portada de la rejilla: título en dos líneas como mucho (el entero va en
// el tooltip y en el nombre accesible) y la fecha debajo. Al pasar el ratón
// sube un poco, se aviva y se inclina hacia el puntero (fx/TiltCover).
const CompletedCover = ({
  event,
  game,
  year,
  beatenColor,
  timeFormat,
  onOpenGame,
}: {
  event: StateEventSummary;
  game: GameListItem;
  year: Year;
  beatenColor: string;
  timeFormat: TimeFormat;
  onOpenGame: (gameId: GameId) => void;
}): React.JSX.Element => (
  <div className="group/completed relative min-w-0">
    <TiltCover className="rounded-sm">
      <button
        type="button"
        onClick={() => onOpenGame(game.id)}
        className={cn(
          'afterplay-completed-button relative block w-full overflow-hidden rounded-sm outline-hidden',
          'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor',
          '[transition:transform_260ms_cubic-bezier(0.22,1,0.36,1),box-shadow_220ms_ease]',
          '[&:is(:hover,:focus-visible)]:shadow-lift',
          '[&:is(:hover,:focus-visible)]:[transform:translateY(-2px)]',
          'motion-reduce:animate-none motion-reduce:transition-none',
        )}
        aria-label={`Open ${game.title}`}
      >
        <GameCover
          url={game.coverUrl}
          className={cn(
            'afterplay-completed-cover aspect-[2/3] w-full overflow-hidden rounded-sm border border-line',
            '[transition:border-color_180ms_ease,filter_220ms_ease]',
            '[.afterplay-completed-button:is(:hover,:focus-visible)_&]:border-line-hover',
            '[.afterplay-completed-button:is(:hover,:focus-visible)_&]:[filter:saturate(1.12)_brightness(1.05)]',
            'motion-reduce:animate-none motion-reduce:transition-none',
          )}
          iconSize={22}
        />
        <span
          className={cn(
            'afterplay-completed-wash pointer-events-none absolute inset-0 rounded-sm opacity-0',
            'bg-[linear-gradient(180deg,transparent_58%,rgb(3_6_7/0.45))] [transition:opacity_220ms_ease]',
            '[.afterplay-completed-button:is(:hover,:focus-visible)_&]:opacity-100',
            'motion-reduce:animate-none motion-reduce:transition-none',
          )}
          aria-hidden="true"
        />
        <CircleCheck
          size={14}
          aria-hidden="true"
          className={cn(
            'afterplay-completed-mark absolute top-2 right-2 rounded-full bg-cabinet/80 p-px',
            'motion-reduce:animate-none motion-reduce:transition-none',
          )}
          style={{ color: beatenColor }}
        />
        <TiltGlare />
      </button>
    </TiltCover>
    <div className="mt-2 min-w-0">
      <span className="afterplay-completed-title line-clamp-2 text-small font-semibold text-bone">
        {game.title}
      </span>
      <span className="block text-micro text-dust">{completionDate(event, year) ?? 'No date'}</span>
    </div>
    <div
      className={cn(
        'pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden w-56 -translate-x-1/2 flex-col gap-0.5',
        'rounded-md border',
        floatingPanelClass,
        'px-3.25 py-2.75 text-micro',
        'group-hover/completed:flex',
      )}
    >
      <span className="text-small font-semibold text-bone">{game.title}</span>
      <span style={{ color: beatenColor }}>
        {event.iterationLabel} —{' '}
        {formatByPrecision(event.occurredAt, event.datePrecision, timeFormat)}
      </span>
      {game.totalHours > 0 && (
        <span className="text-dust">{formatHours(game.totalHours)} played in total</span>
      )}
    </div>
  </div>
);

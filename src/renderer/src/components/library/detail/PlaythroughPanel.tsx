import {
  ChevronLeft,
  ChevronRight,
  Disc3,
  Download,
  Gamepad2,
  Package,
  Star,
  Tag,
} from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { endedRowLabel } from '../../../../../shared/gameStatus';
import type { GameDetail, IterationDetail } from '../../../../../shared/types';
import type { IterationId } from '../../../../../shared/entityIds';
import { useUpdateIteration } from '../../../hooks/iterations';
import { AMBER, BLUE, GREEN, RED } from '../../../lib/colors';
import { humanizeSpanByPrecision, UNKNOWN_SPAN_LABEL } from '../../../lib/dateMath';
import { getGameStatusMeta } from '../../../lib/gameStatus';
import { activeOrLastIteration } from '../../../lib/iterations';
import { StatusIcon } from '../../StatusIcon';
import { focusRing } from '../../shell/controls';
import { dateByPrecision, fullDate, hrs } from './elevation/words';
import { InfoChip } from './InfoChip';
import { StatusControl } from './StatusControl';
import { isStatusTarget, startedDayOf, statusNoteOf } from './statusScope';

// «THIS PLAYTHROUGH», EN EL PANEL DEL OVERVIEW: cuál (las píldoras, si hay
// varios), su estado con el mismo control que la cabecera, empezado y
// terminado en palabras, tu nota en estrellas y la ficha de la copia
// (plataforma, formato, de dónde salió). Las horas y el gasto no se repiten
// aquí: son las cifras del centro.

// «17h 53m», como el resto de la ficha; un playthrough sin horas dice «0m»,
// la misma duración de la casa (BIB-H20: nada de «0h» en un sitio y «0m» en otro).
const hoursText = (hours: number): string => hrs(Math.max(0, hours));

/** Píldoras por página. */
const PER_PAGE = 4;
const pagerButtonClass = cn(
  'flex size-7 items-center justify-center rounded-sm border border-line-strong bg-raised text-dust hover:text-bone disabled:opacity-35 disabled:hover:text-dust',
  focusRing,
);

type PlaythroughPanelProps = {
  game: GameDetail;
  selectedIteration: IterationDetail;
  onSelectIteration: (id: IterationId) => void;
  now: number;
};

const Row = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}): React.JSX.Element => (
  <div className="contents">
    <dt className="pt-2 text-small text-dust">{label}</dt>
    <dd className="m-0 min-w-0 py-1 text-[14px] leading-5 text-bone [overflow-wrap:anywhere]">
      {children}
    </dd>
  </div>
);

/** «22 October 2026, 36 days ago» / «24 November 2026, after 33 days». */
const startedWords = (iteration: IterationDetail, now: number): string | null => {
  const day = startedDayOf(iteration);
  if (!day || !iteration.startedAt) return null;
  const precision = day.bySession
    ? ('datetime' as const)
    : (iteration.startEvent?.datePrecision ?? 'day');
  // Empezado por una sesión medida (o el `started` que escribió ella): el día
  // en que se jugó, de 06:00 a 06:00 (`shared/playDay`); la fecha tecleada de
  // un evento va por su calendario (REC-H1, statusScope.startedDayOf).
  const at = day.at;
  const said =
    precision === 'datetime' || precision === 'day'
      ? fullDate(at)
      : dateByPrecision(at, precision, now);
  if (!said) return null;
  if (iteration.endedAt) return said;
  const span = humanizeSpanByPrecision(iteration.startedAt, new Date(now), precision, 'datetime');
  return span === UNKNOWN_SPAN_LABEL || span.startsWith('Same') ? said : `${said}, ${span} ago`;
};

const finishedWords = (iteration: IterationDetail, now: number): string | null => {
  if (!iteration.endedAt) return null;
  const precision = iteration.endEvent?.datePrecision ?? 'day';
  const at = iteration.endedAt.getTime();
  const said =
    precision === 'datetime' || precision === 'day'
      ? fullDate(at)
      : dateByPrecision(at, precision, now);
  if (!said) return null;
  if (!iteration.startedAt) return said;
  const startPrecision = iteration.startedBySession
    ? ('datetime' as const)
    : (iteration.startEvent?.datePrecision ?? 'day');
  const span = humanizeSpanByPrecision(
    iteration.startedAt,
    iteration.endedAt,
    startPrecision,
    precision,
  );
  return span === UNKNOWN_SPAN_LABEL || span.startsWith('Same') ? said : `${said}, after ${span}`;
};

/** El estado de un playthrough que no es el actual: dicho, sin control. */
const PastStatus = ({
  iteration,
  currentNumber,
}: {
  iteration: IterationDetail;
  currentNumber: number;
}): React.JSX.Element => {
  const status = getGameStatusMeta(iteration.currentState);
  return (
    <div data-status-static className="flex flex-col gap-1 pt-1">
      <span
        className="inline-flex items-center gap-2 font-semibold"
        style={{ color: status.color }}
      >
        <StatusIcon meta={status} size={14} />
        {status.label}
      </span>
      <span className="text-small text-dust">
        A status change goes to the current playthrough, #{currentNumber}. To correct this one, use
        Edit.
      </span>
    </div>
  );
};

const Stars = ({
  rating,
  onRate,
}: {
  rating: 1 | 2 | 3 | 4 | 5 | null;
  onRate: (value: number) => void;
}): React.JSX.Element => (
  <div className="-my-1 -ml-1 flex items-center">
    {[1, 2, 3, 4, 5].map((value) => {
      const on = rating !== null && value <= rating;
      return (
        <button
          key={value}
          type="button"
          onClick={() => onRate(value === rating ? 0 : value)}
          aria-label={`Rate ${value} out of 5`}
          aria-pressed={on}
          className={cn(
            'flex size-8 flex-none cursor-pointer items-center justify-center rounded-sm transition-transform duration-150 hover:scale-110 motion-reduce:hover:scale-100',
            focusRing,
          )}
        >
          <Star size={17} color={AMBER} fill={on ? AMBER : 'none'} strokeWidth={1.7} />
        </button>
      );
    })}
  </div>
);

export const PlaythroughPanel = ({
  game,
  selectedIteration,
  onSelectIteration,
  now,
}: PlaythroughPanelProps): React.JSX.Element => {
  const updateIteration = useUpdateIteration();
  const iteration = selectedIteration;
  const hasSeveral = game.iterations.length > 1;

  const totalPages = Math.max(1, Math.ceil(game.iterations.length / PER_PAGE));
  const selectedIndex = game.iterations.findIndex((it) => it.id === iteration.id);
  const pageOfSelected = Math.floor(Math.max(0, selectedIndex) / PER_PAGE);
  const [page, setPage] = useState(pageOfSelected);
  const [seenSelectedId, setSeenSelectedId] = useState(iteration.id);
  if (iteration.id !== seenSelectedId) {
    setSeenSelectedId(iteration.id);
    setPage(pageOfSelected);
  }
  const currentPage = Math.min(page, totalPages - 1);
  const shownIterations = game.iterations
    .map((it, index) => ({ iteration: it, index }))
    .slice(currentPage * PER_PAGE, (currentPage + 1) * PER_PAGE);

  // REC-H7: la nota escrita con el estado de ahora, junto a él. Antes solo se
  // leía en el historial (Sessions › History y el final del Overview).
  const statusNote = statusNoteOf(game, iteration.id);
  const started = game.endless ? null : startedWords(iteration, now);
  const finished = game.endless ? null : finishedWords(iteration, now);

  return (
    <dl className="m-0 grid grid-cols-[minmax(0,88px)_minmax(0,1fr)] items-start gap-x-3 gap-y-1">
      {hasSeveral && !game.endless && (
        <Row label="Which">
          <div className="flex flex-wrap items-center gap-1.5">
            {shownIterations.map(({ iteration: it, index }) => {
              const active = it.id === iteration.id;
              const ongoing = it.currentState === 'started';
              return (
                <button
                  key={it.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectIteration(it.id)}
                  className={cn(
                    'flex h-8 items-center gap-1.5 rounded-sm border px-2.5 text-small font-semibold',
                    focusRing,
                  )}
                  style={
                    active
                      ? { color: GREEN, borderColor: `${GREEN}59`, background: `${GREEN}14` }
                      : {
                          color: 'var(--color-dust)',
                          borderColor: 'var(--border)',
                          background: 'rgba(233,228,216,.028)',
                        }
                  }
                >
                  {ongoing && (
                    <span
                      aria-hidden
                      className="size-1.5 flex-none rounded-full motion-safe:animate-[afterplay-pulse-dot_1.4s_infinite]"
                      style={{ background: RED }}
                    />
                  )}
                  <span>#{index + 1}</span>
                  <span className="opacity-70">{hoursText(it.hours)}</span>
                </button>
              );
            })}
            {totalPages > 1 && (
              <span className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage(currentPage - 1)}
                  disabled={currentPage === 0}
                  aria-label="Earlier playthroughs"
                  className={pagerButtonClass}
                >
                  <ChevronLeft size={13} />
                </button>
                <span className="text-micro text-dust tabular-nums">
                  {currentPage + 1}/{totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage(currentPage + 1)}
                  disabled={currentPage === totalPages - 1}
                  aria-label="Later playthroughs"
                  className={pagerButtonClass}
                >
                  <ChevronRight size={13} />
                </button>
              </span>
            )}
          </div>
        </Row>
      )}
      <Row label="Status">
        {isStatusTarget(game.iterations, iteration) ? (
          <StatusControl game={game} size="panel" />
        ) : (
          // Otro playthrough elegido en «Which» (BIB-H6): su estado, dicho, y a
          // dónde va un cambio. Antes el control enseñaba el estado del juego
          // junto a las fechas de este y escribía en el actual sin decirlo.
          <PastStatus
            iteration={iteration}
            currentNumber={
              game.iterations.findIndex(
                (it) => it.id === activeOrLastIteration(game.iterations)?.id,
              ) + 1
            }
          />
        )}
      </Row>
      {statusNote && (
        <Row label="Its note">
          <span data-status-note className="text-bone/90 italic">
            “{statusNote}”
          </span>
        </Row>
      )}
      {started && <Row label="Started">{started}</Row>}
      {finished && (
        <Row label={endedRowLabel(iteration.currentState) ?? 'Finished'}>{finished}</Row>
      )}
      <Row label="Your rating">
        <Stars
          rating={iteration.rating}
          onRate={(value) =>
            updateIteration.mutate({
              id: iteration.id,
              // 0 = quitar la nota (click en la estrella ya activa).
              patch: { rating: value === 0 ? null : (value as 1 | 2 | 3 | 4 | 5) },
            })
          }
        />
      </Row>
      {!game.endless && (
        <Row label="Copy">
          <div className="flex flex-wrap gap-1.5">
            <InfoChip Icon={Gamepad2}>{iteration.playedPlatform}</InfoChip>
            <InfoChip Icon={iteration.format === 'physical' ? Disc3 : Download}>
              {iteration.format === 'physical' ? 'Physical' : 'Digital'}
            </InfoChip>
            <InfoChip Icon={Tag}>
              <span className="capitalize">{iteration.origin}</span>
            </InfoChip>
            {iteration.extraContent && (
              <InfoChip Icon={Package} color={BLUE}>
                Extra content only
              </InfoChip>
            )}
          </div>
        </Row>
      )}
    </dl>
  );
};

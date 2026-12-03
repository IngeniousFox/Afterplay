import { Check } from 'lucide-react';
import { memo } from 'react';
import { cn } from '@/lib/utils';
import type { GameListItem } from '../../../../shared/types';
import type { GameId } from '../../../../shared/entityIds';
import { isLiveElsewhere } from '../../../../shared/liveSession';
import { lastPlayedDayOf } from '../../../../shared/playDay';
import { useDeviceContext } from '../../hooks/devices';
import { useImageSrc } from '../../hooks/useImageSrc';
import { useLiveTimer } from '../../hooks/useLiveTimer';
import { useNearViewport } from '../../hooks/useNearViewport';
import { useOffscreenAnimation } from '../../hooks/useOffscreenAnimation';
import { formatDayMonthYear, formatElapsed, formatHours } from '../../lib/format';
import { focusRing } from '../shell/controls';
import { TiltCover, TiltGlare } from '../fx/TiltCover';
import { isUntouched, statusKeyOf as gameStatusKey } from '../../lib/gameFilters';
import { STATUS_META } from '../../lib/gameStatus';
import { StatusLed } from './statusLed';
import { initialsOf } from '../../lib/initials';
import { progressBar, progressOf, STATUS_TONE, wayWords } from './libraryLook';

// LA PORTADA DE LA BIBLIOTECA (Fósforo, maqueta «Library con más vida»).
//
// Carátula 3:4 que echa su propia luz sobre el fondo (el color de su carátula,
// `glow`), con el LED de estado encendido arriba a la derecha (un ✓ verde si
// está terminado), las horas en grande abajo a la izquierda y, a su derecha,
// las últimas doce semanas con ese juego sobre la fecha en que se jugó por
// última vez. Al pie, una raya del color del estado con lo que lleva hacia su
// duración. Debajo, el título entero (tres renglones como mucho) y el estado en
// palabras. Todo está siempre a la vista: nada sale solo al pasar el ratón.
//
// En marcha en este PC: anillo rojo que late, las horas cuentan con la sentada
// y «playing now» en vez de la fecha; en otro PC, anillo cian y su nombre.
//
// Es un botón: se abre con clic, Enter o Espacio, y la rejilla mueve el foco
// con las flechas. Se levanta un poco con el ratón y con el foco del teclado.

type GameCardProps = {
  game: GameListItem;
  onOpen: (id: GameId) => void;
  // El último juego abierto desde la rejilla: borde Phosphor al volver.
  selected?: boolean;
  // El color de su carátula (null: aún no se sabe, brillo neutro).
  glow?: string | null;
  // Segundos jugados en cada una de las últimas doce semanas (sin nada: no hay barras).
  weeks?: number[];
};

const NEUTRAL_GLOW = 'rgb(233 228 216 / 0.22)';
const BAR_PX = 16;

const WeekBars = ({ weeks }: { weeks: number[] }): React.JSX.Element => {
  const max = Math.max(...weeks);
  return (
    <span aria-hidden data-card-weeks className="flex h-4 items-end gap-px">
      {weeks.map((seconds, index) => (
        <i
          key={index}
          className={cn(
            'block w-0.75 rounded-[1px]',
            seconds > 0 ? 'bg-(--c) opacity-90' : 'bg-bone/30',
          )}
          style={{ height: seconds > 0 ? Math.max(2, Math.round((BAR_PX * seconds) / max)) : 2 }}
        />
      ))}
    </span>
  );
};

export const GameCard = memo(function GameCard({
  game,
  onOpen,
  selected = false,
  glow = null,
  weeks,
}: GameCardProps): React.JSX.Element {
  const coverSrc = useImageSrc(game.coverUrl, 'covers');
  // Suelta la carátula descodificada cuando la tarjeta se aleja de la vista:
  // la rejilla monta toda la biblioteca y recorrerla entera dejaría una
  // imagen viva por juego. La caja no cambia de tamaño.
  const { observe: observeCard, near: cardNear } = useNearViewport();
  // El pulso del LED y del anillo en marcha se pausa fuera de la vista.
  const { observe: observeLive, playState: livePlayState } = useOffscreenAnimation();
  const { thisDeviceId, nameOf } = useDeviceContext();
  const remote = game.isLive && isLiveElsewhere(game, thisDeviceId);
  const localLive = game.isLive && !remote;
  // Solo corre la de este PC: la de otro dice dónde y no lleva cronómetro.
  const elapsedSeconds = useLiveTimer(localLive ? game.liveSince : null);
  const status = gameStatusKey(game);
  const tone = STATUS_TONE[status];

  const hours = game.totalHours + (localLive ? elapsedSeconds / 3600 : 0);
  // La misma regla que el filtro «Untouched» (BIB-H20).
  const hoursText = isUntouched(hours) ? 'Not played' : formatHours(hours);
  const lastPlayed = game.lastPlayedAt
    ? formatDayMonthYear(lastPlayedDayOf(game.lastPlayedAt))
    : null;
  const progress = progressOf(game);
  const way = wayWords(status, progress);
  const bar = progressBar(status, progress);
  const playedWeeks = weeks ? weeks.filter((seconds) => seconds > 0).length : 0;
  const statusWord = STATUS_META[status].label;
  const since =
    status === 'unplayed' && !game.isLive
      ? `in library since ${formatDayMonthYear(new Date(game.addedAt))}`
      : null;

  const label = [
    game.title,
    game.isLive ? (remote ? 'Playing on another PC' : 'Playing now') : statusWord,
    hoursText,
    !game.isLive && lastPlayed ? `Last played ${lastPlayed}` : null,
    playedWeeks > 0 ? `Played in ${playedWeeks} of the last 12 weeks` : null,
    way,
    since,
  ]
    .filter(Boolean)
    .join('. ');

  return (
    <button
      type="button"
      onClick={() => onOpen(game.id)}
      data-game-card={game.id}
      data-live={localLive ? '' : undefined}
      aria-label={label}
      style={{ '--c': tone, '--glow': glow ?? NEUTRAL_GLOW } as React.CSSProperties}
      className={cn(
        'group block w-full rounded-sm text-left',
        focusRing,
        'focus-visible:outline-offset-3',
        // Recién llegada desde la fila de torres: se marca aunque el salto fuera con el ratón.
        'data-jumped:outline-2 data-jumped:outline-offset-3 data-jumped:outline-phosphor data-jumped:outline-solid',
      )}
    >
      <TiltCover className="rounded-sm">
        {/* Se levanta con el ratón y con el foco; con reduced motion, quieta. */}
        <span
          className={cn(
            'relative block transition-[translate] duration-160 ease-out',
            'group-hover:-translate-y-1.25 group-focus-visible:-translate-y-1.25',
            'motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 motion-reduce:group-focus-visible:translate-y-0',
          )}
        >
          {localLive && (
            <span
              ref={observeLive}
              aria-hidden
              data-live-ring
              className="pointer-events-none absolute inset-0 rounded-sm shadow-[0_0_0_2px_var(--color-live),0_0_34px_rgb(255_94_87/0.75)] motion-safe:animate-pulse-soft motion-safe:[animation-duration:2.4s]"
              style={{ animationPlayState: livePlayState }}
            />
          )}
          <span
            ref={observeCard}
            className={cn(
              'relative block aspect-3/4 overflow-hidden rounded-sm bg-raised ring-1 transition-[box-shadow] duration-180 ease-out',
              'shadow-[0_18px_34px_-10px_color-mix(in_srgb,var(--glow)_55%,transparent),0_8px_16px_rgb(0_0_0/0.5)]',
              'group-hover:shadow-[0_24px_40px_-10px_color-mix(in_srgb,var(--glow)_75%,transparent),0_10px_20px_rgb(0_0_0/0.55)]',
              'group-focus-visible:shadow-[0_24px_40px_-10px_color-mix(in_srgb,var(--glow)_75%,transparent),0_10px_20px_rgb(0_0_0/0.55)]',
              localLive
                ? 'ring-2 ring-live'
                : remote
                  ? 'ring-2 ring-tube'
                  : selected
                    ? 'ring-2 ring-phosphor'
                    : 'ring-bone/12 group-hover:ring-bone/30',
            )}
          >
            {!cardNear ? null : coverSrc ? (
              <img
                src={coverSrc}
                loading="lazy"
                alt=""
                className="block h-full w-full object-cover transition-transform duration-180 ease-out group-hover:scale-104 motion-reduce:group-hover:scale-100"
              />
            ) : (
              // Sin carátula: placa Raised con las iniciales en Big Shoulders.
              <span className="flex h-full w-full items-center justify-center bg-[repeating-linear-gradient(135deg,transparent_0_10px,rgb(233_228_216/0.03)_10px_11px)] px-3 text-center font-display text-[32px] leading-none font-bold text-dust">
                {initialsOf(game.title)}
              </span>
            )}

            <TiltGlare />

            {game.isLive ? (
              <span
                aria-hidden
                className="absolute top-1.75 right-1.75 flex size-2.75 items-center justify-center"
              >
                {!remote && (
                  <span
                    className="absolute inset-0 animate-led-ring rounded-full bg-live motion-reduce:hidden"
                    style={{ animationPlayState: livePlayState }}
                  />
                )}
                <span
                  className={cn(
                    'relative size-2.75 rounded-full ring-2 ring-cabinet/70',
                    remote
                      ? 'border-2 border-tube bg-cabinet shadow-[0_0_10px_var(--color-tube)]'
                      : 'bg-live shadow-[0_0_10px_var(--color-live)]',
                  )}
                />
              </span>
            ) : status === 'beaten' ? (
              <span
                aria-hidden
                data-beaten-badge
                className="absolute top-1.5 right-1.5 flex size-4.5 items-center justify-center rounded-full bg-st-beaten text-ink shadow-[0_0_0_2px_rgb(6_10_18/0.7),0_0_10px_var(--color-st-beaten)]"
              >
                <Check size={12} strokeWidth={3} />
              </span>
            ) : (
              <StatusLed
                status={status}
                className="absolute top-2 right-2 size-2.75 shadow-[0_0_0_2px_rgb(6_10_18/0.7),0_0_10px_var(--c)] transition-[filter] duration-200 group-data-tilting/tilt:brightness-150"
              />
            )}

            {/* Las horas a la izquierda; a la derecha, las doce semanas sobre la fecha. */}
            <span
              data-card-stats
              className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-x-1.5 gap-y-1 bg-linear-to-t from-[rgb(6_10_18/0.95)] from-35% to-transparent px-2 pt-6 pb-2"
            >
              <b className="font-display text-[22px] leading-none font-bold text-bone tabular-nums">
                {hoursText}
              </b>
              <span className="ml-auto flex flex-col items-end gap-1 text-right text-[11px] leading-tight">
                {playedWeeks > 0 && weeks && <WeekBars weeks={weeks} />}
                {localLive ? (
                  <span className="flex flex-col items-end">
                    <span className="font-semibold text-live-hi">playing now</span>
                    <span className="text-bone/85 tabular-nums">
                      {formatElapsed(elapsedSeconds)}
                    </span>
                  </span>
                ) : remote ? (
                  <span className="font-semibold text-tube">
                    {game.liveDeviceId ? `on ${nameOf(game.liveDeviceId)}` : 'on another PC'}
                  </span>
                ) : lastPlayed ? (
                  <span className="text-bone/85">{lastPlayed}</span>
                ) : null}
              </span>
            </span>

            {bar !== null && (
              <span
                aria-hidden
                data-card-progress
                className="absolute bottom-0 left-0 h-0.75 bg-(--c)"
                style={{ width: `${(bar * 100).toFixed(1)}%` }}
              />
            )}
          </span>
        </span>
      </TiltCover>
      <span className="mt-2 block">
        {/* Tres renglones como mucho, cortados entre palabras con «…» (P2-H8: un
            título de 300 letras eran trece renglones bajo la carátula). El
            nombre completo sigue en la etiqueta del botón y en la ficha. */}
        <span
          data-card-title
          className="line-clamp-3 text-small font-semibold wrap-break-word text-bone"
        >
          {game.title}
        </span>
        <span
          data-card-status
          className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-micro text-dust"
        >
          <StatusLed status={status} className="size-1.75" />
          <span>
            {statusWord}
            {way && ` · ${way}`}
            {since && ` · ${since}`}
          </span>
        </span>
      </span>
    </button>
  );
});

import { cn } from '@/lib/utils';
import type { SessionWithGame } from '../../../../shared/types';
import { useImageSrc } from '../../hooks/useImageSrc';
import { useNow } from '../../hooks/useNow';
import { formatHours } from '../../lib/format';
import { chartGroup, growX, useInView } from '../fx';
import { Tip, TipBody } from '../ui/tip';

// LA REGLA DE 24 H DE UN DÍA del diario: cada sesión es una barra colocada a
// su hora real, con la portada del juego dentro y un filo ámbar (rojo si está
// en marcha). Se lee como una línea de tiempo: cuándo jugaste y cuánto.
//
// Solo las sesiones con hora (datePrecision 'datetime'). Una que cruza la
// medianoche se corta en el borde del día; una en marcha llega hasta ahora.
// Las barras crecen desde su inicio la primera vez que la regla entra en
// pantalla (chart.ts); con reduced motion están enteras desde el principio.

const DAY_SECONDS = 24 * 3600;
const TICKS = [0, 3, 6, 9, 12, 15, 18, 21, 24];

type Bar = {
  session: SessionWithGame;
  left: number;
  width: number;
  live: boolean;
};

const RulerBar = ({ bar, index }: { bar: Bar; index: number }): React.JSX.Element => {
  const coverSrc = useImageSrc(bar.session.coverUrl, 'covers');
  const minutes = Math.round((bar.width / 100) * 24 * 60);
  return (
    <Tip
      label={
        <TipBody
          title={bar.session.gameTitle}
          detail={bar.live ? 'Playing now' : undefined}
          value={formatHours(minutes / 60)}
          tone={bar.live ? 'bone' : 'phosphor'}
        />
      }
    >
      <span
        className="absolute inset-y-1 block transition-[filter] duration-150 hover:brightness-125 motion-reduce:transition-none"
        style={{ left: `${bar.left}%`, width: `max(6px, ${bar.width}%)` }}
      >
        <span
          className={cn(
            'relative block h-full overflow-hidden rounded-[3px] border-l-2',
            bar.live
              ? 'border-live bg-live/35 shadow-[0_0_10px_rgb(255_94_87/0.45)]'
              : 'border-phosphor bg-phosphor/30 shadow-[0_0_8px_rgb(255_179_71/0.22)]',
            growX,
          )}
          style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
        >
          {coverSrc && (
            <img
              src={coverSrc}
              alt=""
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover opacity-45 mix-blend-luminosity"
            />
          )}
          <span
            aria-hidden
            className={cn(
              'absolute inset-0',
              bar.live
                ? 'bg-linear-to-r from-live/45 to-live/10'
                : 'bg-linear-to-r from-phosphor/40 to-phosphor/5',
            )}
          />
        </span>
      </span>
    </Tip>
  );
};

export const DayRuler = ({
  dayStart,
  sessions,
}: {
  dayStart: Date;
  sessions: readonly SessionWithGame[];
}): React.JSX.Element | null => {
  const hasLive = sessions.some((session) => session.endedAt === null);
  const now = useNow(hasLive);
  const { observe, inView } = useInView();

  const startMs = dayStart.getTime();
  const bars: Bar[] = sessions
    .filter((session) => session.datePrecision === 'datetime')
    .map((session) => {
      const live = session.endedAt === null;
      const begin = Math.max(0, (session.startedAt.getTime() - startMs) / 1000);
      const length = live
        ? Math.max(0, (now - session.startedAt.getTime()) / 1000)
        : (session.durationSec ?? 0);
      const end = Math.min(DAY_SECONDS, begin + length);
      return {
        session,
        live,
        left: (begin / DAY_SECONDS) * 100,
        width: (Math.max(0, end - begin) / DAY_SECONDS) * 100,
      };
    })
    // Las más antiguas primero: la más reciente queda encima si se pisan.
    .reverse();

  if (bars.length === 0) return null;

  return (
    <div
      ref={observe}
      data-inview={inView || undefined}
      className={cn(chartGroup, 'min-w-0')}
      role="img"
      aria-label={`Timeline of the day: ${bars.length} ${bars.length === 1 ? 'session' : 'sessions'}`}
    >
      <div className="relative h-9 overflow-hidden rounded-sm border border-line bg-inset">
        {/* Las horas: una línea fina cada 3 h y la noche más oscura. */}
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 w-1/4 bg-[repeating-linear-gradient(90deg,transparent_0_6px,rgb(233_228_216/0.025)_6px_7px)]"
        />
        {TICKS.slice(1, -1).map((hour) => (
          <span
            key={hour}
            aria-hidden
            className={cn('absolute inset-y-0 w-px', hour % 6 === 0 ? 'bg-bone/12' : 'bg-bone/5')}
            style={{ left: `${(hour / 24) * 100}%` }}
          />
        ))}
        {bars.map((bar, index) => (
          <RulerBar key={bar.session.id} bar={bar} index={bars.length - 1 - index} />
        ))}
      </div>
      <div aria-hidden className="relative mt-1 h-4 text-micro text-dust tabular-nums">
        {TICKS.filter((hour) => hour % 6 === 0).map((hour) => (
          <span
            key={hour}
            className={cn(
              'absolute top-0',
              hour === 0 ? 'left-0' : hour === 24 ? 'right-0' : '-translate-x-1/2',
            )}
            style={hour === 0 || hour === 24 ? undefined : { left: `${(hour / 24) * 100}%` }}
          >
            {String(hour).padStart(2, '0')}:00
          </span>
        ))}
      </div>
    </div>
  );
};

import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { SessionsSummary } from '../../../../shared/domain/sessionsSummary';
import type { GameId } from '../../../../shared/entityIds';
import { formatHours } from '../../lib/format';
import { chartGroup, growX, growY, spinIn, TiltCover, TiltGlare, useInView } from '../fx';
import { GameCover } from '../GameCover';
import { focusRing } from '../shell/controls';
import { Figure } from './Figure';

// LOS INSIGHTS DEL PERIODO: qué jugaste más, a qué hora sueles jugar (un
// reloj de 24 h), qué día de la semana pesa más y cuánto dura tu sesión
// típica. Todo sale del resumen del filtro (shared/domain/sessionsSummary),
// que a su vez reutiliza las reglas de Stats.
//
// Las barras crecen y el reloj gira al entrar en pantalla (fx/chart.ts).

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAY_NAMES = [
  'Mondays',
  'Tuesdays',
  'Wednesdays',
  'Thursdays',
  'Fridays',
  'Saturdays',
  'Sundays',
];

const daypartOf = (hour: number): string => {
  if (hour < 6) return 'late at night';
  if (hour < 12) return 'in the morning';
  if (hour < 18) return 'in the afternoon';
  return 'in the evening';
};

const hourLabel = (hour: number): string => `${String(hour).padStart(2, '0')}:00`;

// Cuántas sesiones caen en cada tramo de duración (los de Stats).
const LENGTH_LABELS = ['<30m', '30m–1h', '1–2h', '2–4h', '4h+'];

const LengthBars = ({ counts }: { counts: number[] }): React.JSX.Element => {
  const max = Math.max(...counts);
  const peak = max > 0 ? counts.indexOf(max) : -1;
  return (
    <div
      className="mt-auto grid min-h-16 flex-1 grid-cols-5 items-end gap-1.5"
      role="img"
      aria-label={`Session lengths: ${counts
        .map((count, index) => `${LENGTH_LABELS[index]} ${count}`)
        .join(', ')}`}
    >
      {counts.map((count, index) => (
        <span
          key={LENGTH_LABELS[index]}
          className="flex h-full min-w-0 flex-col items-center justify-end gap-1"
        >
          <span className="text-micro text-dust tabular-nums">{count}</span>
          <span
            className={cn(
              'block w-full rounded-t-[3px]',
              index === peak ? 'bg-tube/80 shadow-[0_0_10px_rgb(95_211_224/0.35)]' : 'bg-tube/30',
              growY,
            )}
            style={{
              height: `${max > 0 ? Math.max(4, (count / max) * 100) : 4}%`,
              animationDelay: `${index * 50}ms`,
            }}
          />
          <span className="text-micro whitespace-nowrap text-dust">{LENGTH_LABELS[index]}</span>
        </span>
      ))}
    </div>
  );
};

const Tile = ({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}): React.JSX.Element => (
  <section
    aria-label={title}
    className={cn(
      'flex min-w-0 flex-col gap-3 rounded-md border border-line bg-panel p-4',
      className,
    )}
  >
    <h3 className="text-small font-semibold text-dust">{title}</h3>
    {children}
  </section>
);

// El reloj: 24 radios, uno por hora, tan largos como lo jugado a esa hora. La
// hora pico en ámbar con halo; medianoche arriba, como un reloj de 24 h.
const HourClock = ({ hours }: { hours: number[] }): React.JSX.Element => {
  const max = Math.max(...hours);
  const peak = max > 0 ? hours.indexOf(max) : -1;
  const size = 140;
  const center = size / 2;
  const inner = 20;
  const outer = 54;
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="size-35 flex-none overflow-visible"
      role="img"
      aria-label={peak >= 0 ? `Most playtime starts around ${hourLabel(peak)}` : 'No tracked time'}
    >
      <circle
        cx={center}
        cy={center}
        r={outer}
        className="fill-none stroke-bone/6"
        strokeWidth={1}
      />
      <circle
        cx={center}
        cy={center}
        r={inner - 4}
        className="fill-inset stroke-line"
        strokeWidth={1}
      />
      <g className={spinIn}>
        {hours.map((seconds, hour) => {
          const angle = (hour / 24) * Math.PI * 2 - Math.PI / 2;
          const length = max > 0 ? (seconds / max) * (outer - inner) : 0;
          const x1 = center + Math.cos(angle) * inner;
          const y1 = center + Math.sin(angle) * inner;
          const x2 = center + Math.cos(angle) * (inner + Math.max(2, length));
          const y2 = center + Math.sin(angle) * (inner + Math.max(2, length));
          return (
            <line
              key={hour}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              strokeWidth={hour === peak ? 6 : 4.5}
              strokeLinecap="round"
              className={cn(
                hour === peak
                  ? 'stroke-phosphor drop-shadow-[0_0_4px_rgb(255_179_71/0.7)]'
                  : seconds > 0
                    ? 'stroke-phosphor/45'
                    : 'stroke-bone/8',
              )}
            />
          );
        })}
      </g>
      {[0, 6, 12, 18].map((hour) => {
        const angle = (hour / 24) * Math.PI * 2 - Math.PI / 2;
        return (
          <text
            key={hour}
            x={center + Math.cos(angle) * (outer + 11)}
            y={center + Math.sin(angle) * (outer + 11)}
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-dust text-[10px] tabular-nums"
          >
            {hour}
          </text>
        );
      })}
    </svg>
  );
};

export const PeriodInsights = ({
  summary,
  leading,
}: {
  summary: SessionsSummary;
  // Lo que va antes de las tarjetas en la misma rejilla (el calendario hasta
  // xl): a su lado se pone «Most played» y debajo las otras tres.
  leading?: React.ReactNode;
}): React.JSX.Element => {
  const navigate = useNavigate();
  const { observe, inView } = useInView();
  const top = summary.topGames[0] ?? null;
  const rest = summary.topGames.slice(1, 5);
  const topSeconds = top?.seconds ?? 0;

  const hourMax = Math.max(...summary.hourSeconds);
  const peakHour = hourMax > 0 ? summary.hourSeconds.indexOf(hourMax) : null;
  const weekdayMax = Math.max(...summary.weekdaySeconds);
  const peakWeekday = weekdayMax > 0 ? summary.weekdaySeconds.indexOf(weekdayMax) : null;

  const openGame = (gameId: GameId): void => {
    void navigate(`/games/${gameId}`);
  };

  return (
    <div
      ref={observe}
      data-inview={inView || undefined}
      className={cn(
        chartGroup,
        'grid gap-4 md:grid-cols-[21rem_minmax(0,1fr)_minmax(0,1fr)]',
        'xl:grid-cols-[minmax(0,1.45fr)_repeat(3,minmax(0,1fr))]',
      )}
    >
      {leading}
      <Tile title="Most played" className="md:col-span-2 xl:col-span-1">
        {top ? (
          <div className="flex min-w-0 gap-4">
            <button
              type="button"
              onClick={() => openGame(top.gameId)}
              aria-label={`Open ${top.gameTitle}`}
              className={cn('flex-none rounded-sm', focusRing)}
            >
              <TiltCover className="rounded-sm">
                <span className="relative block h-24 w-18 overflow-hidden rounded-sm border border-line-strong bg-raised shadow-lift">
                  <GameCover url={top.coverUrl} className="h-full w-full" iconSize={18} />
                  <TiltGlare />
                </span>
              </TiltCover>
            </button>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-body font-semibold text-bone">{top.gameTitle}</span>
              <span className="flex items-baseline gap-2">
                <Figure
                  value={formatHours(top.seconds / 3600)}
                  className="text-[30px] text-phosphor"
                />
                <span className="text-small text-dust tabular-nums">
                  {summary.seconds > 0
                    ? `${Math.round((top.seconds / summary.seconds) * 100)}% of the time`
                    : ''}
                </span>
              </span>
              {rest.length > 0 && (
                <ul className="mt-1 flex flex-col gap-1.5">
                  {rest.map((game) => (
                    <li key={game.gameId}>
                      <button
                        type="button"
                        onClick={() => openGame(game.gameId)}
                        className={cn(
                          'grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-xs text-left',
                          'text-small text-dust transition-colors hover:text-bone',
                          focusRing,
                        )}
                      >
                        <span className="min-w-0">{game.gameTitle}</span>
                        <span className="tabular-nums">{formatHours(game.seconds / 3600)}</span>
                        <span className="col-span-2 block h-1 overflow-hidden rounded-full bg-bone/8">
                          <span
                            className={cn('block h-full rounded-full bg-phosphor/55', growX)}
                            style={{
                              width: `${Math.max(3, (game.seconds / topSeconds) * 100)}%`,
                            }}
                          />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <p className="text-small text-dust">No playtime in this period yet.</p>
        )}
      </Tile>

      <Tile title="Favourite hour">
        <div className="flex items-center gap-4">
          <HourClock hours={summary.hourSeconds} />
          <p className="min-w-0 text-small text-dust">
            {peakHour !== null ? (
              <>
                <span className="block font-display text-[30px] leading-none font-bold text-bone tabular-nums">
                  {hourLabel(peakHour)}
                </span>
                <span className="mt-1 block">Most sessions start {daypartOf(peakHour)}</span>
              </>
            ) : (
              'No tracked time yet.'
            )}
          </p>
        </div>
      </Tile>

      <Tile title="Strongest day">
        <div className="flex h-full flex-col gap-2">
          <span className="font-display text-[30px] leading-none font-bold text-bone">
            {peakWeekday !== null ? WEEKDAY_NAMES[peakWeekday] : '—'}
          </span>
          <div className="mt-auto grid min-h-20 flex-1 grid-cols-7 items-end gap-1.5" aria-hidden>
            {summary.weekdaySeconds.map((seconds, index) => (
              <span
                key={WEEKDAYS[index]}
                className="flex h-full flex-col items-center justify-end gap-1"
              >
                <span
                  className={cn(
                    'block w-full rounded-t-[3px]',
                    index === peakWeekday
                      ? 'bg-phosphor shadow-[0_0_10px_rgb(255_179_71/0.4)]'
                      : 'bg-phosphor/30',
                    growY,
                  )}
                  style={{
                    height: `${weekdayMax > 0 ? Math.max(4, (seconds / weekdayMax) * 100) : 4}%`,
                    animationDelay: `${index * 45}ms`,
                  }}
                />
                <span
                  className={cn(
                    'text-micro',
                    index === peakWeekday ? 'font-semibold text-phosphor' : 'text-dust',
                  )}
                >
                  {WEEKDAYS[index].charAt(0)}
                </span>
              </span>
            ))}
          </div>
        </div>
      </Tile>

      <Tile title="Typical session">
        <dl className="grid grid-cols-2 gap-4">
          <div className="flex flex-col-reverse">
            <dt className="mt-1 text-micro text-dust">average</dt>
            <dd>
              <Figure
                value={formatHours(summary.avgSec / 3600)}
                className="text-[28px] text-bone"
              />
            </dd>
          </div>
          <div className="flex flex-col-reverse">
            <dt className="mt-1 text-micro text-dust">median</dt>
            <dd>
              <Figure
                value={formatHours(summary.medianSec / 3600)}
                className="text-[28px] text-bone"
              />
            </dd>
          </div>
        </dl>
        <LengthBars counts={summary.lengthCounts} />
      </Tile>
    </div>
  );
};

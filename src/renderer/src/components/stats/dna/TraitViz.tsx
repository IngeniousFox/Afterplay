import { cn } from '@/lib/utils';
import type { PlayerDnaDetails, PlayerDnaFact } from '../../../../../shared/playerDna';
import { chartGroup, growX, growY, spinIn, useInView } from '../../fx';

// LAS MINI GRÁFICAS DE CADA RASGO. Cada una pinta el dato de detalle del
// MISMO resumen del que sale la cifra citada (src/main/playerDna/summary.ts,
// guardado con el perfil), nunca algo que haya escrito el modelo. El tipo de
// gráfica lo decide el id del hecho:
//
//   time.*                         reloj de 24 h con la franja resaltada
//   week.*                         7 barras, lunes a domingo
//   sessions.*                     5 barras por duración de sesión
//   genre.X.finish_rate/drop_rate  X frente a la media de tu biblioteca
//   genre.most_dropped             ídem, con la tasa de abandono
//   genre.X.share/hours            reparto de horas por género
//   library.finish_rate/drop_rate  terminados / abandonados / el resto
//   focus.*, top.N                 la porción de tus horas del top
//   finish.hltb_ratio              medidor frente a HowLongToBeat (1×)
//   drop.median_hltb_share         medidor del % de main story jugado
//   streak.longest                 casillas de la racha
//   cualquier otro %               anillo
//
// Sin dato de detalle (un perfil antiguo o sin base), no hay gráfica: la
// tarjeta se queda con su cifra. Todas entran con las clases de chart.ts
// (crecen al entrar en vista; con reduced motion están enteras).

type Size = 'sm' | 'lg';

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const BUCKET_LABELS = ['<30m', '30-60m', '1-2h', '2-3h', '3h+'];

const pct = (value: number): string => `${Math.round(value)}%`;

// ── Reloj de 24 h ────────────────────────────────────────────────────────
const hourRange = (factId: string, byHour: readonly number[]): Set<number> => {
  const range = (from: number, to: number): number[] =>
    Array.from({ length: to - from }, (_, index) => from + index);
  switch (factId) {
    case 'time.night_share':
      return new Set(range(0, 6));
    case 'time.morning_share':
      return new Set(range(6, 12));
    case 'time.afternoon_share':
      return new Set(range(12, 18));
    case 'time.evening_share':
      return new Set(range(18, 24));
    case 'time.late_share':
      return new Set([22, 23, ...range(0, 6)]);
    case 'time.after_midnight_sessions':
      return new Set(range(0, 5));
    default: {
      // La hora punta: la más alta del reparto (la misma regla que el hecho).
      const peak = byHour.indexOf(Math.max(...byHour));
      return new Set([peak]);
    }
  }
};

const Clock24 = ({
  byHour,
  highlight,
  size,
}: {
  byHour: readonly number[];
  highlight: ReadonlySet<number>;
  size: Size;
}): React.JSX.Element => {
  const max = Math.max(...byHour, 0.0001);
  // viewBox de 120: a 112 px de ancho (sm) las etiquetas de 13 quedan a ~12 px.
  const center = 60;
  const inner = 20;
  const outer = 44;
  return (
    <svg
      viewBox="0 0 120 120"
      className={cn('flex-none', size === 'lg' ? 'size-60' : 'size-28')}
      role="img"
      aria-label="Your play by hour of the day"
    >
      <circle cx={center} cy={center} r={inner - 3} className="fill-none stroke-line" />
      <g className={spinIn}>
        <circle cx={center} cy={center} r={outer + 2} className="fill-none stroke-none" />
        {byHour.map((hours, hour) => {
          const angle = ((hour * 15 - 90) * Math.PI) / 180;
          const length = 3 + ((outer - inner - 3) * hours) / max;
          const x1 = center + Math.cos(angle) * inner;
          const y1 = center + Math.sin(angle) * inner;
          const x2 = center + Math.cos(angle) * (inner + length);
          const y2 = center + Math.sin(angle) * (inner + length);
          return (
            <line
              key={hour}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              strokeWidth={4.2}
              strokeLinecap="round"
              className={
                highlight.has(hour)
                  ? 'stroke-phosphor [filter:drop-shadow(0_0_3px_rgb(255_179_71/0.7))]'
                  : 'stroke-dust/35'
              }
            />
          );
        })}
      </g>
      {[
        ['0', center, 9],
        ['6', 115, center + 4],
        ['12', center, 118],
        ['18', 5, center + 4],
      ].map(([label, x, y]) => (
        <text
          key={label}
          x={x}
          y={y}
          textAnchor="middle"
          className="fill-dust font-sans text-[13px] font-semibold"
        >
          {label}
        </text>
      ))}
    </svg>
  );
};

// ── Barras verticales (días, duraciones) ─────────────────────────────────
const Columns = ({
  values,
  labels,
  highlight,
  size,
  title,
}: {
  values: readonly number[];
  labels: readonly string[];
  highlight: ReadonlySet<number>;
  size: Size;
  title: string;
}): React.JSX.Element => {
  const max = Math.max(...values, 0.0001);
  return (
    <div role="img" aria-label={title} className="flex w-full min-w-0 items-end gap-1.5">
      {values.map((value, index) => (
        <div key={index} className="flex min-w-0 flex-1 flex-col items-center gap-1">
          <div className={cn('flex w-full items-end', size === 'lg' ? 'h-28' : 'h-16')}>
            <span
              className={cn(
                'block w-full rounded-t-[3px]',
                growY,
                highlight.has(index)
                  ? 'bg-phosphor shadow-[0_0_10px_rgb(255_179_71/0.45)]'
                  : 'bg-dust/30',
              )}
              style={{
                height: `${Math.max(4, (value / max) * 100)}%`,
                animationDelay: `${index * 40}ms`,
              }}
            />
          </div>
          <span
            className={cn(
              'text-micro leading-none whitespace-nowrap',
              highlight.has(index) ? 'font-semibold text-phosphor' : 'text-dust',
            )}
          >
            {labels[index]}
          </span>
        </div>
      ))}
    </div>
  );
};

// ── Barras horizontales comparadas ───────────────────────────────────────
const Compare = ({
  rows,
}: {
  rows: { label: string; value: number; strong: boolean }[];
}): React.JSX.Element => (
  <div className="flex w-full min-w-0 flex-col gap-2">
    {rows.map((row) => (
      <div
        key={row.label}
        className="grid grid-cols-[minmax(0,7.5rem)_1fr_2.75rem] items-center gap-2"
      >
        <span
          className={cn(
            'text-small leading-tight break-words',
            row.strong ? 'font-semibold text-bone' : 'text-dust',
          )}
        >
          {row.label}
        </span>
        <span className="h-2.5 overflow-hidden rounded-full bg-raised">
          <span
            className={cn(
              'block h-full rounded-full',
              growX,
              row.strong ? 'bg-phosphor shadow-[0_0_8px_rgb(255_179_71/0.5)]' : 'bg-dust/45',
            )}
            style={{ width: `${Math.min(100, Math.max(2, row.value))}%` }}
          />
        </span>
        <span
          className={cn(
            'text-right text-small tabular-nums',
            row.strong ? 'font-semibold text-phosphor' : 'text-dust',
          )}
        >
          {pct(row.value)}
        </span>
      </div>
    ))}
  </div>
);

// ── Una barra partida en tramos, con leyenda ─────────────────────────────
const Split = ({
  parts,
}: {
  parts: { label: string; value: number; tone: 'phosphor' | 'tube' | 'dust' | 'faint' }[];
}): React.JSX.Element => {
  const tone = {
    phosphor: 'bg-phosphor',
    tube: 'bg-tube',
    dust: 'bg-dust/50',
    faint: 'bg-raised',
  } as const;
  const dot = {
    phosphor: 'bg-phosphor',
    tube: 'bg-tube',
    dust: 'bg-dust/50',
    faint: 'bg-line-strong',
  } as const;
  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <div className={cn('flex h-3 w-full overflow-hidden rounded-full bg-raised', growX)}>
        {parts.map((part) => (
          <span
            key={part.label}
            className={cn('h-full', tone[part.tone])}
            style={{ width: `${Math.max(0, part.value)}%` }}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {parts.map((part) => (
          <span key={part.label} className="flex items-center gap-1.5 text-small text-dust">
            <span className={cn('size-2 flex-none rounded-full', dot[part.tone])} />
            <span className="break-words">{part.label}</span>
            <span className="text-bone tabular-nums">{pct(part.value)}</span>
          </span>
        ))}
      </div>
    </div>
  );
};

// ── Medidor con una línea de referencia ──────────────────────────────────
const Gauge = ({
  value,
  max,
  mark,
  markLabel,
  valueLabel,
  ticks,
}: {
  value: number;
  max: number;
  mark: number;
  markLabel: string;
  valueLabel: string;
  ticks: string[];
}): React.JSX.Element => {
  const position = (x: number): string => `${Math.min(100, Math.max(0, (x / max) * 100))}%`;
  return (
    <div className="w-full min-w-0 pt-6">
      <div className="relative h-3 rounded-full bg-[linear-gradient(90deg,rgb(95_211_224/0.35),rgb(255_179_71/0.15)_50%,rgb(255_179_71/0.5))]">
        <span
          className="absolute -top-1.5 bottom-[-6px] w-0.5 bg-bone/70"
          style={{ left: position(mark) }}
        />
        <span
          className={cn(
            'absolute -top-6 text-micro font-semibold whitespace-nowrap text-bone',
            // Pegada a un borde, la etiqueta se alinea hacia dentro (no se corta).
            mark / max >= 0.85 ? '-translate-x-full' : '-translate-x-1/2',
          )}
          style={{ left: position(mark) }}
        >
          {markLabel}
        </span>
        <span
          className={cn(
            'absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-cabinet bg-phosphor shadow-[0_0_12px_rgb(255_179_71/0.8)]',
            'animate-pop-in [animation-delay:300ms] motion-reduce:animate-none',
          )}
          style={{ left: position(value) }}
          aria-hidden
        />
      </div>
      <div className="mt-2 flex justify-between text-micro text-dust tabular-nums">
        {ticks.map((tick) => (
          <span key={tick}>{tick}</span>
        ))}
      </div>
      <span className="sr-only">{valueLabel}</span>
    </div>
  );
};

// ── Anillo de porcentaje ─────────────────────────────────────────────────
const Ring = ({ value, size }: { value: number; size: Size }): React.JSX.Element => {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const filled = (Math.min(100, Math.max(0, value)) / 100) * circumference;
  return (
    <svg
      viewBox="0 0 64 64"
      className={cn('flex-none -rotate-90', size === 'lg' ? 'size-32' : 'size-20')}
      aria-hidden
    >
      <circle cx="32" cy="32" r={radius} strokeWidth="7" className="fill-none stroke-raised" />
      <g className={spinIn}>
        <circle
          cx="32"
          cy="32"
          r={radius}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          className="fill-none stroke-phosphor [filter:drop-shadow(0_0_3px_rgb(255_179_71/0.6))]"
        />
      </g>
    </svg>
  );
};

// ── Casillas de racha ────────────────────────────────────────────────────
const StreakCells = ({ days }: { days: number }): React.JSX.Element => {
  const cells = Math.min(days, 35);
  const total = Math.max(14, Math.ceil(cells / 7) * 7);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-[repeat(7,minmax(0,0.875rem))] gap-1" aria-hidden>
        {Array.from({ length: total }, (_, index) => (
          <span
            key={index}
            className={cn(
              'aspect-square rounded-[3px]',
              index < cells
                ? 'animate-pop-in bg-phosphor shadow-[0_0_6px_rgb(255_179_71/0.5)] motion-reduce:animate-none'
                : 'bg-raised',
            )}
            style={index < cells ? { animationDelay: `${Math.min(index, 20) * 25}ms` } : undefined}
          />
        ))}
      </div>
      {days > cells && <span className="text-micro text-dust">and {days - cells} more</span>}
    </div>
  );
};

/** ¿Tiene este hecho una gráfica con los datos que hay? */
const vizFor = (fact: PlayerDnaFact, details: PlayerDnaDetails, size: Size): React.ReactNode => {
  const id = fact.id;
  if (id.startsWith('time.') && details.byHour.length === 24) {
    return (
      <Clock24 byHour={details.byHour} highlight={hourRange(id, details.byHour)} size={size} />
    );
  }
  if (id.startsWith('week.') && details.byWeekday.length === 7) {
    const values = details.byWeekday;
    const highlight =
      id === 'week.weekend_share'
        ? new Set([5, 6])
        : id === 'week.quiet_day_share'
          ? new Set([values.indexOf(Math.min(...values))])
          : new Set([values.indexOf(Math.max(...values))]);
    return (
      <Columns
        values={values}
        labels={DAY_LABELS}
        highlight={highlight}
        size={size}
        title={`Your hours by weekday, ${[...highlight].map((day) => DAY_NAMES[day]).join(' and ')} highlighted`}
      />
    );
  }
  if (id.startsWith('sessions.') && details.sessionBuckets.length === 5) {
    const highlight =
      id === 'sessions.under_hour_share'
        ? new Set([0, 1])
        : id === 'sessions.median_minutes'
          ? new Set([
              fact.value < 30
                ? 0
                : fact.value < 60
                  ? 1
                  : fact.value < 120
                    ? 2
                    : fact.value < 180
                      ? 3
                      : 4,
            ])
          : id === 'sessions.longest_hours'
            ? new Set([4])
            : new Set([0, 1, 2, 3, 4]);
    return (
      <Columns
        values={details.sessionBuckets}
        labels={BUCKET_LABELS}
        highlight={highlight}
        size={size}
        title="Your sessions by length"
      />
    );
  }
  const genreRate = /^genre\.(.+)\.(finish_rate|drop_rate)$/.exec(id);
  if (genreRate) {
    const genre = details.genres.find((row) => row.slug === genreRate[1]);
    const library =
      genreRate[2] === 'finish_rate' ? details.libraryFinishRate : details.libraryDropRate;
    if (genre && library !== null) {
      return (
        <Compare
          rows={[
            { label: genre.name, value: fact.value, strong: true },
            { label: 'Your library', value: library, strong: false },
          ]}
        />
      );
    }
  }
  if (id === 'genre.most_dropped' && details.libraryDropRate !== null) {
    return (
      <Compare
        rows={[
          { label: 'This genre', value: fact.value, strong: true },
          { label: 'Your library', value: details.libraryDropRate, strong: false },
        ]}
      />
    );
  }
  const genreShare = /^genre\.(.+)\.(share|hours)$/.exec(id);
  if (genreShare && details.genres.length > 0) {
    const top = details.genres.slice(0, 3);
    const highlighted = details.genres.find((row) => row.slug === genreShare[1]);
    const shown =
      highlighted && !top.includes(highlighted) ? [highlighted, ...top.slice(0, 2)] : top;
    const rest = Math.max(0, 100 - shown.reduce((sum, row) => sum + row.share, 0));
    return (
      <Split
        parts={[
          ...shown.map((row) => ({
            label: row.name,
            value: row.share,
            tone: row.slug === genreShare[1] ? ('phosphor' as const) : ('dust' as const),
          })),
          ...(rest >= 1 ? [{ label: 'Other', value: rest, tone: 'faint' as const }] : []),
        ]}
      />
    );
  }
  if (
    (id === 'library.finish_rate' || id === 'library.drop_rate') &&
    details.libraryFinishRate !== null &&
    details.libraryDropRate !== null
  ) {
    return (
      <Split
        parts={[
          { label: 'Finished', value: details.libraryFinishRate, tone: 'phosphor' },
          { label: 'Dropped', value: details.libraryDropRate, tone: 'tube' },
          {
            label: 'Playing or paused',
            value: Math.max(0, 100 - details.libraryFinishRate - details.libraryDropRate),
            tone: 'faint',
          },
        ]}
      />
    );
  }
  const topMatch = /^top\.(\d+)$/.exec(id);
  if (
    (id === 'focus.top1_share' || id === 'focus.top3_share' || topMatch) &&
    details.topShares.length > 0
  ) {
    const highlighted = topMatch
      ? [Number(topMatch[1]) - 1]
      : id === 'focus.top1_share'
        ? [0]
        : [0, 1, 2];
    const share = highlighted.reduce((sum, index) => sum + (details.topShares[index] ?? 0), 0);
    return (
      <Split
        parts={[
          {
            label: topMatch ? `#${topMatch[1]}` : id === 'focus.top1_share' ? 'Top game' : 'Top 3',
            value: share,
            tone: 'phosphor',
          },
          { label: 'Everything else', value: Math.max(0, 100 - share), tone: 'faint' },
        ]}
      />
    );
  }
  if (id === 'finish.hltb_ratio') {
    return (
      <Gauge
        value={fact.value}
        max={2}
        mark={1}
        markLabel="HowLongToBeat"
        valueLabel={`${fact.value.toFixed(1)} times the main story`}
        ticks={['0×', '1×', '2×']}
      />
    );
  }
  if (id === 'drop.median_hltb_share') {
    return (
      <Gauge
        value={fact.value}
        max={100}
        mark={100}
        markLabel="Credits"
        valueLabel={`${pct(fact.value)} of the main story`}
        ticks={['0%', '50%', '100%']}
      />
    );
  }
  if (id === 'streak.longest') return <StreakCells days={fact.value} />;
  if (fact.unit === 'percent') return <Ring value={fact.value} size={size} />;
  return null;
};

export const TraitViz = ({
  fact,
  details,
  size = 'sm',
  className,
}: {
  fact: PlayerDnaFact;
  details: PlayerDnaDetails | undefined;
  size?: Size;
  className?: string;
}): React.JSX.Element | null => {
  const { observe, inView } = useInView();
  const viz = details ? vizFor(fact, details, size) : null;
  if (!viz) return null;
  return (
    <div
      ref={observe}
      data-inview={inView || undefined}
      className={cn(chartGroup, 'afterplay-player-dna-viz flex min-w-0 items-center', className)}
    >
      {viz}
    </div>
  );
};

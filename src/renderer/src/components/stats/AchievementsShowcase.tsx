import { cn } from '../../lib/utils';
import { ChevronRight, Crown, Medal, Sparkles, Target, Trophy } from 'lucide-react';
import { type CSSProperties, useRef, useState } from 'react';
import type { AchievementsOverview, TimeFormat } from '../../../../shared/types';
import { useAchievementsOverview } from '../../hooks/achievements';
import { useTimeFormat } from '../../hooks/settings';
import { useImageSrc } from '../../hooks/useImageSrc';
import { useOffscreenAnimation } from '../../hooks/useOffscreenAnimation';
import { chartGroup, chartPaused, useInView } from '../fx/chart';
import { GlowText } from '../fx/GlowText';
import { requestAchievementFlash } from '../../lib/achievementFlash';
import { percentLabel } from '../../lib/achievements';
import { RARE, ULTRA_RARE } from '../../../../shared/achievements';
import { ACHIEVEMENT_SOURCE_LABEL } from '../../lib/achievementSources';
// Rareza en Fósforo (stats-cabinet.png): común en gris, raro en Tube y ultra
// raro en ámbar — el ámbar se reserva para lo que de verdad es excepcional.
const COMMON_COLOR = 'var(--color-dust)';
const RARE_COLOR = 'var(--color-tube)';
const ULTRA_COLOR = 'var(--color-phosphor)';
const ACCENT = 'var(--color-phosphor)';
const tint = (color: string, percent: number): string =>
  `color-mix(in srgb, ${color} ${percent}%, transparent)`;
const rarityAccent = (percent: number | null): string =>
  percent === null || percent >= RARE
    ? COMMON_COLOR
    : percent < ULTRA_RARE
      ? ULTRA_COLOR
      : RARE_COLOR;
import { formatByPrecision } from '../../lib/format';
import { floatingPanelClass } from '../../lib/styles';
import { GameCover } from '../GameCover';
import { columnCenters } from './kit/chartHoverDom';
import { Tip, TipBody } from '@/components/ui/tip';
import { ChartTip, ChartTipBody } from './kit/chartHover';
import { chartTipPosition, hoverDim, nearestIndex, pointerIn } from './kit/chartHoverMath';
import { StatsPager } from './StatsPager';
import { usePagedYear } from './usePagedYear';
import type { GameId } from '../../../../shared/entityIds';

// El bloque de trofeos de Stats (LOGROS-IDEAS.md §3-4): la vitrina de la
// CASA entera — salón de la fama, perfil de rareza, muro de 100% y "almost
// there". Respeta el filtro de año de la pantalla: con un año elegido, la
// fama y la rareza hablan solo de ese año (fechas fiables), el muro pasa a
// "perfeccionados ese año" (por la fecha del último logro), y la columna
// derecha cambia de gráfica de años a mes-a-mes + los juegos del año. Todo
// con el lenguaje interactivo del resto de Stats: el hover del Status
// Breakdown en el perfil de rareza, el CategoryBarChart de Hours per month
// para los meses, y la galería del Completed para los 100%.

const CARD_CLASS = 'rounded-md border border-line bg-panel px-5 py-4.5';

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

// Carátulas por página del muro de 100% — el mismo grid-cols-8 del Completed.
const PERFECT_PER_PAGE = 8;

// ── Meses apilados por rareza ───────────────────────────────────────────────
// Rarity needs stacked bars. Keep the plot compact while its panel stretches
// to match the adjacent games list; center the plot instead of stretching empty tracks.

const MONTH_BAR_AREA = 104;
const MONTH_LABEL_SPACE = 18;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** «12 common · 3 rare · 1 ultra», sin los cubos a cero salvo el común. */
const rarityBreakdown = (entry: { total: number; rare: number; ultra: number }): string =>
  [
    `${entry.total - entry.rare - entry.ultra} common`,
    entry.rare > 0 ? `${entry.rare} rare` : null,
    entry.ultra > 0 ? `${entry.ultra} ultra` : null,
  ]
    .filter(Boolean)
    .join(' · ');

const RarityMonthChart = ({
  months,
  year,
  yearTotal,
}: {
  months: NonNullable<AchievementsOverview['unlockedByMonth']>;
  year: number;
  yearTotal: number;
}): React.JSX.Element => {
  // El hover común de Stats (kit/chartHover): el mes más cercano al puntero
  // (toda su franja) se enciende, el resto se apaga y su desglose va en una
  // ficha flotante. La cabecera es FIJA: antes cambiaba al desglose del mes.
  const [hover, setHover] = useState<{ index: number; centers: number[]; width: number } | null>(
    null,
  );
  const hoveredMonth = hover?.index ?? null;
  const maxTotal = Math.max(0, ...months.map((month) => month.total));
  const peakMonth = maxTotal > 0 ? months.findIndex((month) => month.total === maxTotal) : -1;
  const barPxOf = (total: number): number =>
    maxTotal > 0 && total > 0
      ? Math.max(5, (total / maxTotal) * (MONTH_BAR_AREA - MONTH_LABEL_SPACE))
      : 0;

  const pick = (event: React.MouseEvent<HTMLDivElement>): void => {
    const centers = columnCenters(event.currentTarget, '[data-month]');
    const index = nearestIndex(centers, pointerIn(event).x);
    const width = event.currentTarget.getBoundingClientRect().width;
    setHover((current) =>
      index === null
        ? null
        : current?.index === index && current.width === width
          ? current
          : { index, centers, width },
    );
  };
  const hovered = hover ? months[hover.index] : undefined;
  const tip =
    hover && hovered
      ? chartTipPosition(hover.centers[hover.index] ?? 0, MONTH_BAR_AREA - barPxOf(hovered.total), {
          left: 0,
          right: hover.width,
          top: 0,
          bottom: MONTH_BAR_AREA,
        })
      : null;

  return (
    <div className={`${CARD_CLASS} flex h-full flex-col`} data-testid="achievement-month-card">
      <div className="flex items-baseline justify-between gap-3">
        <div className="text-[16px] leading-tight font-semibold text-bone">Unlocks by month</div>
        <div className="text-micro font-semibold text-dust tabular-nums">
          {yearTotal} in {year}
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-center">
        <div
          className="afterplay-month-stage relative mt-3.5 flex flex-none items-end gap-1.5"
          style={{ height: MONTH_BAR_AREA }}
          onMouseMove={pick}
          onMouseLeave={() => setHover(null)}
        >
          {months.map((entry, index) => {
            const isHovered = hoveredMonth === index;
            const barPx = barPxOf(entry.total);
            // La cifra del pico, en reposo; al señalar la dice la ficha.
            const showLabel = entry.total > 0 && hoveredMonth === null && index === peakMonth;
            const segmentPx = (count: number): number =>
              entry.total > 0 ? (count / entry.total) * barPx : 0;

            return (
              <div
                key={entry.month}
                data-month
                className="relative flex h-full flex-1 items-end justify-center"
              >
                {/* La pista de fondo, tenue — presencia del mes vacío sin
                  hacer de lápida. */}
                <div
                  className="absolute inset-x-0 bottom-0 mx-auto w-full max-w-7 rounded-sm transition-colors duration-150"
                  style={{
                    height: MONTH_BAR_AREA - MONTH_LABEL_SPACE,
                    background: isHovered ? 'rgba(233,228,216,.055)' : 'rgba(233,228,216,.025)',
                  }}
                />
                {showLabel && (
                  <span
                    className="absolute left-1/2 -translate-x-1/2 text-micro font-bold whitespace-nowrap tabular-nums"
                    style={{ bottom: barPx + 4, color: ACCENT }}
                  >
                    {entry.total}
                  </span>
                )}
                {/* La columna apilada: común de base, raro encima, ultra
                  coronando — el mismo orden y los mismos colores que el
                  perfil de rareza de la vitrina. */}
                {barPx > 0 && (
                  <div
                    className={cn(
                      'relative flex w-full max-w-7 flex-col justify-end overflow-hidden rounded-sm',
                      'transition-[opacity,box-shadow] duration-150 motion-reduce:transition-none',
                      hoveredMonth !== null && !isHovered && hoverDim,
                    )}
                    style={{
                      height: barPx,
                      boxShadow: isHovered
                        ? '0 0 0 1.5px var(--color-phosphor), 0 0 14px rgba(255,179,71,.35)'
                        : 'none',
                    }}
                  >
                    <div style={{ height: segmentPx(entry.ultra), background: ULTRA_COLOR }} />
                    <div style={{ height: segmentPx(entry.rare), background: RARE_COLOR }} />
                    <div
                      style={{
                        height: segmentPx(entry.common),
                        background: COMMON_COLOR,
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })}
          {tip && hovered && (
            <ChartTip left={tip.left} top={tip.top}>
              <ChartTipBody
                title={`${MONTH_NAMES[hovered.month]} ${year}`}
                value={hovered.total}
                unit={hovered.total === 1 ? ' unlock' : ' unlocks'}
                detail={hovered.total > 0 ? rarityBreakdown(hovered) : 'Nothing unlocked'}
              />
            </ChartTip>
          )}
        </div>

        <div className="mt-2 flex flex-none gap-1.5 border-t border-line pt-1.75">
          {months.map((entry, index) => (
            <div
              key={entry.month}
              className="flex-1 text-center text-micro"
              // Solo el color: la negrita cambiaría el ancho del rótulo.
              style={{
                color: hoveredMonth === index ? 'var(--color-bone)' : 'var(--color-dust)',
              }}
            >
              {MONTH_LABELS[entry.month]}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// ── Salón de la fama: el medallero ──────────────────────────────────────────
// Antes era una lista de filas de texto con iconos de 22px; ahora es un
// medallero donde el arte se ve (LOGROS-REDISENO §3). Mismos datos, tamaño
// legible: medallón de 56px, rango, porcentaje, nombre y juego. Solo cuenta
// lo CONSEGUIDO — un salón de la fama con un logro que no tienes sería una
// vitrina enseñando la pieza que falta (el propio query ya filtra así).

// El destello de los ultra raros: una banda de luz que les cruza la
// superficie un segundo cada pocos (7 s de ciclo, desfasado por puesto para
// que no se enciendan todos a la vez). Solo corre en vista
// (useOffscreenAnimation) y desaparece con reduced motion.
const UltraGlint = ({ rank }: { rank: number }): React.JSX.Element => {
  const { observe, playState } = useOffscreenAnimation();
  return (
    <span
      ref={observe}
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-md motion-reduce:hidden"
    >
      <span
        className={cn(
          'absolute inset-y-0 left-0 block w-1/3 mix-blend-screen',
          'bg-[linear-gradient(90deg,transparent,rgb(255_226_180/0.3)_50%,transparent)]',
          'animate-[afterplay-ultra-glint_7s_var(--ease-in-out)_infinite_backwards]',
        )}
        style={{ animationDelay: `${0.6 + rank * 1.1}s`, animationPlayState: playState }}
      />
    </span>
  );
};

const FameMedallion = ({
  entry,
  rank,
  onOpenGame,
}: {
  entry: AchievementsOverview['hallOfFame'][number];
  rank: number;
  onOpenGame: (gameId: GameId) => void;
}): React.JSX.Element => {
  const src = useImageSrc(entry.iconUrl, 'achievements');
  const accent = rarityAccent(entry.globalPercent);
  const ultra = entry.globalPercent !== null && entry.globalPercent < ULTRA_RARE;
  return (
    <Tip label={<TipBody title={entry.displayName} detail={entry.gameTitle} />}>
      <button
        type="button"
        onClick={() => {
          requestAchievementFlash(entry.achievementId);
          onOpenGame(entry.gameId);
        }}
        className={cn(
          'afterplay-fame-medallion group/fame relative flex flex-col items-center gap-2 overflow-hidden rounded-md',
          'border border-line px-2 pt-3.5 pb-3 text-center isolate outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor',
          '[transition:transform_320ms_cubic-bezier(0.22,1,0.36,1),border-color_240ms_ease,box-shadow_280ms_ease,background-color_240ms_ease]',
          "before:content-[''] before:absolute before:-z-1 before:inset-0 before:pointer-events-none before:opacity-0",
          'before:[background:radial-gradient(circle_at_50%_34%,color-mix(in_srgb,var(--fame-accent)_18%,transparent),transparent_58%)]',
          'before:[transition:opacity_260ms_ease]',
          '[&:is(:hover,:focus-visible)]:border-[color-mix(in_srgb,var(--fame-accent)_62%,rgba(233,228,216,0.08))]',
          '[&:is(:hover,:focus-visible)]:[box-shadow:inset_0_1px_0_rgba(233,228,216,0.05),0_12px_26px_rgba(3,6,7,0.3),0_0_22px_color-mix(in_srgb,var(--fame-accent)_8%,transparent)]',
          '[&:is(:hover,:focus-visible)]:[transform:translateY(-3px)] [&:is(:hover,:focus-visible)::before]:opacity-100',
          'motion-reduce:animate-none motion-reduce:transition-none motion-reduce:before:animate-none',
          'motion-reduce:before:transition-none',
        )}
        style={
          {
            '--fame-accent': accent,
            background: `linear-gradient(180deg, ${tint(accent, 5)}, rgba(233,228,216,.015))`,
          } as CSSProperties
        }
      >
        <span
          className={cn(
            'afterplay-fame-rank absolute top-1.75 left-2.25 text-micro font-semibold text-dust tabular-nums',
            '[transition:color_220ms_ease,transform_280ms_cubic-bezier(0.22,1,0.36,1)]',
            '[.afterplay-fame-medallion:is(:hover,:focus-visible)_&]:text-[color:var(--fame-accent)]',
            '[.afterplay-fame-medallion:is(:hover,:focus-visible)_&]:[transform:translateX(1px)]',
            'motion-reduce:animate-none motion-reduce:transition-none',
          )}
        >
          #{rank}
        </span>
        {/* Chapa esmaltada, no rótulo: aro del acento + especular + sombra.
          Sin halo difuminado — el neón ya se purgó de esta casa. */}
        <div
          className={cn(
            'afterplay-fame-icon relative h-14 w-14 overflow-hidden rounded-full',
            '[transition:transform_340ms_cubic-bezier(0.22,1,0.36,1),filter_240ms_ease]',
            '[.afterplay-fame-medallion:is(:hover,:focus-visible)_&]:[filter:drop-shadow(0_7px_11px_rgba(3,6,7,0.34))]',
            '[.afterplay-fame-medallion:is(:hover,:focus-visible)_&]:[transform:translateY(-2px)_scale(1.045)]',
            'motion-reduce:animate-none motion-reduce:transition-none',
          )}
          style={{
            boxShadow: `inset 0 0 0 2px ${tint(accent, 52)}, inset 0 1px 0 rgba(233,228,216,.3), 0 6px 16px rgba(3,6,7,.5)`,
          }}
        >
          {src ? (
            <img
              src={src}
              alt=""
              className={cn(
                'afterplay-fame-image h-full w-full object-cover',
                '[transition:filter_260ms_ease,transform_420ms_cubic-bezier(0.22,1,0.36,1)]',
                '[.afterplay-fame-medallion:is(:hover,:focus-visible)_&]:[filter:saturate(1.13)_brightness(1.05)]',
                '[.afterplay-fame-medallion:is(:hover,:focus-visible)_&]:[transform:scale(1.035)]',
                'motion-reduce:animate-none motion-reduce:transition-none',
              )}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-raised">
              <Trophy size={16} className="text-dust" />
            </div>
          )}
          <span
            aria-hidden
            className={cn(
              'afterplay-fame-glint pointer-events-none absolute inset-0 rounded-full',
              '[transition:opacity_240ms_ease,transform_420ms_cubic-bezier(0.22,1,0.36,1)]',
              '[.afterplay-fame-medallion:is(:hover,:focus-visible)_&]:opacity-82',
              '[.afterplay-fame-medallion:is(:hover,:focus-visible)_&]:[transform:translate3d(3px,-2px,0)]',
              'motion-reduce:animate-none motion-reduce:transition-none',
            )}
            style={{
              background:
                'radial-gradient(120% 85% at 30% 12%, rgba(233,228,216,.24), transparent 45%)',
            }}
          />
        </div>
        <span className="text-small font-semibold tabular-nums" style={{ color: accent }}>
          {percentLabel(entry.globalPercent)}
        </span>
        <span className="line-clamp-2 h-8 w-full text-micro leading-[1.32] font-semibold text-bone">
          {entry.displayName}
        </span>
        <span className="w-full truncate text-micro text-dust">{entry.gameTitle}</span>
        {ultra && <UltraGlint rank={rank} />}
      </button>
    </Tip>
  );
};

// ── El hero: tu logro más raro ──────────────────────────────────────────────
// La pieza que preside Stats, con el mismo lenguaje que la vitrina de la
// ficha: medalla grande, lavado del acento, píldora del porcentaje. El tinte
// sale de SU rareza — casi siempre violeta, que para eso es la más rara.

const RarestHero = ({
  entry,
  totalUnlocked,
  year,
  timeFormat,
  onOpenGame,
}: {
  entry: AchievementsOverview['hallOfFame'][number];
  totalUnlocked: number;
  year: number | 'all';
  timeFormat: TimeFormat;
  onOpenGame: (gameId: GameId) => void;
}): React.JSX.Element => {
  const src = useImageSrc(entry.iconUrl, 'achievements');
  const accent = rarityAccent(entry.globalPercent);
  return (
    <button
      type="button"
      onClick={() => {
        // Se pide el logro ANTES de navegar: el mensajero guarda la peticion y
        // la seccion de logros la recoge al montar (lib/achievementFlash).
        requestAchievementFlash(entry.achievementId);
        onOpenGame(entry.gameId);
      }}
      className="relative flex h-full flex-col justify-center overflow-hidden rounded-md border px-6 py-5.5 text-left transition-transform duration-200 hover:-translate-y-0.5"
      style={{
        borderColor: `${tint(accent, 28)}`,
        background: `linear-gradient(135deg, ${tint(accent, 13)}, rgba(233,228,216,.02) 55%)`,
      }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -top-10 -right-10 h-57.5 w-57.5 rounded-full"
        style={{ background: `radial-gradient(circle, ${tint(accent, 22)}, transparent 68%)` }}
      />
      <div className="relative flex items-center justify-between gap-2.5">
        <span
          className="flex items-center gap-1.75 text-micro font-semibold"
          style={{ color: accent }}
        >
          <Crown size={13} />
          {year === 'all' ? 'Your rarest trophy' : `Rarest of ${year}`}
        </span>
        <span className="text-micro text-dust tabular-nums">
          of {totalUnlocked.toLocaleString('en-US')} unlocked
        </span>
      </div>
      <div className="relative mt-4.25 flex items-center gap-5">
        <div
          className="relative h-23 w-23 flex-none overflow-hidden rounded-full"
          style={{
            boxShadow: `inset 0 0 0 2px ${tint(accent, 70)}, inset 0 2px 0 rgba(233,228,216,.3), 0 10px 26px rgba(3,6,7,.55)`,
          }}
        >
          {src ? (
            <img src={src} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-raised">
              <Trophy size={24} className="text-dust" />
            </div>
          )}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              background:
                'radial-gradient(120% 85% at 30% 12%, rgba(233,228,216,.26), transparent 45%)',
            }}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[20px] leading-[1.2] font-semibold tracking-[-.01em] text-bone">
            {entry.displayName}
          </div>
          <div className="mt-2 truncate text-small font-semibold text-bone">{entry.gameTitle}</div>
          <div className="mt-3.25 flex flex-wrap items-center gap-2">
            <span
              className="flex items-center gap-1.25 rounded-full px-3 py-1.25 text-small font-semibold tabular-nums"
              style={{
                background: `${tint(accent, 16)}`,
                color: accent,
                boxShadow: `inset 0 0 0 1px ${tint(accent, 35)}`,
              }}
            >
              <Sparkles size={10} />
              {percentLabel(entry.globalPercent)} of players
            </span>
            {entry.unlockedAt && (
              <span className="text-micro text-dust">
                {formatByPrecision(entry.unlockedAt, 'day', timeFormat)}
              </span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
};

// ── El anillo de rareza ─────────────────────────────────────────────────────
// De barra apilada de 1.5px a ANILLO, que es el vocabulario que la casa ya
// entiende (la vitrina de la ficha usa uno). Señalar un tramo lo engorda, le
// da una sombra de su color, apaga los otros y cambia el centro por SU cifra
// — el mismo intercambio resumen⇄detalle del Status Breakdown.

const DONUT_SIZE = 168;
const DONUT_BASE = 17;
const DONUT_HOVER = 25;
const DONUT_RADIUS = (DONUT_SIZE - DONUT_HOVER - 6) / 2;
const DONUT_C = 2 * Math.PI * DONUT_RADIUS;

type RaritySegment = { key: RarityKey; label: string; count: number; color: string };

/** Fracciones del anillo: dónde empieza (0-1, desde arriba) y cuánto ocupa cada tramo. */
const rarityTurns = (
  segments: readonly RaritySegment[],
): { key: RarityKey; start: number; fraction: number }[] => {
  const total = segments.reduce((sum, segment) => sum + segment.count, 0) || 1;
  const turns: { key: RarityKey; start: number; fraction: number }[] = [];
  let accumulated = 0;
  for (const segment of segments) {
    if (segment.count === 0) continue;
    turns.push({ key: segment.key, start: accumulated, fraction: segment.count / total });
    accumulated += segment.count / total;
  }
  return turns;
};

/** El punto medio del arco de un tramo, en px del anillo. */
const rarityArcMid = (
  segments: readonly RaritySegment[],
  key: RarityKey,
): { x: number; y: number } | null => {
  const turn = rarityTurns(segments).find((candidate) => candidate.key === key);
  if (!turn) return null;
  const angle = (turn.start + turn.fraction / 2) * 2 * Math.PI;
  return {
    x: DONUT_SIZE / 2 + DONUT_RADIUS * Math.sin(angle),
    y: DONUT_SIZE / 2 - DONUT_RADIUS * Math.cos(angle),
  };
};

const RarityDonut = ({
  segments,
  hovered,
  onHover,
}: {
  segments: RaritySegment[];
  hovered: RarityKey | null;
  onHover: (key: RarityKey | null) => void;
}): React.JSX.Element => {
  const total = segments.reduce((sum, segment) => sum + segment.count, 0) || 1;
  // El hueco entre arcos solo existe con más de un tramo: un anillo de un
  // solo color con muesca parecería un dato que falta.
  const gap = segments.filter((segment) => segment.count > 0).length > 1 ? 3.5 : 0;
  // Los arcos se PREcalculan (cada uno arranca donde acabó el anterior): el
  // acumulador no puede vivir dentro del map del JSX — mutar una variable en
  // pleno render es justo lo que el compilador de React prohíbe.
  const arcs: { segment: (typeof segments)[number]; length: number; offset: number }[] = [];
  let accumulated = 0;
  for (const segment of segments) {
    if (segment.count === 0) continue;
    const fraction = segment.count / total;
    arcs.push({
      segment,
      length: Math.max(0, DONUT_C * fraction - gap),
      offset: -accumulated * DONUT_C,
    });
    accumulated += fraction;
  }

  // Los tramos se dibujan uno tras otro la primera vez que el anillo entra en
  // vista (fx/chart); hasta entonces esperan en su primer fotograma.
  const { observe, inView } = useInView();

  // El hover común de Stats: sobre el anillo, el tramo del ángulo del
  // puntero (el hueco del centro no señala nada).
  const pick = (event: React.MouseEvent<HTMLDivElement>): void => {
    const pointer = pointerIn(event);
    const dx = pointer.x - DONUT_SIZE / 2;
    const dy = pointer.y - DONUT_SIZE / 2;
    if (Math.hypot(dx, dy) < DONUT_RADIUS - DONUT_HOVER) {
      if (hovered !== null) onHover(null);
      return;
    }
    const turn = (((Math.atan2(dx, -dy) / (2 * Math.PI)) % 1) + 1) % 1;
    const turns = rarityTurns(segments);
    const found =
      turns.find((candidate) => turn < candidate.start + candidate.fraction) ??
      turns[turns.length - 1];
    if (found && found.key !== hovered) onHover(found.key);
  };

  return (
    <div
      ref={observe}
      data-inview={inView || undefined}
      className={cn('relative flex-none', chartGroup)}
      style={{ width: DONUT_SIZE, height: DONUT_SIZE }}
      onMouseMove={pick}
      onMouseLeave={() => onHover(null)}
    >
      <svg width={DONUT_SIZE} height={DONUT_SIZE} className="-rotate-90 overflow-visible">
        <circle
          cx={DONUT_SIZE / 2}
          cy={DONUT_SIZE / 2}
          r={DONUT_RADIUS}
          fill="none"
          stroke="rgba(233,228,216,.05)"
          strokeWidth={DONUT_BASE}
        />
        {arcs.map(({ segment, length, offset }, arcIndex) => {
          const isHovered = hovered === segment.key;
          const dimmed = hovered !== null && !isHovered;
          return (
            <circle
              key={segment.key}
              cx={DONUT_SIZE / 2}
              cy={DONUT_SIZE / 2}
              r={DONUT_RADIUS}
              fill="none"
              stroke={segment.color}
              strokeWidth={isHovered ? DONUT_HOVER : DONUT_BASE}
              strokeLinecap="butt"
              className={cn(
                'animate-[afterplay-ring-in_950ms_cubic-bezier(.22,1,.36,1)_backwards]',
                'motion-reduce:transition-none!',
                chartPaused,
              )}
              style={{
                strokeDasharray: `${length} ${DONUT_C - length}`,
                strokeDashoffset: offset,
                opacity: dimmed ? 0.3 : 1,
                filter: isHovered ? `drop-shadow(0 0 9px ${tint(segment.color, 67)})` : 'none',
                transition:
                  'stroke-width .22s cubic-bezier(.2,.7,.3,1), opacity .22s ease, filter .22s ease',
                ['--afterplay-ring-c' as string]: `${DONUT_C}`,
                animationDelay: `${120 + arcIndex * 140}ms`,
              }}
            />
          );
        })}
      </svg>
      {/* El centro dice SIEMPRE el total (el dato en reposo); el tramo
          señalado va en la ficha flotante. */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-0.5">
        <span className="text-[32px] leading-none font-display font-bold text-bone tabular-nums">
          {total.toLocaleString('en-US')}
        </span>
        <span className="text-micro font-bold text-dust opacity-75">unlocked</span>
      </div>
    </div>
  );
};

// ── Almost there ────────────────────────────────────────────────────────────

const MissingIcon = ({
  achievement,
}: {
  achievement: AchievementsOverview['almostThere'][number]['missing'][number];
}): React.JSX.Element => {
  const src = useImageSrc(achievement.iconUrl, 'achievements');
  return (
    <Tip
      label={
        <TipBody
          title={achievement.displayName}
          detail={
            achievement.globalPercent !== null
              ? `${percentLabel(achievement.globalPercent)} of players. Click to open it`
              : 'Click to open it'
          }
        />
      }
    >
      <div
        className={cn(
          'afterplay-almost-missing h-7.5 w-7.5 flex-none overflow-hidden rounded-sm opacity-45 grayscale',
          '[box-shadow:inset_0_0_0_1px_rgba(233,228,216,0.1)]',
          '[transition:opacity_200ms_ease,filter_220ms_ease,transform_260ms_cubic-bezier(0.22,1,0.36,1)]',
          '[.afterplay-almost-card:is(:hover,:focus-visible)_&]:opacity-68',
          '[.afterplay-almost-card:is(:hover,:focus-visible)_&]:[filter:grayscale(0.72)] hover:opacity-95!',
          'hover:[filter:grayscale(0.25)]! hover:[transform:translateY(-1px)]',
          'motion-reduce:animate-none motion-reduce:transition-none',
        )}
        style={{ boxShadow: 'inset 0 0 0 1px rgba(233,228,216,.1)' }}
      >
        {src ? (
          <img src={src} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-raised">
            <Trophy size={10} className="text-dust" />
          </div>
        )}
      </div>
    </Tip>
  );
};

const AlmostThereRow = ({
  game,
  index,
  onOpenGame,
}: {
  game: AchievementsOverview['almostThere'][number];
  index: number;
  onOpenGame: (gameId: GameId) => void;
}): React.JSX.Element => {
  const src = useImageSrc(game.coverUrl, 'covers');
  const percent = Math.round((game.unlocked / game.total) * 100);
  const remaining = game.total - game.unlocked;
  const hiddenMissing = Math.max(0, remaining - game.missing.length);
  return (
    <button
      type="button"
      onClick={() => onOpenGame(game.gameId)}
      className={cn(
        'afterplay-almost-card group relative flex min-w-0 items-center gap-3.5 overflow-hidden rounded-md border',
        'border-line px-3.5 py-3 text-left min-h-27.5 outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor',
        '[background:linear-gradient(120deg,rgba(255,179,71,0.045),rgba(233,228,216,0.018))]',
        '[box-shadow:inset_0_1px_0_rgba(233,228,216,0.02)]',
        '[transition:transform_300ms_cubic-bezier(0.22,1,0.36,1),border-color_220ms_ease,box-shadow_260ms_ease,background-color_220ms_ease]',
        '[&:is(:hover,:focus-visible)]:border-[rgba(255,179,71,0.25)]',
        '[&:is(:hover,:focus-visible)]:[box-shadow:inset_0_1px_0_rgba(233,228,216,0.035),0_13px_30px_rgba(3,6,7,0.24)]',
        '[&:is(:hover,:focus-visible)]:[transform:translateY(-2px)]',
        'motion-reduce:animate-none motion-reduce:transition-none',
      )}
      style={{ '--almost-progress': `${percent}%` } as CSSProperties}
      aria-label={`Open ${game.title}, ${percent}% complete`}
    >
      {src && (
        <img
          src={src}
          alt=""
          aria-hidden
          className={cn(
            'afterplay-almost-art absolute top-[-34%] right-[-7%] w-[54%] h-[170%] object-cover opacity-8',
            '[filter:blur(8px)_saturate(1.2)] [transform:scale(1.08)]',
            '[transition:opacity_300ms_ease,transform_700ms_cubic-bezier(0.22,1,0.36,1)]',
            '[.afterplay-almost-card:is(:hover,:focus-visible)_&]:opacity-14',
            '[.afterplay-almost-card:is(:hover,:focus-visible)_&]:[transform:scale(1.13)_translateX(-3px)]',
            'motion-reduce:animate-none motion-reduce:transition-none',
          )}
        />
      )}
      <span
        className={cn(
          'afterplay-almost-glow absolute inset-0 pointer-events-none opacity-0',
          '[background:radial-gradient(circle_at_78%_20%,rgba(255,179,71,0.1),transparent_42%)]',
          '[transition:opacity_260ms_ease]',
          '[.afterplay-almost-card:is(:hover,:focus-visible)_&]:opacity-100',
          'motion-reduce:animate-none motion-reduce:transition-none',
        )}
        aria-hidden="true"
      />

      <div
        className={cn(
          'afterplay-almost-cover relative z-1 h-20 w-14 flex-none overflow-hidden rounded-sm border border-line',
          '[box-shadow:0_9px_22px_rgba(3,6,7,0.32)]',
          '[transition:transform_300ms_cubic-bezier(0.22,1,0.36,1),border-color_220ms_ease,box-shadow_260ms_ease]',
          '[.afterplay-almost-card:is(:hover,:focus-visible)_&]:border-[rgba(255,179,71,0.32)]',
          '[.afterplay-almost-card:is(:hover,:focus-visible)_&]:[box-shadow:0_11px_25px_rgba(3,6,7,0.4)]',
          '[.afterplay-almost-card:is(:hover,:focus-visible)_&]:[transform:translateY(-1px)]',
          'motion-reduce:animate-none motion-reduce:transition-none',
        )}
      >
        {src ? (
          <img src={src} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-raised">
            <Trophy size={12} className="text-dust" />
          </div>
        )}
      </div>
      <div className="relative z-1 min-w-0 flex-1 self-stretch py-0.5">
        <div className="text-micro font-semibold text-phosphor/85">
          Final stretch · #{String(index + 1).padStart(2, '0')} ·{' '}
          {ACHIEVEMENT_SOURCE_LABEL[game.source]}
        </div>
        <div className="mt-1 truncate text-small font-semibold tracking-[-.01em] text-bone">
          {game.title}
        </div>
        <div className="mt-1 flex items-center justify-between gap-2 text-micro tabular-nums">
          <span className="font-semibold text-dust">
            {game.unlocked} of {game.total} unlocked
          </span>
          <span className="font-bold text-phosphor">{remaining} left</span>
        </div>
        <div className="afterplay-almost-track mt-1.75 h-1 overflow-hidden rounded-[99px] bg-bone/[0.065]">
          <span
            className={cn(
              'block w-[var(--almost-progress)] h-full rounded-[inherit]',
              'bg-tube',
              'origin-left animate-[afterplay-grow-x_750ms_cubic-bezier(0.22,1,0.36,1)_backwards]',
              'motion-reduce:animate-none motion-reduce:transition-none',
            )}
          />
        </div>
        <div className="mt-2 flex items-center gap-1.25">
          {game.missing.map((achievement) => (
            <span
              key={achievement.displayName}
              onClick={() => requestAchievementFlash(achievement.achievementId)}
            >
              <MissingIcon achievement={achievement} />
            </span>
          ))}
          {hiddenMissing > 0 && (
            <span className="flex h-7.5 min-w-7.5 items-center justify-center rounded-sm border border-line bg-inset/20 px-1 text-micro font-bold text-dust tabular-nums">
              +{hiddenMissing}
            </span>
          )}
        </div>
      </div>

      <div
        className={cn(
          'afterplay-almost-gauge relative z-1 flex size-15 flex-none items-center justify-center rounded-full',
          '[box-shadow:0_0_18px_rgba(255,179,71,0.08)] [transition:filter_240ms_ease,box-shadow_260ms_ease]',
          '[.afterplay-almost-card:is(:hover,:focus-visible)_&]:[filter:brightness(1.08)]',
          '[.afterplay-almost-card:is(:hover,:focus-visible)_&]:[box-shadow:0_0_22px_rgba(255,179,71,0.14)]',
          'motion-reduce:animate-none motion-reduce:transition-none',
        )}
        style={{
          background: `conic-gradient(var(--color-tube) ${percent}%, var(--color-raised) 0)`,
        }}
      >
        <div className="flex size-12 flex-col items-center justify-center rounded-full bg-panel">
          <strong className="text-small leading-none font-semibold text-bone tabular-nums">
            {percent}
          </strong>
          <span className="mt-0.5 text-micro leading-none font-bold text-phosphor/85">done</span>
        </div>
      </div>
      <ChevronRight
        size={13}
        className={cn(
          'afterplay-almost-arrow absolute right-2 bottom-1.75 z-1 text-dust',
          '[transition:color_180ms_ease,transform_260ms_cubic-bezier(0.22,1,0.36,1)]',
          '[.afterplay-almost-card:is(:hover,:focus-visible)_&]:text-tube',
          '[.afterplay-almost-card:is(:hover,:focus-visible)_&]:[transform:translateX(2px)]',
          'motion-reduce:animate-none motion-reduce:transition-none',
        )}
      />
    </button>
  );
};

// ── Juegos del año ──────────────────────────────────────────────────────────
// El relleno con sustancia de la columna derecha en modo año: dónde cazaste.

const TopGameRow = ({
  game,
  maxTotal,
  onOpenGame,
}: {
  game: NonNullable<AchievementsOverview['topGames']>[number];
  maxTotal: number;
  onOpenGame: (gameId: GameId) => void;
}): React.JSX.Element => {
  const src = useImageSrc(game.coverUrl, 'covers');
  return (
    <button
      type="button"
      onClick={() => onOpenGame(game.gameId)}
      className="flex w-full flex-none items-center gap-2.5 rounded-md px-1.5 py-1.25 text-left transition-colors duration-150 hover:bg-bone/[0.04]"
    >
      <div className="h-9 w-6.5 flex-none overflow-hidden rounded-sm">
        {src ? (
          <img src={src} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-raised">
            <Trophy size={10} className="text-dust" />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-micro font-bold text-bone">{game.title}</div>
        <div className="mt-1 h-1 overflow-hidden rounded-full bg-bone/[0.06]">
          <div
            className="h-full rounded-full"
            style={{
              width: `${(game.total / maxTotal) * 100}%`,
              background: ACCENT,
            }}
          />
        </div>
      </div>
      <span className="flex-none text-right text-micro font-bold text-bone tabular-nums">
        {game.total}
        {game.rare > 0 && <span style={{ color: RARE_COLOR }}> ·{game.rare}</span>}
      </span>
    </button>
  );
};

// ── El bloque entero ────────────────────────────────────────────────────────

type RarityKey = 'common' | 'rare' | 'ultra';

export const AchievementsShowcase = ({
  year,
  onOpenGame,
}: {
  year: number | 'all';
  onOpenGame: (gameId: GameId) => void;
}): React.JSX.Element | null => {
  const { data } = useAchievementsOverview(year);
  const { data: timeFormat = '24h' } = useTimeFormat();
  // El hover común de Stats (kit/chartHover) en el perfil de rareza: tramo y
  // leyenda se señalan mutuamente, el resto se atenúa y el detalle va en una
  // ficha flotante junto al arco (el centro del anillo no cambia).
  const [hoveredRarity, setHoveredRarity] = useState<RarityKey | null>(null);
  const [rarityTip, setRarityTip] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const rarityCardRef = useRef<HTMLDivElement | null>(null);
  // El de la cosecha por año: señalar un año apaga el resto y su desglose va
  // en la ficha (la cabecera ya no cambia).
  const [harvestTip, setHarvestTip] = useState<{
    year: number;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const hoveredYear = harvestTip?.year ?? null;
  // Página del muro de 100% (el mismo pager del Completed) — el hook vive
  // aquí y no tras el early-return: las reglas de hooks mandan.
  const { page, direction, goToPage } = usePagedYear(year);

  // Sin logros no hay vitrina — ni una sección vacía que explique por qué.
  // Con año: si ese año no cayó ninguno (ni se perfeccionó nada), silencio.
  if (!data || data.totalUnlocked === 0) return null;
  if (year !== 'all' && (data.yearTotals?.total ?? 0) === 0 && data.perfectGames.length === 0) {
    return null;
  }

  const { rarityProfile } = data;
  const rarityTotal = rarityProfile.common + rarityProfile.rare + rarityProfile.ultra;
  const raritySegments: { key: RarityKey; label: string; count: number; color: string }[] = [
    { key: 'common', label: 'Common', count: rarityProfile.common, color: COMMON_COLOR },
    { key: 'rare', label: 'Rare', count: rarityProfile.rare, color: RARE_COLOR },
    { key: 'ultra', label: 'Ultra rare', count: rarityProfile.ultra, color: ULTRA_COLOR },
  ];
  const rarityThreshold: Record<RarityKey, string> = {
    common: '10%+ of players',
    rare: 'under 10%',
    ultra: 'under 5%',
  };
  const showRarity = (key: RarityKey | null): void => {
    setHoveredRarity(key);
    const card = rarityCardRef.current;
    const ring = card?.querySelector('[data-rarity-ring] > div');
    const mid = key === null ? null : rarityArcMid(raritySegments, key);
    if (!card || !ring || !mid) {
      setRarityTip(null);
      return;
    }
    const box = card.getBoundingClientRect();
    const ringBox = ring.getBoundingClientRect();
    setRarityTip({
      x: ringBox.left - box.left + mid.x,
      y: ringBox.top - box.top + mid.y,
      width: box.width,
      height: box.height,
    });
  };
  const hoveredSegment = raritySegments.find((segment) => segment.key === hoveredRarity);

  // La escala de las barras de año, sobre TODOS (todos se pintan — la lista
  // se desplaza, no se recorta).
  const maxYear = Math.max(1, ...data.unlockedByYear.map((entry) => entry.total));
  // El año coronado de la cosecha: el de más caza. reduce y no sort: solo
  // hace falta el máximo, no reordenar la lista entera.
  const bestYear = data.unlockedByYear.reduce(
    (best, entry) => (entry.total > best.total ? entry : best),
    data.unlockedByYear[0] ?? { year: 0, total: 0 },
  ).year;
  const maxTopGame = Math.max(1, ...(data.topGames ?? []).map((game) => game.total));

  // El muro de 100%, paginado como el Completed.
  const perfectPages = Math.max(1, Math.ceil(data.perfectGames.length / PERFECT_PER_PAGE));
  const perfectPage = Math.min(page, perfectPages - 1);
  const perfectShown = data.perfectGames.slice(
    perfectPage * PERFECT_PER_PAGE,
    (perfectPage + 1) * PERFECT_PER_PAGE,
  );

  return (
    <div className="flex flex-col gap-4.5">
      {(data.hallOfFame.length > 0 || rarityTotal > 0) && (
        <div className="grid grid-cols-[1.35fr_1fr] items-stretch gap-4.5">
          {/* El hero: tu pieza más rara preside la vitrina de la casa. */}
          {data.hallOfFame[0] ? (
            <RarestHero
              entry={data.hallOfFame[0]}
              totalUnlocked={year === 'all' ? data.totalUnlocked : (data.yearTotals?.total ?? 0)}
              year={year}
              timeFormat={timeFormat}
              onOpenGame={onOpenGame}
            />
          ) : (
            <div />
          )}

          {/* El reparto de rareza, como anillo (ver RarityDonut). */}
          <div ref={rarityCardRef} className={`${CARD_CLASS} relative flex flex-col`}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Trophy size={15} className="text-dust" />
                <span className="text-[16px] leading-tight font-semibold text-bone">
                  Rarity split
                </span>
              </div>
              <span className="text-micro text-dust">
                {year === 'all' ? 'all time' : String(year)}
              </span>
            </div>
            <div data-rarity-ring className="mt-3 flex min-h-42 flex-1 items-center justify-center">
              <RarityDonut segments={raritySegments} hovered={hoveredRarity} onHover={showRarity} />
            </div>
            <div className="mt-3 flex flex-col gap-0.5">
              {raritySegments.map((segment) => {
                const isHovered = hoveredRarity === segment.key;
                const dimmed = hoveredRarity !== null && !isHovered;
                return (
                  <div
                    key={segment.key}
                    onMouseEnter={() => showRarity(segment.count > 0 ? segment.key : null)}
                    onMouseLeave={() => showRarity(null)}
                    className="flex cursor-default items-center gap-2.5 rounded-md px-2.5 py-1.75 transition-[background,opacity,box-shadow] duration-200 motion-reduce:transition-none"
                    style={{
                      background: isHovered ? `${tint(segment.color, 7)}` : 'transparent',
                      boxShadow: isHovered ? `inset 0 0 0 1px ${tint(segment.color, 25)}` : 'none',
                      opacity: dimmed ? 0.3 : 1,
                    }}
                  >
                    <span
                      aria-hidden
                      className="h-2.25 w-2.25 flex-none rounded-[2px]"
                      style={{ background: segment.color }}
                    />
                    <span
                      className="min-w-0 flex-1 text-micro font-bold"
                      style={{ color: segment.color }}
                    >
                      {segment.label}
                    </span>
                    <span className="text-micro text-dust">{rarityThreshold[segment.key]}</span>
                    <span className="w-8 text-right text-small font-semibold text-bone tabular-nums">
                      {segment.count}
                    </span>
                    <span className="w-8.5 text-right text-micro font-semibold text-dust tabular-nums">
                      {rarityTotal > 0 ? Math.round((segment.count / rarityTotal) * 100) : 0}%
                    </span>
                  </div>
                );
              })}
            </div>
            {rarityTip && hoveredSegment && (
              <ChartTip
                {...chartTipPosition(rarityTip.x, rarityTip.y, {
                  left: 8,
                  right: rarityTip.width - 8,
                  top: 8,
                  bottom: rarityTip.height - 8,
                })}
              >
                <ChartTipBody
                  title={`${hoveredSegment.label}, ${rarityThreshold[hoveredSegment.key]}`}
                  value={hoveredSegment.count.toLocaleString('en-US')}
                  unit=" unlocked"
                  detail={`${rarityTotal > 0 ? Math.round((hoveredSegment.count / rarityTotal) * 100) : 0}% of ${rarityTotal.toLocaleString('en-US')}`}
                  tone={
                    hoveredSegment.key === 'ultra'
                      ? 'phosphor'
                      : hoveredSegment.key === 'rare'
                        ? 'tube'
                        : 'bone'
                  }
                />
              </ChartTip>
            )}
          </div>
        </div>
      )}

      {/* El medallero (ver FameMedallion). Con menos de dos no hay rejilla
          que montar: el hero ya enseña la única pieza. */}
      {data.hallOfFame.length > 1 && (
        <div className={CARD_CLASS}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Medal
                size={15}
                className="drop-shadow-[0_0_5px_rgb(95_211_224/0.6)]"
                style={{ color: RARE_COLOR }}
              />
              <GlowText tone="bone" className="text-[16px] leading-tight font-semibold text-bone">
                Hall of fame
              </GlowText>
            </div>
            <span className="text-micro font-semibold text-dust">
              {year === 'all' ? 'your rarest unlocks' : `your rarest unlocks of ${year}`}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3.5 min-[860px]:grid-cols-6">
            {data.hallOfFame.slice(0, 6).map((entry, index) => (
              <FameMedallion
                key={`${entry.gameId}-${entry.displayName}`}
                entry={entry}
                rank={index + 1}
                onOpenGame={onOpenGame}
              />
            ))}
          </div>
        </div>
      )}

      {/* La cosecha por año: cada año es una barra gruesa PARTIDA por rareza
          — no solo cuántos cazaste, sino de qué calidad. El mejor año lleva
          corona; señalar uno apaga los demás y su desglose va en una ficha
          flotante (la cabecera es fija). Solo fechas fiables, y solo en All
          Time. */}
      {year === 'all' && data.unlockedByYear.length > 0 && (
        <div data-harvest-card className={`${CARD_CLASS} relative`}>
          <div className="mb-3.5 flex items-baseline justify-between gap-3">
            <div className="flex items-center gap-2">
              <Trophy size={15} className="text-dust" />
              <span className="text-[16px] leading-tight font-semibold text-bone">
                Harvest by year
              </span>
            </div>
            <span className="text-micro font-semibold text-dust tabular-nums">
              {data.unlockedByYear
                .reduce((sum, entry) => sum + entry.total, 0)
                .toLocaleString('en-US')}{' '}
              dated in total
            </span>
          </div>
          <div className="flex flex-col gap-0.5" onMouseLeave={() => setHarvestTip(null)}>
            {[...data.unlockedByYear]
              .sort((a, b) => b.year - a.year)
              .map((entry) => {
                const isHovered = hoveredYear === entry.year;
                const dimmed = hoveredYear !== null && !isHovered;
                const common = entry.total - entry.rare - entry.ultra;
                const widthPct = (entry.total / maxYear) * 100;
                const best = entry.year === bestYear;
                const segment = (count: number): string =>
                  entry.total > 0 ? `${(count / entry.total) * 100}%` : '0%';
                return (
                  <div
                    key={entry.year}
                    // Las filas van pegadas: pasar de una a otra no deja
                    // hueco sin año señalado.
                    onMouseEnter={(event) => {
                      const card = event.currentTarget.closest('[data-harvest-card]');
                      const bar = event.currentTarget.querySelector('[data-harvest-bar]');
                      if (!card || !bar) return;
                      const box = card.getBoundingClientRect();
                      const row = event.currentTarget.getBoundingClientRect();
                      setHarvestTip({
                        year: entry.year,
                        x: bar.getBoundingClientRect().right - box.left,
                        y: row.top - box.top + row.height / 2,
                        width: box.width,
                        height: box.height,
                      });
                    }}
                    className="flex cursor-default items-center gap-3.25 rounded-md px-2.25 py-1.5 transition-[background,opacity] duration-200 motion-reduce:transition-none"
                    style={{
                      background: isHovered ? 'rgba(233,228,216,.045)' : 'transparent',
                      opacity: dimmed ? 0.3 : 1,
                    }}
                  >
                    <div className="flex w-13 flex-none items-center gap-1.25">
                      <span
                        className="text-micro font-semibold tabular-nums"
                        style={{
                          color: isHovered || best ? 'var(--color-bone)' : 'rgba(139,145,140,.9)',
                        }}
                      >
                        {entry.year}
                      </span>
                      {best && (
                        <Crown size={10} className="flex-none" style={{ color: RARE_COLOR }} />
                      )}
                    </div>
                    <div className="flex h-3.5 min-w-0 flex-1 items-center">
                      <div
                        data-harvest-bar
                        className="flex h-full gap-[1.5px] overflow-hidden rounded-sm transition-shadow duration-200 motion-reduce:transition-none"
                        style={{
                          width: `${widthPct}%`,
                          boxShadow: isHovered
                            ? '0 0 0 1.5px var(--color-phosphor), 0 0 12px rgba(255,179,71,.3)'
                            : 'none',
                        }}
                      >
                        <div
                          style={{
                            width: segment(common),
                            background: COMMON_COLOR,
                          }}
                        />
                        {entry.rare > 0 && (
                          <div
                            style={{
                              width: segment(entry.rare),
                              background: RARE_COLOR,
                            }}
                          />
                        )}
                        {entry.ultra > 0 && (
                          <div
                            style={{
                              width: segment(entry.ultra),
                              background: ULTRA_COLOR,
                            }}
                          />
                        )}
                      </div>
                    </div>
                    {/* Huecos de ancho FIJO con guion en el cero: un año sin
                        ultra no puede desplazar la columna de totales. */}
                    <div className="flex w-29.5 flex-none items-center justify-end gap-2.25 tabular-nums">
                      <span
                        className="w-6 text-right text-micro font-bold"
                        style={{ color: RARE_COLOR, opacity: entry.rare > 0 ? 1 : 0.22 }}
                      >
                        {entry.rare > 0 ? entry.rare : '—'}
                      </span>
                      <span
                        className="w-6 text-right text-micro font-bold"
                        style={{ color: ULTRA_COLOR, opacity: entry.ultra > 0 ? 1 : 0.22 }}
                      >
                        {entry.ultra > 0 ? entry.ultra : '—'}
                      </span>
                      <span className="w-9 text-right text-small font-semibold text-bone">
                        {entry.total}
                      </span>
                    </div>
                  </div>
                );
              })}
            {harvestTip &&
              (() => {
                const entry = data.unlockedByYear.find((item) => item.year === harvestTip.year);
                if (!entry) return null;
                return (
                  <ChartTip
                    {...chartTipPosition(harvestTip.x, harvestTip.y, {
                      left: 8,
                      right: harvestTip.width - 8,
                      top: 8,
                      bottom: harvestTip.height - 8,
                    })}
                  >
                    <ChartTipBody
                      title={String(entry.year)}
                      value={entry.total.toLocaleString('en-US')}
                      unit={entry.total === 1 ? ' unlock' : ' unlocks'}
                      detail={rarityBreakdown(entry)}
                    />
                  </ChartTip>
                );
              })()}
          </div>
        </div>
      )}

      {/* Con año elegido: el mes a mes y dónde cazaste, lado a lado. */}
      {year !== 'all' && (data.unlockedByMonth !== null || (data.topGames?.length ?? 0) > 0) && (
        <div
          className="grid grid-cols-2 items-stretch gap-4.5"
          data-testid="achievement-year-panels"
        >
          {data.unlockedByMonth !== null && (
            <RarityMonthChart
              months={data.unlockedByMonth}
              year={year}
              yearTotal={data.yearTotals?.total ?? 0}
            />
          )}
          {(data.topGames?.length ?? 0) > 0 && (
            <div
              className={`${CARD_CLASS} flex max-h-90 flex-col`}
              data-testid="achievement-games-card"
            >
              <div className="flex flex-none items-center justify-between gap-3">
                <span className="text-[16px] leading-tight font-semibold text-bone">
                  Where you hunted
                </span>
                <span className="text-micro font-semibold text-dust tabular-nums">
                  {data.topGames?.length} {data.topGames?.length === 1 ? 'game' : 'games'}
                </span>
              </div>
              <div
                className="mt-2.5 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pb-1"
                style={{ scrollbarWidth: 'none' }}
              >
                {(data.topGames ?? []).map((game) => (
                  <TopGameRow
                    key={game.gameId}
                    game={game}
                    maxTotal={maxTopGame}
                    onOpenGame={onOpenGame}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Almost there: de estadística a plan para esta noche. */}
      {data.almostThere.length > 0 && (
        <div
          className={cn(
            CARD_CLASS,
            'afterplay-almost-section overflow-hidden relative',
            "before:content-[''] before:absolute before:-top-17.5 before:-right-22.5 before:w-62.5 before:h-45",
            'before:rounded-full before:pointer-events-none',
            'before:[background:radial-gradient(circle,rgba(255,179,71,0.08),transparent_68%)]',
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Target size={15} className="text-dust" />
              <span className="text-[16px] leading-tight font-semibold text-bone">
                Almost there
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="text-micro font-semibold text-dust">
                choose tonight&apos;s final push
              </span>
              <span className="rounded-full border border-primary/20 bg-primary/8 px-2 py-0.75 text-micro font-semibold text-phosphor tabular-nums">
                {data.almostThere.length} in reach
              </span>
            </div>
          </div>
          <div className="afterplay-almost-grid mt-4 grid grid-cols-2 gap-3 [@media(max-width:_1040px)]:grid-cols-1">
            {data.almostThere.map((game, index) => (
              <AlmostThereRow
                key={`${game.gameId}-${game.source}`}
                game={game}
                index={index}
                onOpenGame={onOpenGame}
              />
            ))}
          </div>
        </div>
      )}

      {/* El muro de los 100% — el tamaño y el funcionamiento del Completed:
          grid de 8, tooltip flotante con el detalle, y pager si no caben. */}
      {data.perfectGames.length > 0 && (
        <div
          className={cn(
            'afterplay-stat-card rounded-md border border-line bg-panel px-5.5 py-5',
            '[.afterplay-stats-screen_&]:relative [.afterplay-stats-screen_&]:isolate',
            '[.afterplay-stats-screen_&]:[background:linear-gradient(145deg,rgba(233,228,216,0.038),rgba(233,228,216,0.012)),rgba(12,14,13,0.76)]',
            '[.afterplay-stats-screen_&]:border-line',
            '[.afterplay-stats-screen_&]:[box-shadow:inset_0_1px_0_rgba(233,228,216,0.025),0_15px_42px_rgba(3,6,7,0.13)]',
            '[.afterplay-stats-screen_&]:[transition:border-color_240ms_ease,background-color_240ms_ease,box-shadow_260ms_ease]',
            "[.afterplay-stats-screen_&::before]:content-[''] [.afterplay-stats-screen_&::before]:absolute",
            '[.afterplay-stats-screen_&::before]:-z-1 [.afterplay-stats-screen_&::before]:inset-0',
            '[.afterplay-stats-screen_&::before]:rounded-[inherit] [.afterplay-stats-screen_&::before]:pointer-events-none',
            '[.afterplay-stats-screen_&::before]:opacity-0',
            '[.afterplay-stats-screen_&::before]:[background:radial-gradient(circle_at_88%_0%,rgba(255,179,71,0.075),transparent_34%)]',
            '[.afterplay-stats-screen_&::before]:[transition:opacity_240ms_ease]',
            '[.afterplay-stats-screen_&:hover]:border-line-strong',
            '[.afterplay-stats-screen_&:hover]:[box-shadow:inset_0_1px_0_rgba(233,228,216,0.035),0_22px_52px_rgba(3,6,7,0.2)]',
            '[.afterplay-stats-screen_&:hover::before]:opacity-100',
          )}
        >
          <div className="mb-4 flex items-center justify-between">
            <div className="text-[14px] font-bold text-bone">
              {year === 'all' ? 'Perfect games' : `Perfected in ${year}`}
            </div>
            <div className="flex items-center gap-2.5">
              <span className="text-micro font-semibold tabular-nums" style={{ color: RARE_COLOR }}>
                {data.perfectGames.length} at 100%
              </span>
              <StatsPager
                currentPage={perfectPage}
                totalPages={perfectPages}
                onPageChange={goToPage}
                prevLabel="Previous perfect games"
                nextLabel="More perfect games"
              />
            </div>
          </div>

          {/* key por página: remontar el grid relanza la entrada, con el
              sentido del deslizamiento según la dirección — el mismo gesto
              que el Completed. */}
          <div
            key={perfectPage}
            className={`grid grid-cols-8 gap-3 duration-300 animate-in fade-in-0 ${
              direction > 0 ? 'slide-in-from-right-3' : 'slide-in-from-left-3'
            }`}
          >
            {perfectShown.map((game) => (
              <div key={`${game.gameId}-${game.source}`} className="group/perfect relative">
                <button
                  type="button"
                  onClick={() => onOpenGame(game.gameId)}
                  className={cn(
                    'afterplay-completed-button block w-full relative overflow-hidden rounded-md outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor',
                    '[transition:transform_260ms_cubic-bezier(0.22,1,0.36,1),box-shadow_220ms_ease]',
                    '[&:is(:hover,:focus-visible)]:[box-shadow:0_10px_22px_rgba(3,6,7,0.34)]',
                    '[&:is(:hover,:focus-visible)]:[transform:translateY(-2px)]',
                    'motion-reduce:animate-none motion-reduce:transition-none',
                  )}
                  aria-label={`Open ${game.title}`}
                >
                  <GameCover
                    url={game.coverUrl}
                    className={cn(
                      'afterplay-completed-cover aspect-[2/3] w-full overflow-hidden rounded-md border border-line',
                      '[transition:border-color_180ms_ease,filter_220ms_ease]',
                      '[.afterplay-completed-button:is(:hover,:focus-visible)_&]:border-line-hover',
                      '[.afterplay-completed-button:is(:hover,:focus-visible)_&]:[filter:saturate(1.12)_brightness(1.05)]',
                      'motion-reduce:animate-none motion-reduce:transition-none',
                    )}
                    iconSize={20}
                  />
                  {/* El barniz y la corona: la firma dorada del 100%, sobre
                      la geometría exacta del Completed. */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      'afterplay-completed-wash absolute inset-0 rounded-md pointer-events-none opacity-58',
                      'bg-[linear-gradient(180deg,transparent_58%,rgb(3_6_7/0.45))] [transition:opacity_220ms_ease]',
                      '[.afterplay-completed-button:is(:hover,:focus-visible)_&]:opacity-100',
                      'motion-reduce:animate-none motion-reduce:transition-none',
                    )}
                  />
                  <Crown
                    size={12}
                    aria-hidden="true"
                    className={cn(
                      'afterplay-completed-mark absolute right-1.25 bottom-1.25 drop-shadow-[0_1px_3px_rgba(3,6,7,.8)] opacity-78',
                      '[transform:translateY(1px)] [transition:opacity_200ms_ease,transform_240ms_cubic-bezier(0.22,1,0.36,1)]',
                      '[.afterplay-completed-button:is(:hover,:focus-visible)_&]:opacity-100',
                      '[.afterplay-completed-button:is(:hover,:focus-visible)_&]:[transform:translateY(0)]',
                      'motion-reduce:animate-none motion-reduce:transition-none',
                    )}
                    style={{ color: RARE_COLOR }}
                  />
                </button>
                <div
                  className={cn(
                    'pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden w-48 -translate-x-1/2 flex-col gap-0.5',
                    'rounded-md border',
                    floatingPanelClass,
                    'px-3.25 py-2.75 text-micro',
                    'group-hover/perfect:flex',
                  )}
                >
                  <span className="truncate text-micro font-bold text-bone">{game.title}</span>
                  <span style={{ color: RARE_COLOR }}>
                    All {game.total} {ACHIEVEMENT_SOURCE_LABEL[game.source]} achievements
                    {game.completedAt &&
                      ` — ${formatByPrecision(game.completedAt, 'day', timeFormat)}`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

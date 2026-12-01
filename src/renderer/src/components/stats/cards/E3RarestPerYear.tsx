import { Check } from 'lucide-react';
import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import type { AchievementId, GameId } from '../../../../../shared/entityIds';
import { rarestPerYear, type E3Year } from '../../../../../shared/domain/insights/dh/achievements';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { requestAchievementFlash } from '../../../lib/achievementFlash';
import { GameCover } from '../../GameCover';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { chartTipPosition, hoverDim } from '../kit/chartHoverMath';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { formatDay, formatNumber } from '../kit/format';
import { toFeatCandidates } from './cabinetAdapter';
import { hoverTransitionHtml } from '../kit/chartHoverMath';
import { useHoverMarks } from '../kit/useHoverMarks';

// E3 «LA LÍNEA DE TUS HAZAÑAS»: un logro por año, el más raro (menor % de
// jugadores) con fecha fiable. Una fila de medallas por año con su rareza
// encima; la hazaña más rara de todas brilla. Pulsar una medalla abre el
// juego con ese logro señalado.
//
// Sin caja (variant 'bare'): la línea va sobre el fondo, con la portada del
// juego de cada hazaña encima de su medalla.
//
// Datos: el DTO trae una lista corta de candidatos por año (`feats`, los más
// raros con fecha fiable, con nombre y rareza); ver cabinetAdapter.

const ID = 'cabinet.rarest-per-year';
const TITLE = 'The line of your feats';

const percentLabel = (percent: number): string =>
  `${percent < 10 ? percent.toFixed(1) : formatNumber(percent)}%`;

// Las portadas de la línea van por GameCover y no por CoverThumb: el `title`
// de CoverThumb sacaba el cartel gris del sistema encima de la ficha.
const COVER_SIZE = { sm: 'h-14 w-[38px]', md: 'h-[84px] w-14' } as const;

const Timeline = ({
  years,
  rarest,
  covers,
  onOpen,
}: {
  years: readonly E3Year[];
  rarest: E3Year | null;
  covers: ReadonlyMap<string, string | null>;
  onOpen: (year: E3Year) => void;
}): React.JSX.Element => {
  // El hover común de Stats: la medalla más cercana al puntero (con muchos
  // años la línea se parte en filas, así que se mide en el plano).
  const hover = useHoverMarks('xy', 90);
  const hovered = hover.index !== null ? years[hover.index] : null;
  // Una línea FIJA: la hazaña más rara de todas. Antes cambiaba al señalar
  // otro año («Rarest of 2019»); el año señalado va ahora en la ficha.
  const shown = rarest ?? years[years.length - 1];
  // Con muchos años, portadas más pequeñas para que la línea quepa.
  const compact = years.length > 9;
  const tip = hover.mark
    ? chartTipPosition(
        hover.mark.x + hover.mark.width / 2,
        hover.mark.y + hover.mark.height / 2,
        { left: 0, right: hover.box.width, top: 0, bottom: hover.box.height },
        undefined,
        hover.mark.width / 2 + 4,
      )
    : { left: 0, top: 0 };
  return (
    <div className="min-w-0">
      <div className="mb-5 flex min-h-11 flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
        {shown && (
          <>
            <div className="min-w-0">
              <span className="block text-micro font-semibold text-dust">Rarest of all</span>
              <strong className="block text-small font-semibold break-words text-bone">
                {shown.name} <span className="font-normal text-dust">· {shown.gameTitle}</span>
              </strong>
            </div>
            <div className="text-right">
              <strong className="block font-display text-[20px] leading-none font-bold text-phosphor tabular-nums">
                {percentLabel(shown.globalPercent)}
              </strong>
              <small className="mt-0.5 block text-micro text-dust tabular-nums">
                of players · {formatDay(shown.unlockedAt)}
              </small>
            </div>
          </>
        )}
      </div>
      <div {...hover.bind} className="relative">
        <ol className="relative flex flex-wrap gap-y-4">
          {/* El hilo que une las hazañas, a la altura de las medallas (bajo la
              portada: 56 o 84 px, más el hueco). */}
          <span
            aria-hidden
            className={cn(
              'pointer-events-none absolute right-[28px] left-[28px] h-px bg-line-strong',
              compact ? 'top-[74px]' : 'top-[102px]',
            )}
          />
          {years.map((year, index) => {
            const isRarest =
              year.achievementId === rarest?.achievementId && year.year === rarest.year;
            const isHovered = hover.index === index;
            const dimmed = hover.index !== null && !isHovered;
            return (
              <li key={year.year} className="flex min-w-16 flex-1 justify-center">
                <button
                  type="button"
                  data-hover-mark={index}
                  onClick={() => onOpen(year)}
                  onFocus={() => hover.focus(index)}
                  onBlur={hover.clear}
                  aria-label={`${year.year}: ${year.name} in ${year.gameTitle}, ${percentLabel(year.globalPercent)} of players`}
                  className={cn(
                    'flex flex-col items-center gap-2 rounded-sm px-1 pt-0.5 pb-1 outline-hidden',
                    'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor',
                    hoverTransitionHtml,
                    dimmed && hoverDim,
                  )}
                >
                  <GameCover
                    url={covers.get(year.gameId) ?? null}
                    className={cn(
                      'flex-none overflow-hidden rounded-sm border bg-raised',
                      compact ? COVER_SIZE.sm : COVER_SIZE.md,
                      hoverTransitionHtml,
                      isHovered
                        ? 'border-phosphor shadow-glow-bar'
                        : isRarest
                          ? 'border-line-strong ring-2 ring-phosphor'
                          : 'border-line-strong opacity-80',
                    )}
                    iconSize={14}
                  />
                  <span
                    className={cn(
                      'relative flex size-4 items-center justify-center rounded-full border',
                      'animate-pop-in motion-reduce:animate-none',
                      isRarest || isHovered
                        ? 'border-phosphor bg-phosphor text-ink shadow-[0_0_14px_rgb(255_179_71/0.6)]'
                        : 'border-line-strong bg-raised text-dust',
                    )}
                    style={{ animationDelay: `${index * 45}ms` }}
                  >
                    <Check size={10} strokeWidth={3} aria-hidden />
                  </span>
                  <span className="flex flex-col items-center">
                    <span
                      className={cn(
                        'text-micro tabular-nums',
                        isRarest || isHovered ? 'font-semibold text-bone' : 'text-dust',
                      )}
                    >
                      {year.year}
                    </span>
                    <span
                      className={cn(
                        'text-micro tabular-nums',
                        isRarest || isHovered ? 'font-semibold text-phosphor' : 'text-dust',
                      )}
                    >
                      {percentLabel(year.globalPercent)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {hovered && hover.mark && (
          <ChartTip left={tip.left} top={tip.top}>
            <ChartTipBody
              title={hovered.name}
              value={percentLabel(hovered.globalPercent)}
              unit=" of players"
              detail={`${hovered.year} · ${hovered.gameTitle} · ${formatDay(hovered.unlockedAt)}`}
            />
          </ChartTip>
        )}
      </div>
    </div>
  );
};

export const E3RarestPerYear = ({
  insights,
  onOpenGame,
}: {
  insights: StatsInsights;
  onOpenGame: (gameId: GameId) => void;
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const result = useMemo(() => rarestPerYear(toFeatCandidates(insights)), [insights]);

  const covers = new Map(insights.games.map((game) => [game.gameId, game.coverUrl]));
  const open = (year: E3Year): void => {
    requestAchievementFlash(year.achievementId as AchievementId);
    onOpenGame(year.gameId as GameId);
  };
  const openDrilldown = (): void =>
    drilldown.open({
      title: TITLE,
      subtitle: 'Your rarest achievement of each year, dated unlocks only',
      items: [...result.years].reverse().map((year) => ({
        key: `${year.year}`,
        gameId: year.gameId,
        title: year.gameTitle,
        coverUrl: covers.get(year.gameId) ?? null,
        value: percentLabel(year.globalPercent),
        detail: `${year.year} · ${year.name}`,
      })),
    });

  return (
    <InsightCard
      id={ID}
      variant="bare"
      title={TITLE}
      // Titular corto con la rareza; la frase de apoyo dice qué y dónde (las
      // mismas cifras que la frase del cálculo).
      headline={
        result.enough && result.rarest ? (
          <>
            Rarest feat: <b>{percentLabel(result.rarest.globalPercent)}</b> of players
          </>
        ) : undefined
      }
      conclusion={
        result.enough && result.rarest ? (
          <>
            {result.rarest.name} in {result.rarest.gameTitle}, {result.rarest.year}.
          </>
        ) : undefined
      }
      sample={{
        n: result.n,
        unit: 'year with rated achievements',
        unitPlural: 'years with rated achievements',
        min: result.min,
      }}
      insufficientText={result.sentence.text}
      howCalculated={{
        formula:
          'For each year, the unlock with the lowest share of players who have it (Steam or RetroAchievements global percentage). Ties go to the earlier unlock.',
        exclusions: [
          'Unlocks without a reliable date (re-stamped on import): they never make a year',
          'Achievements without a known global percentage',
        ],
      }}
      onDrilldown={openDrilldown}
      drilldownLabel="See the feats"
    >
      <Timeline years={result.years} rarest={result.rarest} covers={covers} onOpen={open} />
    </InsightCard>
  );
};

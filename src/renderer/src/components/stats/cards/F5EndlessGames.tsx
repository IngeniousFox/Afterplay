import { useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { endlessGames, F5_MIN_GAMES } from '../../../../../shared/domain/insights/dh';
import { chartGroup, growY, useInView } from '../../fx/chart';
import { GlowText } from '../../fx/GlowText';
import { Ticker } from '../../fx/Ticker';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { hoverDim, nearestIndex, pointerIn } from '../kit/chartHoverMath';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { formatNumber, formatWholeHours } from '../kit/format';
import { plural } from '../kit/phrases';
import { type TipAt } from '../kit/chartHoverMath';
import { boxIn, tipIn } from '../kit/chartHoverDom';
import { drilldownItemsOf } from './yourHistoryAdapter';
import { CoverArt } from './yourHistoryCovers';

import { type YourHistoryData } from './yourHistoryData';

// F5 «Your endless games»: cuánto de tu tiempo va a juegos que no se acaban,
// los que más pesan y a cuántos vuelves cada año. Horas registradas (medidas
// + a mano, dichas por separado en «How it's calculated»): es una cuota de un
// total, no una gráfica temporal. Ver shared/domain/insights/dh/library.ts.
// Sin caja (`variant="bare"`): la cuota en grande con su frase debajo, los
// juegos que más pesan por su portada (no barras) y las vueltas por año.

export const F5EndlessGames = ({ data }: { data: YourHistoryData }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  const result = useMemo(
    () => endlessGames(data.dhPlaythroughs, data.dhSessions, data.dhAchievements),
    [data.dhPlaythroughs, data.dhSessions, data.dhAchievements],
  );
  const share = result.hoursShare ?? 0;
  // Un año por barra, del primero al último, con los años sin vuelta a cero.
  const returns = (() => {
    const list = result.returnsByYear;
    if (list.length === 0) return [];
    const byYear = new Map(list.map((r) => [r.year, r]));
    const out: { year: number; count: number; gameIds: string[] }[] = [];
    for (let y = list[0].year; y <= list[list.length - 1].year; y++)
      out.push(byYear.get(y) ?? { year: y, count: 0, gameIds: [] });
    return out;
  })();
  const maxReturns = Math.max(0, ...returns.map((r) => r.count));

  const [hovered, setHovered] = useState<{ index: number; tip: TipAt } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const barsRef = useRef<HTMLDivElement | null>(null);
  const hoveredYear = hovered ? returns[hovered.index] : undefined;
  // La ficha, encima de la columna señalada (los años sin vuelta no tienen nada que decir).
  const pointAt = (index: number | null): void => {
    const stage = stageRef.current;
    const bar = index === null ? null : barsRef.current?.children[index];
    if (index === null || !stage || !bar || (returns[index]?.count ?? 0) === 0) {
      setHovered(null);
      return;
    }
    if (hovered?.index === index) return;
    const box = boxIn(bar, stage);
    setHovered({ index, tip: tipIn(stage, box.cx, box.top) });
  };
  const onMove = (event: React.MouseEvent<HTMLDivElement>): void => {
    const bars = barsRef.current;
    if (!bars) return;
    const stage = event.currentTarget;
    const centers = [...bars.children].map((bar) => boxIn(bar, stage).cx);
    pointAt(nearestIndex(centers, pointerIn(event).x));
  };
  const titlesOf = (gameIds: readonly string[]): string => {
    const titles = gameIds.map((gameId) => data.games.get(gameId)?.title ?? 'A game');
    return titles.length <= 2
      ? titles.join(' and ')
      : `${titles.slice(0, 2).join(', ')} and ${titles.length - 2} more`;
  };

  const openAll = (): void =>
    drilldown.open({
      title: 'Your endless games',
      subtitle: 'Logged hours, measured and by hand',
      items: drilldownItemsOf(
        data.games,
        result.gameIds.map((gameId) => ({
          gameId,
          value: formatWholeHours(data.games.get(gameId)?.totalHours ?? 0),
        })),
      ),
    });

  const openYear = (year: number, gameIds: string[]): void =>
    drilldown.open({
      title: `Endless games you came back to in ${year}`,
      subtitle: 'A measured session, a dated state change or a dated achievement that year',
      items: drilldownItemsOf(
        data.games,
        gameIds.map((gameId) => ({ gameId })),
      ),
    });

  const s = result.sentence;
  const coverOf = (gameId: string): string | null => data.games.get(gameId)?.coverUrl ?? null;

  return (
    <InsightCard
      id="your-history.endless"
      title="Your endless games"
      variant="bare"
      sample={{ n: result.endlessCount, unit: 'endless game', min: F5_MIN_GAMES }}
      empty={result.totalHours <= 0}
      howCalculated={{
        formula:
          'Hours in games marked endless divided by all your hours. A year counts as a return when an endless game has a measured session, a state change or a dated achievement in it.',
        sample: `${plural(result.endlessCount, 'endless game')}, ${formatWholeHours(result.endlessHours)} of ${formatWholeHours(result.totalHours)}.`,
        exclusions: [
          'Hours mix measured sessions and hours logged by hand: this is a share of your total, not a timeline.',
          'Endless games stay out of the finish and drop rates elsewhere in Stats.',
        ],
      }}
      onDrilldown={result.endlessCount > 0 ? openAll : undefined}
    >
      {/* Columnas según el ancho de la pieza, no de la ventana. */}
      <div className="@container">
        <div
          ref={observe}
          data-inview={inView || undefined}
          className={cn(
            'grid items-end gap-x-10 gap-y-7',
            '@min-[760px]:grid-cols-[auto_minmax(0,1fr)] @min-[1100px]:grid-cols-[auto_minmax(0,1fr)_minmax(0,420px)]',
            chartGroup,
          )}
        >
          {/* La cifra, suelta sobre el fondo, con su frase debajo. */}
          <div className="max-w-[300px]">
            <GlowText className="block font-display text-hero leading-none font-bold text-phosphor">
              <Ticker value={Math.round(share * 100)} format={(v) => `${Math.round(v)}%`} />
            </GlowText>
            <p className="mt-2 text-lead text-bone">
              of your hours go to <b className="font-semibold text-phosphor">{s.values.count}</b>.
            </p>
            <p className="mt-1 text-small text-dust">
              <b className="font-semibold text-bone">{formatWholeHours(result.endlessHours)}</b> of
              your {formatWholeHours(result.totalHours)}, measured and logged by hand
            </p>
          </div>

          {/* Los que más pesan, por su portada. */}
          <ol
            className="flex flex-wrap items-end gap-x-4 gap-y-4"
            aria-label="Endless games with the most hours"
          >
            {result.top.map((game, index) => (
              <li key={game.gameId} className={index === 0 ? 'w-[120px]' : 'w-[92px]'}>
                <CoverArt
                  url={coverOf(game.gameId)}
                  title={game.title}
                  className={
                    index === 0 ? 'h-[180px] w-[120px] border-phosphor/60' : 'h-[138px] w-[92px]'
                  }
                  iconSize={index === 0 ? 24 : 18}
                />
                <span
                  className={cn(
                    'mt-1.5 block font-display leading-none font-bold tabular-nums',
                    index === 0 ? 'text-[24px] text-phosphor' : 'text-[18px] text-bone',
                  )}
                >
                  {formatWholeHours(game.hours)}
                </span>
                <span className="mt-0.5 block text-micro leading-snug break-words text-dust">
                  {game.title}
                </span>
              </li>
            ))}
          </ol>

          {returns.filter((r) => r.count > 0).length >= 2 && (
            <div className="max-w-[560px] @min-[760px]:col-start-2 @min-[1100px]:col-start-auto">
              <p className="text-small text-dust">
                Endless games you came back to, per year
                {result.averageReturnsPerYear !== null && (
                  <>
                    {' '}
                    · about{' '}
                    <b className="font-semibold text-bone">
                      {s.values.avg ?? formatNumber(result.averageReturnsPerYear)}
                    </b>{' '}
                    a year
                  </>
                )}
              </p>
              {/* El hover común (kit/chartHover): la columna más cercana al
                  puntero (toda su franja) se enciende y su ficha flota encima;
                  las demás se apagan. */}
              <div
                ref={stageRef}
                className="afterplay-endless-returns relative"
                onMouseMove={onMove}
                onMouseLeave={() => setHovered(null)}
              >
                <div
                  ref={barsRef}
                  className="mt-2 flex h-16 items-end gap-1 border-b border-line-strong"
                >
                  {returns.map((r, index) => (
                    <button
                      key={r.year}
                      type="button"
                      onClick={() => openYear(r.year, r.gameIds)}
                      onFocus={() => pointAt(index)}
                      onBlur={() => setHovered(null)}
                      disabled={r.count === 0}
                      aria-label={`${r.year}: ${plural(r.count, 'endless game')}. See the games`}
                      className={cn(
                        'group/bar relative flex h-full min-w-0 flex-1 items-end justify-center rounded-t-xs outline-hidden',
                        'transition-[background-color,opacity] duration-150 motion-reduce:transition-none',
                        hovered?.index === index && 'bg-raised/60',
                        hovered && hovered.index !== index && hoverDim,
                        'focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor',
                      )}
                    >
                      <span
                        className={cn(
                          'block w-[70%] max-w-6 rounded-t-[2px]',
                          hovered?.index === index
                            ? 'bg-phosphor shadow-[0_0_8px_var(--color-phosphor)]'
                            : 'bg-tube/60',
                          growY,
                        )}
                        style={{
                          height: `${maxReturns > 0 && r.count > 0 ? Math.max(6, (r.count / maxReturns) * 100) : 0}%`,
                          animationDelay: `${index * 40}ms`,
                        }}
                      />
                    </button>
                  ))}
                </div>
                <div className="mt-1 flex gap-1 text-micro text-dust tabular-nums" aria-hidden>
                  {returns.map((r, index) => (
                    <span key={r.year} className="min-w-0 flex-1 text-center">
                      {index === 0 ||
                      index === returns.length - 1 ||
                      returns.length <= 14 ||
                      index % 2 === 0
                        ? `'${String(r.year).slice(2)}`
                        : ''}
                    </span>
                  ))}
                </div>
                {hovered && hoveredYear && (
                  <ChartTip left={hovered.tip.left} top={hovered.tip.top}>
                    <ChartTipBody
                      title={`Came back in ${hoveredYear.year}`}
                      value={formatNumber(hoveredYear.count)}
                      unit={hoveredYear.count === 1 ? ' endless game' : ' endless games'}
                      detail={titlesOf(hoveredYear.gameIds)}
                    />
                  </ChartTip>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </InsightCard>
  );
};

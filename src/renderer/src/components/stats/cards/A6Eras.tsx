import { useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import {
  A6_DOMINANCE,
  A6_MIN_ERA_MONTHS,
  A6_MIN_MONTHS,
  eras as computeEras,
  type EraSegment,
} from '../../../../../shared/domain/insights';
import { chartGroup, growX, useInView } from '../../fx/chart';
import { focusRing } from '../../shell/controls';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { hoverDim } from '../kit/chartHoverMath';
import { InsightCard } from '../kit/InsightCard';
import { useDrilldown } from '../kit/drilldown';
import { formatShare } from '../kit/format';
import { plural } from '../kit/phrases';
import { drilldownItemsOf } from './yourHistoryAdapter';
import { type TipAt } from '../kit/chartHoverMath';
import { boxIn, tipIn } from '../kit/chartHoverDom';
import { CoverArt, CoverFill } from './yourHistoryCovers';
import { monthRangeLabel, type YourHistoryData } from './yourHistoryData';

// A6 «Your eras»: qué juego ha mandado en cada época. La pieza principal del
// capítulo (`variant="feature"`): una tira de todo el historial en la que
// cada era se rellena con la portada de su juego, la era que miras (o la más
// larga) leída encima con su carátula y, debajo, las más largas como fila de
// portadas.
//
// Hover común (kit/chartHover): el tramo bajo el puntero (toda la franja
// vertical de la tira lo señala) se enciende, el resto se apaga y su ficha
// flota sobre la tira. La lectura de encima es FIJA, siempre la era más
// larga: antes cambiaba al señalar y movía la tarjeta.
//
// Reconstruido de las fechas de las partidas (horas repartidas entre inicio y
// fin); los meses con sesiones medidas se deciden solo con sus sesiones y
// llevan una marca tube bajo la tira. Ver shared/domain/insights/eras.ts.

// Colores de las eras: tonos apagados que no compiten con el fósforo (la era
// que miras se enciende). Literales para Tailwind.
const ERA_FILLS = [
  'bg-[#3d7a57]',
  'bg-[#2a7275]',
  'bg-[#8a3a41]',
  'bg-[#356787]',
  'bg-[#74408c]',
  'bg-[#8a6a2a]',
  'bg-[#4f6b2e]',
  'bg-[#7a4a6a]',
] as const;

const TOP_ERAS = 5;

const coverOf = (data: YourHistoryData, gameId: string | null): string | null =>
  gameId ? (data.games.get(gameId)?.coverUrl ?? null) : null;

type Tone = { fill: string };

const segmentLabel = (segment: EraSegment): string =>
  segment.kind === 'game'
    ? (segment.title ?? 'One game')
    : segment.kind === 'mixed'
      ? 'A mix of games'
      : 'Nothing dated';

export const A6Eras = ({ data }: { data: YourHistoryData }): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  const result = useMemo(
    () => computeEras(data.playthroughs, data.sessions),
    [data.playthroughs, data.sessions],
  );
  const [hovered, setHovered] = useState<{ index: number; tip: TipAt } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);

  const segments = result.segments;
  const totalMonths = segments.reduce((sum, s) => sum + s.months, 0);
  const first = segments[0]?.startMonth ?? 0;

  // Un color por juego, en orden de aparición: el mismo juego, el mismo color.
  const tones = useMemo(() => {
    const map = new Map<string, Tone>();
    for (const era of result.eras) {
      if (era.gameId && !map.has(era.gameId))
        map.set(era.gameId, { fill: ERA_FILLS[map.size % ERA_FILLS.length] });
    }
    return map;
  }, [result.eras]);

  const longestIndex = result.longest ? segments.indexOf(result.longest) : -1;
  // La lectura de encima no cambia al señalar: siempre la era más larga.
  const shown = longestIndex >= 0 ? segments[longestIndex] : null;
  // Lo encendido: el tramo señalado o, en reposo, la era más larga.
  const markedIndex = hovered?.index ?? (longestIndex >= 0 ? longestIndex : null);

  // Señalar un tramo: la ficha va junto a su centro, a media altura de la tira.
  const pointAt = (index: number): void => {
    const stage = stageRef.current;
    const button = stripRef.current?.children[index];
    if (!stage || !button || segments[index]?.kind === 'empty') {
      setHovered(null);
      return;
    }
    if (hovered?.index === index) return;
    const box = boxIn(button, stage);
    setHovered({ index, tip: tipIn(stage, box.cx, box.cy) });
  };
  // El tramo bajo el puntero, por su parte de los meses: toda la franja
  // vertical (tira, marca medida y años) lo señala, sin caer en el hueco de 1 px.
  const onMove = (event: React.MouseEvent<HTMLDivElement>): void => {
    const strip = stripRef.current;
    if (!strip || totalMonths <= 0) return;
    const box = strip.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * totalMonths;
    let sum = 0;
    let index = segments.length - 1;
    for (let i = 0; i < segments.length; i++) {
      sum += segments[i]!.months;
      if (at < sum) {
        index = i;
        break;
      }
    }
    pointAt(index);
  };
  const hoveredSegment = hovered ? segments[hovered.index] : null;

  const ranked = [...result.eras]
    .sort((a, b) => b.months - a.months || a.startMonth - b.startMonth)
    .slice(0, TOP_ERAS);

  const measuredMonths = result.months.filter((m) => m.source === 'measured');
  // Los meses medidos seguidos, como un solo trazo.
  const measuredRuns: { start: number; end: number }[] = [];
  for (const m of measuredMonths) {
    const last = measuredRuns[measuredRuns.length - 1];
    if (last && last.end === m.monthKey - 1) last.end = m.monthKey;
    else measuredRuns.push({ start: m.monthKey, end: m.monthKey });
  }
  const firstYear = result.firstYear ?? new Date().getFullYear();
  const lastYear = Math.floor((first + totalMonths - 1) / 12);
  const yearCount = lastYear - firstYear + 1;
  const yearStep = yearCount > 16 ? 2 : 1;
  // Una marca por año (cada dos si son muchos), sin pisarse: una que caería a
  // menos de un 5 % de la anterior se salta.
  const yearTicks: { year: number; left: number }[] = [];
  if (totalMonths > 0) {
    for (let i = 0; i < yearCount; i += yearStep) {
      const year = firstYear + i;
      const left = Math.max(0, ((year * 12 - first) / totalMonths) * 100);
      const previous = yearTicks[yearTicks.length - 1];
      if (left > 94) continue;
      if (previous && left - previous.left < 5) {
        if (previous.left === 0) yearTicks[yearTicks.length - 1] = { year, left };
        continue;
      }
      yearTicks.push({ year, left });
    }
  }

  const openEra = (segment: EraSegment): void => {
    const others = segment.ids
      .map((id) => data.playthroughOwner.get(id) ?? data.sessionGame.get(id))
      .filter((id): id is string => id !== undefined && id !== segment.gameId);
    const range = monthRangeLabel(segment.startMonth, segment.endMonth);
    drilldown.open({
      title: segment.kind === 'game' ? `${segmentLabel(segment)} era` : `${range}: a mix`,
      subtitle: `${range} · reconstructed from dated playthroughs${segment.sources.includes('measured') ? ' and measured sessions' : ''}`,
      items: drilldownItemsOf(data.games, [
        ...(segment.gameId
          ? [
              {
                gameId: segment.gameId,
                value: plural(segment.months, 'month'),
                detail: 'Your main game',
              },
            ]
          : []),
        ...others.map((gameId) => ({ gameId, detail: 'Also played in these months' })),
      ]),
    });
  };

  const openAll = (): void =>
    drilldown.open({
      title: 'Your eras',
      subtitle: `Games that ruled at least ${A6_MIN_ERA_MONTHS} months in a row`,
      items: drilldownItemsOf(
        data.games,
        [...result.eras]
          .sort((a, b) => b.months - a.months)
          .map((era) => ({
            key: `${era.gameId}-${era.startMonth}`,
            gameId: era.gameId ?? '',
            value: plural(era.months, 'month'),
            detail: monthRangeLabel(era.startMonth, era.endMonth),
          })),
      ),
    });

  const eraCount = result.eras.length;
  const longest = result.longest;

  return (
    <InsightCard
      id="your-history.eras"
      title="Your eras"
      variant="feature"
      headline={
        longest ? (
          <>
            <b>{longest.title ?? 'One game'}</b> held {plural(longest.months, 'month')}
          </>
        ) : (
          <>Your time, spread thin</>
        )
      }
      conclusion={
        longest ? (
          <>
            The longest of <b>{plural(eraCount, 'era')}</b> since {firstYear}: months in a row in
            which one game was your main game.
          </>
        ) : (
          <>No game has ruled two months in a row since {firstYear}: you spread your time.</>
        )
      }
      sample={{
        n: result.sample.n,
        unit: 'month with dated play',
        unitPlural: 'months with dated play',
        min: A6_MIN_MONTHS,
      }}
      howCalculated={{
        formula: `Each finished, dropped or paused playthrough spreads its logged hours evenly between its start and end dates. A game rules a month when it takes at least ${formatShare(A6_DOMINANCE)} of it; ${A6_MIN_ERA_MONTHS} or more months in a row make an era.`,
        sample: `${plural(result.used, 'dated playthrough')} and every measured session.`,
        exclusions: [
          'Months with measured sessions are decided by those sessions alone, never mixed with logged hours.',
          `Playthroughs without a start and an end date to the month (${result.skipped}), including endless games still running.`,
          'Logged hours give each month a weight, not a day or an hour.',
        ],
      }}
      onDrilldown={eraCount > 0 ? openAll : undefined}
      drilldownLabel="See the eras"
    >
      <div className="afterplay-eras-readout flex min-h-16 flex-wrap items-end justify-between gap-x-4 gap-y-2">
        {shown && (
          <>
            <div className="flex min-w-0 items-end gap-3">
              {shown.kind === 'game' && (
                <CoverArt
                  url={coverOf(data, shown.gameId)}
                  title={segmentLabel(shown)}
                  className="h-16 w-[43px]"
                  iconSize={14}
                />
              )}
              <div className="min-w-0">
                <span className="block text-micro font-semibold text-dust">Longest era</span>
                <strong className="block text-[18px] leading-tight font-semibold break-words text-bone">
                  {segmentLabel(shown)}
                </strong>
              </div>
            </div>
            <div className="text-right">
              <strong className="block font-display text-[22px] leading-none font-bold text-phosphor tabular-nums">
                {plural(shown.months, 'month')}
              </strong>
              <small className="mt-0.5 block text-micro text-dust">
                {monthRangeLabel(shown.startMonth, shown.endMonth)}
                {shown.sources.includes('measured') ? ' · measured' : ''}
              </small>
            </div>
          </>
        )}
      </div>

      <div
        ref={(node) => {
          stageRef.current = node;
          return observe(node);
        }}
        data-inview={inView || undefined}
        className={cn('afterplay-eras-stage relative mt-4', chartGroup)}
        onMouseMove={onMove}
        onMouseLeave={() => setHovered(null)}
      >
        <div
          ref={stripRef}
          role="list"
          aria-label="Your eras, one stretch per main game"
          className={cn(
            'afterplay-eras-strip flex h-24 w-full gap-px overflow-hidden rounded-sm max-[1179px]:h-20',
            growX,
          )}
        >
          {segments.map((segment, index) => {
            const tone = segment.gameId ? tones.get(segment.gameId) : undefined;
            const isEra = segment.kind === 'game' && segment.months >= A6_MIN_ERA_MONTHS;
            const active = markedIndex === index;
            const interactive = segment.kind !== 'empty';
            return (
              <button
                key={`${segment.startMonth}-${index}`}
                type="button"
                role="listitem"
                tabIndex={interactive ? 0 : -1}
                disabled={!interactive}
                aria-label={`${segmentLabel(segment)}, ${monthRangeLabel(segment.startMonth, segment.endMonth)}, ${plural(segment.months, 'month')}`}
                data-era-kind={segment.kind}
                data-active={active || undefined}
                style={{ flexGrow: segment.months, flexBasis: 0 }}
                onFocus={() => pointAt(index)}
                onBlur={() => setHovered(null)}
                onClick={() => interactive && openEra(segment)}
                className={cn(
                  'afterplay-eras-segment relative h-full min-w-px overflow-hidden outline-hidden',
                  'transition-[filter,opacity] duration-150 motion-reduce:transition-none',
                  'focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-phosphor',
                  segment.kind === 'game' &&
                    (isEra ? (tone?.fill ?? 'bg-[#3d7a57]') : 'bg-bone/25'),
                  segment.kind === 'mixed' && 'bg-bone/12',
                  segment.kind === 'empty' && 'cursor-default bg-inset',
                  interactive && 'cursor-pointer hover:brightness-125',
                  hovered && !active && interactive && hoverDim,
                  active && interactive && 'z-[1] brightness-125',
                )}
              >
                {/* La era, a sangre con la portada de su juego. */}
                {isEra && (
                  <CoverFill
                    url={coverOf(data, segment.gameId)}
                    className="object-[50%_30%] opacity-90"
                  />
                )}
                {active && interactive && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 shadow-[inset_0_0_0_2px_var(--color-phosphor)]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Marca de los meses decididos por sesiones medidas. */}
        {measuredMonths.length > 0 && totalMonths > 0 && (
          <div className="relative mt-1 h-1" aria-hidden>
            {measuredRuns.map((run) => (
              <span
                key={run.start}
                className="absolute top-0 h-1 rounded-full bg-tube"
                style={{
                  left: `${((run.start - first) / totalMonths) * 100}%`,
                  width: `${((run.end - run.start + 1) / totalMonths) * 100}%`,
                }}
              />
            ))}
          </div>
        )}

        <div className="relative mt-2 h-4 text-micro text-dust tabular-nums" aria-hidden>
          {yearTicks.map(({ year, left }) => (
            <span
              key={year}
              className={cn(
                'absolute top-0 border-l border-line-strong pl-1 leading-4',
                'opacity-0 transition-opacity duration-500 group-data-inview/chart:opacity-100',
                'motion-reduce:opacity-100 motion-reduce:transition-none',
              )}
              style={{ left: `${left}%` }}
            >
              {year}
            </span>
          ))}
        </div>
        {hovered && hoveredSegment && (
          <ChartTip left={hovered.tip.left} top={hovered.tip.top}>
            <ChartTipBody
              cover={
                hoveredSegment.kind === 'game'
                  ? {
                      title: segmentLabel(hoveredSegment),
                      coverUrl: coverOf(data, hoveredSegment.gameId),
                    }
                  : undefined
              }
              title={segmentLabel(hoveredSegment)}
              value={plural(hoveredSegment.months, 'month')}
              detail={`${monthRangeLabel(hoveredSegment.startMonth, hoveredSegment.endMonth)}${hoveredSegment.sources.includes('measured') ? ' · measured' : ''}`}
            />
          </ChartTip>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-micro text-dust">
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2.5 w-4 rounded-xs bg-[#3d7a57]" aria-hidden />
          An era: its game&apos;s cover
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2.5 rounded-xs bg-bone/12" aria-hidden />A mix of games
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2.5 rounded-xs bg-bone/25" aria-hidden />
          One game, a single month
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="size-2.5 rounded-xs border border-line bg-inset" aria-hidden />
          Nothing dated
        </span>
        {measuredMonths.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <i className="h-1 w-3 rounded-full bg-tube" aria-hidden />
            Decided by measured sessions
          </span>
        )}
      </div>

      {ranked.length > 0 && (
        <div className="mt-6">
          <h4 className="text-small font-semibold text-dust">The longest eras</h4>
          <ol className="afterplay-eras-ranking mt-3 flex flex-wrap items-end gap-x-5 gap-y-4">
            {ranked.map((era, rank) => {
              const index = segments.indexOf(era);
              const lead = rank === 0;
              return (
                <li key={`${era.gameId}-${era.startMonth}`} className={lead ? 'w-[132px]' : 'w-28'}>
                  <button
                    type="button"
                    onClick={() => openEra(era)}
                    onMouseEnter={() => pointAt(index)}
                    onMouseLeave={() => setHovered(null)}
                    onFocus={() => pointAt(index)}
                    onBlur={() => setHovered(null)}
                    className={cn('group/era block w-full rounded-sm text-left', focusRing)}
                  >
                    <CoverArt
                      url={coverOf(data, era.gameId)}
                      title={era.title ?? 'One game'}
                      className={cn(
                        'transition-[translate,border-color] duration-150 group-hover/era:-translate-y-0.5 motion-reduce:transition-none',
                        lead ? 'h-[198px] w-[132px]' : 'h-[150px] w-[100px]',
                        markedIndex === index && 'border-phosphor',
                      )}
                      iconSize={lead ? 26 : 20}
                    />
                    <span className="mt-2 block text-small leading-snug font-semibold break-words text-bone">
                      {era.title ?? 'One game'}
                    </span>
                    <span className="block text-micro font-semibold text-phosphor tabular-nums">
                      {plural(era.months, 'month')}
                    </span>
                    <span className="block text-micro text-dust tabular-nums">
                      {monthRangeLabel(era.startMonth, era.endMonth)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </InsightCard>
  );
};

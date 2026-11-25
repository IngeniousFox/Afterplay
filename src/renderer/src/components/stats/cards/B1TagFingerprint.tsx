import { useMemo, useState } from 'react';
import {
  B1_MIN_TAG_GAMES,
  B1_UNPLAYED_HOURS,
  hoursByGame,
  startYearOf,
  tagFingerprint,
  type TagScore,
} from '../../../../../shared/domain/insights';
import { cn } from '@/lib/utils';
import { useStatsInsights } from '../../../hooks/stats';
import { chartGroup, growX, useInView } from '../../fx/chart';
import { focusRing, focusRingInset } from '../../shell/controls';
import {
  CoverStrip,
  formatHours,
  formatRatio,
  InsightCard,
  plural,
  useDrilldown,
  type DrilldownItem,
} from '../kit';
import { ChartTip, ChartTipBody } from '../kit/chartHover';
import { CHART_TIP_HEIGHT, chartTipPosition, hoverDim } from '../kit/chartHoverMath';
import { gameIndexOf, toInsightLibrary, toInsightPlaythroughs } from './whatYouPlayedAdapter';

// B1 «TU HUELLA DE ETIQUETAS» (sustituye al radar de géneros). Las etiquetas
// de Steam (con sus votos) o, sin ellas, los géneros de IGDB, ponderados por
// horas y comparados con su peso en tu biblioteca (lift): lo que sale es lo
// que juegas MÁS de lo que tu biblioteca haría esperar. Al lado, lo que
// compras y no juegas (comprados con menos de 2 h, de todo el historial).
// Cálculo: shared/domain/insights/tagFingerprint.ts.
//
// Year: solo las partidas que empezaron ese año. Device: solo las horas
// medidas en ese PC (lo tecleado no tiene dispositivo).
//
// No son dos listas de barras gemelas: lo que juegas es un gráfico de pesas
// (cada etiqueta con su peso en la biblioteca, hueco, y en tus horas, lleno:
// la distancia entre los dos es el lift), con las portadas de la etiqueta que
// manda; lo que compras y no juegas son fichas sueltas.

const ROWS = 6;

const pct = (share: number): string => `${Math.round(share * 100)}%`;

/** El gráfico de pesas: biblioteca (hueco) → horas (lleno), por etiqueta. */
const Dumbbells = ({
  scores,
  onSelect,
}: {
  scores: readonly TagScore[];
  onSelect: (score: TagScore) => void;
}): React.JSX.Element => {
  const { observe, inView } = useInView();
  // El hover común de Stats (kit/chartHover): la fila señalada (o enfocada)
  // enciende su pesa y apaga las demás; las dos cuotas, que la fila no
  // escribe, van en una ficha junto al punto lleno.
  const [hovered, setHovered] = useState<{
    index: number;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const max = Math.max(0.01, ...scores.flatMap((score) => [score.share, score.libraryShare]));
  const at = (share: number): string => `${(share / max) * 100}%`;
  const show = (event: React.SyntheticEvent<HTMLButtonElement>, index: number): void => {
    const list = event.currentTarget.closest('ul');
    const dot = event.currentTarget.querySelector('[data-bell-hours]');
    if (!list || !dot) return;
    const box = list.getBoundingClientRect();
    const mark = dot.getBoundingClientRect();
    setHovered({
      index,
      x: mark.left - box.left + mark.width / 2,
      y: mark.top - box.top + mark.height / 2,
      width: box.width,
      height: box.height,
    });
  };
  const hoveredScore = hovered ? scores[hovered.index] : undefined;
  return (
    <div className="relative" onMouseLeave={() => setHovered(null)}>
      <ul
        ref={observe}
        data-inview={inView || undefined}
        aria-label="Tags you play most"
        className={cn('flex flex-col', chartGroup)}
      >
        {scores.map((score, index) => {
          const lead = index === 0;
          const low = Math.min(score.share, score.libraryShare);
          const high = Math.max(score.share, score.libraryShare);
          const isHovered = hovered?.index === index;
          return (
            <li
              key={score.tag}
              className={cn(
                'transition-opacity duration-150 motion-reduce:transition-none',
                hovered && !isHovered && hoverDim,
              )}
            >
              <button
                type="button"
                onClick={() => onSelect(score)}
                onMouseEnter={(event) => show(event, index)}
                onFocus={(event) => show(event, index)}
                onBlur={() => setHovered(null)}
                aria-label={`${score.tag}: ${pct(score.share)} of your hours, ${pct(score.libraryShare)} of your library, ${formatRatio(score.lift)}, ${score.gameIds.length} games. See the games`}
                className={cn(
                  'group/bell grid w-full grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_auto] items-center gap-4 rounded-sm px-1.5 text-left',
                  'transition-colors duration-150 hover:bg-raised',
                  lead ? 'py-2.5' : 'py-1.5',
                  focusRingInset,
                )}
              >
                <span
                  className={cn(
                    'leading-snug break-words text-bone',
                    lead ? 'text-lead font-semibold' : 'text-body',
                  )}
                >
                  {score.tag}
                </span>
                <span className="relative h-4">
                  <span aria-hidden className="absolute inset-x-0 top-1/2 border-t border-line" />
                  <span
                    aria-hidden
                    className={cn('absolute top-1/2 h-0.5 -translate-y-1/2 bg-phosphor/60', growX)}
                    style={{
                      left: at(low),
                      width: `${((high - low) / max) * 100}%`,
                      animationDelay: `${index * 50}ms`,
                    }}
                  />
                  <span
                    aria-hidden
                    className="absolute top-1/2 size-2.5 -translate-1/2 rounded-full border-2 border-dust bg-cabinet"
                    style={{ left: at(score.libraryShare) }}
                  />
                  <span
                    aria-hidden
                    data-bell-hours
                    className={cn(
                      'absolute top-1/2 -translate-1/2 rounded-full bg-phosphor transition-shadow duration-150 group-hover/bell:shadow-glow-bar',
                      lead ? 'size-4 shadow-glow-bar' : 'size-3',
                      isHovered && 'shadow-[0_0_8px_var(--color-phosphor)]',
                    )}
                    style={{ left: at(score.share) }}
                  />
                </span>
                <span
                  className={cn(
                    'min-w-12 text-right font-semibold tabular-nums',
                    lead
                      ? 'font-display text-[26px] leading-none text-phosphor'
                      : 'text-body text-bone',
                  )}
                >
                  {formatRatio(score.lift)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {hovered && hoveredScore && (
        <ChartTip
          {...chartTipPosition(hovered.x, hovered.y, {
            left: 0,
            right: hovered.width,
            top: 0,
            bottom: Math.max(hovered.height, CHART_TIP_HEIGHT),
          })}
        >
          <ChartTipBody
            title={hoveredScore.tag}
            value={pct(hoveredScore.share)}
            unit=" of your hours"
            detail={`${pct(hoveredScore.libraryShare)} of your library · ${plural(hoveredScore.gameIds.length, 'game')}`}
          />
        </ChartTip>
      )}
    </div>
  );
};

export const B1TagFingerprint = ({
  year,
  deviceId,
}: {
  year: number | 'all';
  deviceId: string | null;
}): React.JSX.Element => {
  const { insights } = useStatsInsights();
  const drilldown = useDrilldown();

  const { fingerprint, hours, index } = useMemo(() => {
    const playthroughs = toInsightPlaythroughs(insights, { deviceId });
    const scoped =
      year === 'all' ? playthroughs : playthroughs.filter((pt) => startYearOf(pt) === year);
    return {
      fingerprint: tagFingerprint(playthroughs, toInsightLibrary(insights), {
        year: year === 'all' ? null : year,
      }),
      hours: hoursByGame(scoped),
      index: gameIndexOf(insights),
    };
  }, [insights, year, deviceId]);

  const scopeLabel = year === 'all' ? 'your hours' : `the games you started in ${year}`;

  const openTag = (tag: TagScore, kind: 'played' | 'unplayed'): void => {
    const items: DrilldownItem[] = tag.gameIds
      .map((gameId) => {
        const game = index.get(gameId);
        const played = kind === 'played' ? (hours.get(gameId) ?? 0) : (game?.totalHours ?? 0);
        return { gameId, game, played };
      })
      .sort(
        (a, b) => b.played - a.played || (a.game?.title ?? '').localeCompare(b.game?.title ?? ''),
      )
      .map(({ gameId, game, played }) => ({
        key: gameId,
        gameId,
        title: game?.title ?? 'Unknown game',
        coverUrl: game?.coverUrl ?? null,
        value: formatHours(played),
        detail: kind === 'unplayed' ? 'Bought, barely played' : undefined,
      }));
    drilldown.open({
      title: kind === 'played' ? `${tag.tag} in ${scopeLabel}` : `${tag.tag}: bought, not played`,
      subtitle:
        kind === 'played'
          ? `${formatRatio(tag.lift)} its weight in your library · hours ${deviceId ? 'measured on this device' : 'measured and logged'}`
          : `Bought games with under ${B1_UNPLAYED_HOURS}h played, all time`,
      items,
    });
  };

  const top = fingerprint.top;
  const topCovers = top
    ? [...top.gameIds]
        .sort((a, b) => (hours.get(b) ?? 0) - (hours.get(a) ?? 0))
        .map((gameId) => ({
          gameId,
          title: index.get(gameId)?.title ?? 'Unknown game',
          coverUrl: index.get(gameId)?.coverUrl ?? null,
        }))
    : [];
  // Los comprados sin jugar que llevan alguna de las etiquetas de la derecha.
  const waitingCovers = [
    ...new Set(fingerprint.unplayed.slice(0, ROWS).flatMap((score) => score.gameIds)),
  ]
    .map((gameId) => ({
      gameId,
      title: index.get(gameId)?.title ?? 'Unknown game',
      coverUrl: index.get(gameId)?.coverUrl ?? null,
    }))
    .sort((a, b) => a.title.localeCompare(b.title));
  return (
    <InsightCard
      id="what-you-played.tag-fingerprint"
      title="Your tag fingerprint"
      aside={year === 'all' ? 'All time' : `Started in ${year}`}
      sample={{
        n: fingerprint.sample.n,
        unit: 'played game with tags',
        unitPlural: 'played games with tags',
        min: fingerprint.sample.min,
      }}
      empty={fingerprint.sample.enough && !top}
      insufficientText={
        fingerprint.sample.enough && !top
          ? `No tag shows up in ${B1_MIN_TAG_GAMES} or more of the games you played.`
          : undefined
      }
      conclusion={
        top &&
        (year === 'all' ? (
          <>
            What defines you is <b>{top.tag}</b>: it weighs <b>{formatRatio(top.lift)}</b> more in
            your hours than in your library.
          </>
        ) : (
          <>
            Among the games you started in {year}, <b>{top.tag}</b> defined you: it weighs{' '}
            <b>{formatRatio(top.lift)}</b> more in their hours than in your library.
          </>
        ))
      }
      howCalculated={{
        formula: (
          <>
            Each Steam tag weighs its votes ÷ the votes of that game&apos;s top tag; games without
            Steam tags use their IGDB genres. A tag&apos;s share of your hours ÷ its share of your
            whole library is its lift: the bars show what you play more than your library would
            suggest.
          </>
        ),
        sample:
          year === 'all'
            ? 'Library games with hours and at least one tag or genre.'
            : `Playthroughs started in ${year} (any dated start), with hours and a tag or genre.`,
        exclusions: [
          `Tags found on fewer than ${B1_MIN_TAG_GAMES} games`,
          deviceId
            ? 'Hand-logged and imported hours: only time measured on this device counts'
            : 'Hand-logged hours count as weight: this is taste, not a timeline',
          `“Bought, not played”: purchased games with under ${B1_UNPLAYED_HOURS}h, counted by game, all time`,
        ],
      }}
      onDrilldown={top ? () => openTag(top, 'played') : undefined}
      drilldownLabel={top ? `See the ${top.tag} games` : undefined}
    >
      <div className="grid gap-x-12 gap-y-6 min-[980px]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section aria-label="What you play">
          <h4 className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-small font-semibold text-bone">
            What you play
            <span className="flex flex-wrap items-center gap-x-3 font-normal text-dust">
              <span className="inline-flex items-center gap-1.5">
                <i aria-hidden className="size-2.5 rounded-full border-2 border-dust" />
                share of your library
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i aria-hidden className="size-2.5 rounded-full bg-phosphor" />
                share of your hours
              </span>
            </span>
          </h4>
          <Dumbbells
            scores={fingerprint.played.slice(0, ROWS)}
            onSelect={(score) => openTag(score, 'played')}
          />
          {top && topCovers.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 pl-1.5">
              <CoverStrip
                items={topCovers}
                size="sm"
                max={8}
                overlap
                onOpen={() => openTag(top, 'played')}
              />
              <span className="text-small text-dust">The {top.tag} games, most played first</span>
            </div>
          )}
        </section>
        <section aria-label="What you buy and don't play">
          <h4 className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 text-small font-semibold text-bone">
            What you buy and don&apos;t play
            <span className="font-normal text-dust">
              {fingerprint.unplayedGames} bought, under {B1_UNPLAYED_HOURS}h
            </span>
          </h4>
          {fingerprint.unplayed.length > 0 ? (
            <>
              <ul aria-label="Tags you buy and leave unplayed" className="flex flex-wrap gap-2">
                {fingerprint.unplayed.slice(0, ROWS).map((score) => (
                  <li key={score.tag}>
                    <button
                      type="button"
                      onClick={() => openTag(score, 'unplayed')}
                      aria-label={`${score.tag}: ${formatRatio(score.lift)} its weight in your library, ${score.gameIds.length} games. See the games`}
                      className={cn(
                        'inline-flex items-baseline gap-2 rounded-sm border border-tube/35 px-3 py-1.5',
                        'text-body text-bone transition-colors duration-150 hover:border-tube hover:bg-tube/10',
                        focusRing,
                      )}
                    >
                      {score.tag}
                      <span className="text-small font-semibold text-tube tabular-nums">
                        {formatRatio(score.lift)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-small text-dust">
                Each tag: its weight among those games against its weight in your library.
              </p>
              {waitingCovers.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <CoverStrip items={waitingCovers} size="sm" max={8} overlap />
                  <span className="text-small text-dust">
                    {waitingCovers.length} of the {fingerprint.unplayedGames} carry these tags
                  </span>
                </div>
              )}
            </>
          ) : (
            <p className="py-1.5 text-small text-dust">
              {fingerprint.unplayedGames === 0
                ? 'Every game you bought has at least a couple of hours in it.'
                : `No tag repeats across ${B1_MIN_TAG_GAMES} of the games you bought and left.`}
            </p>
          )}
        </section>
      </div>
    </InsightCard>
  );
};

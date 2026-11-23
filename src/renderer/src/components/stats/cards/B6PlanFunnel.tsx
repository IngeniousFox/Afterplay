import { useMemo } from 'react';
import type { PlanFunnel } from '../../../../../shared/domain/insights';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { cn } from '@/lib/utils';
import { chartGroup, useInView } from '../../fx/chart';
import { InsightCard, formatNumber, formatShare, plural, useDrilldown } from '../kit';
import { gameIndexOf } from './whatDrawsYouAdapter';

// B6 «From the Plan to the controller». DECISIÓN DEL USUARIO (stats-plan.md):
// SOLO el embudo (en el Plan → pasados a la biblioteca → empezados →
// terminados). Ni tiempo de espera ni acierto de Up next, ni una línea de
// «faltan datos» por ellos: las altas del Plan importadas llevan la fecha de
// la importación. Sin muestra, la tarjeta no aparece: el capítulo no la monta
// si `usePlanFunnel` devuelve null.
// Cálculo: insights/planFunnel.ts (solo `steps` y `sample`).
// Forma: un embudo de verdad y sin caja (`variant="bare"`): cuatro tramos que
// se estrechan con su cuota, unidos por rampas, y la cifra de cada paso
// debajo. El ancho de cada tramo es su parte de todo lo que pasó por el Plan.

const ID = 'what-draws-you.plan-funnel';
const TITLE = 'From the Plan to the controller';

const STEP_LABEL = ['In your Plan, ever', 'Moved to your library', 'Started', 'Finished'];

// El embudo en un lienzo de 400 × 120: cada paso ocupa una columna de 100;
// el tramo plano es el 62 % de la columna y el resto, la rampa al siguiente.
const W = 400;
const H = 120;
const COLUMN = W / 4;
const FLAT = 0.62;
/** Alto mínimo de un tramo con algo (un 2 % no debe desaparecer). */
const MIN_SHARE = 0.06;
const STEP_FILL = [
  'fill-phosphor/35',
  'fill-phosphor/55',
  'fill-phosphor/80',
  'fill-st-beaten',
] as const;

const funnelPaths = (shares: readonly number[]): string[] => {
  const half = (share: number): number =>
    share > 0 ? (Math.max(MIN_SHARE, Math.min(1, share)) * H) / 2 : 0;
  const mid = H / 2;
  return shares.map((share, i) => {
    const x0 = i * COLUMN;
    const x1 = x0 + COLUMN * FLAT;
    const x2 = x0 + COLUMN;
    const h = half(share);
    const next = i < shares.length - 1 ? half(shares[i + 1]!) : h;
    return [
      `M${x0},${mid - h}`,
      `L${x1},${mid - h}`,
      `L${x2},${mid - next}`,
      `L${x2},${mid + next}`,
      `L${x1},${mid + h}`,
      `L${x0},${mid + h}`,
      'Z',
    ].join(' ');
  });
};

export const B6PlanFunnel = ({
  insights,
  result,
}: {
  insights: StatsInsights;
  result: PlanFunnel;
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const { observe, inView } = useInView();
  const index = useMemo(() => gameIndexOf(insights), [insights]);
  const promoted = result.steps[1]!;
  const started = result.steps[2]!;
  const finished = result.steps[3]!;
  const stageOf = (gameId: string): string =>
    finished.gameIds.includes(gameId)
      ? 'Finished'
      : started.gameIds.includes(gameId)
        ? 'Started'
        : 'Not started yet';

  const open = (): void => {
    drilldown.open({
      title: 'Games that left your Plan',
      subtitle: 'Moved from the Plan to your library, and how far they got',
      items: promoted.gameIds.map((gameId) => {
        const game = index.get(gameId);
        return {
          key: gameId,
          gameId,
          title: game?.title ?? gameId,
          coverUrl: game?.coverUrl ?? null,
          detail: stageOf(gameId),
        };
      }),
    });
  };

  return (
    <InsightCard
      id={ID}
      title={TITLE}
      variant="bare"
      conclusion={
        <>
          <b>{formatShare(started.share)}</b> of the games you have put in your Plan got started
          {finished.count > 0 ? (
            <>
              , and <b>{formatNumber(finished.count)}</b> made it to the credits.
            </>
          ) : (
            '.'
          )}
        </>
      }
      sample={{
        n: result.sample.n,
        unit: 'game in your Plan',
        unitPlural: 'games in your Plan',
        min: result.sample.min,
      }}
      howCalculated={{
        formula: (
          <>
            Every game that is in your Plan or has been moved from it to your library (including the
            ones moved in Afterplay 1.x that kept their Plan entry). Each step is a subset of the
            one before: started means moved and then played (a session or any status), finished
            means a completed playthrough. Percentages are of everything that has been in your Plan.
          </>
        ),
        sample: `${plural(result.sample.n, 'game')} in or from your Plan; ${formatNumber(promoted.count)} moved to your library.`,
        exclusions: [
          'Games moved to the library in Afterplay 1.x that left no trace of their time in the Plan',
          'Endless games never count as finished',
        ],
      }}
      onDrilldown={open}
      drilldownLabel="See what left your Plan"
    >
      <div
        ref={observe}
        data-inview={inView || undefined}
        className={cn('afterplay-plan-funnel', chartGroup)}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="block h-28 w-full"
          role="img"
          aria-label={result.steps
            .map(
              (step, stepIndex) =>
                `${STEP_LABEL[stepIndex]}: ${formatNumber(step.count)}, ${formatShare(step.share)}`,
            )
            .join('; ')}
        >
          {funnelPaths(result.steps.map((step) => step.share)).map((d, stepIndex) => (
            <path
              key={stepIndex}
              d={d}
              className={cn(
                STEP_FILL[stepIndex],
                'opacity-0 transition-opacity duration-500 group-data-inview/chart:opacity-100',
                'motion-reduce:opacity-100 motion-reduce:transition-none',
              )}
              style={{ transitionDelay: `${stepIndex * 90}ms` }}
            />
          ))}
        </svg>
        <ol className="mt-3 grid grid-cols-4 gap-x-2">
          {result.steps.map((step, stepIndex) => (
            <li
              key={step.label}
              className="min-w-0"
              aria-label={`${STEP_LABEL[stepIndex]}: ${formatNumber(step.count)}, ${formatShare(step.share)}`}
            >
              <span
                className={cn(
                  'block font-display text-[30px] leading-none font-bold tabular-nums',
                  stepIndex === 3 ? 'text-st-beaten' : 'text-bone',
                )}
              >
                {formatNumber(step.count)}
              </span>
              <span className="mt-1 block text-small leading-snug break-words text-bone">
                {STEP_LABEL[stepIndex]}
              </span>
              {stepIndex > 0 && (
                <span className="block text-micro text-dust">
                  {formatShare(step.share)} of your Plan
                </span>
              )}
            </li>
          ))}
        </ol>
      </div>
    </InsightCard>
  );
};

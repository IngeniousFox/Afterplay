import { useMemo } from 'react';
import type { PlanFunnel } from '../../../../../shared/domain/insights';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import { InsightCard, formatNumber, formatShare, plural, useDrilldown } from '../kit';
import { HBarList } from './whatDrawsYouBars';
import { gameIndexOf } from './whatDrawsYouAdapter';

// B6 «From the Plan to the controller». DECISIÓN DEL USUARIO (stats-plan.md):
// SOLO el embudo (en el Plan → pasados a la biblioteca → empezados →
// terminados). Ni tiempo de espera ni acierto de Up next, ni una línea de
// «faltan datos» por ellos: las altas del Plan importadas llevan la fecha de
// la importación. Sin muestra, la tarjeta no aparece: el capítulo no la monta
// si `usePlanFunnel` devuelve null.
// Cálculo: insights/planFunnel.ts (solo `steps` y `sample`).

const ID = 'what-draws-you.plan-funnel';
const TITLE = 'From the Plan to the controller';

const STEP_LABEL = ['In your Plan, ever', 'Moved to your library', 'Started', 'Finished'];

export const B6PlanFunnel = ({
  insights,
  result,
}: {
  insights: StatsInsights;
  result: PlanFunnel;
}): React.JSX.Element => {
  const drilldown = useDrilldown();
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
      <HBarList
        labelWidthClass="w-[36%]"
        bars={result.steps.map((step, stepIndex) => ({
          key: step.label,
          label: STEP_LABEL[stepIndex],
          fraction: step.share,
          value: formatNumber(step.count),
          detail: stepIndex === 0 ? undefined : `${formatShare(step.share)} of your Plan`,
          tone: stepIndex === 3 ? 'beaten' : 'phosphor',
          ariaLabel: `${STEP_LABEL[stepIndex]}: ${formatNumber(step.count)}, ${formatShare(step.share)}`,
        }))}
      />
    </InsightCard>
  );
};

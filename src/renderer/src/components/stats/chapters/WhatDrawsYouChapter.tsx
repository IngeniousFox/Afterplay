import { useStatsInsights } from '../../../hooks/stats';
import { B2CriticsVsYou } from '../cards/B2CriticsVsYou';
import { B3ReleaseDelay } from '../cards/B3ReleaseDelay';
import { B4Sagas } from '../cards/B4Sagas';
import { B5Studios } from '../cards/B5Studios';
import { B6PlanFunnel } from '../cards/B6PlanFunnel';
import { usePlanFunnel } from '../cards/usePlanFunnel';
import { B8TasteOverTime } from '../cards/B8TasteOverTime';
import { ChapterRow, ChapterSection } from './ChapterSection';

// CAPÍTULO 4 (YOU): «WHAT DRAWS YOU». ¿Qué eliges y por qué? Rasgo de todo el
// historial, no cambia con el año.
//
// SLOTS, en este orden (ver kit/README.md):
//   1. B3 «¿Day-one o arqueólogo?»                     cards/B3ReleaseDelay
//   2. B2 «Tú frente a la crítica»                     cards/B2CriticsVsYou
//   3. B8 «Cómo ha cambiado tu gusto»                  cards/B8TasteOverTime
//   4. B4 «Tus sagas»                                  cards/B4Sagas
//   Después, las `x` de la propuesta (el usuario pidió «todo»):
//   5. B6 «Del Plan al mando», SOLO el embudo           cards/B6PlanFunnel
//   6. B5 «Tus estudios»                               cards/B5Studios
//
// Las tarjetas leen los hechos de `useStatsInsights()` y los pasan por
// `cards/whatDrawsYouAdapter.ts`. B6 no aparece si su embudo no tiene muestra
// (decisión del usuario): por eso el capítulo pregunta antes de montarla.
// Mientras los hechos no han llegado, el capítulo no se pinta.

// Una tarjeta reducida a una línea no se estira a la altura de su compañera.
const lineSelfStart = '[&>[data-insight-state=insufficient]]:self-start';

export const WhatDrawsYouChapter = (): React.JSX.Element | null => {
  const { insights, isLoading } = useStatsInsights();
  const funnel = usePlanFunnel(insights);
  const ready = !isLoading && insights.games.length > 0;
  return (
    <ChapterSection
      id="what-draws-you"
      title="What draws you"
      description="What you pick, and what keeps you there."
      order={2}
    >
      {ready && (
        <ChapterRow layout="halves" className={lineSelfStart}>
          <B3ReleaseDelay insights={insights} />
          <B2CriticsVsYou insights={insights} />
        </ChapterRow>
      )}
      {ready && <B8TasteOverTime insights={insights} />}
      {ready && <B4Sagas insights={insights} />}
      {ready && (
        <ChapterRow layout="halves" className={lineSelfStart}>
          {funnel && <B6PlanFunnel insights={insights} result={funnel} />}
          <B5Studios insights={insights} />
        </ChapterRow>
      )}
    </ChapterSection>
  );
};

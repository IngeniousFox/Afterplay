import { cn } from '@/lib/utils';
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
//   1. B4 «Tus sagas»: la pieza que manda (feature,     cards/B4Sagas
//      estanterías de portadas)
//   2. B3 «¿Day-one o arqueólogo?», sin caja            cards/B3ReleaseDelay
//   3. B2 «Tú frente a la crítica»                     cards/B2CriticsVsYou
//   4. B8 «Cómo ha cambiado tu gusto», sin caja         cards/B8TasteOverTime
//   Después, las `x` de la propuesta (el usuario pidió «todo»):
//   5. B5 «Tus estudios» (portadas por estudio)        cards/B5Studios
//   6. B6 «Del Plan al mando», SOLO el embudo, sin caja cards/B6PlanFunnel
//
// Jerarquía: B4 manda; B3, B8 y B6 van sobre el fondo; B2 y B5 son tarjetas.
// Las filas alternan anchos (1 / 1.6 y 1.6 / 1) para no salir gemelas.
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
      {/* 1. B4 */}
      {ready && <B4Sagas insights={insights} />}
      {/* 2-3. B3 (sin caja) y B2: 1 / 1.6. */}
      {ready && (
        <div
          className={cn(
            'afterplay-stats-split grid gap-x-8 gap-y-4',
            'min-[1180px]:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]',
            lineSelfStart,
          )}
        >
          <div className="min-w-0 px-1 pt-2">
            <B3ReleaseDelay insights={insights} />
          </div>
          <B2CriticsVsYou insights={insights} />
        </div>
      )}
      {/* 4. B8, sin caja. */}
      {ready && (
        <div className="px-1 py-2">
          <B8TasteOverTime insights={insights} />
        </div>
      )}
      {/* 5-6. B5 y B6 (sin caja): 1.6 / 1. */}
      {ready && (
        <ChapterRow layout="wide-narrow" className={cn('gap-x-8', lineSelfStart)}>
          <B5Studios insights={insights} />
          {funnel && (
            <div className="min-w-0 self-center px-1">
              <B6PlanFunnel insights={insights} result={funnel} />
            </div>
          )}
        </ChapterRow>
      )}
    </ChapterSection>
  );
};

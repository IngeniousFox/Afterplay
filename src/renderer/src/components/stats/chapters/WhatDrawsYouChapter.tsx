import { ChapterSection } from './ChapterSection';

// CAPÍTULO 4 (YOU): «WHAT DRAWS YOU». ¿Qué eliges y por qué? Rasgo de todo el
// historial, no cambia con el año.
//
// SLOTS, en este orden (ver kit/README.md):
//   1. B3 «¿Day-one o arqueólogo?»                     [hueco]
//   2. B2 «Tú frente a la crítica»                     [hueco]
//   3. B8 «Cómo ha cambiado tu gusto»                  [hueco]
//   4. B4 «Tus sagas»                                  [hueco]
//   (B6 y B5 quedaron fuera de la propuesta.)
//
// Las tarjetas leen sus datos con `useStatsInsights()` (géneros, etiquetas,
// valoraciones, sagas, fechas de salida…). Mientras el capítulo no tenga
// ninguna tarjeta montada, no se pinta (ChapterSection).

export const WhatDrawsYouChapter = (): React.JSX.Element | null => (
  <ChapterSection
    id="what-draws-you"
    title="What draws you"
    description="What you pick, and what keeps you there."
    order={2}
  >
    {/* 1-4. Huecos B3, B2, B8 y B4 */}
  </ChapterSection>
);

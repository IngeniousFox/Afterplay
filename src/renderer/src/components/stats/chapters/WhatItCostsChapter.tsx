import { ChapterSection } from './ChapterSection';

// CAPÍTULO 6 (YOU): «WHAT IT COSTS». Qué compras valen la pena. Todo el
// historial. Oculto ENTERO si no apuntas gasto: cada tarjeta debe montarse
// solo si hay compras (`useStatsInsights()` trae el gasto por juego con fecha
// y tipo), y sin ninguna montada ChapterSection no pinta ni el encabezado.
//
// SLOTS, en este orden (ver kit/README.md):
//   1. D1 «El valor de cada compra»                    [hueco]
//   2. B7 «Del carrito a la partida»                   [hueco]
//   3. D2 «El dinero en juegos que dejaste»            [hueco]
//   4. D4 «Tu calendario de compras»                   [hueco]

export const WhatItCostsChapter = (): React.JSX.Element | null => (
  <ChapterSection
    id="what-it-costs"
    title="What it costs"
    description="Which purchases paid off, and how long they waited."
    order={4}
  >
    {/* 1-4. Huecos D1, B7, D2 y D4 */}
  </ChapterSection>
);

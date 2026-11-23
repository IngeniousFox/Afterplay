import { useStatsInsights } from '../../../hooks/stats';
import { B7PurchaseToPlay } from '../cards/B7PurchaseToPlay';
import { D1PurchaseValue } from '../cards/D1PurchaseValue';
import { D2DroppedMoney } from '../cards/D2DroppedMoney';
import { D4PurchaseCalendar } from '../cards/D4PurchaseCalendar';
import { hasSpend } from '../cards/whatItCostsAdapter';
import { ChapterRow, ChapterSection } from './ChapterSection';

// CAPÍTULO 6 (YOU): «WHAT IT COSTS». Qué compras valen la pena. Todo el
// historial. Oculto ENTERO si no apuntas gasto: sin ninguna compra no se monta
// ninguna tarjeta, y sin tarjetas ChapterSection no pinta ni el encabezado.
//
// SLOTS, en este orden (ver kit/README.md):
//   1. D1 «El valor de cada compra»                    [hecho] cards/D1PurchaseValue
//   2. B7 «Del carrito a la partida»                   [hecho] cards/B7PurchaseToPlay
//   3. D2 «El dinero en juegos que dejaste»            [hecho] cards/D2DroppedMoney
//   4. D4 «Tu calendario de compras»                   [hecho] cards/D4PurchaseCalendar
//   (D3, gasto dentro del juego, no está en este capítulo: es de Overview.)
//
// El DTO pasa a las entradas de los cálculos en cards/whatItCostsAdapter.ts.

export const WhatItCostsChapter = (): React.JSX.Element | null => {
  const { insights } = useStatsInsights();
  const show = hasSpend(insights);
  return (
    <ChapterSection
      id="what-it-costs"
      title="What it costs"
      description="Which purchases paid off, and how long they waited."
      order={4}
    >
      {/* 1. D1, la estrella, a lo ancho */}
      {show && <D1PurchaseValue insights={insights} />}
      {/* 2-4. B7, D2 y D4 */}
      {show && (
        <ChapterRow layout="thirds">
          <B7PurchaseToPlay insights={insights} />
          <D2DroppedMoney insights={insights} />
          <D4PurchaseCalendar insights={insights} />
        </ChapterRow>
      )}
    </ChapterSection>
  );
};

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
//
// Jerarquía: D1 manda (pieza principal, de lado a lado, con las portadas de
// las mejores y peores compras). Debajo, el calendario (gráfica con ejes, en
// caja) junto a B7, una cifra suelta sin caja; y al final D2, el mosaico de
// portadas apagadas con la cifra encima, también sin caja.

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
      {/* 4 y 2. D4 en caja y B7 suelto al lado */}
      {show && (
        <ChapterRow layout="wide-narrow" className="items-start">
          <D4PurchaseCalendar insights={insights} />
          <B7PurchaseToPlay insights={insights} />
        </ChapterRow>
      )}
      {/* 3. D2, el mosaico, a lo ancho */}
      {show && <D2DroppedMoney insights={insights} />}
    </ChapterSection>
  );
};

import { GitCompareArrows } from 'lucide-react';

// LA PESTAÑA COMPARE (H1): dos años frente a frente. Esqueleto mínimo: el
// contenido (dos selectores de año, las tres diferencias en palabras, las
// mancuernas de ~12 métricas y los pares de miniaturas) es de otro agente.
//
// Al construirla: los años salen de la misma lista que el selector de la
// cabecera (prop `years`), las métricas de `yearTotals` y de los hechos
// compartidos (`useStatsInsights()`), y las frases de `kit/phrases.ts`.

export const CompareTab = ({ years }: { years: readonly number[] }): React.JSX.Element => {
  const comparable = years.length >= 2;
  return (
    <section
      aria-labelledby="stats-compare-title"
      data-stats-tab-state="coming-soon"
      className="afterplay-stats-compare mt-2 flex flex-col items-start gap-3 rounded-md border border-dashed border-line-strong bg-panel/60 px-8 py-10"
    >
      <GitCompareArrows size={26} aria-hidden className="text-phosphor" />
      <h2
        id="stats-compare-title"
        className="font-display text-[34px] leading-none font-bold text-bone"
      >
        Compare two years
      </h2>
      <p className="max-w-[62ch] text-lead text-dust">
        Coming soon: pick two years and see what changed, from hours and finishes to when you play
        and what you pick.
      </p>
      <p className="text-small text-dust">
        {comparable
          ? `${years.length} years with activity are ready to compare, from ${years[years.length - 1]} to ${years[0]}.`
          : 'Comparing needs activity in at least two different years.'}
      </p>
    </section>
  );
};

// La cifra grande del capítulo «What draws you» (B3): valor, unidad y una
// línea de contexto (las «fig» de la maqueta).

/** Una cifra grande con su unidad y una línea de contexto (las «fig» de la maqueta). */
export const BigFigure = ({
  value,
  unit,
  caption,
}: {
  value: React.ReactNode;
  unit: string;
  caption: string;
}): React.JSX.Element => (
  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
    <span className="font-display text-[44px] leading-none font-bold text-phosphor tabular-nums [text-shadow:0_0_18px_color-mix(in_srgb,var(--color-phosphor)_35%,transparent)]">
      {value}
    </span>
    <span className="font-display text-[22px] leading-none font-semibold text-bone">{unit}</span>
    <span className="basis-full text-small text-dust">{caption}</span>
  </div>
);

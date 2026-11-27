import { cn } from '@/lib/utils';
import { Ticker } from '../../../fx/Ticker';
import { Figure } from '../../../sessions/Figure';
import { focusRing } from '../../../shell/controls';
import { Tip } from '../../../ui/tip';
import { AddSpendPopover } from '../AddSpendPopover';

// LAS CIFRAS DEL PANEL: grandes, en la letra de las cifras, contando al
// entrar como la fila de antes, cada una con su etiqueta pequeña. Las que
// llevan a algún sitio son botones (con su tooltip): sesiones y logros a su
// pestaña, gastado abre «Add spend», la última vez a su piso.

export type FigureItem = {
  key: string;
  label: string;
  value: number | null;
  format: (value: number) => string;
  /** No contar (una fecha no se cuenta desde cero). */
  still?: boolean;
  accent?: boolean;
  hint?: string;
  /** Qué hace al pulsarla (y su tooltip), o el gasto. */
  action?: { tip: string; onPress: () => void } | { spendGameId: string };
};

const cell = cn(
  'group/fig relative flex min-h-[76px] min-w-0 flex-col justify-end rounded-sm px-3 py-2 text-left',
);

const Value = ({ item }: { item: FigureItem }): React.JSX.Element => {
  const className = cn(
    'text-[clamp(28px,2.2vw,40px)]',
    item.accent ? 'text-phosphor' : 'text-bone',
    item.action && 'transition-colors duration-150 group-hover/fig:text-phosphor-hi',
  );
  // El dinero entero en grande («€13.56»): con la unidad pequeña, el símbolo
  // se separaba de su cifra.
  const draw = (text: string): React.JSX.Element =>
    text.startsWith('€') || text.startsWith('#') ? (
      <span className={cn('font-display leading-none font-bold tabular-nums', className)}>
        {text}
      </span>
    ) : (
      <Figure value={text} className={className} />
    );
  if (item.value === null) return <Figure value="—" className={className} />;
  if (item.still) return draw(item.format(item.value));
  return (
    <Ticker
      value={item.value}
      format={item.format}
      from="previous"
      duration={900}
      render={(shown) => draw(item.format(shown))}
    />
  );
};

const Body = ({ item }: { item: FigureItem }): React.JSX.Element => (
  <>
    <Value item={item} />
    <span className="mt-1.5 text-small text-dust">{item.label}</span>
    {item.hint && (
      <span className="text-small font-semibold text-phosphor tabular-nums">{item.hint}</span>
    )}
  </>
);

export const PanelFigures = ({ items }: { items: readonly FigureItem[] }): React.JSX.Element => (
  <div
    data-panel-figures
    className="grid grid-cols-[repeat(auto-fit,minmax(104px,1fr))] gap-x-1 gap-y-2 border-y border-line py-2"
  >
    {items.map((item) => {
      const action = item.action;
      if (action && 'spendGameId' in action)
        return (
          <AddSpendPopover
            key={item.key}
            gameId={action.spendGameId as never}
            triggerClassName={cn(cell, 'cursor-pointer hover:bg-bone/[0.04]', focusRing)}
            trigger={
              <span data-figure={item.key} className="contents">
                <Body item={item} />
                <span className="sr-only">, add spend</span>
              </span>
            }
          />
        );
      if (action)
        return (
          <Tip key={item.key} label={action.tip}>
            <button
              type="button"
              data-figure={item.key}
              onClick={action.onPress}
              className={cn(cell, 'cursor-pointer hover:bg-bone/[0.04]', focusRing)}
            >
              <Body item={item} />
            </button>
          </Tip>
        );
      return (
        <div key={item.key} data-figure={item.key} className={cell}>
          <Body item={item} />
        </div>
      );
    })}
  </div>
);

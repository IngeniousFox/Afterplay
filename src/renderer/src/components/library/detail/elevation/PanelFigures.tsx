import { cn } from '@/lib/utils';
import { Ticker } from '../../../fx/Ticker';
import { Figure } from '../../../sessions/Figure';
import { focusRing } from '../../../shell/controls';
import { Tip } from '../../../ui/tip';
import { AddSpendPopover } from '../AddSpendPopover';

// LAS CIFRAS DEL PANEL: grandes, en la letra de las cifras, contando al
// entrar como la fila de antes, cada una con su etiqueta pequeña. Las que
// llevan a algún sitio son botones (con su tooltip): sesiones y logros a su
// parte de la página, gastado abre «Add spend», la última vez a su piso.

export type FigureItem = {
  key: string;
  label: string;
  value: number | null;
  format: (value: number) => string;
  /** No contar (una fecha no se cuenta desde cero). */
  still?: boolean;
  accent?: boolean;
  /** Lo que la frase de antes añadía, bajo la etiqueta. */
  sub?: string;
  /** Qué hace al pulsarla (y su tooltip), o el gasto. */
  action?: { tip: string; onPress: () => void } | { spendGameId: string };
};

const cellOf = (dense: boolean): string =>
  cn(
    'group/fig relative flex min-w-0 flex-col justify-start rounded-sm px-2 text-left',
    dense ? 'py-1' : 'min-h-[76px] py-2',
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

// Cifra y etiqueta arriba, a la misma altura en toda la fila; la línea de
// debajo (si alguna cifra la tiene) se reserva en todas, así nada se descuadra.
const Body = ({ item, withSubs }: { item: FigureItem; withSubs: boolean }): React.JSX.Element => (
  <>
    <Value item={item} />
    <span className="mt-1 text-small text-dust">{item.label}</span>
    {withSubs && (
      <span data-figure-sub className="min-h-[18px] text-micro leading-[18px] text-bone/70">
        {item.sub ?? ''}
      </span>
    )}
  </>
);

// Columnas iguales que parten siempre parejo: todas en una línea si caben,
// si no en dos mitades (3 + 3, 3 + 2, 2 + 2); nunca una cifra sola debajo.
// Según el ancho del propio panel, no de la ventana.
const COLUMNS: Record<number, string> = {
  // Una o dos cifras: en las columnas de cuatro, sin estirarse a lo ancho.
  1: 'grid-cols-2 @min-[540px]/figures:grid-cols-4',
  2: 'grid-cols-2 @min-[540px]/figures:grid-cols-4',
  3: 'grid-cols-3',
  4: 'grid-cols-2 @min-[540px]/figures:grid-cols-4',
  5: 'grid-cols-3 @min-[680px]/figures:grid-cols-5',
  6: 'grid-cols-3 @min-[820px]/figures:grid-cols-6',
};

export const PanelFigures = ({
  items,
  dense = false,
}: {
  items: readonly FigureItem[];
  /** Menos aire arriba y abajo (el Overview de un juego tuyo, para que quepa en el primer pantallazo). */
  dense?: boolean;
}): React.JSX.Element => {
  const withSubs = items.some((item) => item.sub);
  const cell = cellOf(dense);
  return (
    <div className="@container/figures min-w-0">
      <div
        data-panel-figures
        className={cn(
          'grid gap-x-0 gap-y-2 border-y border-line',
          dense ? 'py-1' : 'py-2',
          COLUMNS[items.length] ?? 'grid-cols-[repeat(auto-fit,minmax(128px,1fr))]',
        )}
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
                    <Body item={item} withSubs={withSubs} />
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
                  <Body item={item} withSubs={withSubs} />
                </button>
              </Tip>
            );
          return (
            <div key={item.key} data-figure={item.key} className={cell}>
              <Body item={item} withSubs={withSubs} />
            </div>
          );
        })}
      </div>
    </div>
  );
};

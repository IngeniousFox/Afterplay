import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { floatingPanelClass } from '../../../lib/styles';
import { focusRing, focusRingInset } from '../../shell/controls';
import { Popover, PopoverContent, PopoverTrigger } from '../../ui/popover';
import type { SaysRow } from './towerSays';

// «JUMP TO A DAY» (Sessions 2.0), a la derecha del título del diario: hoy,
// los meses de cerca y los años, y los días que merecen una visita (lo que
// antes decía «What the lights say» en la tercera columna: la racha más larga,
// la sentada más larga, el día más brillante…), cada uno con lo que dice.
// Elegir uno baja el diario hasta ese día, y el edificio lo sigue.

const itemClass = cn(
  'grid min-h-9 w-full cursor-pointer content-center rounded-sm px-2.5 py-1 text-left text-body leading-5 text-bone hover:bg-bone/6',
  focusRingInset,
);

/** Un salto: su nombre y el día al que lleva (null: arriba del todo, hoy). */
export type Jump = { label: string; key: string | null };

export const JumpMenu = ({
  jumps,
  onJump,
  says,
  onSay,
}: {
  jumps: readonly Jump[];
  onJump: (key: string | null) => void;
  /** Las frases que llevan a un piso (`go`). */
  says: readonly SaysRow[];
  onSay: (row: SaysRow) => void;
}): React.JSX.Element => {
  const [open, setOpen] = useState(false);
  const pick = (action: () => void): void => {
    setOpen(false);
    action();
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        data-jump-menu
        className={cn(
          'inline-flex h-9 flex-none cursor-pointer items-center gap-1.5 rounded-md border border-line-strong bg-[rgb(12_18_28/0.7)] px-3 text-[13.5px] font-semibold text-bone hover:border-phosphor',
          focusRing,
        )}
      >
        Jump to a day
        <ChevronDown aria-hidden size={14} className="flex-none opacity-70" />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className={cn(
          'max-h-[min(70dvh,560px)] w-[min(92vw,380px)] overflow-y-auto p-1.5',
          floatingPanelClass,
        )}
      >
        <nav aria-label="Jump to" className="flex flex-col gap-2">
          <ul className="flex flex-col">
            {jumps.map((jump) => (
              <li key={jump.label}>
                <button
                  type="button"
                  onClick={() => pick(() => onJump(jump.key))}
                  className={itemClass}
                >
                  {jump.label}
                </button>
              </li>
            ))}
          </ul>
          {says.length > 0 && (
            <section aria-label="Days worth a look" className="border-t border-line pt-2">
              <h3 className="px-2.5 pb-1 text-micro font-semibold text-dust">Days worth a look</h3>
              <ul className="flex flex-col">
                {says.map((row) => (
                  <li key={row.label}>
                    <button
                      type="button"
                      data-say={row.label}
                      onClick={() => pick(() => onSay(row))}
                      className={itemClass}
                    >
                      <span className="text-[13px] text-dust">{row.label}</span>
                      <span className="wrap-break-word">{row.value}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </nav>
      </PopoverContent>
    </Popover>
  );
};

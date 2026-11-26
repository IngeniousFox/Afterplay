import { useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { focusRing } from '../shell/controls';

// «Más» de una charla (fase 4): renombrarla o borrarla. El mismo en cada fila
// de la lista y en la cabecera del hilo. Llega con el ratón encima Y con el
// teclado (Tab): el botón siempre está en el orden de foco.

const itemClass = cn(
  'flex h-9 w-full items-center rounded-sm px-3 text-left text-body font-semibold text-bone hover:bg-bone/7',
  focusRing,
);

export const TalkMenu = ({
  title,
  onRename,
  onDelete,
  className,
}: {
  title: string;
  onRename: () => void;
  onDelete: () => void;
  /** Clases del botón (dónde va y cuándo se ve). */
  className?: string;
}): React.JSX.Element => {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={`More for ${title}`}
        data-open={open || undefined}
        className={cn(
          'inline-flex size-9 flex-none items-center justify-center rounded-sm bg-transparent text-dust transition-[opacity,background-color,color] duration-150 ease-out hover:bg-bone/7 hover:text-bone data-open:bg-bone/7 data-open:text-bone',
          focusRing,
          className,
        )}
      >
        <MoreHorizontal size={18} aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-44 gap-0.5 p-1.5">
        <button
          type="button"
          className={itemClass}
          onClick={() => {
            setOpen(false);
            onRename();
          }}
        >
          Rename
        </button>
        <button
          type="button"
          className={cn(itemClass, 'text-live hover:text-live-hi')}
          onClick={() => {
            setOpen(false);
            onDelete();
          }}
        >
          Delete
        </button>
      </PopoverContent>
    </Popover>
  );
};

/** Renombrar en su sitio: Enter guarda, Esc deja lo que había, salir guarda si cambió. */
export const RenameField = ({
  initial,
  max,
  label,
  onSave,
  onCancel,
  className,
}: {
  initial: string;
  max: number;
  label: string;
  onSave: (title: string) => void;
  onCancel: () => void;
  className?: string;
}): React.JSX.Element => {
  const [value, setValue] = useState(initial);
  const done = useRef(false);
  const finish = (): void => {
    if (done.current) return;
    done.current = true;
    const title = value.trim();
    if (title === '' || title === initial) onCancel();
    else onSave(title);
  };
  return (
    <input
      aria-label={label}
      value={value}
      maxLength={max}
      autoFocus
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setValue(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          finish();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          done.current = true;
          onCancel();
        }
      }}
      onBlur={finish}
      className={cn(
        'min-w-0 rounded-sm border border-phosphor/45 bg-inset px-2.5 text-bone outline-hidden shadow-focus-field',
        className,
      )}
    />
  );
};

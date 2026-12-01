import { Bookmark, Library } from 'lucide-react';
import { useRef } from 'react';
import { cn } from '@/lib/utils';
import { DESTINATIONS, type AddDestination } from '../../../lib/addGame';

// LA PRIMERA PREGUNTA DEL ALTA: ¿a dónde va? Dos respuestas grandes, una al
// lado de la otra, a la vista antes de escribir nada — quien abre el alta para
// apuntar un juego que quiere jugar ve la respuesta en el primer segundo. Un
// grupo de radio de verdad (flechas para cambiar, Tab entra y sale), y la
// elegida con el color de su sitio: fósforo la biblioteca, tube el Plan.
// Cambiarla con un juego ya elegido no lo pierde: solo cambia lo que se
// pregunta debajo y el botón de guardar.

const ICONS = { library: Library, plan: Bookmark } as const;

export const DestinationPicker = ({
  value,
  onChange,
}: {
  value: AddDestination;
  onChange: (next: AddDestination) => void;
}): React.JSX.Element => {
  const refs = useRef<Partial<Record<AddDestination, HTMLButtonElement | null>>>({});

  const move = (event: React.KeyboardEvent): void => {
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const next: AddDestination = value === 'library' ? 'plan' : 'library';
    onChange(next);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label="Where does it go?"
      data-add-destination={value}
      onKeyDown={move}
      className="grid grid-cols-2 gap-2.5"
    >
      {DESTINATIONS.map((option) => {
        const Icon = ICONS[option.value];
        const checked = value === option.value;
        const plan = option.value === 'plan';
        return (
          <button
            key={option.value}
            ref={(element) => {
              refs.current[option.value] = element;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            data-destination={option.value}
            onClick={() => onChange(option.value)}
            className={cn(
              'group/dest relative flex min-w-0 items-start gap-3 rounded-md border px-3.5 py-3 text-left',
              'transition-[border-color,background-color,box-shadow] duration-150 ease-out motion-reduce:transition-none',
              'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2',
              plan ? 'focus-visible:outline-tube' : 'focus-visible:outline-phosphor',
              checked
                ? plan
                  ? 'border-tube/70 bg-tube/10 shadow-[inset_0_0_0_1px_rgb(95_211_224/0.25)]'
                  : 'border-phosphor/70 bg-phosphor-tint shadow-[inset_0_0_0_1px_rgb(255_179_71/0.25)]'
                : 'border-line-strong bg-inset/60 hover:border-line-hover hover:bg-raised',
            )}
          >
            <span
              aria-hidden
              className={cn(
                'flex size-9 flex-none items-center justify-center rounded-sm border transition-colors duration-150 motion-reduce:transition-none',
                checked
                  ? plan
                    ? 'border-tube/40 bg-tube/15 text-tube'
                    : 'border-phosphor/40 bg-phosphor/15 text-phosphor'
                  : 'border-line-strong bg-raised text-dust group-hover/dest:text-bone',
              )}
            >
              <Icon size={17} />
            </span>
            <span className="min-w-0 flex-1">
              <span
                className={cn(
                  'block text-body leading-5 font-bold',
                  checked ? (plan ? 'text-tube-hi' : 'text-phosphor-hi') : 'text-bone',
                )}
              >
                {option.label}
              </span>
              <span className="mt-0.5 block text-small leading-snug text-dust">
                {option.detail}
              </span>
            </span>
            {/* El punto de radio: dice «elegida» sin depender del color. */}
            <span
              aria-hidden
              className={cn(
                'mt-0.5 flex size-4 flex-none items-center justify-center rounded-full border-2',
                checked ? (plan ? 'border-tube' : 'border-phosphor') : 'border-line-hover',
              )}
            >
              {checked && (
                <span className={cn('size-1.5 rounded-full', plan ? 'bg-tube' : 'bg-phosphor')} />
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
};

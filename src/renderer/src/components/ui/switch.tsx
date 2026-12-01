import { cn } from '@/lib/utils';

type SwitchProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  // Sin texto visible al lado (la fila ya lo dice): el nombre accesible.
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  disabled?: boolean;
  className?: string;
};

// Interruptor de Fósforo (hoja 5, sistema-controles-seleccion.png): pista de
// 38 x 22 px, encendido en Phosphor con la bola en tinta, apagado en Raised
// con la bola en Dust. Es un botón con role="switch" para que el lector de
// pantalla diga "activado/desactivado" y Espacio/Enter lo alternen.
//
// La bola viaja con un muelle suave (--ease-spring-soft: se pasa un pelo y
// vuelve) y se encoge un poco mientras la pulsas. Reduced motion: salta.
export const Switch = ({
  checked,
  onCheckedChange,
  disabled = false,
  className,
  ...aria
}: SwitchProps): React.JSX.Element => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onCheckedChange(!checked)}
    {...aria}
    className={cn(
      'group/switch relative inline-flex h-5.5 w-9.5 flex-none items-center rounded-full border transition-[background-color,border-color] duration-150 ease-out',
      'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor',
      'disabled:cursor-not-allowed disabled:opacity-40',
      checked
        ? 'border-phosphor bg-phosphor enabled:hover:bg-phosphor-hi'
        : 'border-line-strong bg-raised enabled:hover:border-line-hover',
      className,
    )}
  >
    <span
      aria-hidden
      className={cn(
        'absolute left-0.5 size-4 rounded-full transition-[translate,scale,background-color] duration-320 ease-spring-soft motion-reduce:transition-none',
        'group-enabled/switch:group-active/switch:scale-[.86]',
        checked ? 'translate-x-4 bg-ink' : 'translate-x-0 bg-dust',
      )}
    />
  </button>
);

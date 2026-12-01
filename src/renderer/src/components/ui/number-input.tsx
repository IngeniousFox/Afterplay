import { cn } from '../../lib/utils';

// Fósforo (hoja 4): Inset + borde Edge + radio 4 + foco Phosphor con halo.
// Cada consumidor añade su ancho y su relleno; cn deja ganar sus clases.
const numberInputClass =
  'rounded-sm border border-edge bg-inset text-bone tabular-nums outline-hidden placeholder:text-dust transition-[border-color,box-shadow] duration-150 focus:border-phosphor focus:shadow-focus-field disabled:cursor-not-allowed disabled:opacity-40';

// El campo de número de la casa. De TEXTO con teclado decimal y no
// type="number" (decisión K): Chromium descarta «12,5» en un type="number" (el
// value llega vacío) y la coma es el separador decimal de medio mundo. Quien
// lo usa lee lo escrito con parseDecimal (add-game/fieldChecks.ts), que acepta
// punto y coma, y dice el problema junto al campo.
//
// Antes era input type="number" con el fix de rueda de ratón integrado — Chromium
// cambia el valor de un <input type="number"> con la rueda mientras tiene el
// foco, igual que si fueran las flechitas, pero sin ningún indicio visual de
// que ha pasado. Muy fácil de disparar sin querer al bajar por un modal con
// scroll justo después de escribir aquí (bug real reportado: "metí 68 y se
// guardó 65"). Quitar el foco al recibir la rueda deja que el scroll actúe
// sobre la página, no sobre el número. Compatible con register() (pasa el
// ref) y con Controller (spread de field).
export const NumberInput = ({
  ref,
  className,
  ...props
}: React.ComponentProps<'input'>): React.JSX.Element => (
  <input
    ref={ref}
    {...props}
    className={cn(numberInputClass, className)}
    type="text"
    inputMode="decimal"
    autoComplete="off"
    onWheel={(event) => event.currentTarget.blur()}
  />
);

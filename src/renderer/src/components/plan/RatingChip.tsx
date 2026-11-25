import type { LucideIcon } from 'lucide-react';
import { Tip, TipBody } from '../ui/tip';

type RatingChipProps = {
  Icon: LucideIcon;
  color: string;
  // Ya redondeado. El sufijo separa el "88 sobre 100" de IGDB del "97%" de
  // Steam — tres fuentes, tres etiquetas, nunca fundidas.
  value: number;
  suffix?: string;
  // Quién puntúa ("Critics · IGDB") y de cuántas opiniones sale la nota.
  source: string;
  detail: string;
};

// Chip de nota para las filas del Plan. Pequeño y denso a propósito: son tres
// números que tienen que poder compararse de un vistazo entre veinte filas sin
// robarle el sitio al título ni a la nota de por qué planeaste el juego. La
// fuente va en un icono de su color y, entera, en el tooltip de la app.
export const RatingChip = ({
  Icon,
  color,
  value,
  suffix,
  source,
  detail,
}: RatingChipProps): React.JSX.Element => (
  <Tip label={<TipBody title={source} detail={detail} value={`${value}${suffix ?? '/100'}`} />}>
    <span
      className="inline-flex flex-none items-center gap-1 rounded-sm border px-1.5 py-0.5 text-micro font-semibold tabular-nums transition-[filter] duration-150 hover:brightness-125 motion-reduce:transition-none"
      style={{ color, borderColor: `${color}40`, background: `${color}12` }}
    >
      <Icon aria-hidden size={11} className="flex-none" />
      <span className="sr-only">{source}: </span>
      {value}
      {suffix}
    </span>
  </Tip>
);

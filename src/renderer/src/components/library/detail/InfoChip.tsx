import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Tip } from '../../ui/tip';

type InfoChipProps = {
  Icon?: LucideIcon;
  children: React.ReactNode;
  // Acento propio (género destacado, formato físico…). Sin color, la píldora
  // es neutra — que es lo que debe ser la mayoría: si todo va coloreado, el
  // color deja de significar nada.
  color?: string;
  // Qué es este dato, en el tooltip de la app (la píldora se aviva al pasar).
  tip?: React.ReactNode;
};

// Píldora de dato secundario del detalle (plataforma, formato, origen,
// géneros). Sustituye a las filas `label —— valor` que antes repetían
// Playthrough y Details: esos campos son etiquetas, no medidas, y como
// píldoras ocupan una fila en vez de seis y se leen de un vistazo.
export const InfoChip = ({ Icon, children, color, tip }: InfoChipProps): React.JSX.Element => (
  <Tip label={tip}>
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2.25 py-1 text-micro font-semibold',
        tip &&
          'transition-[filter] duration-150 hover:brightness-150 motion-reduce:transition-none',
      )}
      style={
        color
          ? { color, borderColor: `${color}3d`, background: `${color}14` }
          : {
              color: 'var(--muted-foreground)',
              borderColor: 'var(--border)',
              background: 'rgba(233,228,216,.028)',
            }
      }
    >
      {Icon && <Icon size={12} className="flex-none" />}
      <span className="truncate">{children}</span>
    </span>
  </Tip>
);

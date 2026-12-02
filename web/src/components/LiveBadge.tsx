import { TriangleAlert } from 'lucide-react';
import type { RemoteOpen } from '../../../src/shared/liveSession';
import { useLiveSeconds } from '../hooks/useLiveSeconds';
import { cn } from '../lib/cn';
import { formatElapsed } from '../lib/format';
import { LiveDot } from './Figure';
import { GlowText } from './fx/GlowText';
import { Odometer } from './fx/Ticker';

// "Esto está pasando ahora mismo": el punto rojo de Fósforo con su palabra.
export const LiveBadge = ({ label = 'Live' }: { label?: string }): React.JSX.Element => (
  <span className="inline-flex items-center gap-1.5 text-micro font-semibold text-live">
    <LiveDot />
    {label}
  </span>
);

// Una sesión abierta en un PC (SYN-H10), con la frase del escritorio: anillo
// Tube hueco con señal fresca («Playing on PC-A now, since 18:01»); sin señal,
// el triángulo y «Still open on PC-A, last seen at 18:40».
export const RemoteOpenBadge = ({ open }: { open: RemoteOpen }): React.JSX.Element => (
  <span
    data-remote-open={open.stale ? 'stale' : 'fresh'}
    className={cn(
      'inline-flex items-center gap-1.5 text-micro font-semibold',
      open.stale ? 'text-dust' : 'text-tube',
    )}
  >
    {open.stale ? (
      <TriangleAlert aria-hidden="true" size={12} className="flex-none text-phosphor" />
    ) : (
      <span aria-hidden="true" className="size-2 flex-none rounded-full border-2 border-tube" />
    )}
    {open.words}
  </span>
);

// Su tiempo, hasta la última señal: no corre con el reloj del móvil.
export const RemoteOpenFigure = ({
  open,
  className = 'font-display text-[28px] leading-none font-bold',
}: {
  open: RemoteOpen;
  className?: string;
}): React.JSX.Element => (
  <span className={cn(className, 'tabular-nums', open.stale ? 'text-dust' : 'text-bone')}>
    {formatElapsed(open.seconds)}
  </span>
);

// El cronómetro de una sesión viva: bloom de fósforo que respira (GlowText) y
// los dígitos que cambian cayendo como un marcador (Odometer). El textContent
// sigue siendo el tiempo tal cual ("1:23:45").
export const LiveTimer = ({
  since,
  className = 'font-display text-[28px] leading-none font-bold text-phosphor',
}: {
  since: number;
  className?: string;
}): React.JSX.Element => {
  const seconds = useLiveSeconds(since);
  return (
    <GlowText breathe role="timer" className={cn(className, 'tabular-nums')}>
      <Odometer value={formatElapsed(seconds)} />
    </GlowText>
  );
};

import { Monitor, Square, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useRemoteOpen } from '../../hooks/sessionDevice';
import { buttonSize, secondaryButtonClass } from '../shell/controls';
import { Tip } from '../ui/tip';
import type { LiveSessionSignal } from '../../../../shared/liveSession';

// UNA SESIÓN EN VIVO EN OTRO DISPOSITIVO (AFTERPLAY-2.0.md §10.8): «Playing on
// PC-A now, since 18:01», sin botón Stop salvo que sea un cronómetro, y «Still
// open on PC-A, last seen at 18:40» si lleva más de 3 minutos callada. La regla
// y la frase viven en shared/liveSession.ts; aquí solo se pinta, para que
// ficha, tarjeta de "now playing", listas y TV digan lo mismo (SYN-H10).

type PlayingOnNoticeProps = {
  deviceName: string;
  session: LiveSessionSignal & { readonly deviceId: string };
  // Solo si se puede parar desde aquí (un cronómetro). Sin él no hay botón.
  onStop?: () => void;
  stopping?: boolean;
};

// El aviso completo: punto, la frase y, para un cronómetro, el Stop. Envuelve
// en vez de truncar: el nombre del dispositivo y la última señal son
// información, no adorno.
export const PlayingOnNotice = ({
  deviceName,
  session,
  onStop,
  stopping = false,
}: PlayingOnNoticeProps): React.JSX.Element | null => {
  const open = useRemoteOpen(session, deviceName);
  if (open === null) return null;
  const Icon = open.stale ? TriangleAlert : Monitor;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-line bg-panel px-3.5 py-2.5 text-small">
      {/* Otro PC: Tube (no el pulso rojo, que es "aquí"); sin señal, en gris
          con el triángulo — el icono lleva el significado, no solo el color. */}
      <span
        className={cn(
          'flex items-center gap-2 font-semibold',
          open.stale ? 'text-dust' : 'text-tube',
        )}
      >
        <Icon aria-hidden size={13} className="flex-none" />
        {open.words}
      </span>
      {onStop && (
        <Tip label="Stop this timer">
          <button
            type="button"
            onClick={onStop}
            disabled={stopping}
            className={cn(
              secondaryButtonClass,
              buttonSize.sm,
              'ml-auto hover:border-live/50 hover:text-live',
            )}
          >
            <Square aria-hidden size={11} fill="currentColor" />
            {stopping ? 'Stopping…' : 'Stop timer'}
          </button>
        </Tip>
      )}
    </div>
  );
};

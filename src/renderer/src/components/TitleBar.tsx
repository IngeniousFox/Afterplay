import { Copy, Minus, Square, Tv2, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';

import { useFullscreen } from '../hooks/useFullscreen';
import { requestEnterBigPicture } from '../hooks/useBigPicture';
import { cn } from '@/lib/utils';

// El tooltip de Big Picture llega con el chunk de la app (base-ui no cabe en el
// de entrada); hasta entonces, el botón sale igual pero sin tooltip.
const TitleBarTip = lazy(() => import('./TitleBarTip'));

const controlButtonClass = cn(
  'flex h-full w-11 items-center justify-center text-dust outline-hidden transition-colors duration-150',
  'focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-phosphor',
  'hover:bg-raised hover:text-bone focus-visible:bg-raised focus-visible:text-bone',
);

const TitleBar = (): React.JSX.Element | null => {
  const [isMaximized, setIsMaximized] = useState(false);
  const fullscreen = useFullscreen();

  useEffect(() => window.api.window.onMaximizedChange(setIsMaximized), []);

  // Marca en <html> el hueco compartido que #root le reserva a esta barra (ver
  // main.css) para que se lo quede el contenido: sin esto, F11 quitaba el
  // chrome del SO pero dejaba una franja vacía del tamaño de la TitleBar
  // flotando en la parte de arriba — "pantalla completa" a medias.
  useEffect(() => {
    document.documentElement.classList.toggle('is-fullscreen', fullscreen);
  }, [fullscreen]);

  if (fullscreen) return null;

  const bigPictureButton = (
    <button
      type="button"
      aria-label="Big Picture mode"
      onClick={() => requestEnterBigPicture()}
      className={controlButtonClass}
    >
      <Tv2 className="size-3.5" strokeWidth={2.25} />
    </button>
  );

  return (
    <div
      className="fixed inset-x-0 top-0 z-60 flex h-(--titlebar-height) items-center justify-between bg-inset pl-3 text-dust select-none"
      data-testid="app-titlebar"
      style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
    >
      {/* El nombre ya está en el logotipo de la barra superior, justo debajo:
          aquí solo queda la zona de arrastre y los controles de la ventana. */}
      <span />
      <div className="flex h-full" style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
        {/* Big Picture (BIG-PICTURE.md §2): el disparador descubrible sin
            leer ningún manual — los otros tres (F11, --bigpicture, segunda
            instancia) hay que conocerlos. */}
        <Suspense fallback={bigPictureButton}>
          <TitleBarTip>{bigPictureButton}</TitleBarTip>
        </Suspense>
        <button
          type="button"
          aria-label="Minimize"
          onClick={() => window.api.window.minimize()}
          className={controlButtonClass}
        >
          <Minus className="size-3.5" strokeWidth={2.5} />
        </button>
        <button
          type="button"
          aria-label={isMaximized ? 'Restore' : 'Maximize'}
          onClick={() => window.api.window.maximize()}
          className={controlButtonClass}
        >
          {isMaximized ? (
            <Copy className="size-3.5" strokeWidth={2.5} />
          ) : (
            <Square className="size-3.5" strokeWidth={2.5} />
          )}
        </button>
        <button
          type="button"
          aria-label="Close"
          onClick={() => window.api.window.close()}
          className={cn(
            controlButtonClass,
            'hover:bg-live hover:text-ink-live focus-visible:bg-live focus-visible:text-ink-live',
          )}
        >
          <X className="size-4.5" strokeWidth={2} />
        </button>
      </div>
    </div>
  );
};

export default TitleBar;

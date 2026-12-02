import { cn } from '@/lib/utils';
import { tabbablesIn } from '../../lib/focusWrap';
import { focusRing } from '../shell/controls';

// «SKIP TO CONTENT» (TRA-H7): la primera parada de Tab de la app (tras los
// botones de la ventana), escondida hasta que recibe el foco. Salta la barra
// superior y deja el foco en el primer control de la pantalla.
//
// Un botón y no un `<a href="#…">`: la app vive en un HashRouter y un enlace
// a un ancla cambiaría de ruta. Va al primer control y no al <main> para no
// hacer enfocable el <main> entero (un clic en cualquier hueco le daría el foco).
export const SkipToContent = ({
  target,
}: {
  target: React.RefObject<HTMLElement | null>;
}): React.JSX.Element => (
  // La caja no recoge clics: está encima del logotipo de la barra.
  <div className="pointer-events-none fixed top-[calc(var(--titlebar-height)+10px)] left-3 z-70">
    <button
      type="button"
      data-skip-to-content
      onClick={() => {
        const main = target.current;
        if (main) tabbablesIn(main)[0]?.focus();
      }}
      // Invisible y sin recoger clics hasta tener el foco; sin sr-only, cuyo
      // `padding: 0` al enfocarlo pisaría el relleno del botón.
      className={cn(
        'pointer-events-none opacity-0 focus:pointer-events-auto focus:opacity-100',
        'rounded-sm border border-phosphor bg-overlay px-3.5 py-2 text-body font-semibold text-bone shadow-modal',
        focusRing,
      )}
    >
      Skip to content
    </button>
  </div>
);

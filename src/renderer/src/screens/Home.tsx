import { lazy, Suspense, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { HomeNotices } from '../components/home/HomeNotices';
import { ShelfScene } from '../components/home/shelf/ShelfScene';
import { useShelf } from '../components/home/shelf/useShelf';
import { LazyLibraryOnboarding } from '../components/library/LazyLibraryOnboarding';
import { useCloseOnEscape } from '../hooks/useCloseOnEscape';
import { useNow } from '../hooks/useNow';

// HOME 2.0: LA ESTANTERÍA (Fósforo). Home es un cuarto visto de frente: una
// ventana de pared a pared con, al otro lado del agua, una ciudad hecha con lo
// que has terminado; en el alféizar, lo que tienes en las manos; debajo, un
// aparador con lo terminado este año y lo que espera en la puerta; a la
// derecha, la pila de pie en el suelo.
//
//   1. El sitio es el estado: en tus manos, enchufado, en la pila, en la
//      puerta, en la balda de terminados.
//   2. El grosor es tu tiempo: una sola escala (2.4 px por hora) en toda la
//      pantalla, también en el barrio de delante de la ciudad. La duración se
//      ve; nunca filtra ni recomienda.
//   3. La luz es la atención: ventanas encendidas en lo terminado hace poco.
//
// Qué hay en cada sitio lo decide `buildShelf` (shared/domain/home/shelf.ts) y
// la ciudad, `buildCity` y `layoutCity` (city.ts), puros y con tests; la escena
// (components/home/shelf) lo pinta y mover un juego de sitio es cómo se le
// cambia el estado. La ciudad se carga aparte cuando Home ya está pintado.
// «Step back» cambia la escena por el mueble entero (components/home/bookcase),
// que también se carga aparte.

const Bookcase = lazy(() => import('../components/home/bookcase/Bookcase'));

// Sin Escape para volver con un diálogo (la paleta de Ctrl K incluida), un
// menú o un desplegable abierto: ahí la tecla es suya. Un tooltip no cuenta:
// no es algo que se haya abierto.
const dialogOpen = (): boolean =>
  document.querySelector(
    '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-slot="dialog-portal"]',
  ) !== null;

export const Home = (): React.JSX.Element => {
  const now = useNow(true, 15_000);
  const { shelf, games, isLoading, pending } = useShelf(now);
  const [view, setView] = useState<'shelf' | 'bookcase'>('shelf');
  const stepBack = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);

  // El foco sigue al cambio de escena: al botón de volver al entrar en el
  // mueble (cuando llega: se carga aparte, así que no está en el primer
  // pintado), y otra vez a «Step back» al salir.
  const back = useCallback((node: HTMLButtonElement | null): void => {
    if (node && moved.current) node.focus({ preventScroll: true });
  }, []);
  // Y el scroll: el mueble empieza por arriba (no donde estaba «Step back»), y
  // al volver, «Step back» queda a la vista.
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!moved.current) return;
    if (view === 'bookcase') {
      if (scroller.current) scroller.current.scrollTop = 0;
      return;
    }
    stepBack.current?.scrollIntoView({ block: 'nearest' });
    stepBack.current?.focus({ preventScroll: true });
  }, [view]);

  const show = (next: 'shelf' | 'bookcase'): void => {
    moved.current = true;
    setView(next);
  };

  // Escape en el mueble vuelve a la estantería, con el orden de siempre: lo
  // más interior primero (useCloseOnEscape, en la captura de `window`). Si hay
  // un diálogo abierto, la tecla es suya. Antes se escuchaba al final del
  // recorrido y se cedía a cualquiera que la hubiera usado: tras cerrar una
  // caja, el foco volvía al lomo, su tooltip se abría y el Escape siguiente
  // solo cerraba el tooltip (HOM-H14, 3 de 4 veces).
  useCloseOnEscape(
    view === 'bookcase',
    () => {
      moved.current = true;
      setView('shelf');
    },
    dialogOpen,
  );

  const emptyLibrary = !isLoading && games.length === 0;

  return (
    <div ref={scroller} className="flex h-full min-h-0 flex-col overflow-x-hidden overflow-y-auto">
      {emptyLibrary ? (
        <div className="mx-auto w-full max-w-[1600px] animate-screen-in px-7 py-8">
          <LazyLibraryOnboarding />
        </div>
      ) : (
        <>
          <div className="flex-none px-5 pt-3 empty:hidden">
            <HomeNotices />
          </div>
          {view === 'bookcase' ? (
            <Suspense fallback={<div className="flex-[1_0_auto]" />}>
              <Bookcase onBack={() => show('shelf')} backRef={back} />
            </Suspense>
          ) : (
            <ShelfScene
              shelf={shelf}
              pending={pending}
              onStepBack={() => show('bookcase')}
              stepBackRef={stepBack}
            />
          )}
        </>
      )}
    </div>
  );
};

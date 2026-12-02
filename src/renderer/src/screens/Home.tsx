import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { prefersReducedMotion } from '../components/fx/motion';
import { cn } from '@/lib/utils';
import { HomeNotices } from '../components/home/HomeNotices';
import { ShelfScene } from '../components/home/shelf/ShelfScene';
import { useShelf } from '../components/home/shelf/useShelf';
import { StepDial } from '../components/home/StepDial';
import { LazyLibraryOnboarding } from '../components/library/LazyLibraryOnboarding';
import { useCloseOnEscape } from '../hooks/useCloseOnEscape';
import { useNow } from '../hooks/useNow';
import {
  distanceFromNavigationState,
  finishedTotal,
  nearerDistance,
  zoomWay,
  type HomeDistance,
} from '../lib/homeDistance';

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
//
// TRES DISTANCIAS: el mando de «Step back» (StepDial), fijo arriba a la
// derecha, cambia entre esta noche (la escena), el mueble entero en sus baldas
// y el mueble en torres (components/home/bookcase, que se carga aparte).
// Escape vuelve una parada; Ctrl K llega a cualquiera con `state: { distance }`
// (lib/homeDistance.ts). Alejarse es alejarse de verdad: lo que había se
// encoge y se va, y lo de lejos llega; acercarse, al revés. Sin movimiento con
// movimiento reducido.

const Bookcase = lazy(() => import('../components/home/bookcase/Bookcase'));

// Sin Escape para volver con un diálogo (la paleta de Ctrl K incluida), un
// menú o un desplegable abierto: ahí la tecla es suya. Un tooltip no cuenta:
// no es algo que se haya abierto.
const dialogOpen = (): boolean =>
  document.querySelector(
    '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-slot="dialog-portal"]',
  ) !== null;

const reducedMotion = (): boolean => prefersReducedMotion();

// El cambio de parada, en tres tiempos: lo que había se va (`leave`), lo nuevo
// se monta quieto e invisible un fotograma (`swap`: así la escena mide su alto
// sin la transformación encima) y llega (`arrive`). Unos 460 ms en total.
type Zoom = { phase: 'leave' | 'swap' | 'arrive'; way: 'back' | 'in' };
const LEAVE_MS = 200;
const ARRIVE_MS = 260;

const zoomClass = (zoom: Zoom | null): string | false => {
  if (!zoom) return false;
  if (zoom.phase === 'swap') return 'opacity-0';
  if (zoom.phase === 'leave') {
    return zoom.way === 'back'
      ? 'pointer-events-none animate-[afterplay-step-leave-back_200ms_cubic-bezier(0.4,0,1,1)_forwards]'
      : 'pointer-events-none animate-[afterplay-step-leave-in_200ms_cubic-bezier(0.4,0,1,1)_forwards]';
  }
  return zoom.way === 'back'
    ? 'animate-[afterplay-step-arrive-back_260ms_cubic-bezier(0.23,1,0.32,1)_backwards]'
    : 'animate-[afterplay-step-arrive-in_260ms_cubic-bezier(0.23,1,0.32,1)_backwards]';
};

export const Home = (): React.JSX.Element => {
  const now = useNow(true, 15_000);
  const { shelf, games, plannedCount, isLoading, pending } = useShelf(now);
  const location = useLocation();
  const asked = distanceFromNavigationState(location.state);

  // La parada pedida (la que marca el mando) y la que se ve: mientras lo de
  // antes se va, todavía la de antes.
  const [distance, setDistance] = useState<HomeDistance>(() => asked ?? 'tonight');
  const [shown, setShown] = useState<HomeDistance>(distance);
  const [zoom, setZoom] = useState<Zoom | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const dial = useRef<HTMLDivElement>(null);

  const go = (next: HomeDistance): void => {
    if (next === distance) return;
    setDistance(next);
    if (reducedMotion()) {
      setShown(next);
      setZoom(null);
      return;
    }
    // A media ida, cambiar de idea solo cambia a dónde se llega.
    if (zoom?.phase === 'leave') return;
    setZoom({ phase: 'leave', way: zoomWay(shown, next) ?? 'back' });
  };

  // Sin saltos de scroll: cada parada empieza arriba, con el mando a la vista.
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [shown]);

  // La cámara se aleja y se acerca desde el centro de lo que se ve, no desde
  // el centro de un mueble que puede medir varias pantallas. Se mide al irse
  // y, quieto, antes de llegar (con el scroll ya arriba).
  const phase = zoom?.phase;
  useLayoutEffect(() => {
    const box = scroller.current;
    const inner = stage.current;
    if (!box || !inner || (phase !== 'leave' && phase !== 'swap')) return;
    const y =
      box.getBoundingClientRect().top + box.clientHeight * 0.5 - inner.getBoundingClientRect().top;
    inner.style.transformOrigin = `50% ${Math.round(y)}px`;
  }, [phase, shown]);

  // Ctrl K desde cualquier pantalla (o desde Home mismo): cada navegación con
  // una distancia en el estado lleva a ella, una vez.
  const [entry, setEntry] = useState(location.key);
  if (entry !== location.key) {
    setEntry(location.key);
    if (asked) go(asked);
  }

  useEffect(() => {
    if (!zoom) return;
    if (zoom.phase === 'leave') {
      const timer = setTimeout(() => {
        const way = zoomWay(shown, distance) ?? (zoom.way === 'back' ? 'in' : 'back');
        setShown(distance);
        setZoom({ phase: 'swap', way });
      }, LEAVE_MS);
      return () => clearTimeout(timer);
    }
    if (zoom.phase === 'swap') {
      const frame = requestAnimationFrame(() => setZoom({ phase: 'arrive', way: zoom.way }));
      return () => cancelAnimationFrame(frame);
    }
    const timer = setTimeout(() => setZoom(null), ARRIVE_MS);
    return () => clearTimeout(timer);
  }, [zoom, shown, distance]);

  // Escape vuelve una parada, y el foco se queda en el mando, en la parada a
  // la que se vuelve. Con el orden de siempre: lo más interior primero
  // (useCloseOnEscape, en la captura de `window`); si hay un diálogo abierto,
  // la tecla es suya. Así el tooltip del lomo con foco no se la queda (HOM-H14).
  const nearer = nearerDistance(distance);
  useCloseOnEscape(
    nearer !== null,
    () => {
      if (!nearer) return;
      dial.current
        ?.querySelector<HTMLElement>(`[data-stop="${nearer}"]`)
        ?.focus({ preventScroll: true });
      go(nearer);
    },
    dialogOpen,
  );

  // VAC-H6: con un juego en el Plan (en la pila o en la puerta) ya hay escena;
  // antes solo contaba la biblioteca y Home seguía con el onboarding.
  const emptyLibrary = !isLoading && !pending && games.length === 0 && plannedCount === 0;
  // Sin partidas terminadas no hay mueble que enseñar; si se llegó a él igual
  // (Ctrl K), el mando sigue ahí para volver.
  const showDial = finishedTotal(shelf.years) > 0 || distance !== 'tonight';

  return (
    <div
      ref={scroller}
      data-home-scroller
      className="flex h-full min-h-0 flex-col overflow-x-hidden overflow-y-auto"
    >
      {emptyLibrary ? (
        <div className="mx-auto w-full max-w-[1600px] animate-screen-in px-7 py-8">
          <LazyLibraryOnboarding />
        </div>
      ) : (
        <>
          <div className="flex-none px-5 pt-3 empty:hidden">
            <HomeNotices />
          </div>
          {/* El mando, en el mismo sitio en las tres paradas: fuera de lo que
              se aleja, y con el resto de Home al hacer scroll (no tapa las
              baldas de abajo). */}
          {showDial && (
            <div className="relative z-20 h-0 flex-none">
              <div className="pointer-events-none absolute top-3 right-4 left-4 flex justify-end *:pointer-events-auto">
                <StepDial ref={dial} distance={distance} years={shelf.years} onGo={go} />
              </div>
            </div>
          )}
          {/* Lo que se aleja y se acerca. Solo mientras se mueve recorta lo que
              sobresale, para que el zoom no saque barras de scroll. */}
          <div className={cn('flex flex-[1_0_auto] flex-col', zoom && 'overflow-clip')}>
            <div
              ref={stage}
              inert={phase === 'leave' || undefined}
              className={cn(
                'flex flex-[1_0_auto] flex-col',
                zoomClass(zoom),
                'motion-reduce:animate-none',
              )}
            >
              {shown === 'tonight' ? (
                <ShelfScene shelf={shelf} pending={pending} />
              ) : (
                <Suspense fallback={<div className="flex-[1_0_auto]" />}>
                  <Bookcase arrangement={shown} onArrangement={go} />
                </Suspense>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

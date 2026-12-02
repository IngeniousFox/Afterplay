import { useCallback, useRef } from 'react';
import { createScrollRestore, type ScrollRestore } from '../lib/scrollRestore';

// Posiciones vivas a nivel de módulo — sobreviven al desmontaje de la
// pantalla (navegar al detalle de un juego y volver) pero no al reinicio de
// la app, que es exactamente lo que se quiere: memoria de sesión, no
// preferencia persistente.
const positions = new Map<string, number>();

// Cuánto se sigue intentando llegar al scroll guardado mientras el contenido
// crece (lib/scrollRestore). Lo que tarde más en pintarse ya no es «volver».
const SETTLE_MS = 2000;

// Recordar el scroll de un contenedor con overflow propio entre montajes —
// el ScrollRestoration de react-router solo sabe de window, y aquí cada
// pantalla scrollea su propio div. Callback-ref y no useRef+useEffect: se
// restaura en el instante en que el nodo se engancha (antes del pintado) y
// el compilador de React no ve ningún ref leído en render.
//
// Y se SIGUE restaurando mientras el contenido crece (TRA-H3): antes se ponía
// el scrollTop una sola vez, y si la pantalla aún no medía lo que mide al
// final (Stats monta sus capítulos en varias pasadas), el navegador lo
// recortaba y ese recorte se guardaba encima del bueno. Se deja de intentar al
// llegar, al primer gesto de la persona (rueda, tecla, puntero) o a los 2 s.
//
// El scroll guardado de una pantalla, para decisiones de PRIMER render (el
// Plan lo usa para saber si puede montar su cola por tandas o si tiene que
// pintarla entera de golpe porque hay un scroll profundo que restaurar).
// Lectura de una vez en un inicializador de useState — no una suscripción.
export const getStoredScroll = (key: string): number => positions.get(key) ?? 0;

const GESTURES = ['wheel', 'pointerdown', 'keydown', 'touchstart'] as const;

export const useScrollMemory = <T extends HTMLElement>(
  key: string,
  // false: no se devuelve el scroll guardado al montar (Stats solo lo hace al
  // volver con «atrás»); se sigue recordando igual.
  { restore = true }: { restore?: boolean } = {},
): { attachRef: (element: T | null) => void; onScroll: (event: React.UIEvent<T>) => void } => {
  const live = useRef<{ restore: ScrollRestore; dispose: () => void } | null>(null);

  const attachRef = useCallback(
    (element: T | null) => {
      live.current?.dispose();
      live.current = null;
      if (!element || !restore) return;
      const scroller: HTMLElement = element;
      const controller = createScrollRestore(scroller, positions.get(key) ?? 0);
      if (!controller.active) return;

      let timer = 0;
      const observer = new ResizeObserver(() => {
        controller.grew();
        if (!controller.active) dispose();
      });
      const dispose = (): void => {
        controller.stop();
        observer.disconnect();
        for (const type of GESTURES) scroller.removeEventListener(type, dispose);
        window.clearTimeout(timer);
      };
      // El alto que importa es el del contenido (los hijos directos), no el
      // de la caja con scroll, que no cambia.
      for (const child of scroller.children) observer.observe(child);
      for (const type of GESTURES) scroller.addEventListener(type, dispose, { passive: true });
      timer = window.setTimeout(dispose, SETTLE_MS);
      live.current = { restore: controller, dispose };
    },
    [key, restore],
  );

  const onScroll = useCallback(
    (event: React.UIEvent<T>) => {
      const top = event.currentTarget.scrollTop;
      // El aviso que provoca la propia restauración (un valor recortado) no
      // se guarda encima del bueno.
      const remembered = live.current ? live.current.restore.scrolled(top) : top;
      if (remembered !== null) positions.set(key, remembered);
    },
    [key],
  );

  return { attachRef, onScroll };
};

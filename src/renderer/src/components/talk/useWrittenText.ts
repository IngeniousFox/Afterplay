import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../fx/motion';
import { growHot, type HotStretch } from './hotText';
import { settleTail } from './markdown';
import { cutAtWord, paceEnd, paceReceive, paceStart, paceStep } from './pace';

const NO_HOT: readonly HotStretch[] = [];

/**
 * El texto de una respuesta tal como se ve escribir (`pace.ts`). Solo escribe
 * lo que llega DESPUÉS de montar y solo si montó en vivo: una conversación
 * vieja, o una que se vuelve a abrir a media respuesta, sale tal cual, sin
 * repetir lo ya llegado. Sin efecto con menos movimiento o con `hurry` (la
 * persona ya mandó otra cosa).
 *
 * `caughtUp`: todo lo recibido está pintado y ya no llega más. `hot`: los
 * tramos recién pintados, que salen calientes y se enfrían (hotText.ts); se
 * apuntan en el mismo fotograma que el corte, sin tocar el paso.
 */
export function useWrittenText(
  text: string,
  { live, ended, hurry }: { live: boolean; ended: boolean; hurry: boolean },
): {
  shown: string;
  caughtUp: boolean;
  /** Cuánto del texto recibido está pintado (sin el arreglo de la cola). */
  painted: number;
  /** Los tramos aún calientes (vacío si no se ve escribir). */
  hot: readonly HotStretch[];
} {
  const reduced = useReducedMotion();
  const [liveAtMount] = useState(live);
  const animate = liveAtMount && !reduced && !hurry;
  const pace = useRef(paceStart(text.length));
  const heat = useRef<{ painted: number; next: number; hot: readonly HotStretch[] }>({
    painted: text.length,
    next: 1,
    hot: NO_HOT,
  });
  const [view, setView] = useState<{ cut: number; hot: readonly HotStretch[] }>({
    cut: text.length,
    hot: NO_HOT,
  });

  useLayoutEffect(() => {
    pace.current = paceReceive(pace.current, text.length, performance.now());
  }, [text]);

  useLayoutEffect(() => {
    if (ended) pace.current = paceEnd(pace.current, performance.now());
  }, [ended]);

  useEffect(() => {
    if (!animate) return undefined;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number): void => {
      pace.current = paceStep(pace.current, now - last, now);
      last = now;
      const { painted, received } = pace.current;
      const all = painted >= received;
      const cut = ended && all ? text.length : cutAtWord(text, painted);
      const memory = heat.current;
      if (cut < memory.painted) {
        // Lo recibido se quitó (texto entre herramientas): sin restos calientes.
        memory.hot = NO_HOT;
        memory.painted = cut;
        setView({ cut, hot: NO_HOT });
      } else if (cut !== memory.painted) {
        memory.hot = growHot(memory.hot, memory.painted, cut, now, memory.next);
        if (memory.hot.at(-1)?.id === memory.next) memory.next++;
        memory.painted = cut;
        setView({ cut, hot: memory.hot });
      }
      if (!all) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animate, text, ended]);

  if (!animate) {
    return {
      shown: ended ? text : settleTail(text),
      caughtUp: ended,
      painted: text.length,
      hot: NO_HOT,
    };
  }
  const at = Math.min(view.cut, text.length);
  const caughtUp = ended && at >= text.length;
  return {
    shown: caughtUp ? text : settleTail(text.slice(0, at)),
    caughtUp,
    painted: caughtUp ? text.length : at,
    hot: view.hot,
  };
}

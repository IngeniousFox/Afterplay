import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../fx/motion';
import { recordArrival, revealedLength, type Arrival } from './reveal';

/**
 * El texto de una respuesta mientras llega, descubierto como si se escribiera
 * (`reveal.ts`): nunca más de REVEAL_BOUND_MS por detrás de lo recibido. Si la
 * respuesta ya no llega (terminada, cortada o guardada) o se pide menos
 * movimiento, devuelve el texto entero tal cual.
 */
export function useRevealedText(text: string, streaming: boolean): string {
  const reduced = useReducedMotion();
  const animate = streaming && !reduced;
  const arrivals = useRef<Arrival[]>([]);
  const [shown, setShown] = useState(0);

  useLayoutEffect(() => {
    arrivals.current = recordArrival(arrivals.current, text.length, performance.now());
  }, [text]);

  useEffect(() => {
    if (!animate) return undefined;
    let frame = 0;
    const tick = (): void => {
      const next = revealedLength(arrivals.current, performance.now());
      setShown(next);
      if (next < text.length) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animate, text]);

  return animate ? text.slice(0, shown) : text;
}

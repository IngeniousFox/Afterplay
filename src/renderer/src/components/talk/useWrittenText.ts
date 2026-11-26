import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../fx/motion';
import { settleTail } from './markdown';
import { cutAtWord, paceEnd, paceReceive, paceStart, paceStep } from './pace';

/**
 * El texto de una respuesta tal como se ve escribir (`pace.ts`). Solo escribe
 * lo que llega DESPUÉS de montar y solo si montó en vivo: una conversación
 * vieja, o una que se vuelve a abrir a media respuesta, sale tal cual, sin
 * repetir lo ya llegado. Sin efecto con menos movimiento o con `hurry` (la
 * persona ya mandó otra cosa).
 *
 * `caughtUp`: todo lo recibido está pintado y ya no llega más.
 */
export function useWrittenText(
  text: string,
  { live, ended, hurry }: { live: boolean; ended: boolean; hurry: boolean },
): { shown: string; caughtUp: boolean } {
  const reduced = useReducedMotion();
  const [liveAtMount] = useState(live);
  const animate = liveAtMount && !reduced && !hurry;
  const pace = useRef(paceStart(text.length));
  const [cut, setCut] = useState(text.length);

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
      setCut(ended && all ? text.length : cutAtWord(text, painted));
      if (!all) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animate, text, ended]);

  if (!animate) return { shown: ended ? text : settleTail(text), caughtUp: ended };
  const at = Math.min(cut, text.length);
  const caughtUp = ended && at >= text.length;
  return { shown: caughtUp ? text : settleTail(text.slice(0, at)), caughtUp };
}

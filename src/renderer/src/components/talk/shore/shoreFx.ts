import { createContext, useContext } from 'react';
import { prefersReducedMotion } from '../../fx/motion';

// LO QUE VUELA POR LA ESCENA (Talk «la orilla»): la chispa de luz que sube de
// la línea de una nota y se vuelve (o reaviva) su estrella. Cruza de la orilla
// al panorama, así que va en una capa propia encima de todo (`layer`), con Web
// Animations y sin estado de React; los sitios de llegada se apuntan aquí
// (`mark`) al pintarse. Sin capa, sin destino o con menos movimiento, no vuela
// nada y la promesa se cumple al momento.

export type ShoreFx = {
  /** Apunta (o borra, con null) un sitio: `star:<id>`. */
  mark: (key: string, element: Element | null) => void;
  setLayer: (element: HTMLDivElement | null) => void;
  /** Una chispa de luz sube de `from` (la línea de la nota) a su estrella. */
  flySpark: (from: HTMLElement, noteId: string) => Promise<void>;
};

/** Lo que dura el vuelo (ms). */
export const SPARK_FLIGHT_MS = 1_400;

/** El final de una animación, o su tiempo y un poco más si no llega (una ventana oculta la congela). */
const settled = (animation: Animation, ms: number): Promise<unknown> =>
  Promise.race([animation.finished, new Promise((resolve) => setTimeout(resolve, ms + 300))]);

const visible = (element: Element | undefined): element is HTMLElement =>
  element instanceof HTMLElement &&
  element.isConnected &&
  element.getClientRects().length > 0 &&
  element.getBoundingClientRect().width > 0;

export function createShoreFx(): ShoreFx {
  const marks = new Map<string, Element>();
  let layer: HTMLDivElement | null = null;
  const still = (): boolean => !layer || prefersReducedMotion() || document.hidden;
  const local = (rect: DOMRect): { x: number; y: number } => {
    const box = layer?.getBoundingClientRect();
    return { x: rect.left - (box?.left ?? 0), y: rect.top - (box?.top ?? 0) };
  };
  return {
    mark(key, element) {
      if (element) marks.set(key, element);
      else marks.delete(key);
    },
    setLayer(element) {
      layer = element;
    },
    async flySpark(source, noteId) {
      const target = marks.get(`star:${noteId}`);
      if (still() || !visible(target) || !visible(source) || !layer) return;
      const m = source.getBoundingClientRect();
      const t = target.getBoundingClientRect();
      const from = local(m);
      const to = local(t);
      from.x += m.width / 2;
      from.y += m.height / 2;
      to.x += t.width / 2;
      to.y += t.height / 2;
      // Una curva: sube casi en vertical y se tuerce hacia su estrella.
      const control = {
        x: from.x + (to.x - from.x) * 0.15,
        y: Math.min(from.y, to.y) + (from.y - to.y) * 0.35,
      };
      const frames: Keyframe[] = [];
      for (let index = 0; index <= 16; index++) {
        const s = index / 16;
        const u = 1 - s;
        const x = u * u * from.x + 2 * u * s * control.x + s * s * to.x;
        const y = u * u * from.y + 2 * u * s * control.y + s * s * to.y;
        frames.push({
          transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(1.4 - s * 0.6).toFixed(2)})`,
          opacity: index === 0 ? 0 : 1,
        });
      }
      // Una chispa de luz de farol, pequeña.
      const dot = document.createElement('i');
      dot.className =
        'absolute top-0 left-0 -m-[3px] size-1.5 rounded-full bg-[#fff4dc] shadow-[0_0_8px_2px_rgb(255_210_150/0.9),0_0_22px_8px_rgb(255_190_120/0.35)]';
      layer.append(dot);
      // Pase lo que pase con la animación (una ventana oculta la congela), se va.
      setTimeout(() => dot.remove(), SPARK_FLIGHT_MS + 400);
      try {
        await settled(
          dot.animate(frames, { duration: SPARK_FLIGHT_MS, easing: 'cubic-bezier(.45,0,.3,1)' }),
          SPARK_FLIGHT_MS,
        );
      } catch {
        // Cancelada: no pasa nada.
      }
      dot.remove();
    },
  };
}

export const ShoreFxContext = createContext<ShoreFx | null>(null);

export const useShoreFx = (): ShoreFx | null => useContext(ShoreFxContext);

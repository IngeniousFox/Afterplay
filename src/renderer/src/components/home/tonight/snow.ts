import { useCallback, useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../../fx/motion';

// LA NIEVE ENTRE CANALES: un canvas de ruido a baja resolución (160 × 72,
// escalado sin suavizar) que se repinta cada 40 ms mientras el aparato
// «busca la señal». `zap(then, ms)` enseña la nieve, cambia de canal al
// final y la apaga. Con movimiento reducido no hay nieve: el cambio es
// instantáneo.

export const SNOW_WIDTH = 160;
export const SNOW_HEIGHT = 72;
const FRAME_MS = 40;

/** El cambio de canal normal y el giro largo del Lucky dip. */
export const ZAP_MS = 170;
export const DIP_ZAP_MS = 620;

const paint = (canvas: HTMLCanvasElement | null): void => {
  const context = canvas?.getContext('2d');
  if (!canvas || !context) return;
  const image = context.createImageData(canvas.width, canvas.height);
  const { data } = image;
  for (let index = 0; index < data.length; index += 4) {
    const value = Math.random() * 255;
    data[index] = value;
    data[index + 1] = value * 0.92;
    data[index + 2] = value * 0.8;
    data[index + 3] = 255;
  }
  context.putImageData(image, 0, 0);
};

export const useSnow = (): {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  snowing: boolean;
  zap: (then: () => void, ms?: number) => void;
} => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [snowing, setSnowing] = useState(false);
  const timers = useRef<{ frame: number | null; end: number | null }>({ frame: null, end: null });

  const stop = useCallback((): void => {
    if (timers.current.frame !== null) window.clearInterval(timers.current.frame);
    if (timers.current.end !== null) window.clearTimeout(timers.current.end);
    timers.current = { frame: null, end: null };
  }, []);

  useEffect(() => stop, [stop]);

  const zap = useCallback(
    (then: () => void, ms = ZAP_MS): void => {
      stop();
      if (prefersReducedMotion()) {
        setSnowing(false);
        then();
        return;
      }
      setSnowing(true);
      paint(canvasRef.current);
      timers.current.frame = window.setInterval(() => paint(canvasRef.current), FRAME_MS);
      timers.current.end = window.setTimeout(() => {
        stop();
        then();
        setSnowing(false);
      }, ms);
    },
    [stop],
  );

  return { canvasRef, snowing, zap };
};

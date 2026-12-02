import type { BrowserWindow } from 'electron';
import { screen } from 'electron';
import { getConfigValue, setConfigValue } from '../config/store';

const DEFAULT_WIDTH = 1280;
const DEFAULT_HEIGHT = 768;

type WindowBounds = { x: number; y: number; width: number; height: number };

export type WindowStartOptions = {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized: boolean;
};

// Trozo mínimo de ventana que tiene que quedar visible en ALGÚN monitor para
// darla por alcanzable — lo justo para verla y agarrarla con el ratón.
const MIN_VISIBLE_WIDTH = 120;
const MIN_VISIBLE_HEIGHT = 80;

// ¿La posición guardada sigue siendo alcanzable en algún monitor conectado
// AHORA MISMO? Si se guardó con un segundo monitor que ya no está enchufado,
// o cambió la resolución, restaurarla tal cual dejaría la ventana fuera de la
// pantalla — invisible e inalcanzable sin adivinar Win+flecha a ciegas.
//
// Antes se exigía CONTENCIÓN COMPLETA en un único monitor, y eso reseteaba a
// centrada 1280x768 en cada arranque cualquier ventana a caballo entre dos
// pantallas: no cabía entera en ninguna, aunque su posición fuera perfectamente
// visible. Ahora basta con que un trozo agarrable solape con algún monitor.
const isOnScreen = (bounds: WindowBounds): boolean =>
  screen.getAllDisplays().some((display) => {
    const area = display.workArea;
    const overlapWidth =
      Math.min(bounds.x + bounds.width, area.x + area.width) - Math.max(bounds.x, area.x);
    const overlapHeight =
      Math.min(bounds.y + bounds.height, area.y + area.height) - Math.max(bounds.y, area.y);
    return overlapWidth >= MIN_VISIBLE_WIDTH && overlapHeight >= MIN_VISIBLE_HEIGHT;
  });

// TRA-H6: con el escalado de Windows al 125/150/200 % el área útil (en
// píxeles lógicos, los que usa Electron) encoge — 1280 × 720 al 150 %, 960 ×
// 540 al 200 % en una pantalla de 1080p — y una ventana guardada de 1300 × 820,
// o el mínimo de 1000 × 700, ya no cabe: se perdían los botones de la barra.
// Ahora el tamaño se recorta al área útil de SU pantalla y se mete dentro, y el
// mínimo baja hasta el área útil cuando esta es más pequeña.
export const MIN_WIDTH = 1000;
export const MIN_HEIGHT = 700;

type Area = { x: number; y: number; width: number; height: number };

/** El tamaño y la posición dentro del área útil (pura, para los tests). */
export const fitBoundsToArea = (bounds: WindowBounds, area: Area): WindowBounds => {
  const width = Math.min(bounds.width, area.width);
  const height = Math.min(bounds.height, area.height);
  const x = Math.min(Math.max(bounds.x, area.x), area.x + area.width - width);
  const y = Math.min(Math.max(bounds.y, area.y), area.y + area.height - height);
  return { x, y, width, height };
};

/** El mínimo de la ventana, nunca mayor que el área útil (pura). */
export const minimumSizeFor = (area: Area): { minWidth: number; minHeight: number } => ({
  minWidth: Math.min(MIN_WIDTH, area.width),
  minHeight: Math.min(MIN_HEIGHT, area.height),
});

// Llamar al crear la ventana — mismo tamaño/posición que tenía al cerrarla
// la última vez, o el de siempre (centrado, 1280x768) si es la primera vez
// o el monitor de entonces ya no está. Siempre dentro del área útil.
export const getSavedWindowOptions = (): WindowStartOptions & {
  minWidth: number;
  minHeight: number;
} => {
  const bounds = getConfigValue('windowBounds');
  const isMaximized = getConfigValue('windowMaximized');

  if (bounds && isOnScreen(bounds)) {
    const area = screen.getDisplayMatching(bounds).workArea;
    return { ...fitBoundsToArea(bounds, area), isMaximized, ...minimumSizeFor(area) };
  }
  const area = screen.getPrimaryDisplay().workArea;
  return {
    width: Math.min(DEFAULT_WIDTH, area.width),
    height: Math.min(DEFAULT_HEIGHT, area.height),
    isMaximized: false,
    ...minimumSizeFor(area),
  };
};

// Si la escala o la resolución cambian con la app abierta (o se desconecta un
// monitor), la ventana se vuelve a meter en el área útil de su pantalla.
const refitToDisplay = (window: BrowserWindow): void => {
  if (window.isDestroyed() || window.isMaximized() || window.isFullScreen()) return;
  const current = window.getBounds();
  const area = screen.getDisplayMatching(current).workArea;
  const { minWidth, minHeight } = minimumSizeFor(area);
  window.setMinimumSize(minWidth, minHeight);
  const fitted = fitBoundsToArea(current, area);
  if (
    fitted.x !== current.x ||
    fitted.y !== current.y ||
    fitted.width !== current.width ||
    fitted.height !== current.height
  ) {
    window.setBounds(fitted);
  }
};

// Guarda tamaño/posición en cada resize/move (con un pequeño margen, no en
// cada píxel arrastrado) y al cerrar de verdad — para que la próxima
// apertura restaure justo donde se quedó.
export const trackWindowState = (window: BrowserWindow): void => {
  let saveTimer: ReturnType<typeof setTimeout> | null = null;

  const persist = (): void => {
    if (window.isDestroyed()) return;

    // 'close' salta cada vez que la X minimiza a bandeja (SPEC 3E), no solo
    // al cerrar de verdad — sin este chequeo, escribiría el mismo archivo
    // una y otra vez aunque no hayas movido ni redimensionado nada desde la
    // última vez.
    const isMaximized = window.isMaximized();
    // getNormalBounds(): el tamaño/posición SIN maximizar, incluso con la
    // ventana maximizada ahora mismo — así "restaurar" siempre parte de un
    // tamaño con sentido, nunca de las dimensiones infladas del maximizado.
    const { x, y, width, height } = window.getNormalBounds();

    const previousBounds = getConfigValue('windowBounds');
    const previousMaximized = getConfigValue('windowMaximized');
    const boundsChanged =
      !previousBounds ||
      previousBounds.x !== x ||
      previousBounds.y !== y ||
      previousBounds.width !== width ||
      previousBounds.height !== height;
    if (!boundsChanged && previousMaximized === isMaximized) return;

    setConfigValue('windowMaximized', isMaximized);
    setConfigValue('windowBounds', { x, y, width, height });
  };

  const scheduleSave = (): void => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 500);
  };

  window.on('resize', scheduleSave);
  window.on('move', scheduleSave);

  const refit = (): void => refitToDisplay(window);
  screen.on('display-metrics-changed', refit);
  screen.on('display-removed', refit);
  window.once('closed', () => {
    screen.off('display-metrics-changed', refit);
    screen.off('display-removed', refit);
  });
  // 'close' y no 'closed': la SPEC 3E intercepta 'close' para minimizar a
  // bandeja en vez de cerrar, pero el evento sigue disparándose igual — es
  // el último momento seguro para leer bounds antes de ocultar/destruir.
  window.on('close', persist);
};

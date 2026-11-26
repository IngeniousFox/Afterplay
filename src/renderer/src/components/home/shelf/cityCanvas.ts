import { seedOf, type CityLayout, type CityWindows } from '../../../../../shared/domain/home/city';

// LAS COPIAS BARATAS DE LA CIUDAD (City.tsx): el resplandor de las ventanas en
// el aire y la ciudad en el agua se pintan en un lienzo cada una, no con un
// nodo por edificio y otro por carátula. Con 500 partidas, el DOM de la ciudad
// sería tres veces el de la de verdad; así son dos nodos. Basta con
// rectángulos planos: las dos copias van desenfocadas.
//
// El lienzo mide lo que el cielo (de arriba al horizonte) y se dibuja con el
// suelo abajo, como la ciudad de verdad; el agua le da la vuelta con CSS.

/** El color de fondo de un edificio (`bg-[#1b2436]`) y el de la noche de su velo. */
const BODY = [27, 36, 54] as const;
const NIGHT = [9, 15, 29] as const;
const EMULATED = [88, 97, 104] as const;
/** El pie: los últimos píxeles se oscurecen hacia el agua. */
const FOOT = 18;
const SITE_VEIL = 0.3;
const ENDLESS_VEIL = 0.46;

export type CityCanvasKind = 'bloom' | 'water';

type Piece = {
  key: string;
  left: number;
  width: number;
  height: number;
  z: number;
  veil: number;
  emulated: boolean;
  gold: boolean;
  windows: CityWindows | null;
};

const piecesOf = (layout: CityLayout): Piece[] =>
  [
    ...layout.buildings.map((item) => ({
      key: item.building.key,
      left: item.left,
      width: item.width,
      height: item.height,
      z: item.z,
      veil: item.veil,
      emulated: item.building.emulated,
      gold: item.building.gold,
      windows: item.windows,
    })),
    ...layout.endless.map((item) => ({
      key: `endless:${item.endless.id}`,
      left: item.left,
      width: item.width,
      height: item.height,
      z: item.z,
      veil: ENDLESS_VEIL,
      emulated: false,
      gold: false,
      windows: item.windows,
    })),
    ...layout.sites.map((item) => ({
      key: `site:${item.site.id}`,
      left: item.left,
      width: item.width,
      height: item.height,
      z: item.z,
      veil: SITE_VEIL,
      emulated: false,
      gold: false,
      windows: null,
    })),
  ].sort((a, b) => a.z - b.z);

/** El tono de una fachada bajo su velo: la noche encima y un matiz de su carátula. */
const bodyColor = (piece: Piece): string => {
  const base = piece.emulated ? EMULATED : BODY;
  const v = piece.veil;
  const mix = base.map((channel, index) => channel * (1 - v) + (NIGHT[index] as number) * v);
  return `rgb(${mix.map((channel) => Math.round(channel)).join(' ')})`;
};

const tintColor = (piece: Piece): string =>
  `hsl(${seedOf(piece.key) % 360} 38% 34% / ${((1 - piece.veil) * 0.8).toFixed(2)})`;

/**
 * Pinta una copia. `width` y `height` en px de CSS; el lienzo, a la densidad
 * de la pantalla.
 */
export const drawCity = (
  canvas: HTMLCanvasElement,
  layout: CityLayout,
  width: number,
  height: number,
  kind: CityCanvasKind,
): void => {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const pixelsW = Math.max(1, Math.round(width * ratio));
  const pixelsH = Math.max(1, Math.round(height * ratio));
  if (canvas.width !== pixelsW) canvas.width = pixelsW;
  if (canvas.height !== pixelsH) canvas.height = pixelsH;
  const context = canvas.getContext('2d');
  if (!context) return;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);

  for (const piece of piecesOf(layout)) {
    const top = height - piece.height;
    if (kind === 'water') {
      context.fillStyle = bodyColor(piece);
      context.fillRect(piece.left, top, piece.width, piece.height);
      if (!piece.emulated) {
        context.fillStyle = tintColor(piece);
        context.fillRect(piece.left, top, piece.width, piece.height);
      }
    }
    const windows = piece.windows;
    if (windows) {
      for (const cell of windows.cells) {
        context.fillStyle = cell.color;
        context.fillRect(piece.left + cell.x, top + cell.y, windows.width, windows.height);
      }
    }
    if (piece.gold) {
      context.fillStyle = '#e9c46a';
      context.fillRect(piece.left, top - 2, piece.width, 2);
    }
    if (kind === 'water') {
      const foot = Math.min(FOOT, piece.height * 0.55);
      const gradient = context.createLinearGradient(0, height - foot, 0, height);
      gradient.addColorStop(0, 'rgb(4 6 11 / 0)');
      gradient.addColorStop(0.55, 'rgb(4 6 11 / 0.5)');
      gradient.addColorStop(1, 'rgb(4 6 11 / 0.92)');
      context.fillStyle = gradient;
      context.fillRect(piece.left, height - foot, piece.width, foot);
    }
  }
};

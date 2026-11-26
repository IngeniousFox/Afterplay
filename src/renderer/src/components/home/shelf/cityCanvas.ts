import {
  cityConcreteBand,
  type CityLayout,
  type CityWindows,
} from '../../../../../shared/domain/home/city';

// LOS LIENZOS DE LA CIUDAD (City.tsx). Tres:
// - el resplandor de las ventanas en el aire (solo las ventanas);
// - la ciudad en el agua, cada pieza con su carátula (miniatura) bajo su velo;
// - el fondo: las filas de detrás (`backdrop`), pintadas enteras aquí, con su
//   carátula, su velo, su pie oscuro y sus ventanas, en el orden de su `z`.
//   Sus nodos en el DOM son transparentes y solo sirven para señalarlas.
// Con 500 partidas, un nodo por edificio y por copia triplicaba el DOM; así
// son tres nodos. Mientras no llega una carátula, la pieza va en color plano.
//
// El lienzo mide lo que el cielo (de arriba al horizonte) y se dibuja con el
// suelo abajo, como la ciudad de verdad; el agua le da la vuelta con CSS.

/** El color de fondo de un edificio (`bg-[#1b2436]`). */
const BODY = '#1b2436';
/** La cornisa y el zócalo de lo emulado. */
const CONCRETE = ['#7d878e', '#4f585e'] as const;
/** El pie: los últimos píxeles se oscurecen hacia el agua. */
const FOOT = 18;
const SITE_VEIL = 0.3;
const ENDLESS_VEIL = 0.46;

export type CityCanvasKind = 'bloom' | 'water' | 'backdrop';

type Piece = {
  left: number;
  width: number;
  height: number;
  z: number;
  veil: number;
  cover: string | null;
  emulated: boolean;
  gold: boolean;
  backdrop: boolean;
  windows: CityWindows | null;
};

const piecesOf = (layout: CityLayout): Piece[] =>
  [
    ...layout.buildings.map((item) => ({
      left: item.left,
      width: item.width,
      height: item.height,
      z: item.z,
      veil: item.veil,
      cover: item.building.coverUrl,
      emulated: item.building.emulated,
      gold: item.building.gold,
      backdrop: item.backdrop,
      windows: item.windows,
    })),
    ...layout.endless.map((item) => ({
      left: item.left,
      width: item.width,
      height: item.height,
      z: item.z,
      veil: ENDLESS_VEIL,
      cover: item.endless.coverUrl,
      emulated: false,
      gold: false,
      backdrop: false,
      windows: item.windows,
    })),
    ...layout.sites.map((item) => ({
      left: item.left,
      width: item.width,
      height: item.height,
      z: item.z,
      veil: SITE_VEIL,
      cover: item.site.coverUrl,
      emulated: false,
      gold: false,
      backdrop: false,
      windows: null,
    })),
  ].sort((a, b) => a.z - b.z);

/** La carátula recortada como `object-cover`: centrada, llenando la pieza. */
const drawCover = (
  context: CanvasRenderingContext2D,
  source: ImageBitmap,
  left: number,
  top: number,
  width: number,
  height: number,
): void => {
  const fullW = source.width;
  const fullH = source.height;
  if (fullW === 0 || fullH === 0) return;
  const want = width / height;
  const have = fullW / fullH;
  let sw = fullW;
  let sh = fullH;
  if (want > have) sh = fullW / want;
  else sw = fullH * want;
  context.drawImage(source, (fullW - sw) / 2, (fullH - sh) / 2, sw, sh, left, top, width, height);
};

/** El cuerpo de una pieza: su carátula (o el color plano), el velo y el pie. */
const drawBody = (
  context: CanvasRenderingContext2D,
  piece: Piece,
  top: number,
  ground: number,
  coverOf: (url: string | null) => ImageBitmap | null,
): void => {
  const { left, width, height } = piece;
  context.fillStyle = BODY;
  context.fillRect(left, top, width, height);
  const cover = coverOf(piece.cover);
  if (cover) drawCover(context, cover, left, top, width, height);
  // Lo emulado: zócalo y cornisa de hormigón (como `Concrete` en City.tsx).
  if (piece.emulated) {
    const band = cityConcreteBand(height);
    context.fillStyle = CONCRETE[0];
    context.fillRect(left, top, width, band);
    context.fillStyle = CONCRETE[1];
    context.fillRect(left, ground - band, width, band);
  }
  // El velo de la distancia, como en el DOM (`veilStyle` en City.tsx).
  const veil = context.createLinearGradient(0, top, 0, ground);
  veil.addColorStop(0, `rgb(9 15 29 / ${piece.veil})`);
  veil.addColorStop(1, `rgb(20 22 42 / ${Math.min(1, piece.veil + 0.1)})`);
  context.fillStyle = veil;
  context.fillRect(left, top, width, height);
  const foot = Math.min(FOOT, height * 0.55);
  const shade = context.createLinearGradient(0, ground - foot, 0, ground);
  shade.addColorStop(0, 'rgb(4 6 11 / 0)');
  shade.addColorStop(0.55, 'rgb(4 6 11 / 0.6)');
  shade.addColorStop(1, 'rgb(4 6 11 / 0.92)');
  context.fillStyle = shade;
  context.fillRect(left, ground - foot, width, foot);
};

/**
 * Prepara un lienzo: `width` y `height` en px de CSS; el lienzo, a la
 * densidad de la pantalla.
 */
const prepare = (
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
): CanvasRenderingContext2D | null => {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const pixelsW = Math.max(1, Math.round(width * ratio));
  const pixelsH = Math.max(1, Math.round(height * ratio));
  if (canvas.width !== pixelsW) canvas.width = pixelsW;
  if (canvas.height !== pixelsH) canvas.height = pixelsH;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  context.imageSmoothingQuality = 'medium';
  return context;
};

/** Una pieza: su cuerpo (salvo en el resplandor), sus ventanas y su línea dorada. */
const drawPiece = (
  context: CanvasRenderingContext2D,
  piece: Piece,
  height: number,
  kind: CityCanvasKind,
  coverOf: (url: string | null) => ImageBitmap | null,
): void => {
  const top = height - piece.height;
  if (kind !== 'bloom') drawBody(context, piece, top, height, coverOf);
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
};

/** Lo que puede durar cada tanda de `drawCitySliced` antes de ceder el hilo (ms). */
const SLICE_MS = 8;

/**
 * Pinta un lienzo a tandas cortas que ceden el hilo entre sí: con cientos de
 * piezas y sus carátulas, de golpe sería una tarea larga. Devuelve false si se
 * canceló a medias.
 */
export const drawCitySliced = async (
  canvas: HTMLCanvasElement,
  layout: CityLayout,
  width: number,
  height: number,
  kind: CityCanvasKind,
  coverOf: (url: string | null) => ImageBitmap | null,
  isStale: () => boolean,
): Promise<boolean> => {
  const context = prepare(canvas, width, height);
  if (!context) return false;
  const pieces = piecesOf(layout);
  let index = 0;
  while (index < pieces.length) {
    const from = performance.now();
    while (index < pieces.length && performance.now() - from < SLICE_MS) {
      const piece = pieces[index++] as Piece;
      if (kind === 'backdrop' && !piece.backdrop) continue;
      drawPiece(context, piece, height, kind, coverOf);
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (isStale()) return false;
  }
  return true;
};

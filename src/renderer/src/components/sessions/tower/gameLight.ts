// LA LUZ DE UN JUEGO (A3): el color con el que se encienden sus ventanas en
// todo el edificio, la leyenda y su ficha. Puro.
//
// Sale de su carátula: el tono que más pesa entre los píxeles con color de
// verdad (ni grises, ni casi negros, ni casi blancos), y luego se normaliza
// para que se lea sobre cristal oscuro: saturación y luz dentro de un margen y
// una luminancia mínima, nunca blanco ni gris. Sin carátula (o mientras llega,
// o si es gris), un color fijo sacado del id del juego. Dos juegos pueden
// quedar cerca, nunca ilegibles.

export type Hsl = { h: number; s: number; l: number };

/** Saturación entre la que se mueve una luz. */
const S_MIN = 0.52;
const S_MAX = 0.86;
/** Luz (HSL) de partida y techo: por encima del techo se acerca al blanco. */
const L_START = 0.6;
const L_MAX = 0.78;
/** Luminancia relativa mínima para leerse sobre el cristal (#070b0f). */
const MIN_LUMINANCE = 0.26;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const hslToRgb = ({ h, s, l }: Hsl): [number, number, number] => {
  const k = (n: number): number => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number): number => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
};

export const rgbToHsl = (r: number, g: number, b: number): Hsl => {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
};

/** Luminancia relativa (WCAG) de un color sRGB. */
export const luminance = ([r, g, b]: [number, number, number]): number => {
  const lin = (c: number): number => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};

const hex = ([r, g, b]: [number, number, number]): string =>
  `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;

/**
 * Un tono y una saturación llevados a una luz que se lee sobre cristal oscuro:
 * saturación entre márgenes y la luz justa para la luminancia mínima (los
 * azules necesitan más que los amarillos), sin pasar del techo.
 */
export function normaliseLight(h: number, s: number): string {
  const sat = clamp(s, S_MIN, S_MAX);
  let l = L_START;
  let rgb = hslToRgb({ h, s: sat, l });
  while (luminance(rgb) < MIN_LUMINANCE && l < L_MAX) {
    l = Math.min(L_MAX, l + 0.02);
    rgb = hslToRgb({ h, s: sat, l });
  }
  return hex(rgb);
}

/** Cuántos cubos de tono mira la carátula. */
const HUE_BINS = 24;

/**
 * La luz de una carátula, de sus píxeles RGBA (una miniatura basta). Null si
 * no tiene color que dar (gris, casi negra o casi blanca): entonces manda el id.
 */
export function lightFromPixels(pixels: ArrayLike<number>): string | null {
  const weight = new Array<number>(HUE_BINS).fill(0);
  const sinSum = new Array<number>(HUE_BINS).fill(0);
  const cosSum = new Array<number>(HUE_BINS).fill(0);
  const satSum = new Array<number>(HUE_BINS).fill(0);
  let counted = 0;
  for (let index = 0; index + 3 < pixels.length; index += 4) {
    if ((pixels[index + 3] as number) < 128) continue;
    counted += 1;
    const { h, s, l } = rgbToHsl(
      pixels[index] as number,
      pixels[index + 1] as number,
      pixels[index + 2] as number,
    );
    if (s < 0.22 || l < 0.12 || l > 0.9) continue;
    // Pesa más lo saturado y lo que no está ni en sombra ni quemado.
    const w = s * (1 - Math.abs(l - 0.5) * 1.6);
    if (w <= 0) continue;
    const bin = Math.floor((h / 360) * HUE_BINS) % HUE_BINS;
    const rad = (h * Math.PI) / 180;
    weight[bin] = (weight[bin] as number) + w;
    sinSum[bin] = (sinSum[bin] as number) + Math.sin(rad) * w;
    cosSum[bin] = (cosSum[bin] as number) + Math.cos(rad) * w;
    satSum[bin] = (satSum[bin] as number) + s * w;
  }
  if (counted === 0) return null;
  // El cubo ganador junto con sus vecinos: un degradado no reparte su peso.
  let best = -1;
  let bestWeight = 0;
  for (let bin = 0; bin < HUE_BINS; bin++) {
    const around =
      (weight[bin] as number) +
      0.5 * (weight[(bin + 1) % HUE_BINS] as number) +
      0.5 * (weight[(bin + HUE_BINS - 1) % HUE_BINS] as number);
    if (around > bestWeight) {
      bestWeight = around;
      best = bin;
    }
  }
  // Con menos de un 3 % de píxeles con color, la carátula es gris.
  if (best < 0 || bestWeight < counted * 0.03 * 0.3) return null;
  const w = weight[best] as number;
  const h =
    ((Math.atan2(sinSum[best] as number, cosSum[best] as number) * 180) / Math.PI + 360) % 360;
  return normaliseLight(h, (satSum[best] as number) / w);
}

/** Un número estable de un texto (FNV-1a de 32 bits). */
export const hashOf = (text: string): number => {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

/** La luz de un juego sin carátula que leer: siempre la misma para el mismo id. */
export const fallbackLight = (gameId: string): string => {
  const hash = hashOf(gameId);
  return normaliseLight(hash % 360, 0.6 + ((hash >>> 9) % 20) / 100);
};

/** La luz de las sesiones de emulador sin juego: un gris claro rayado, a propósito sin tono. */
export const PENDING_LIGHT = '#cdd6e0';

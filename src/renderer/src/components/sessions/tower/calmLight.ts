import { hashOf, rgbToHsl } from './gameLight';

// LA LUZ CALMADA DE UN JUEGO EN SESSIONS (rediseño 2.0, diciembre de 2026).
//
// Cada juego conserva su color, pero de una paleta corta y contenida en vez
// del tono saturado de su carátula: con muchos juegos el edificio parecía
// confeti. Los cinco más jugados del alcance (la fila «Most played», que hace
// de leyenda) se llevan los cinco primeros colores, uno cada uno; los demás
// toman el color de la paleta más cercano al tono de su carátula (o uno fijo
// por su id si la carátula es gris). Con cientos de juegos los colores se
// repiten: la leyenda solo nombra a los más jugados. Puro.

/** La paleta: los cinco de la leyenda y tres más para el resto. */
export const CALM_LIGHTS = [
  '#e9a23b',
  '#56c2d6',
  '#b08be0',
  '#7fc97a',
  '#e0707c',
  '#d6c46c',
  '#7f9ee6',
  '#cf8f6c',
] as const;

/** Cuántos juegos nombra la leyenda, uno por color. */
export const LEGEND_SIZE = 5;

const hexToRgb = (hex: string): [number, number, number] | null => {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!match) return null;
  return [
    parseInt(match[1] as string, 16),
    parseInt(match[2] as string, 16),
    parseInt(match[3] as string, 16),
  ];
};

const CALM_HUES = CALM_LIGHTS.map((hex) => {
  const rgb = hexToRgb(hex) as [number, number, number];
  return rgbToHsl(...rgb).h;
});

const hueDistance = (a: number, b: number): number => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

/** El color de la paleta más cercano a un tono (o uno fijo por el id, sin tono). */
export const nearestCalmLight = (gameId: string, coverLight: string | null): string => {
  const rgb = coverLight ? hexToRgb(coverLight) : null;
  const hsl = rgb ? rgbToHsl(...rgb) : null;
  if (!hsl || hsl.s < 0.15) return CALM_LIGHTS[hashOf(gameId) % CALM_LIGHTS.length] as string;
  let best = 0;
  for (let index = 1; index < CALM_HUES.length; index++) {
    if (
      hueDistance(hsl.h, CALM_HUES[index] as number) < hueDistance(hsl.h, CALM_HUES[best] as number)
    ) {
      best = index;
    }
  }
  return CALM_LIGHTS[best] as string;
};

/**
 * La luz de cada juego en la pantalla: los `LEGEND_SIZE` primeros de
 * `ranked` (los más jugados, en orden) con un color propio cada uno; el resto,
 * el de la paleta más cercano al de su carátula (`coverLight`).
 */
export const calmLights = (
  ranked: readonly string[],
  coverLight: (gameId: string) => string | null,
): ((gameId: string) => string) => {
  const legend = new Map<string, string>();
  ranked.slice(0, LEGEND_SIZE).forEach((gameId, index) => {
    legend.set(gameId, CALM_LIGHTS[index] as string);
  });
  return (gameId) => legend.get(gameId) ?? nearestCalmLight(gameId, coverLight(gameId));
};

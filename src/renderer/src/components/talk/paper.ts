// El papel de las notas del compañero (fase 3): fondo, tinta y sombra, y una
// inclinación pequeña y estable por nota para que no parezca una tabla.

export const paperClass =
  'rounded-[2px] bg-paper text-ink shadow-[0_10px_20px_-8px_rgb(3_6_7/0.8)] motion-safe:transition-transform';

/** Una inclinación pequeña y estable por nota, para que el papel no parezca una tabla. */
const TILTS = [
  '-rotate-[0.5deg]',
  'rotate-[0.4deg]',
  '-rotate-[0.2deg]',
  'rotate-[0.6deg]',
] as const;
export const tiltFor = (id: string): string => {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return TILTS[Math.abs(hash) % TILTS.length]!;
};

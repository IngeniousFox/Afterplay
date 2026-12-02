// INTRO EN EL BUSCADOR DE «ADD GAME» (REC-H13). Puro.
//
// Con una fila resaltada con las flechas, Intro la elige. Sin ninguna, elige la
// primera que se puede elegir (un juego que ya tienes y no lleva a ningún sitio
// está apagado). Antes Intro sin resaltar no hacía nada ni decía qué faltaba.

/** Qué fila elige Intro, o null si ninguna. */
export const searchEnterIndex = (
  count: number,
  highlighted: number,
  locked: (index: number) => boolean,
): number | null => {
  if (highlighted >= 0 && highlighted < count) return locked(highlighted) ? null : highlighted;
  for (let index = 0; index < count; index += 1) if (!locked(index)) return index;
  return null;
};

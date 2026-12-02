// DÓNDE VA CADA MARCA DE «HOW LONG TO BEAT» bajo el medidor de la ficha de TV
// (TV-H7). Cada tramo (Story, + Extras, 100%) cuelga en su sitio de la escala
// común; con «Twin» (4 h, 8 h, 8 h) «+ Extras» y «100%» caían en el mismo
// punto y se leía «+ Ekoo%».
//
//   · Los tramos con las mismas horas redondeadas son UNA marca con las dos
//     etiquetas («+ Extras · 100%»): es la misma cifra.
//   · Dos marcas distintas pero demasiado juntas para sus etiquetas no se
//     pisan: la segunda baja a otra fila, y el contenedor crece con ella.

export type HltbTier = { label: string; hours: number };

export type HltbMark = {
  label: string;
  hours: number;
  /** Posición en la escala, de 0 a 100. */
  pct: number;
  /** 0 = pegada al medidor; 1, 2 = una o dos filas más abajo. */
  row: number;
  /** Junto al final de la escala se alinea por la derecha para no salirse. */
  align: 'center' | 'end';
};

/**
 * Lo que tienen que separarse dos marcas (en % del ancho) para ir en la misma
 * fila. Las etiquetas miden unas 4 em y la columna del medidor unas 25 em:
 * con 20 puntos caben («Brass», 5 h y 7 h, va al 71 % y al 100 %).
 */
export const HLTB_MIN_GAP_PCT = 20;

const END_ALIGN_PCT = 90;

export const hltbMarks = (tiers: readonly HltbTier[], scale: number): HltbMark[] => {
  const merged: { labels: string[]; hours: number }[] = [];
  for (const tier of tiers) {
    if (!(tier.hours > 0)) continue;
    const same = merged.find((mark) => Math.round(mark.hours) === Math.round(tier.hours));
    if (same) {
      same.labels.push(tier.label);
      same.hours = Math.max(same.hours, tier.hours);
    } else merged.push({ labels: [tier.label], hours: tier.hours });
  }
  const safeScale = scale > 0 ? scale : 1;
  const sorted = merged
    .map((mark) => ({ ...mark, pct: Math.min(100, (mark.hours / safeScale) * 100) }))
    .sort((a, b) => a.pct - b.pct);

  const marks: HltbMark[] = [];
  // La última marca de cada fila: la siguiente entra en la primera fila donde
  // quede lejos de ella. Con tres tramos hay como mucho tres filas, así que
  // siempre hay una libre.
  const lastInRow: number[] = [];
  for (const mark of sorted) {
    let row = lastInRow.findIndex((last) => mark.pct - last >= HLTB_MIN_GAP_PCT);
    if (row === -1) row = lastInRow.length;
    lastInRow[row] = mark.pct;
    marks.push({
      label: mark.labels.join(' · '),
      hours: mark.hours,
      pct: mark.pct,
      row,
      align: mark.pct > END_ALIGN_PCT ? 'end' : 'center',
    });
  }
  return marks;
};

/** Cuántas filas ocupan las marcas: el contenedor crece con ellas. */
export const hltbRows = (marks: readonly HltbMark[]): number =>
  marks.reduce((rows, mark) => Math.max(rows, mark.row + 1), 1);

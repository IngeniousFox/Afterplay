// LAS PIEZAS DE UNA CIFRA CON UNIDADES (Figure.tsx), puras para poder probarlas.
//
// «1h 27m» se pinta como cuatro piezas (1, h, 27, m) y los huecos entre ellas
// los ponen márgenes, no espacios: dentro de un `inline-flex` un espacio suelto
// ni se pinta. Pero el texto que lee un lector de pantalla es el de las piezas
// seguidas, y sin espacios decía «1h27m» donde se ve «1h 27m» (TRA-H5). Cada
// pieza dice si llevaba un espacio delante o detrás en `value`, y Figure lo
// devuelve al texto sin moverlo de sitio.

export type FigurePart = {
  text: string;
  /** Cifra, palabra que va delante del número («under») o unidad que lo sigue. */
  kind: 'digits' | 'word' | 'unit';
  spaceBefore: boolean;
  spaceAfter: boolean;
};

export const figureParts = (value: string): FigurePart[] => {
  const raw = value.split(/(\d[\d,.:]*)/).filter((part) => part !== '');
  const parts: FigurePart[] = [];
  raw.forEach((part, index) => {
    if (/\d/.test(part)) {
      parts.push({ text: part, kind: 'digits', spaceBefore: false, spaceAfter: false });
      return;
    }
    const text = part.trim();
    if (text === '') {
      // Solo espacio entre dos cifras: lo lleva la cifra de antes.
      const previous = parts[parts.length - 1];
      if (previous) previous.spaceAfter = true;
      return;
    }
    // Lo que va antes de cualquier número es una palabra de la frase; lo que
    // sigue a un número, su unidad.
    const leading = index === 0 || !/\d/.test(raw[index - 1] ?? '');
    parts.push({
      text,
      kind: leading ? 'word' : 'unit',
      spaceBefore: /^\s/.test(part) && parts.length > 0,
      spaceAfter: /\s$/.test(part) && index < raw.length - 1,
    });
  });
  return parts;
};

/** Lo que se lee: las piezas con sus espacios, igual que `value`. */
export const spokenFigure = (parts: readonly FigurePart[]): string =>
  parts
    .map((part) => `${part.spaceBefore ? ' ' : ''}${part.text}${part.spaceAfter ? ' ' : ''}`)
    .join('');

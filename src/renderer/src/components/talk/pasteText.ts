// PEGAR IMAGEN Y TEXTO A LA VEZ (TLK-H9). Para adjuntar la imagen hay que
// impedir el pegado del navegador, y con él se iba también el texto que venía
// en el mismo portapapeles. Aquí se pega a mano donde está el cursor (o en
// lugar de lo seleccionado), sin pasar del tope del mensaje.

export function insertPasted(
  value: string,
  selectionStart: number,
  selectionEnd: number,
  text: string,
  max: number,
): { value: string; caret: number } {
  const start = Math.max(0, Math.min(selectionStart, value.length));
  const end = Math.max(start, Math.min(selectionEnd, value.length));
  const room = Math.max(0, max - (value.length - (end - start)));
  // Sin partir un emoji (par sustituto) por la mitad al recortar.
  const piece = text.length <= room ? text : text.slice(0, room).replace(/[\uD800-\uDBFF]$/, '');
  return {
    value: `${value.slice(0, start)}${piece}${value.slice(end)}`,
    caret: start + piece.length,
  };
}

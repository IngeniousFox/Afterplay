/**
 * Por qué Play no puede contar un juego en este PC, con su arreglo (REC-H14):
 * sin el ejecutable vinculado, Afterplay no sabe qué programa mirar, ni al
 * pulsar Play ni cuando el juego se abre desde fuera. Antes solo lo decía el
 * tooltip de Play («Not installed on this PC»), y un arranque desde fuera no
 * dejaba sesión ni mensaje.
 */
export const notLinkedMessage = (title: string): string =>
  `Afterplay can’t time ${title} on this PC yet: it doesn’t know which program to watch. Use Link installation, next to Play, and it counts from then on, whether you start it here or from anywhere else.`;

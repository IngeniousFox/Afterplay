// CUÁNDO EL AVISO DE SESIÓN CERRADA NO SE PUEDE IR SOLO (ARM-H7).
//
// Mientras la persona está dentro (el foco en el campo o en un botón del
// aviso) o ha escrito una nota que aún no ha guardado, irse a los 15 s se
// llevaría lo escrito. Guardada la nota, ya no hay nada que perder.
export const isSessionToastHeld = (state: {
  readonly saved: boolean;
  readonly focusWithin: boolean;
  readonly note: string;
}): boolean => !state.saved && (state.focusWithin || state.note.trim() !== '');

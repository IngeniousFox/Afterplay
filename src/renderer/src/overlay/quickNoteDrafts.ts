// EL BORRADOR DE LA NOTA RÁPIDA DEL OVERLAY (OVL-H1). Cerrar la capa con Esc
// (o con el atajo, o pulsando fuera) se llevaba lo escrito sin guardar: cada
// apertura empezaba con la nota guardada. Ahora lo escrito se queda, atado a
// SU sesión, hasta que se guarda o se deja igual que lo guardado; al volver a
// abrir la capa, vuelve. Vive en el estado del HUD (que no se desmonta al
// ocultarse: solo devuelve null) y no en un módulo, porque leer algo mutable
// fuera de React en el render rompería la memoización del React Compiler de
// esta pantalla. Puro: se prueba solo.

export type QuickNoteDraft = { readonly sessionId: string; readonly text: string } | null;

/** Lo escrito sin guardar para esa sesión, o null (otra sesión, o nada). */
export const pendingQuickNote = (draft: QuickNoteDraft, sessionId: string | null): string | null =>
  draft !== null && sessionId !== null && draft.sessionId === sessionId ? draft.text : null;

/** El borrador tras escribir: igual que lo guardado ya no es borrador. */
export const nextQuickNoteDraft = (
  sessionId: string,
  text: string,
  saved: string | null,
): QuickNoteDraft => (text === (saved ?? '') ? null : { sessionId, text });

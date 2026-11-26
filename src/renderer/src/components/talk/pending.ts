// EL MENSAJE RECIÉN MANDADO. Se pinta en cuanto se pulsa «Send», antes de que
// el main conteste, y deja de pintarse cuando la conversación guardada ya lo
// trae. No se compara el texto (mandar «ok» dos veces es legítimo): se cuenta
// cuántos mensajes de la persona había guardados al mandarlo; en cuanto la
// conversación releída trae más, el guardado es el que se ve.

export type PendingMessage = {
  readonly text: string;
  /** Mensajes de la persona guardados en esa conversación al mandarlo. */
  readonly savedUserCount: number;
};

/** La clave de una charla nueva, que aún no tiene id. */
export const NEW_TALK = '';

export const userMessageCount = (messages: readonly { role: string }[]): number =>
  messages.reduce((count, message) => (message.role === 'user' ? count + 1 : count), 0);

/** Si el mensaje pendiente aún se pinta, frente a lo guardado ahora. */
export const pendingShown = (
  pending: PendingMessage | undefined,
  savedUserCount: number,
): pending is PendingMessage => pending !== undefined && savedUserCount <= pending.savedUserCount;

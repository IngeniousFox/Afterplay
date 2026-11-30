// EL MENSAJE RECIÉN MANDADO. Se pinta en cuanto se pulsa «Send», antes de que
// el main conteste, y deja de pintarse cuando la conversación guardada ya lo
// trae. No se compara el texto (mandar «ok» dos veces es legítimo): se cuenta
// cuántos mensajes de la persona había guardados al mandarlo; en cuanto la
// conversación releída trae más, el guardado es el que se ve.

import type { TalkImageView } from '../../../../shared/companion';

export type PendingMessage = {
  readonly text: string;
  /** Las imágenes que van con él (se ven en la burbuja desde el primer momento). */
  readonly images?: readonly TalkImageView[];
  /** Mensajes de la persona guardados en esa conversación al mandarlo. */
  readonly savedUserCount: number;
  /**
   * El turno en vivo que esa conversación tenía al mandarlo (el anterior), o
   * null: mientras siga siendo ese, el nuevo aún no ha empezado.
   */
  readonly turnBefore: string | null;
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

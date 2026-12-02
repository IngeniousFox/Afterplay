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
  /**
   * «Try again» de la última pregunta, ya guardada y sin respuesta (TLK-H6):
   * no se pinta otra burbuja ni se guarda otra; `savedUserCount` cuenta los
   * de antes de ella.
   */
  readonly retry?: boolean;
};

/**
 * Si «Try again» vuelve a contestar la última pregunta guardada (sin
 * respuesta detrás y con el mismo texto) en vez de mandarla otra vez.
 */
export const retriesSaved = (
  messages: readonly { role: string; text: string }[],
  text: string,
): boolean => {
  const last = messages.at(-1);
  return last?.role === 'user' && last.text.trim() === text.trim();
};

/**
 * Las preguntas que se quedaron sin respuesta (Stop antes de que llegara
 * nada, un fallo sin texto, la app cerrada a mitad): la siguiente es otra
 * pregunta, o es la última y no hay nada en marcha (TLK-H6). Por id.
 */
export const unansweredQuestions = (
  messages: readonly { id: string; role: string }[],
  answering: boolean,
): Set<string> => {
  const out = new Set<string>();
  messages.forEach((message, index) => {
    if (message.role !== 'user') return;
    const next = messages[index + 1];
    if (next ? next.role === 'user' : !answering) out.add(message.id);
  });
  return out;
};

/** La clave de una charla nueva, que aún no tiene id. */
export const NEW_TALK = '';

export const userMessageCount = (messages: readonly { role: string }[]): number =>
  messages.reduce((count, message) => (message.role === 'user' ? count + 1 : count), 0);

/** Si el mensaje pendiente aún se pinta, frente a lo guardado ahora. */
export const pendingShown = (
  pending: PendingMessage | undefined,
  savedUserCount: number,
): pending is PendingMessage =>
  pending !== undefined &&
  // Un reintento está «mandado» hasta que su turno empieza (lo decide quien llama).
  (pending.retry === true || savedUserCount <= pending.savedUserCount);

import type { PlayerDnaFingerprint } from './summary';

// ¿El perfil guardado sigue contando tu historia? Puro, para probarlo sin
// nada. No regenera: solo avisa, y regenerar es un clic (cuesta dinero).
//
//   · +10 sesiones desde que se escribió,
//   · un juego terminado o abandonado más,
//   · o un prompt nuevo (el texto se escribiría distinto hoy).

export const STALE_AFTER_SESSIONS = 10;

export const stalenessOf = (
  saved: { fingerprint: PlayerDnaFingerprint; promptVersion: number },
  current: PlayerDnaFingerprint,
  promptVersion: number,
): string | null => {
  const finishedMore = current.finishedCount - saved.fingerprint.finishedCount;
  if (finishedMore > 0) {
    return finishedMore === 1
      ? 'You finished a game since this was written.'
      : `You finished ${finishedMore} games since this was written.`;
  }
  const newSessions = current.sessionCount - saved.fingerprint.sessionCount;
  if (newSessions >= STALE_AFTER_SESSIONS) {
    return `${newSessions} new sessions since this was written.`;
  }
  if (current.droppedCount > saved.fingerprint.droppedCount) {
    return 'You dropped a game since this was written.';
  }
  if (saved.promptVersion !== promptVersion) {
    return 'Afterplay reads your DNA differently now.';
  }
  return null;
};

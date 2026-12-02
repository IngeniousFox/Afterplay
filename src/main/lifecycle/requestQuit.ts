import { dialog } from 'electron';
import { quitPromptFor, timedTitles } from '../../shared/quitPrompt';
import { appCtx } from '../db/v2/appDb';
import { readGameRow } from '../db/v2/queries/common/gameView';
import { getOpenSessions } from '../db/v2/queries/sessions/open';
import { describeError } from '../lib/safeLog';
import { quitApp } from './quit';

// Lo que ESTE PC está cronometrando ahora mismo (ver shared/quitPrompt.ts).
// Sin base abierta todavía (el «Quit» de la bandeja no existe antes, pero por
// si acaso) o con la lectura rota no se bloquea la salida: lista vacía.
export const currentlyTimedTitles = (): string[] => {
  try {
    const ctx = appCtx();
    return timedTitles(
      getOpenSessions(ctx),
      ctx.deviceId,
      (gameId) => readGameRow(ctx, gameId)?.title ?? null,
    );
  } catch (error) {
    console.warn('[quit] no pude leer las sesiones abiertas:', describeError(error));
    return [];
  }
};

let asking = false;

// La salida pedida por la persona desde un menú NATIVO (la bandeja): con un
// juego cronometrándose pregunta antes (TV-H16); sin nada, sale en el acto.
// El modo TV pregunta en su propia capa y llama a quitApp directo.
export const requestQuit = async (): Promise<void> => {
  const prompt = quitPromptFor(currentlyTimedTitles());
  if (!prompt) {
    quitApp();
    return;
  }
  // Dos clics seguidos en «Quit» de la bandeja: un solo diálogo.
  if (asking) return;
  asking = true;
  try {
    const { response } = await dialog.showMessageBox({
      type: 'warning',
      title: 'Afterplay',
      message: prompt.message,
      detail: prompt.detail,
      buttons: [...prompt.buttons],
      defaultId: prompt.keepIndex,
      cancelId: prompt.keepIndex,
      noLink: true,
    });
    if (response === prompt.quitIndex) quitApp();
  } finally {
    asking = false;
  }
};

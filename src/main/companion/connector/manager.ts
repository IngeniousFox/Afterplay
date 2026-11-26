import type { TalkSettings } from '../../../shared/companion';
import { appCtx } from '../../db/v2/appDb';
import { getTalkSettings } from '../settings';
import type { CompanionConnector } from './pipe';

// Ciclo de vida del conector local en la app. Regla del compañero: con Talk
// apagado el conector NO arranca. No arranca tampoco al abrir la app con Talk
// encendido: lo pide el motor local (fase 2) justo antes de lanzar Claude
// Code. El SDK de MCP se carga con un import dinámico: no entra en el
// arranque del main.

let running: Promise<CompanionConnector> | null = null;

/** Arranca el conector si Talk está encendido; null si está apagado. */
export async function ensureCompanionConnector(): Promise<CompanionConnector | null> {
  if (!getTalkSettings().enabled) return null;
  if (!running) {
    running = import('./pipe')
      .then(({ startCompanionConnector }) =>
        startCompanionConnector({ ctx: appCtx, isEnabled: () => getTalkSettings().enabled }),
      )
      .catch((error: unknown) => {
        running = null;
        throw error;
      });
  }
  return running;
}

export async function stopCompanionConnector(): Promise<void> {
  const current = running;
  running = null;
  if (!current) return;
  try {
    await (await current).close();
  } catch {
    // No llegó a arrancar: no hay nada que cerrar.
  }
}

/** Tras cambiar el ajuste: apagar Talk cierra el conector en el acto. */
export function applyTalkSettings(settings: TalkSettings): void {
  if (!settings.enabled) void stopCompanionConnector();
}

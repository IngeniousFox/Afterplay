import { homedir } from 'node:os';
import type { LocalClaudeState, TalkEvent } from '../../shared/companion';
import { appCtx } from '../db/v2/appDb';
import { connectorLaunchSpec } from './connector/bridge';
import { ensureCompanionConnector, stopCompanionConnector } from './connector/manager';
import { createApiEngine } from './engine/apiEngine';
import { detectClaude, findClaude, type ClaudeCli } from './engine/claudeCli';
import { createLocalEngine } from './engine/localEngine';
import { createTalkService, type TalkService } from './service';
import { getTalkSettings } from './settings';

// La instancia de la app del servicio de conversaciones: el contexto de la
// base, el ajuste Talk, la clave de API (la misma que recaps y Player DNA:
// `ANTHROPIC_API_KEY`, que pone `config/credentials`), el Claude Code de este
// PC y el conector local. Se crea la primera vez que se usa.

const DETECT_TTL_MS = 60_000;

let detected: {
  at: number;
  value: Promise<{ state: LocalClaudeState; cli: ClaudeCli | null }>;
} | null = null;

const detectLocalClaude = (
  fresh = false,
): Promise<{ state: LocalClaudeState; cli: ClaudeCli | null }> => {
  if (!fresh && detected && Date.now() - detected.at < DETECT_TTL_MS) return detected.value;
  const value = detectClaude({
    find: () =>
      findClaude({
        platform: process.platform,
        pathEnv: process.env.PATH ?? '',
        homeDir: homedir(),
      }),
  });
  detected = { at: Date.now(), value };
  return value;
};

let service: TalkService | null = null;
let emitter: (event: TalkEvent) => void = () => {};

/** Quien reparte los eventos a las ventanas (lo fija el módulo IPC). */
export const setTalkEventSink = (sink: (event: TalkEvent) => void): void => {
  emitter = sink;
};

export function getTalkService(): TalkService {
  service ??= createTalkService({
    ctx: appCtx,
    settings: getTalkSettings,
    apiKeyPresent: () => Boolean(process.env.ANTHROPIC_API_KEY),
    localClaude: async () => (await detectLocalClaude()).state,
    emit: (event) => emitter(event),
    stopConnector: stopCompanionConnector,
    engines: {
      'api-key': createApiEngine({
        ctx: appCtx,
        getApiKey: () => process.env.ANTHROPIC_API_KEY,
        getModel: () => getTalkSettings().apiModel,
      }),
      'local-claude': createLocalEngine({
        // Cada turno vuelve a mirar (con caché corta): si el jugador cerró
        // sesión o desinstaló, se dice antes de lanzar nada.
        detect: () => detectLocalClaude(),
        launchSpec: async () => {
          const connector = await ensureCompanionConnector();
          return connector ? connectorLaunchSpec(connector) : null;
        },
      }),
    },
  });
  return service;
}

/** Talk se apagó o la app se cierra: corta los turnos y para el conector. */
export async function shutdownTalk(): Promise<void> {
  detected = null;
  if (service) await service.shutdown();
  else await stopCompanionConnector();
}

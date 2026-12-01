import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { app } from 'electron';
import { isE2E } from '../lib/e2e';
import { createScriptedEngine, type TalkScript } from './engine/scriptedEngine';
import { applyCallChecks, markFollowedUp, pendingFollowUps } from './callChecks';
import type { LocalClaudeState, TalkEvent } from '../../shared/companion';
import { appCtx } from '../db/v2/appDb';
import { connectorLaunchSpec } from './connector/bridge';
import { ensureCompanionConnector, stopCompanionConnector } from './connector/manager';
import { createApiEngine } from './engine/apiEngine';
import { fixedCatalog, setCompanionCatalog, type CatalogDetail } from './catalog';
import { detectClaude, findClaude, type ClaudeCli } from './engine/claudeCli';
import { createLocalEngine } from './engine/localEngine';
import { createTalkService, type TalkService } from './service';
import { getTalkSettings } from './settings';
import { setPlanAdder } from './tools/hands';
import { TALK_IMAGES_FOLDER } from './talkImages';
import { toImageProtocolUrl } from '../images/protocol';
import { addPlannedGame } from '../ipc/games';
import { describeError } from '../lib/safeLog';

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

/** Antes de un turno: la regla de lo jugado y los fallos de los que hablar. */
const prepareTurn = (): ReturnType<typeof pendingFollowUps> => {
  const ctx = appCtx();
  applyCallChecks(ctx);
  return pendingFollowUps(ctx);
};

const followedUp = (ids: readonly string[]): void => markFollowedUp(appCtx(), ids, new Date());

let service: TalkService | null = null;
let emitter: (event: TalkEvent) => void = () => {};

/** Quien reparte los eventos a las ventanas (lo fija el módulo IPC). */
export const setTalkEventSink = (sink: (event: TalkEvent) => void): void => {
  emitter = sink;
};

/**
 * Solo E2E: el guion de `talk-e2e.json` en la carpeta de datos AISLADA de los
 * tests. Sin el modo E2E (que solo enciende esa carpeta) devuelve null siempre.
 */
const e2eScript = (): TalkScript | null => {
  if (!isE2E()) return null;
  const path = join(app.getPath('userData'), 'talk-e2e.json');
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as TalkScript;
  } catch {
    return null;
  }
};

/**
 * Solo E2E: un catálogo de mentira (`talk-catalog-e2e.json`, en la carpeta
 * aislada) en vez de IGDB, para que ningún test salga a la red. Sin el fichero
 * (las pruebas con el modelo de verdad), el catálogo es el de verdad.
 */
const applyE2ECatalog = (): void => {
  if (!isE2E()) return;
  const path = join(app.getPath('userData'), 'talk-catalog-e2e.json');
  if (!existsSync(path)) return;
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8')) as {
      games: (Omit<CatalogDetail, 'release'> & {
        release: { date: string; precision: 'year' | 'month' | 'day' } | null;
      })[];
      unavailable?: boolean;
    };
    setCompanionCatalog(
      fixedCatalog({
        unavailable: raw.unavailable === true,
        games: raw.games.map((game) => ({
          ...game,
          release: game.release ? { ...game.release, date: new Date(game.release.date) } : null,
        })),
      }),
    );
  } catch {
    // Un fichero roto deja el catálogo de verdad (el test lo notará).
  }
};

/** Solo E2E: donde el test abre las compuertas del guion (`gate`). */
const gates = (): string => join(app.getPath('userData'), 'talk-e2e-gates');

/**
 * Las imágenes de Talk: en la carpeta de datos del perfil, junto a las de la
 * caché de carátulas y capturas, y pintadas con el mismo esquema local.
 */
const talkImages = {
  dir: (): string => join(app.getPath('userData'), TALK_IMAGES_FOLDER),
  src: toImageProtocolUrl,
};

/** Al crear el servicio: fuera los ficheros que no son de ningún mensaje. */
const sweepImages = (talk: TalkService): TalkService => {
  try {
    talk.sweepImages();
  } catch (error) {
    console.warn('[companion] no se pudieron repasar las imágenes de Talk:', describeError(error));
  }
  return talk;
};

function createE2EService(script: () => TalkScript): TalkService {
  let turns = 0;
  const next = (): number => turns++;
  return createTalkService({
    ctx: appCtx,
    settings: getTalkSettings,
    apiKeyPresent: () => script().apiKeyPresent !== false,
    localClaude: async () => script().localClaude ?? { state: 'found', version: '2.1.300' },
    emit: (event) => emitter(event),
    prepareTurn,
    followedUp,
    images: talkImages,
    engines: {
      'api-key': createScriptedEngine('api-key', appCtx, script, next, gates),
      'local-claude': createScriptedEngine('local-claude', appCtx, script, next, gates),
    },
  });
}

export function getTalkService(): TalkService {
  if (!service) applyE2ECatalog();
  if (!service && e2eScript()) {
    service = sweepImages(createE2EService(() => e2eScript() ?? { turns: [] }));
    return service;
  }
  if (!service) {
    // Apuntar en el Plan desde Talk: el mismo alta que el botón Add game (con
    // la red de IGDB y lo que se calienta de fondo). En e2e, el de sin red.
    setPlanAdder(async (_ctx, card) => {
      const game = await addPlannedGame({
        source: { igdbId: card.igdbId },
        note: null,
        gameNotes: null,
        coverUrl: null,
        heroUrl: null,
        steamGridDbId: null,
      });
      return { id: String(game.id) };
    });
  }
  if (service) return service;
  service = createTalkService({
    ctx: appCtx,
    settings: getTalkSettings,
    apiKeyPresent: () => Boolean(process.env.ANTHROPIC_API_KEY),
    localClaude: async (fresh) => (await detectLocalClaude(fresh)).state,
    emit: (event) => emitter(event),
    prepareTurn,
    followedUp,
    stopConnector: stopCompanionConnector,
    images: talkImages,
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
        model: () => {
          const chosen = getTalkSettings().localModel;
          return chosen === 'default' ? null : chosen;
        },
        launchSpec: async () => {
          const connector = await ensureCompanionConnector();
          return connector ? connectorLaunchSpec(connector) : null;
        },
      }),
    },
  });
  return sweepImages(service);
}

/** Talk se apagó o la app se cierra: corta los turnos y para el conector. */
export async function shutdownTalk(): Promise<void> {
  detected = null;
  if (service) await service.shutdown();
  else await stopCompanionConnector();
}

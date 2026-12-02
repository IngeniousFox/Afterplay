import { appCtx } from '../db/v2/appDb';
import {
  getAchievementsRefreshTarget,
  getAchievementsStatus,
  getEmuUnlockTargets,
  getPendingAchievementsGames,
} from '../db/v2/queries/achievements';
import { hasRaCredentials } from '../ra/api';
import type { AchievementsStatus } from '../../shared/types';
import { refreshRaForGame } from '../ra/backfill';
import { hasSteamKey } from './api';
import { ensureGoldbergCatalog } from './emu/goldbergCatalog';
import {
  enqueueAchievements,
  getFailedAchievementsCount,
  getLastAchievementsRun,
  isAchievementsQueueRunning,
} from './queue';
import { applyEmuUnlocksForGame } from './syncAchievements';
import type { GameId } from '../../shared/entityIds';
import { describeError } from '../lib/safeLog';
import { isKeyRejected } from '../config/keyHealth';

// La pasada de logros: encuentra los juegos pendientes y los encola. Mismo
// papel que curiosities/backfill.ts — el trabajo real lo hace la cola, esto
// solo decide a quién le toca.

export const getSteamAchievementsStatus = async (): Promise<AchievementsStatus> => ({
  ...getAchievementsStatus(appCtx(), {
    running: isAchievementsQueueRunning(),
    failedGames: getFailedAchievementsCount(),
    hasApiKey: Boolean(process.env.STEAM_API_KEY),
    hasUserId: Boolean(process.env.STEAM_USER_ID64),
    hasRaCredentials: hasRaCredentials(),
  }),
  lastRun: getLastAchievementsRun(),
  // V19-7: a key the service turned down is said on the card, by name.
  keysRejected: (['steam', 'ra'] as const).filter((service) => isKeyRejected(service)),
});

// full=true resincroniza TODOS los juegos de Steam — es el botón "Sync now"
// de Ajustes. Con false solo se traen los catálogos que faltan, que es lo
// que basta al arrancar.
export const runAchievementsBackfill = async (full: boolean): Promise<number> => {
  if (!hasSteamKey()) return 0;

  const pending = getPendingAchievementsGames(appCtx(), full);
  if (pending.length === 0) return 0;

  // Lo que devuelve el encolado, no los candidatos: este número acaba en la
  // tarjeta de Ajustes ("N juegos encolados") vía ipc/achievements.ts, y el
  // juego que ya estuviera en vuelo no va a volver a pasar por lo que acabas
  // de pedir.
  return enqueueAchievements(pending);
};

// Una pasada suave al arrancar, encadenada tras el primer sync (main/index.ts)
// igual que los recaps y el backfill de appids: solo catálogos que falten,
// nunca refresco de desbloqueos — arrancar la app no debería disparar
// cientos de peticiones a Steam.
export const runAchievementsStartupPass = async (): Promise<void> => {
  try {
    const queued = await runAchievementsBackfill(false);
    if (queued > 0) {
      // Solo ASCII en los console.log, misma convencion que
      // watcher/watcher.ts: la consola de Windows no siempre usa UTF-8.
      console.log(`[steam] logros: ${queued} juegos sin catalogo, encolados`);
    }
  } catch (error) {
    console.warn(
      '[steam] fallo en la pasada inicial de logros (se reintentara):',
      describeError(error),
    );
  }
};

// El barrido de emuladores del arranque (LOGROS.md §7): para cada juego con
// catálogo, mira si algún crack dejó desbloqueos en este PC y los recoge. Es
// disco local puro — cero red, cero key — así que puede correr en cada
// arranque sin pedir permiso: recoge lo que se jugó con la app cerrada.
//
// De paso escribe el achievements.json de Goldberg donde falte (ver
// goldbergCatalog.ts): así el emulador empieza a REGISTRAR aunque nunca
// pulses Sync now.
export const runEmuUnlocksSweep = async (): Promise<void> => {
  try {
    // Los juegos con catálogo de Steam: los que el arranque ya sincronizó.
    const games = getEmuUnlockTargets(appCtx());

    let withUnlocks = 0;
    for (const game of games) {
      if (game.steamAppId === null) continue;

      await ensureGoldbergCatalog(game.id, game.installDirectory);

      // Fila a fila y por el helper compartido: es la MISMA regla que aplica
      // el vigilante en vivo (emu/watcher.ts), y tenerla escrita dos veces ya
      // hizo que los dos caminos discreparan sobre a qué ficha colgar los
      // logros de un appid con varias ediciones.
      const { unlockedCount } = await applyEmuUnlocksForGame(
        { id: game.id, steamAppId: game.steamAppId, executablePath: game.executablePath },
        new Date(),
      );
      if (unlockedCount > 0) withUnlocks++;
    }

    if (withUnlocks > 0) {
      console.log(`[steam] logros de emulador: ${withUnlocks} juego(s) con desbloqueos locales`);
    }
  } catch (error) {
    console.warn(
      '[steam] fallo en el barrido de emuladores (se reintentara):',
      describeError(error),
    );
  }
};

// Al cerrar una sesión de juego: refrescar los logros de ESE juego, que es
// justo cuando pueden haber cambiado. Es el punto ÚNICO de refresco por
// juego, con sus dos patas: Steam (por la cola de siempre) y
// RetroAchievements (directa — es una petición, no trescientas).
//
// notify=false para las altas: dar de alta un juego que ya jugaste haría
// saltar el aviso flotante por logros de hace años, que es justo lo que la
// pasada masiva evita. Solo avisa lo que acaba de pasar.
//
// forceRaRematch: solo el botón de la ficha — re-intenta el emparejado de RA
// aunque ya se hubiera preguntado (ver refreshRaForGame).
//
// Devuelve si ALGUNA pata hizo trabajo: false = ni Steam ni RA van a decir
// nada de este juego. El botón de la ficha lo necesita para no quedarse
// girando eternamente esperando algo que nunca va a pasar — por eso la pata de
// Steam mira lo que devolvió el encolado y no da por hecho que entró.
export const queueAchievementsRefreshForGame = async (
  gameId: GameId,
  { notify = true, forceRaRematch = false }: { notify?: boolean; forceRaRematch?: boolean } = {},
): Promise<boolean> => {
  let steamQueued = false;

  if (hasSteamKey()) {
    try {
      const game = getAchievementsRefreshTarget(appCtx(), gameId);
      if (game) {
        // El valor de retorno, no un true fijo: si este juego ya está EN VUELO
        // su intención se leyó antes de que llegáramos, así que el refresco que
        // el usuario acaba de pedir no va a pasar por él. Prometerlo dejaba al
        // botón de la ficha girando por algo que nunca iba a llegar.
        steamQueued =
          enqueueAchievements([
            {
              id: game.id,
              title: game.title,
              steamAppId: game.steamAppId,
              executablePath: game.executablePath,
              installDirectory: game.installDirectory,
              heroUrl: game.heroUrl,
              notify,
            },
          ]) > 0;
      }
    } catch (error) {
      console.warn('[steam] fallo encolando el refresco tras la sesion:', describeError(error));
    }
  }

  // La pata de RA — no exclusiva con la de Steam a propósito: son fuentes
  // distintas y un juego podría tener las dos (un clásico con puerto en
  // Steam y set en RA). refreshRaForGame ya se auto-descarta sin
  // credenciales o sin emparejar.
  const raSynced = await refreshRaForGame(gameId, notify, forceRaRematch).catch(() => false);

  return steamQueued || raSynced;
};

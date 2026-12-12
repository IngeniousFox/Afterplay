import { access } from 'node:fs/promises';
import { handle } from './contractHandlers';
import { pickUpdateGamePatch } from './gamePatch';
import type {
  CreateGameWithDetailsInput,
  CreatePlannedGameInput,
  PromotePlannedGameInput,
  UpdateGamePatch,
} from '../../shared/types';
import { generateCuriositiesInBackground } from '../curiosities/backfill';
import { resolveGameEnrichment } from '../external/resolveGameEnrichment';
import { appCtx } from '../db/v2/appDb';
import {
  GameWriteError,
  byHandEnrichment,
  type GameEnrichmentData,
  createGameWithDetails,
  createPlannedGame,
  deleteGame,
  findLiveGameIdForIgdb,
  moveToPlan,
  planEnrichmentRequest,
  promotePlannedGame,
  reorderUpNext,
  resetEndlessState,
  setPlanPinned,
  setSteamAppId,
  updateGame,
} from '../db/v2/queries/games';
import { findExecutableOwner } from '../db/v2/queries/sessions';
import {
  getGameById,
  getGames,
  getInstalledOn,
  getLocalInstall,
  getPlannedGameExtras,
  getPlannedGames,
} from '../db/v2/queries/library';
import { linuxLaunchInfo } from '../lib/linuxLaunch';
import { linuxLaunchOf, ownPrefixFor, setLinuxLaunch } from '../lib/linuxPrefix';
import { launchProgram, openPathResult } from '../lib/openPath';
import { createRecentLaunches } from '../lib/recentLaunches';
import { queueAchievementsRefreshForGame } from '../steam/backfill';
import { notifyAchievementsActivity } from '../steam/notify';
import { warmImageCache, warmSteamData } from '../external/warmNewGame';
import { linkGameToIgdb } from '../external/adoptIgdb';
import { refreshGameEverything } from '../external/refreshGame';
import { describeError } from '../lib/safeLog';
import { isGameRunning } from '../watcher/runningGames';
import type { ExecutableStatus, GameInstallInfo } from '../../shared/devices';
import type { GameRow } from '../../shared/dto';
import type { GameId } from '../../shared/entityIds';
import type { LinuxLaunchInfo, LinuxLaunchSettings } from '../../shared/linuxLaunch';
import type { LaunchExecutableResult, SteamAppIdLookup } from '../../shared/types';
import { lookUpSteamAppId } from '../steam/appIdLookup';

// Lo lanzado hace un momento que el watcher aún no ha visto (V19-6).
const recentLaunches = createRecentLaunches();

// warmImageCache y warmSteamData viven en external/warmNewGame.ts desde que
// el alta desde el MÓVIL (que entra por el buzón del Plan, no por aquí) se
// quedaba sin ellas. Ver el porqué allí.

// ── LO QUE PESA CADA RESPUESTA DE ESTE DOMINIO ─────────────────────────────
//
// Cada `invoke` serializa (structured clone) TODO lo que el handler devuelve,
// y estas dos listas se vuelven a pedir enteras en cada 'data:changed' (un
// arranque o cierre de sesión del watcher, un pull de Turso que trae filas,
// cualquier mutation). Medido sobre la biblioteca real —994 juegos: 333 en
// biblioteca y 661 planeados— con el payload de verdad, no con datos de
// prueba:
//
//   games:getAll            333 filas   212 KB   1,0 ms de clone (ida y vuelta)
//   games:getPlanned        661 filas   354 KB   la lista escueta, para todos
//   games:getPlannedExtras  661 filas   591 KB   SOLO con la pantalla del Plan montada
//   games:getById             1 ficha     3 KB de media, 8,2 KB el peor de los 333
//
// getAll NO tiene grasa, y esto está escrito para que nadie vuelva a
// intentarlo de oído: se auditaron sus 22 campos uno a uno contra el
// renderer y todos tienen consumidor EN LA LISTA (heroUrl es la cara
// trasera de la card, executablePath el Play del modo TV, los tres tramos
// de HLTB el overlay, manualIterations las vistas por año de Stats…).
// Quitar campos tampoco era el eje: lo caro son las FILAS, no el ancho.
// 212 KB y 1 ms no son el problema de nadie — mira otra cosa.
//
// getPlanned ERA el payload más pesado de la app: 928 KB en un solo canal,
// con el 63% en campos que solo mira la pantalla del Plan (summary 220 KB,
// steamTags 171 KB, las seis notas de crítica/Steam 85 KB, heroUrl 47 KB,
// releaseDate+precisión 43 KB). Sus otros tres consumidores (la columna de
// navegación, el Backlog flow de Stats y el "esto ya lo tienes" del
// buscador) solo leen id/igdbId/steamAppId/título/carátula/géneros/año — y
// la lista está ACTIVA fuera del Plan: SagaSection llama a usePlannedGames()
// antes de su early return, así que cualquier ficha abierta pagaba los
// 928 KB en cada 'data:changed'. Por eso va partido en DOS canales (la
// partición vive en getPlannedGames.ts, la forma en shared/types.ts y la
// unión por id en hooks/games.ts): el caso común paga ahora 354 KB por aviso
// (-62%, medido con JSON.stringify sobre los 661 reales), los extras solo
// cruzan el IPC mientras la pantalla del Plan está montada, y un pin o un
// arrastre de Up next refetchean solo la lista escueta.
// El alta 2.0 en dos pasos: la red primero (fuera de cualquier transacción) y
// después una sola escritura. Antes de ir a la red se mira si el juego ya está
// vivo: el id determinista no admite un duplicado (I-02) y la llamada se
// gastaría para nada.
const enrichForNewGame = async (
  input: CreateGameWithDetailsInput | CreatePlannedGameInput,
): Promise<GameEnrichmentData> => {
  // Added by hand (2026-12-02): nothing to ask anyone, so no network at all.
  if ('byHand' in input.source) return byHandEnrichment(input.source.byHand);
  if ('igdbId' in input.source && findLiveGameIdForIgdb(appCtx(), input.source.igdbId) !== null) {
    throw new GameWriteError('already_exists', 'Este juego ya está en tu biblioteca o en el Plan.');
  }
  const request = planEnrichmentRequest(input);
  const { source } = request;
  if ('byHand' in source) return byHandEnrichment(source.byHand);
  return resolveGameEnrichment(source, request.overrides);
};

/**
 * El alta en el Plan de `games:createPlanned` (el botón Add game), la misma
 * que usa Talk al apuntar un juego (`add_to_plan`): mismos datos, carátula y
 * lo que se calienta de fondo.
 */
export async function addPlannedGame(input: CreatePlannedGameInput): Promise<GameRow<string>> {
  const enrichment = await enrichForNewGame(input);
  const game = createPlannedGame(appCtx(), input, enrichment);
  warmImageCache(game);
  // Las etiquetas SÍ, a diferencia de las curiosidades: la tienda de Steam
  // contesta sobre el juego tengas la cuenta que tengas, y las etiquetas son
  // justo uno de los datos con los que la pantalla del Plan se decide.
  warmSteamData(game);
  // Curiosidades NO aquí: un Plan to Play puede ser un juego que ni ha
  // salido todavía, del que no se sabe nada — pedirle trivia al modelo en
  // ese momento es pagar por un "no lo sé" seguro, y encima lo dejaría
  // marcado como generado para siempre (una sola vez EN LA VIDA, ver
  // generate.ts), así que ni al salir el juego de verdad se le volvería a
  // preguntar. Se genera al pasar a la biblioteca (games:promote), que es
  // cuando el juego es real de verdad.
  //
  // Los logros SÍ, y aquí no hay ninguna de esas pegas: el catálogo de
  // Steam contesta tengas el juego o no, el alta ya trae el appid (viene
  // en el mismo enriquecimiento de IGDB) y la ficha de un planeado ya
  // pinta su sección de logros. Sin esto el juego se quedaba con appid
  // pero sin catálogo hasta el siguiente arranque de la app, que es la
  // única pasada que recogía a los planeados. Sin aviso en pantalla:
  // planear un juego no es haberlo jugado.
  void queueAchievementsRefreshForGame(game.id, { notify: false });
  return game;
}

/**
 * A game's .exe can't be one already registered as an emulator on this PC
 * (EMU-H3, the other direction of emulators:create): the watcher would open
 * two sessions for one process. `exceptGameId` is the game being edited.
 */
export const assertExecutableNotEmulator = (
  executablePath: string | null | undefined,
  exceptGameId?: string,
): void => {
  if (!executablePath) return;
  const owner = findExecutableOwner(appCtx(), executablePath, { exceptGameId });
  if (owner?.kind !== 'emulator') return;
  throw new GameWriteError(
    'executable_taken',
    `This .exe is registered as the emulator "${owner.name}". One program can't be both a game and an emulator: the same play time would count twice. Pick the game's own .exe, or remove the emulator in Settings → Emulators first.`,
  );
};

export const registerGamesHandlers = (): void => {
  handle('games:getAll', async () => {
    return getGames(appCtx());
  });

  handle('games:getById', async (_event, id: GameId) => {
    const game = getGameById(appCtx(), id);
    // Linux: cómo lo arranca ESTE PC, para el editor (vive en config.json).
    return game && process.platform === 'linux'
      ? { ...game, linuxLaunch: linuxLaunchOf(id) }
      : game;
  });

  handle('games:getLinuxLaunchInfo', (_event, executablePath: string): LinuxLaunchInfo =>
    linuxLaunchInfo(executablePath),
  );

  handle('games:setLinuxLaunch', (_event, id: GameId, settings: LinuxLaunchSettings) =>
    setLinuxLaunch(id, settings),
  );

  handle('games:createWithDetails', async (_event, input: CreateGameWithDetailsInput) => {
    assertExecutableNotEmulator(input.executablePath);
    const enrichment = await enrichForNewGame(input);
    const game = createGameWithDetails(appCtx(), input, enrichment);
    warmImageCache(game);
    warmSteamData(game);
    // Sus curiosidades del modo ambiente, de fondo (mismo espíritu que la
    // caché de imágenes): el guardado no espera a Wikipedia ni a la API.
    // Not for a game added by hand: with only a title there is nothing to
    // ground the trivia on (no catalogue entry, no Wikipedia page, no year),
    // so it would be invented. It comes once the game is linked to the
    // catalogue (games:linkToCatalog).
    if (!('byHand' in input.source)) generateCuriositiesInBackground(game);
    // Y sus logros (LOGROS.md): el alta ya trae appid, carpeta y exe, así que
    // el juego puede tener su catálogo —y sus desbloqueos de emulador— sin
    // esperar al próximo arranque.
    void queueAchievementsRefreshForGame(game.id);
    return game;
  });

  // «Find it in the catalogue» (2026-12-02): a game with no IGDB link (added
  // by hand, imported, emulated) becomes the entry the person picked, keeping
  // its sessions and everything of theirs; then the usual refresh fills in
  // HowLongToBeat, Steam and achievements, and its trivia is asked for (it
  // has something to ground it on now).
  handle('games:linkToCatalog', async (_event, id: GameId, igdbId: number) => {
    const result = await linkGameToIgdb(id, igdbId);
    if (result.status !== 'linked') return result;
    await refreshGameEverything(id).catch((error: unknown) => {
      console.warn('[igdb] enlazado, pero el refresco de despues fallo:', describeError(error));
    });
    const game = getGameById(appCtx(), id);
    if (game) {
      warmImageCache(game);
      if (!game.planned) generateCuriositiesInBackground(game);
      void queueAchievementsRefreshForGame(id, { notify: false });
    }
    return result;
  });

  // Sección Plan to Play (alta reducida + lista propia + paso a biblioteca).
  handle('games:getPlanned', async () => {
    return getPlannedGames(appCtx());
  });

  // El segundo canal de la lista del Plan (ver la tabla de payloads de
  // arriba): solo lo pide la query de extras del renderer, que únicamente
  // está suscrita mientras la pantalla del Plan está montada.
  handle('games:getPlannedExtras', async () => {
    return getPlannedGameExtras(appCtx());
  });

  handle('games:createPlanned', async (_event, input: CreatePlannedGameInput) =>
    addPlannedGame(input),
  );

  // "Up next" (PLAN-TO-PLAY.md §2.2) — fijar/soltar un planeado como
  // prioridad de verdad. Un solo campo, sin nada externo que resolver.
  handle('games:setPlanPinned', async (_event, id: GameId, pinned: boolean) => {
    return setPlanPinned(appCtx(), id, pinned);
  });

  // Y reordenarlos arrastrando: reparte los timestamps de planPinnedAt que ya
  // existen en el orden nuevo (ver la query para el porqué).
  handle('games:reorderUpNext', async (_event, orderedIds: GameId[]) => {
    return reorderUpNext(appCtx(), orderedIds);
  });

  handle('games:promote', async (_event, input: PromotePlannedGameInput) => {
    assertExecutableNotEmulator(input.executablePath, input.gameId);
    const game = promotePlannedGame(appCtx(), input);
    warmImageCache(game);
    // A game with no catalogue identity at all (added by hand) gets no
    // automatic trivia: with only a title it would be invented.
    if (game.igdbId !== null || game.steamAppId !== null) generateCuriositiesInBackground(game);
    // Pasar de plan a biblioteca es cuando el juego estrena carpeta y exe —
    // el momento exacto en que su fuente de emuladores empieza a existir.
    void queueAchievementsRefreshForGame(game.id);
    return game;
  });

  handle('games:moveToPlan', async (_event, gameId: GameId) => {
    return moveToPlan(appCtx(), gameId);
  });

  handle('games:update', async (_event, id: GameId, rawPatch: UpdateGamePatch) => {
    // El aviso explícito de siempre para el appid: tiene su propio editor y
    // mandarlo aquí es un error de quien llama, no algo que tragarse.
    if ('steamAppId' in rawPatch || 'steamAppIdManual' in rawPatch) {
      throw new Error('Use the Steam App ID editor.');
    }
    // Y cualquier otra clave fuera de la lista cerrada se descarta antes de
    // escribir: el tipo no viaja por el IPC (ver gamePatch.ts).
    const patch = pickUpdateGamePatch(rawPatch);
    if ('executablePath' in patch) assertExecutableNotEmulator(patch.executablePath, id);
    const game = updateGame(appCtx(), id, patch);
    if (game) warmImageCache(game);

    // Señalar dónde está instalado un juego es JUSTO lo que le faltaba a la
    // fuente de emuladores (LOGROS.md §7): sin carpeta no se le puede escribir
    // el catálogo a Goldberg, y sin ruta del exe no se miran las dos fuentes
    // que viven junto a él. Encolar aquí evita la espera tonta de "pon la
    // ruta y reinicia" — solo cuando el patch toca esas dos claves, no en cada
    // cambio de notas o de carátula.
    if (game && ('installDirectory' in patch || 'executablePath' in patch)) {
      void queueAchievementsRefreshForGame(id);
    }
    return game;
  });

  handle('games:setSteamAppId', async (_event, id: GameId, appId: number | null) => {
    const game = setSteamAppId(appCtx(), id, appId);
    if (!game) return null;
    notifyAchievementsActivity({ kind: 'synced', gameId: id, catalogCount: 0, unlockedCount: 0 });
    // Quitado (null): no hay tienda que calentar.
    if (appId !== null) warmSteamData(game);
    void queueAchievementsRefreshForGame(id, { notify: false });
    return game;
  });

  // V19-5: después de guardar, el editor pregunta a la tienda por el id para
  // decir lo que sabe (que la tienda lo conoce, que no tiene ficha o que no se
  // pudo preguntar). Aparte del guardado: guardar no espera a la red.
  handle('games:lookUpSteamAppId', async (_event, appId: number): Promise<SteamAppIdLookup> =>
    lookUpSteamAppId(appId),
  );

  handle('games:delete', async (_event, id: GameId) => {
    // Borrar un juego ya no borra sus copias de partidas (§12.7, I-07): las
    // filas de save_backups y los objetos del bucket se quedan, y volver a
    // añadir el juego las recupera.
    return deleteGame(appCtx(), id);
  });

  // Conversión a endless: limpia desenlaces y marcadores de partida discreta
  // CONSERVANDO sesiones trackeadas y horas manuales (ver la query).
  handle('games:resetEndlessState', async (_event, id: GameId) => {
    return resetEndlessState(appCtx(), id);
  });

  // Botón Play y botón "abrir carpeta". Reciben el `gameId` y NO una ruta
  // (§11.4): el main busca la de la instalación de ESTE PC, así que la ruta
  // cruda ya no cruza el IPC y un renderer con datos viejos no puede lanzar
  // la ruta de otro PC. Sin instalación aquí no hay nada que abrir:
  // 'not_installed'. openPathResult comprueba que exista ANTES de
  // shell.openPath, así el mensaje ("no se encontró...") es nuestro en vez
  // del texto crudo del sistema operativo — y sirve igual para un .exe que
  // para un directorio (abrir carpetas en el explorador es lo mismo para
  // openPath que "ejecutar" un archivo).
  //
  // Con el juego YA en marcha en este PC (el watcher lo ve: Stop cierra la
  // sesión pero no el juego) no se lanza otra instancia (BIB-H12): «Play»
  // vale como «sigue contándolo». Quien llama abre la sesión como siempre
  // (startGameSession) y el watcher la adopta con el proceso que ya corre
  // (adoptReplacementSessions). Antes arrancaba un segundo proceso del juego.
  handle(
    'games:launchExecutable',
    async (_event, gameId: GameId): Promise<LaunchExecutableResult> => {
      const path = getLocalInstall(appCtx(), gameId)?.executablePath ?? null;
      // Ni el que el watcher ya ve ni el que acabamos de lanzar y aún no ha
      // visto (V19-6, lib/recentLaunches.ts): tres Play seguidos, un proceso.
      if (path !== null && (isGameRunning(gameId) || recentLaunches.justLaunched(gameId))) {
        return { ok: true, alreadyRunning: true };
      }
      if (path === null) return { ok: false, reason: 'not_installed' };
      // Un fichero que no es un programa, o Windows que no responde, no deja
      // el botón en «Launching…» para siempre (HOM-H6, lib/openPath.ts).
      // En Linux, Afterplay arranca el juego y le da un prefijo propio si no
      // vive ya en uno (lib/linuxLaunch.ts).
      const result = await launchProgram(
        path,
        process.platform === 'linux'
          ? {
              linuxPrefix: ownPrefixFor(gameId),
              linuxSettings: linuxLaunchOf(gameId),
              // A game in a Steam library is started through Steam.
              steamAppId: getGameById(appCtx(), gameId)?.steamAppId ?? null,
            }
          : {},
      );
      if (result.ok) recentLaunches.remember(gameId);
      return result;
    },
  );

  handle('games:openInstallDirectory', (_event, gameId: GameId): Promise<LaunchExecutableResult> =>
    openLocalPath(getLocalInstall(appCtx(), gameId)?.installDirectory ?? null),
  );

  // La ficha: en qué dispositivos está instalado el juego (sin rutas) y si el
  // ejecutable de ESTE PC sigue donde se guardó (§11.3). Comprobar es LEER el
  // disco: no escribe nada en la base (no queremos tráfico de sync por
  // comprobaciones) y no borra la instalación.
  handle('games:getInstallInfo', async (_event, gameId: GameId): Promise<GameInstallInfo> => {
    const ctx = appCtx();
    return {
      installedOn: getInstalledOn(ctx, gameId),
      executable: await executableStatus(getLocalInstall(ctx, gameId)?.executablePath ?? null),
    };
  });
};

const openLocalPath = async (path: string | null): Promise<LaunchExecutableResult> =>
  path === null ? { ok: false, reason: 'not_installed' } : openPathResult(path);

const executableStatus = async (path: string | null): Promise<ExecutableStatus> => {
  if (path === null) return 'none';
  try {
    await access(path);
    return 'present';
  } catch {
    return 'missing';
  }
};

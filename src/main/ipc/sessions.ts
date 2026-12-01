import { handle } from './contractHandlers';
import { appCtx } from '../db/v2/appDb';
import { readGameRow } from '../db/v2/queries/common';
import {
  assignSession,
  deletePendingSession,
  deleteSession,
  getAllSessions,
  getPendingSessions,
  startGameSession,
  stopSession,
  updateSessionNote,
} from '../db/v2/queries/sessions';
import { nudgeWatcherAfterPlay, trackedSessionNow } from '../watcher/runningGames';
import {
  getSessionLights,
  getSessionsJournal,
  getSessionsPage,
  getSessionsSummary,
} from '../db/v2/queries/stats';
import { notifyOverlaySessionStarted } from '../windows/overlay';
import { scheduleSaveBackup } from '../saves/sessionHook';
import { getSyncRuntime } from '../sync/instance';
import { CREATE_SYNC_LIMIT_MS } from '../sync/scheduler';
import { queueAchievementsRefreshForGame } from '../steam/backfill';
import type { GameId, SessionId } from '../../shared/entityIds';
import type {
  SessionsFilter,
  SessionsJournalRequest,
  SessionsPageRequest,
  SessionsRangeRequest,
} from '../../shared/types';

// ¿Se juega con emulador? Lo pregunta el Play antes de armar el overlay —
// ver el porqué en su handler.
const isEmulatedGame = (gameId: GameId): boolean =>
  readGameRow(appCtx(), gameId)?.isEmulated === true;

// Modelo v2: fuera sessions:add y sessions:updateMilestone*(...) — los
// marcadores de borde ya no existen; las fechas y desenlaces de un
// playthrough se corrigen editando sus stateEvents (stateEvents:update).
export const registerSessionsHandlers = (): void => {
  // Botón Play (ActionBar): misma función que usa el watcher al detectar un
  // arranque (startGameSession) — no una reimplementación aparte a mano en
  // el renderer, para que el resultado sea IDÉNTICO se dispare como se
  // dispare: isManual:false, misma lógica de qué playthrough usar/crear, y
  // todo en una sola transacción. Devuelve null si ya había una sesión
  // abierta (no debería pasar — el botón está deshabilitado mientras hay una
  // live — pero no es un error, el juego ya se está trackeando igual).
  handle('sessions:startForGame', async (_event, gameId: GameId) => {
    // Prevención de dos playthroughs activos (AFTERPLAY-2.0.md §10.7): abrir la
    // sesión puede CREAR el playthrough, y otro PC puede haberlo creado ya sin
    // que este lo sepa. Un ciclo de sync rápido, con tope de 3 s, trae lo que
    // el otro haya subido; sin hub resuelve al instante y sin red se decide
    // con lo que hay. Siempre, y no solo cuando el juego no tiene un
    // playthrough activo: no hay una lectura de "¿tiene playthrough activo?"
    // en la capa de consultas (la regla vive dentro de la transacción de
    // startGameSession) y el coste de pagarlo de más es un ciclo por Play.
    await getSyncRuntime()?.syncOnceWithin(CREATE_SYNC_LIMIT_MS);
    const session = startGameSession(appCtx(), gameId, 'play');
    // El overlay in-game se arma AQUÍ y no esperando al watcher (que sondea
    // cada 5s): pulsar Play y que su atajo no respondiera durante esos
    // segundos era justo lo que se sentía roto. Solo si la sesión abrió de
    // verdad — un null significa que ya había una viva, y entonces el
    // overlay ya estaba armado.
    //
    // Y NUNCA para un juego emulado. El armado del Play viene con una gracia
    // de 90s durante la que los ceros del watcher no lo apagan (ver
    // notifyOverlaySessionStarted) — pensada para lanzadores lentos, cuyo
    // .exe el watcher acaba viendo. A un juego emulado no lo confirma nunca:
    // lo que corre es el EMULADOR (clave 'emu:'), y el conteo que arma el
    // overlay solo mira claves 'game:' (getActiveGameIds). Resultado real de
    // no filtrar: 90 segundos de ventana alwaysOnTop invisible sobre el
    // emulador — que roba el foco, y muchos emuladores se pausan al
    // perderlo. Antes de la gracia el primer cero la desmontaba en <=5s; con
    // ella, no. El juego emulado tampoco pierde nada a cambio: el HUD aún no
    // sabe pintar sesiones de emulador (pendiente conocido de OVERLAY.md).
    if (session && !isEmulatedGame(gameId)) notifyOverlaySessionStarted();
    // Que el watcher mire ya (BIB-H13): adopta la sesión si el proceso está, y
    // si el juego se cierra en un par de segundos lo ve y la cierra, en vez de
    // dejarla «Playing now» hasta su gracia de 120 s. También con un null: la
    // sesión viva que había puede ser de un proceso que ya se fue.
    nudgeWatcherAfterPlay();
    return session;
  });

  // Lecturas acotadas (F-41): ninguna pantalla pide ya todas las sesiones de la
  // biblioteca. Las abiertas ahora mismo (de todos los PCs), las de un juego, las
  // que arrancaron en un rango y una página de la vista de Sesiones.
  handle('sessions:getOpen', async () => {
    return getAllSessions(appCtx(), { open: true });
  });

  handle('sessions:getForGame', async (_event, gameId: GameId) => {
    return getAllSessions(appCtx(), { gameId });
  });

  handle('sessions:getRange', async (_event, range: SessionsRangeRequest) => {
    return getAllSessions(appCtx(), { startedBetween: range });
  });

  handle('sessions:getPage', async (_event, request: SessionsPageRequest) => {
    return getSessionsPage(appCtx(), request);
  });

  // El diario de Sesiones: un tramo de días con sus filtros, y el resumen
  // (cifras, insights y calendario) de un filtro.
  handle('sessions:getJournal', async (_event, request: SessionsJournalRequest) => {
    return getSessionsJournal(appCtx(), request);
  });

  handle('sessions:getSummary', async (_event, filter: SessionsFilter) => {
    return getSessionsSummary(appCtx(), filter);
  });

  // La fachada de Sesiones: cada sesión del filtro en ligero, con sus logros.
  handle('sessions:getLights', async (_event, filter: SessionsFilter) => {
    return getSessionLights(appCtx(), filter);
  });

  handle('sessions:close', async (_event, id: SessionId, endedAt: Date) => {
    // Un Stop pulsado por una persona (R-12). Si el watcher sigue la sesión,
    // el fin es SU ahora (inicio + lo medido con el reloj monótono), no la
    // pared: con la hora del sistema movida desde el inicio, la pared contaba
    // el salto como jugado o daba un fin anterior al inicio y el Stop no
    // cerraba nada (H-010). stopSession, además, nunca la deja abierta.
    return stopSession(appCtx(), id, trackedSessionNow(id) ?? endedAt);
  });

  // Borrar una sesión cerrada (vista de Sesiones / Session History del
  // detalle) — rechaza abiertas (ver deleteSession.ts).
  handle('sessions:delete', async (_event, id: SessionId) => {
    return deleteSession(appCtx(), id);
  });

  // EMULADORES.md — bandeja de sesiones de emulador sin asignar y su
  // asignación a un juego de la biblioteca.
  handle('sessions:getPending', async () => {
    return getPendingSessions(appCtx());
  });

  handle('sessions:assign', async (_event, sessionId: SessionId, gameId: GameId) => {
    const session = assignSession(appCtx(), sessionId, gameId);
    // La asignación es EL momento en que por fin se sabe de qué juego son
    // esas partidas — el equivalente al cierre de sesión de un juego normal
    // (§10.2), que aquí pasó de largo porque la sesión era de emulador. Solo
    // si la sesión ya terminó: si sigue en vivo, los dos disparadores de
    // abajo los lanzará el watcher al cerrarla (ya con el juego a bordo).
    if (session && session.endedAt !== null) {
      // scheduleSaveBackup solo arma un timer, así que no anida withDbAccess
      // dentro de este handler.
      scheduleSaveBackup(gameId);

      // Y los LOGROS, que se quedaban por el camino igual que el backup
      // (RETROACHIEVEMENTS.md §4.1: "un logro de RA con fecha del servidor
      // casa contra esas ventanas igual que uno de Steam"). Mientras jugabas,
      // el sondeo en vivo de RA guardó los desbloqueos SIN sesión: una sesión
      // de emulador nace con iterationId null y getSessionWindows la deja
      // fuera de su join con iterations, así que no había ninguna ventana
      // donde colgarlos. Y el cierre tampoco los recogió, porque el watcher
      // solo avisa del cierre si la sesión tenía iterationId. Sin esto, esa
      // fila se quedaba PARA SIEMPRE con cero trofeos aunque los logros
      // salieran desbloqueados en la lista del juego, y solo se arreglaba si
      // al usuario se le ocurría pulsar el refresco de la ficha.
      //
      // Se refresca en vez de recolocar con replaceUnlockPlacements (que es
      // local y sería más barato): el refresco vuelve a pasar por
      // storeUnlocks, y storeUnlocks es quien respeta la regla de NO colgar
      // de una sesión un desbloqueo con fecha no fiable — recolocar a secas
      // los cuelga todos, y los 25 de un rescate de Goldberg con el mismo
      // segundo acabarían inventándose que salieron en este rato concreto.
      //
      // Fire-and-forget (void): su trabajo de red no se queda dentro del
      // candado de la DB de este handler. Y notify:false porque esto no es
      // "acabas de sacarlo": son logros de hace rato, y el aviso flotante
      // solo cuenta lo que pasa ahora.
      void queueAchievementsRefreshForGame(gameId, { notify: false });
    }
    return session;
  });

  handle('sessions:deletePending', async (_event, sessionId: SessionId) => {
    return deletePendingSession(appCtx(), sessionId);
  });

  // Diario de sesión — desde el aviso de cierre o desde la fila de la sesión.
  handle('sessions:setNote', async (_event, id: SessionId, note: string) => {
    return updateSessionNote(appCtx(), id, note);
  });
};

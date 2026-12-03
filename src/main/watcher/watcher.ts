import { powerMonitor } from 'electron';
import { appCtx } from '../db/v2/appDb';
import {
  captureStoreError,
  closeSession,
  closeSessionIfOpen,
  createEmulatorSession,
  getOpenSessions,
  getSessionClosedInfo,
  getWatchTargets,
  heartbeatSessions,
  latestOwnSessionEndForGame,
  pruneSessionBeats,
  readSessionRow,
  reopenSessionClosedAtQuit,
  startGameSession,
  type OpenSession,
  type WatchTarget,
} from '../db/v2/queries/sessions';
import { uptime } from 'node:os';
import {
  isSameRun,
  judgeGap,
  memoryHandoffStore,
  type GapVerdict,
  type HandoffEntry,
  type HandoffStore,
} from './sessionHandoff';
import type { Session } from '../../shared/dto';
import { getGameById } from '../db/v2/queries/library';
import { scheduleSaveBackup } from '../saves/sessionHook';
import { withChangeOrigin } from '../lib/changeOrigin';
import { notifySessionClosed } from './notifySession';
import {
  expandShortPath,
  isExecutableBusy,
  makeFileIdentity,
  onePerProcess,
  type RunningTarget,
} from './processMatch';
import { readProcessDetails, readSystemResumeTimes, type SystemResumeTimes } from './processPaths';
import { ProcessTracker, type ListedProcess, type VanishedSighting } from './processFollow';
import { listLinuxProcesses } from './linuxProcesses';
import { diskPathOnLinux, readFileIdentityOnLinux } from './linuxPaths';
import { isLinuxScreenLocked } from './linuxScreenLock';
import { BackgroundFolderIndex, type FolderIndex } from './gameFolders';
import { CREATE_SYNC_LIMIT_MS } from '../sync/scheduler';
// La regla de frescura del cronómetro (REMOTO.md §7.4) es la MISMA aquí y en
// el Worker, así que se importa en vez de reescribirse: ver timerFreshness.ts.
import { TIMER_STALE_MS, isTimerStale, timerLastBeat } from '../../shared/timerFreshness';
import { parseEntityId, type GameId, type SessionId } from '../../shared/entityIds';
import { describeError } from '../lib/safeLog';

const POLL_INTERVAL_MS = 5000;

/**
 * La hora con la que se cierra la sesión de un proceso que se vio en la lista
 * y se fue sin leer su ruta (V9-1, V10-1). Salió entre la última lista que lo
 * traía y la primera que no: se cierra en esta (la regla de un cierre
 * seguido), salvo que el hueco entre las dos sea mayor que un sondeo normal
 * (el PC se suspendió, una consulta se colgó): entonces solo se sabe que vivió
 * hasta la última, y se cierra ahí, sin inventar tiempo.
 */
export const vanishedEndOf = (sighting: {
  readonly lastListedAtMs: number;
  readonly goneAtMs: number;
}): number =>
  sighting.goneAtMs >= sighting.lastListedAtMs &&
  sighting.goneAtMs - sighting.lastListedAtMs <= POLL_INTERVAL_MS
    ? sighting.goneAtMs
    : sighting.lastListedAtMs;

// Hasta dónde se puede fechar hacia atrás el inicio de una sesión nueva cuando
// el proceso nació antes de que el watcher lo viera (H-008). Es la red para lo
// que el PC no deja saber: si Afterplay no estaba abierta, un bloqueo de
// pantalla no queda en ningún sitio legible, y un juego abierto desde ayer
// sumaría la noche entera. Doce horas cubren una tarde larga con Afterplay
// cerrada sin dejar que un olvido así cuente un día. Ajustable por el dueño.
const MAX_BACKDATE_MS = 12 * 3_600_000;

// EL RELOJ DE UNA SESIÓN SEGUIDA (H-009, H-010). Lo jugado no sale de restar
// dos horas de pared: el reloj del sistema se puede mover con el juego abierto
// (cambiarlo a mano, la hora de red corrigiendo un reloj mal puesto) y esa
// resta se llevaba el salto entero —dos horas adelante eran dos horas
// jugadas— o daba un fin anterior al inicio, que la base no acepta, y la
// sesión se quedaba abierta para siempre. Mientras el watcher sigue una
// sesión, lo transcurrido lo cuenta un reloj MONÓTONO (`performance.now()`),
// que no salta cuando alguien cambia la hora.
//
// La regla, para cerrar y para latir: el INICIO no se toca nunca (puede estar
// ya en el hub y es el dato que se fijó con el reloj de entonces); el instante
// que se escribe es inicio + lo transcurrido. Si la pared está de acuerdo con
// eso —dentro de CLOCK_AGREEMENT_MS— se escribe la pared tal cual, que es lo
// de siempre y lo que comparan las demás lecturas (el suelo de la sesión
// siguiente, el mando, los eventos de estado). Si no, manda el monótono y el
// fin puede quedar "en el futuro" o "en el pasado" de la pared: es la pared la
// que está mal. inicio + duración = fin se cumple siempre.
//
// Lo transcurrido ANTES de que el watcher empezara a seguirla (una sesión
// abierta por Play, una readoptada tras reiniciar la app, un inicio fechado al
// nacer el proceso, H-008) solo lo puede decir la pared, y se toma una vez, al
// empezar a seguirla.
//
// Suspender el PC: según el sistema, el reloj monótono cuenta o no el rato
// dormido (en Windows, QueryPerformanceCounter sigue contando; en Linux y
// macOS se para). No importa aquí porque una suspensión cierra todo lo seguido
// (pause) y lo que siga al despertar es una sesión nueva con su propia ancla.
// Si el aviso de suspensión se perdiera, lo peor es lo de antes: contar el
// rato dormido como lo contaba la pared.
const CLOCK_AGREEMENT_MS = 5_000;

const defaultMonotonicNow = (): number => performance.now();

// EL INICIO JUSTO DESPUÉS DE CAMBIAR LA HORA (SYN-H12). La hora de Node en
// Windows no sigue al momento un ADELANTO del reloj del sistema: V8 la saca de
// un contador que solo vuelve a mirar el reloj de Windows cada minuto (un
// retraso, en cambio, lo ve al instante). Durante ese minuto `Date.now()` va
// atrasada justo lo que se adelantó el reloj, y una sesión abierta entonces se
// apuntaba con ese atraso (11 min antes de cuando se jugó; la duración, bien,
// porque la mide el reloj monótono).
//
// Lo que sí llega fresco es la hora de nacimiento del proceso, que la da
// Windows. Un proceso no nace en el futuro: si nació DESPUÉS del `Date.now()`
// de Node (más allá de CLOCK_AGREEMENT_MS), la hora de Node va atrasada y la
// buena es, como poco, su nacimiento. La sesión empieza entonces en ese
// nacimiento, con esa hora como "ahora" (techo del inicio y primer latido), y
// lo jugado lo cuenta el monótono desde ahí. Nunca con un desfase guardado:
// cada apertura lo vuelve a comprobar. Un salto mayor que esto no es un reloj
// que se corrige y se deja como antes.
const FRESH_CLOCK_MAX_AHEAD_MS = 48 * 3_600_000;

/** Cuándo empieza una sesión que el watcher va a abrir, y con qué "ahora". */
type SessionStart = {
  /** Undefined = ahora. */
  readonly startedAt?: Date;
  /** La hora de pared buena si la de Node va atrasada (SYN-H12); si no, undefined. */
  readonly now?: Date;
};

/**
 * La hora de pared buena según el nacimiento de un proceso recién visto, si la
 * de Node va atrasada respecto a la de Windows; si no, null (SYN-H12).
 */
export const freshWallFromBirth = (createdMs: number | null, nodeNowMs: number): number | null =>
  createdMs !== null &&
  createdMs - nodeNowMs > CLOCK_AGREEMENT_MS &&
  createdMs - nodeNowMs <= FRESH_CLOCK_MAX_AHEAD_MS
    ? createdMs
    : null;

// ¿Sigue la sesión de Windows detrás de la pantalla de bloqueo AHORA MISMO?
//
// Se le pregunta AL SISTEMA en vez de llevar la cuenta de los eventos de
// powerMonitor, porque esa cuenta no cuadra: 'lock-screen' y 'suspend' pausan
// por separado, pero al despertar con contraseña Windows manda 'resume' ANTES
// que 'unlock-screen'. Con un solo booleano, ese primer aviso despausaba con
// la pantalla todavía bloqueada y el juego seguía sumando minutos que nadie
// jugó (SPEC-2 §7.2: el tiempo con la pantalla bloqueada no es tiempo
// jugado). Aquí no hay pares de eventos que emparejar: el estado real lo dice
// el escritorio de entrada.
//
// 'locked' solo lo reportan Windows y macOS; cualquier otra respuesta
// ('active'/'idle'/'unknown') —o un fallo— cuenta como DESBLOQUEADA a
// propósito: quedarse pausado para siempre sería peor que despausar de más,
// porque mataría en silencio toda la detección hasta reiniciar la app.
//
// Linux: Electron has no lock events there and its idle state rarely says
// 'locked'; what the desktop's screen saver last announced does
// (linuxScreenLock.ts). Either of the two is enough.
const isScreenLocked = (): boolean => {
  if (process.platform === 'linux' && isLinuxScreenLocked()) return true;
  try {
    return powerMonitor.getSystemIdleState(1) === 'locked';
  } catch {
    return false;
  }
};

// Una sesión que el watcher tiene abierta ahora mismo.
//
// `gameId` es a quién se le imputan las horas, y se guarda aparte porque NO se
// puede deducir de la clave del mapa: una sesión de emulador vive bajo "emu:N"
// y aun así puede tener juego asignado (la bandeja Pending asigna en caliente,
// EMULADORES.md §5). Deducirlo del prefijo "game:" dejaba isGameRunning()
// —la guarda que impide RESTAURAR una partida guardada encima del juego en
// marcha, PARTIDAS-GUARDADAS.md §10bis.3— SIEMPRE abierta para los juegos
// emulados. null = sesión de emulador todavía sin asignar (bandeja Pending):
// se está jugando algo, pero aún no se sabe el qué.
//
// El reloj de la sesión (ver CLOCK_AGREEMENT_MS): `startedAtMs` es su inicio
// en la base, y lo jugado ahora es `elapsedBaseMs` (lo que ya llevaba cuando
// el watcher empezó a seguirla) más lo que ha avanzado el reloj monótono desde
// `monoAt`. `clockWarned`: el aviso de reloj movido sale una vez por sesión.
type ActiveSession = {
  pid: number;
  sessionId: SessionId;
  title: string;
  /** El nombre del emulador, guardado al asignarle un juego (para volver a él). */
  emulatorTitle?: string;
  gameId: GameId | null;
  startedAtMs: number;
  elapsedBaseMs: number;
  monoAt: number;
  clockWarned: boolean;
};

// Cómo acabó el intento de cerrar una sesión seguida. Lo que dice el registro
// sale de aquí: nunca "cerrada" si no la ha cerrado esta llamada.
type TrackedClose =
  | { kind: 'closed'; session: Session<string> }
  | { kind: 'already-closed' }
  | { kind: 'gone' }
  | { kind: 'failed' };

// Dónde se cierra una sesión que nadie siguió hasta el final (la app murió, o
// su proceso no se llegó a ver): en lo último que se sabe de ella. Son su
// latido local y su señal de vida; desde H-010 los dos se escriben con el
// reloj de la sesión y nunca quedan antes del inicio, pero los latidos de
// antes del arreglo sí pueden (escritos con la hora atrasada), y con un fin
// anterior al inicio la base no cierra: la sesión se quedaba abierta para
// siempre y el barrido lo reintentaba en silencio cada 5 s. Por eso se toma el
// mayor de los que no son anteriores al inicio, y si no hay ninguno, el inicio
// (duración 0, sin inventar).
const recoveryEndFor = (session: OpenSession): Date => {
  const start = session.startedAt.getTime();
  let end = start;
  for (const mark of [session.lastBeatAt, session.lastSeenAt]) {
    if (mark !== null && mark.getTime() > end) end = mark.getTime();
  }
  return new Date(end);
};

// Lo que una sesión abierta que se va a adoptar ya llevaba según su latido o
// su señal de vida: el suelo de lo transcurrido si la pared va por detrás.
const knownElapsedMs = (session: OpenSession): number =>
  recoveryEndFor(session).getTime() - session.startedAt.getTime();

// La clave del mapa de sesiones activas para una sesión abierta de la DB —
// el mismo formato que WatchTarget.key ("game:12" / "emu:3"), o null si la
// sesión no tiene dueño reconocible (huérfana de un emulador borrado).
//
// El emulador manda sobre el juego, y el orden NO es cosmético: assignSession
// CONSERVA el emulatorId al asignar (EMULADORES.md §5), así que una sesión de
// emulador asignada en caliente —la bandeja Pending deja asignar sesiones
// todavía vivas, con su badge LIVE— acaba con los dos campos puestos. Con
// gameId primero, su clave pasaba a ser "game:X" mientras el objetivo
// vigilado seguía siendo "emu:3": un juego emulado nunca tiene
// executablePath, así que "game:X" NO EXISTE como objetivo y ni la
// reconciliación ni la adopción por ciclo la encontraban — se cerraba viva y
// el mismo ciclo abría otra por el emulador. emulatorId es el registro de QUÉ
// PROCESO vigila el watcher; gameId solo dice a quién se le imputan las horas.
//
// La consecuencia, que costó un fallo real: la clave NO sirve para saber qué
// juego se está jugando. Un juego emulado vive bajo "emu:N" toda la partida,
// así que isGameRunning() y getActiveGameIds() no pueden leer el prefijo — de
// eso se encarga ActiveSession.gameId, que se refresca en cada ciclo
// (refreshAssignedGames) porque la asignación llega por fuera del watcher.
const openSessionKey = (session: OpenSession): string | null => {
  if (session.emulatorId !== null) return `emu:${session.emulatorId}`;
  if (session.gameId !== null) return `game:${session.gameId}`;
  return null;
};

// Los cierres del watcher son siempre del dueño (R-12: 'owner'; el Stop de una
// persona va por el IPC con 'user'). Cada escritura por sesión se aísla con
// captureStoreError: la puerta deshace SOLO esa sesión y el ciclo sigue con
// las demás (queries/sessions/errors.ts). null = no la ha cerrado esta llamada
// (o la puerta la rechazó, que queda en el log).
const ownerClose = (
  sessionId: SessionId,
  endedAt: Date,
  mode: 'if-open' | 'always',
): Session<string> | null => {
  const input = { endedAt, closedBy: 'owner' } as const;
  const result = captureStoreError(() =>
    withChangeOrigin('watcher', () =>
      mode === 'if-open'
        ? closeSessionIfOpen(appCtx(), sessionId, input)
        : closeSession(appCtx(), sessionId, input),
    ),
  );
  if (result.ok) return result.value;
  console.error(
    `[watcher] la base rechazo cerrar la sesion ${sessionId}:`,
    describeError(result.error),
  );
  return null;
};

// A qué juego corresponde el backup de partidas de una sesión que se cierra.
//
// El dueño sale de `active` cuando la clave no lo dice: un juego emulado vive
// bajo "emu:N" toda la partida y su gameId lo mantiene al día
// refreshAssignedGames en cada vuelta. null = emulador sin asignar: no hay
// partida guardada de la que hablar todavía.
const gameIdToBackUp = (key: string, session: ActiveSession): GameId | null => {
  const keyGameId = parseEntityId(key.slice('game:'.length));
  return key.startsWith('game:') && keyGameId !== null ? keyGameId : session.gameId;
};

// Abrir la sesión de un objetivo recién visto: la ÚNICA bifurcación
// juego/emulador del watcher (ver el bucle de arranques). `startedAt` solo
// llega para un juego (sessionStartFor): un emulador empieza al verlo.
const openSessionFor = (target: WatchTarget, start: SessionStart): Session<string> | null => {
  const result = captureStoreError(() =>
    withChangeOrigin('watcher', () =>
      target.kind === 'game'
        ? startGameSession(appCtx(), target.refId, 'watcher', {
            startedAt: start.startedAt,
            now: start.now,
          })
        : createEmulatorSession(appCtx(), target.refId, { now: start.now }),
    ),
  );
  if (result.ok) return result.value;
  console.error(
    `[watcher] la base rechazo abrir sesion para ${target.key}:`,
    describeError(result.error),
  );
  return null;
};

// SPEC sección 6/7 + EMULADORES.md — el watcher vive en el main, observa los
// procesos del sistema cada ~5s (no lanza nada) y traduce arranques/cierres
// en sesiones automáticas. Enfoque de dos fases: barrido barato por nombre
// (ps-list) + verificación cara por ruta del ejecutable solo de los candidatos
// (processPaths.ts + processMatch.ts). Los emuladores usan EXACTAMENTE el mismo barrido — la
// única diferencia es qué se crea al detectar uno: una sesión sin juego
// asignado (createEmulatorSession) en vez de un playthrough activo.
export class ProcessWatcher {
  private timer: ReturnType<typeof setInterval> | null = null;
  private polling = false;
  private reconciled = false;
  // true tras stop() (cierre de la app). Los oyentes de powerMonitor
  // (main/index.ts) siguen vivos y un unlock/resume durante el apagado
  // llamaría a resume() -> poll() con la DB desmontándose, abriendo una
  // sesión fantasma. El ScanWatcher hermano ya se blinda con un flag igual;
  // este no lo tenía.
  private stopped = false;
  // true mientras el PC está bloqueado o suspendido (powerMonitor, ver
  // main/index.ts). El sondeo se salta entero mientras tanto — nada de
  // escanear procesos ni de abrir sesiones nuevas — para que un juego que
  // sigue "corriendo" detrás de la pantalla de bloqueo no reabra sola una
  // sesión a los 5s de haberla cerrado por pausa.
  private paused = false;
  // Ha llegado un 'resume'/'unlock-screen' pero todavía no se ha despausado.
  // Las DOS causas de pausa (bloqueo y suspensión) comparten un único
  // booleano, así que el aviso de vuelta no basta por sí solo: hace falta
  // además que el sistema diga que la pantalla ya no está bloqueada (ver
  // isScreenLocked y resume()). Se guarda porque el aviso puede llegar
  // pronto —'resume' precede a 'unlock-screen' cuando Windows pide
  // contraseña al despertar— y entonces despausa el sondeo, en cuanto el
  // sistema conteste que no, no hay bloqueo.
  private resumeRequested = false;
  // GENERACIÓN del sondeo: pause() y stop() la incrementan, y cada ciclo se
  // queda con la suya al empezar. Es lo que le permite a un ciclo EN VUELO
  // saber que lo que está a punto de escribir ya no vale — ver isStale y la
  // carrera que documenta.
  private generation = 0;
  // Foto anterior: sesiones abiertas que el watcher sigue, indexadas por la
  // clave del objetivo ("game:12" / "emu:3" — SPEC 4.5: como mucho una
  // sesión abierta por juego, y el dedup de createEmulatorSession garantiza
  // lo mismo por emulador). Sobrevive entre ciclos; NO se recalcula desde
  // la DB.
  private readonly active = new Map<string, ActiveSession>();
  // Objetivos que están corriendo pero cuyo tiempo lleva un cronómetro del
  // móvil (REMOTO.md §7), y a los que por eso no se les abre sesión propia.
  // Solo existe para que ese aviso salga UNA vez y no cada 5s durante toda la
  // partida: cada ciclo que llega a mirar los arranques lo reemplaza entero,
  // así que no hay nada que limpiar al pausar ni al parar (y que un ciclo
  // abortado a medias lo deje como estaba es lo que se quiere: al volver de
  // una pausa no hay que volver a contar lo mismo).
  private timerHeldKeys = new Set<string>();
  // Bandeja del sistema (SPEC 6, opcional): deja ver de un vistazo qué se
  // está jugando sin abrir la ventana. Se llama con los títulos actualmente
  // en marcha cada vez que el conjunto puede haber cambiado.
  private readonly onActiveGamesChange?: (titles: string[]) => void;
  // Un ciclo de sync rápido con tope (AFTERPLAY-2.0.md §10.7, prevención). Se
  // inyecta —el watcher no importa el runtime del sync— y es opcional: sin él
  // (tests, sin hub) se abre la sesión con lo que haya.
  private readonly syncBeforeCreate?: (limitMs: number) => Promise<void>;
  // Claves cuya sesión se está abriendo AHORA (a la espera del sync rápido).
  // El ciclo ya está blindado contra solaparse consigo mismo (`polling`), pero
  // la apertura es asíncrona y esto garantiza que, pase lo que pase con los
  // ciclos, una misma clave no entra dos veces a la vez.
  private readonly opening = new Set<string>();
  // El barrido de procesos con su memoria entre ciclos (processFollow.ts): lo
  // que se sabe de cada proceso de la carpeta de un juego y qué lanzó el .exe
  // vinculado (H-003).
  private readonly tracker: ProcessTracker;
  // Cuándo volvió el sistema por última vez (processPaths.ts). Inyectable para
  // los tests: en la app es una consulta a Windows.
  private readonly resumeTimes: () => Promise<SystemResumeTimes>;
  // Cotas del inicio fechado hacia atrás (H-008, sessionStartFor): cuándo
  // empezó la última pausa por bloqueo o suspensión y cuándo se reanudó, y
  // cuándo soltó `active` por última vez cada clave. Un proceso nacido antes
  // de cualquiera de ellas ya se midió (o se dejó de medir a propósito) y su
  // sesión nueva empieza al verlo, como siempre.
  private pausedAt: number | null = null;
  private resumedAt: number | null = null;
  private readonly releasedAt = new Map<string, number>();
  // El reloj monótono (ver CLOCK_AGREEMENT_MS). Inyectable para los tests, que
  // lo mueven por separado del de pared.
  private readonly monotonicNow: () => number;
  // Sesiones abiertas de un objetivo vigilado cuyo proceso no se ve, con el
  // instante MONÓTONO en que el barrido las vio así por primera vez (ver
  // sweepUnseenWatchedSessions).
  private unseenSince = new Map<string, number>();
  // V9-1: lo que el barrido de este ciclo vio irse sin poder leer su ruta.
  private vanishedNow: VanishedSighting[] = [];
  // EL RELEVO ENTRE EJECUCIONES DE AFTERPLAY (sessionHandoff.ts): qué
  // ejecución del juego era cada sesión seguida, para saber al volver a abrir
  // si el proceso que sigue vivo es el mismo. `handoffLoaded` es lo que dejó
  // la ejecución anterior (se lee en la primera vuelta) y `handoffSaved` lo
  // último que se escribió, para no reescribir el fichero si no cambia.
  private readonly handoff: HandoffStore;
  private readonly uptimeMs: () => number;
  private handoffLoaded: Map<string, HandoffEntry> | null = null;
  private handoffSaved = '';
  // La foto de procesos del último ciclo: el pid y el nacimiento de lo que se
  // sigue, para apuntarlo al salir (closeAllForQuit no barre).
  private lastRunning = new Map<string, RunningTarget>();
  // Desde dónde puede empezar la sesión nueva de un proceso que siguió vivo
  // con Afterplay cerrada pero cuyo hueco no se cuenta porque el PC durmió por
  // medio: el despertar (sessionStartFor). Se consume al usarse.
  private readonly resumeFloor = new Map<string, number>();
  private resumeTimesOnce: Promise<SystemResumeTimes> | null = null;

  constructor(
    onActiveGamesChange?: (titles: string[]) => void,
    deps: {
      syncBeforeCreate?: (limitMs: number) => Promise<void>;
      folderIndex?: FolderIndex;
      resumeTimes?: () => Promise<SystemResumeTimes>;
      monotonicNow?: () => number;
      handoff?: HandoffStore;
      uptimeMs?: () => number;
    } = {},
  ) {
    this.onActiveGamesChange = onActiveGamesChange;
    this.syncBeforeCreate = deps.syncBeforeCreate;
    this.resumeTimes = deps.resumeTimes ?? readSystemResumeTimes;
    this.monotonicNow = deps.monotonicNow ?? defaultMonotonicNow;
    this.handoff = deps.handoff ?? memoryHandoffStore();
    this.uptimeMs = deps.uptimeMs ?? ((): number => uptime() * 1000);
    const folderIndex = deps.folderIndex ?? new BackgroundFolderIndex();
    // Linux compares paths as they are on disk, with their case (linuxPaths.ts);
    // the rest of systems, as they always did.
    this.tracker = new ProcessTracker(
      process.platform === 'linux'
        ? {
            readDetails: readProcessDetails,
            folderIndex,
            fileIdentity: () => makeFileIdentity(readFileIdentityOnLinux),
            isExecutableBusy: (path) => isExecutableBusy(diskPathOnLinux(path)),
            longPath: diskPathOnLinux,
            diskPath: diskPathOnLinux,
            // What Play starts is a child of this process (processFollow.ts).
            ownPid: process.pid,
          }
        : {
            readDetails: readProcessDetails,
            folderIndex,
            fileIdentity: () => makeFileIdentity(),
            isExecutableBusy,
            longPath: expandShortPath,
          },
    );
  }

  // Sacar una clave de `active`, apuntando cuándo (ver `releasedAt`).
  private release(key: string): void {
    this.active.delete(key);
    this.releasedAt.set(key, Date.now());
  }

  // Empezar a seguir una sesión: la entrada de `active` con su reloj (ver
  // ActiveSession). `knownElapsedMs` es lo que se sabe que llevaba sin mirar la
  // pared (el latido de antes de un reinicio): si la pared va por detrás de
  // eso, el reloj se movió hacia atrás y manda el latido.
  private track(
    key: string,
    entry: { pid: number; sessionId: SessionId; title: string; gameId: GameId | null },
    startedAt: Date,
    knownElapsedMs = 0,
    // Lo que se sabe que llevaba sin preguntar a la pared (el relevo tras un
    // Quit, que lo midió con el reloj del arranque del PC): manda sobre ella.
    exactElapsedMs?: number,
  ): void {
    const startedAtMs = startedAt.getTime();
    this.active.set(key, {
      ...entry,
      startedAtMs,
      elapsedBaseMs:
        exactElapsedMs !== undefined
          ? Math.max(0, exactElapsedMs)
          : Math.max(0, Date.now() - startedAtMs, knownElapsedMs),
      monoAt: this.monotonicNow(),
      clockWarned: false,
    });
  }

  // El instante "ahora" de una sesión seguida, con la regla de
  // CLOCK_AGREEMENT_MS: la pared si está de acuerdo con inicio + lo
  // transcurrido, y si no, inicio + lo transcurrido. Nunca antes del inicio.
  private sessionNow(session: ActiveSession, wallMs: number = Date.now()): Date {
    const elapsedMs = session.elapsedBaseMs + Math.max(0, this.monotonicNow() - session.monoAt);
    const measuredMs = session.startedAtMs + elapsedMs;
    if (Math.abs(wallMs - measuredMs) <= CLOCK_AGREEMENT_MS) {
      return new Date(Math.max(wallMs, session.startedAtMs));
    }
    if (!session.clockWarned) {
      session.clockWarned = true;
      console.log(
        `[watcher] [reloj] la hora del sistema se ha movido ${Math.round((wallMs - measuredMs) / 1000)}s durante la sesion ${session.sessionId} - cuento ${Math.round(elapsedMs / 1000)}s medidos`,
      );
    }
    return new Date(measuredMs);
  }

  // El "ahora" de una sesión que el watcher está siguiendo, por su id: lo que
  // pide el Stop (ipc/sessions.ts, vía runningGames.ts) para cerrar con lo
  // jugado y no con la pared, que puede ir por detrás del inicio (H-010) o
  // haberse adelantado (H-009). null = no la sigue (aún no adoptada, juego sin
  // .exe vigilado, cronómetro): quien llama decide con la pared.
  sessionNowFor(sessionId: SessionId): Date | null {
    for (const session of this.active.values()) {
      if (session.sessionId === sessionId) return this.sessionNow(session);
    }
    return null;
  }

  // Cerrar una sesión seguida con su reloj, y decir de verdad qué pasó. Si la
  // base no la cierra y sigue abierta (su inicio en la base es posterior al
  // fin calculado: lo han cambiado por fuera), se reintenta una vez sin bajar
  // de ese inicio; si ni así, queda en el registro como error y, una vez
  // soltada de `active`, el barrido de las no vistas la cerrará en su último
  // latido.
  private closeTracked(session: ActiveSession, wallMs: number = Date.now()): TrackedClose {
    const endedAt = this.sessionNow(session, wallMs);
    const closed = ownerClose(session.sessionId, endedAt, 'if-open');
    if (closed) return { kind: 'closed', session: closed };

    let row: ReturnType<typeof readSessionRow>;
    try {
      row = readSessionRow(appCtx(), session.sessionId);
    } catch (error) {
      console.error(
        `[watcher] no se pudo releer la sesion ${session.sessionId}:`,
        describeError(error),
      );
      return { kind: 'failed' };
    }
    if (row === undefined || row.syncDeleted !== null) return { kind: 'gone' };
    if (row.endedAt !== null) return { kind: 'already-closed' };
    if (row.startedAt.getTime() > endedAt.getTime()) {
      const elapsedMs = Math.max(0, endedAt.getTime() - session.startedAtMs);
      const retried = ownerClose(
        session.sessionId,
        new Date(row.startedAt.getTime() + elapsedMs),
        'if-open',
      );
      if (retried) return { kind: 'closed', session: retried };
    }
    return { kind: 'failed' };
  }

  // La línea del registro de un cierre seguido, según lo que pasó de verdad.
  private logTrackedClose(
    reason: string,
    what: string,
    sessionId: SessionId,
    result: TrackedClose,
  ): void {
    const prefix = `[watcher] [${reason}] ${what} -> sesion ${sessionId}`;
    switch (result.kind) {
      case 'closed':
        console.log(`${prefix} cerrada (${result.session.durationSec ?? 0}s)`);
        return;
      case 'already-closed':
        console.log(`${prefix} ya estaba cerrada`);
        return;
      case 'gone':
        console.log(`${prefix} ya no existe`);
        return;
      case 'failed':
        console.error(`${prefix} NO se ha podido cerrar: sigue abierta`);
        return;
    }
  }

  // LOS VISTAZOS DE DESPUÉS DEL PLAY (BIB-H13). El tick es de 5 s y la sesión
  // del Play no la adopta nadie hasta que un tick ve el proceso: un juego que
  // se cerraba limpio en 2-4 s (antes del tick siguiente) no se llegaba a ver
  // nunca, y su sesión se quedaba «Playing now» hasta la gracia de 120 s del
  // barrido de las no vistas, y se cerraba con 0 s. Un cierre por fallo sí se
  // veía porque Windows retiene unos segundos el proceso que revienta (el
  // informe de errores) y el tick lo pillaba vivo: esa era toda la diferencia.
  //
  // Ahora el Play pide vistazos extra, a los 0,5 s, 1,5 s, 3 s y 6 s (la
  // lista es barata): si el proceso está, se adopta; si se fue después de
  // verlo, se cierra en el siguiente con lo que duró. Y si la lista lo trajo
  // pero se fue antes de poder leer su ruta (V9-1: en una máquina virtual la
  // consulta tarda hasta 2 s), también: ver closeVanishedSessions. Un
  // lanzador lento no se ve en ninguno y sigue igual que antes: la gracia de
  // 120 s es la red.
  //
  // Respetan el cerrojo del ciclo (`polling`): si cae en mitad de uno, se
  // repite en cuanto termine en vez de perderse; y cada ciclo toma su
  // generación como siempre, así que una pausa por medio los invalida igual.
  static readonly PLAY_NUDGES_MS = [500, 1_500, 3_000, 6_000];
  private pollAgain = false;
  private readonly nudges = new Set<ReturnType<typeof setTimeout>>();

  nudgeAfterPlay(): void {
    if (this.stopped) return;
    for (const delay of ProcessWatcher.PLAY_NUDGES_MS) {
      const timer = setTimeout(() => {
        this.nudges.delete(timer);
        this.pollSoon();
      }, delay);
      this.nudges.add(timer);
    }
  }

  // Un ciclo ya, o en cuanto acabe el que está corriendo.
  private pollSoon(): void {
    if (this.stopped) return;
    if (this.polling) {
      this.pollAgain = true;
      return;
    }
    void this.poll();
  }

  start(): void {
    if (this.timer) return;
    this.stopped = false;
    // Solo ASCII en los console.log de este archivo a propósito — la consola
    // de VS Code en Windows no siempre usa la página de códigos UTF-8, y
    // cualquier acento o símbolo especial (▶, →, í...) sale con la
    // codificación rota. Un guion/flecha ASCII se ve bien en cualquier caso.
    console.log(`[watcher] iniciado - sondeo cada ${POLL_INTERVAL_MS / 1000}s`);
    // Primer sondeo inmediato para no esperar 5s tras arrancar la app.
    void this.poll();
    this.timer = setInterval(() => void this.poll(), POLL_INTERVAL_MS);
  }

  stop(): void {
    this.stopped = true;
    this.generation += 1;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    for (const nudge of this.nudges) clearTimeout(nudge);
    this.nudges.clear();
    this.pollAgain = false;
  }

  // ¿Ha CADUCADO este ciclo? Pregunta obligatoria antes de cada escritura de
  // poll(): nada serializa el ciclo con pause(), así que pause() puede
  // colarse en cualquiera de los
  // awaits del ciclo —cerrando las sesiones y vaciando `active` por debajo— y
  // el ciclo reanudaría con la foto de ANTES: abriendo sesión nueva por un
  // juego que el bloqueo acaba de cerrar (y latiéndola durante todo el
  // bloqueo, que es justo el tiempo que SPEC-2 §7.2 dice que no se juega), o
  // adoptando en `active` una sesión que en la DB ya está cerrada (bandeja y
  // overlay pintando un juego en marcha, e isGameRunning bloqueando restaurar
  // partidas hasta que muera el proceso).
  //
  // Una GENERACIÓN y no el booleano `paused`: un 'resume' rápido lo devuelve a
  // false —lo hace el propio poll() que resume() lanza— y el ciclo viejo se
  // creería vigente otra vez. El número no vuelve atrás nunca.
  private isStale(generation: number): boolean {
    return this.stopped || generation !== this.generation;
  }

  // PC bloqueado o suspendido (powerMonitor 'lock-screen'/'suspend'): cierra
  // YA todas las sesiones que se estén siguiendo (no esperar al próximo
  // sondeo) y deja de escanear hasta el resume/unlock. Cierra SIEMPRE que el
  // juego siga corriendo detrás del bloqueo — el tiempo con la pantalla
  // bloqueada no es tiempo jugado, esté el proceso vivo o no.
  pause(): void {
    if (this.stopped || this.paused) return;
    this.paused = true;
    this.pausedAt = Date.now();
    this.resumeRequested = false;
    // Lo que haya en vuelo deja de valer AQUÍ, antes de cerrar nada: si el
    // ciclo que corre ahora mismo llega tarde a enterarse, lo que escriba
    // después contradice lo que closeAllActive está a punto de hacer.
    this.generation += 1;
    // closeAllActive nunca rechaza (envuelve cada cierre en su try/catch),
    // pero el .catch queda por si acaso: un void sin red de seguridad sería
    // una promesa rechazada sin dueño si eso cambiara.
    void this.closeAllActive('pause').catch(() => {});
  }

  // 'resume'/'unlock-screen': PIDE la vuelta y sondea ya, sin esperar al
  // próximo tick (hasta 5s) — si el juego seguía corriendo detrás del
  // bloqueo, se retoma con una sesión nueva sin ese hueco de espera.
  //
  // Pedirla no es despausar. Un bloqueo + una suspensión pausan DOS veces
  // (dos oyentes distintos, un solo booleano) y basta un 'resume' para
  // deshacerlo: como al despertar con contraseña Windows manda 'resume' antes
  // que 'unlock-screen', despausar aquí contaba como jugado todo el rato que
  // tardaras en teclear la contraseña. Quien decide es poll(), preguntándole
  // al sistema si la pantalla sigue bloqueada; y como el flag sobrevive, si
  // ese primer aviso llega en bloqueo, el propio tick de 5s recoge el
  // desbloqueo aunque el 'unlock-screen' se pierda o llegue con retraso.
  resume(): void {
    if (this.stopped || !this.paused) return;
    this.resumeRequested = true;
    void this.poll();
  }

  // Cierre ordenado de la app (AFTERPLAY-2.0.md §10.6, paso 1): cierra a la
  // hora `at` TODAS las sesiones propias abiertas, no solo las de `active`
  // —también las que abrió el botón Play y este watcher todavía no adoptó—
  // con `closedBy: 'owner'`. Los cronómetros no se tocan: no son del watcher.
  //
  // Para el sondeo ANTES de cerrar (stop): el cierre de la app espera unos
  // segundos a los backups y a la subida final, y en ese tiempo el intervalo
  // seguiría vivo y reabriría la sesión de un juego que sigue corriendo. Por
  // eso tampoco pasa por pause(), que dejaría el watcher listo para reanudar.
  //
  // Es síncrono, nunca lanza y devuelve cuántas sesiones ha cerrado. Programa
  // el backup de partidas de cada juego cerrado (el paso 2 del cierre lo lanza
  // ya, sin el retardo de 8 s); no notifica a la ventana ni a la bandeja: la
  // app se está yendo.
  //
  // Y apunta el relevo (sessionHandoff.ts): de cada sesión seguida cuyo
  // proceso se conoce, qué ejecución era y a qué hora se cerró, para que la
  // próxima vez que Afterplay arranque la reabra si ese mismo proceso sigue
  // vivo. Lo abierto por Play y aún no adoptado no tiene proceso conocido:
  // se cierra y nada más.
  closeAllForQuit(at: Date): number {
    this.stop();
    let closedCount = 0;
    const handoff: HandoffEntry[] = [];
    try {
      const ownDeviceId = appCtx().deviceId;
      const gameIds = new Set<GameId>();
      const keyBySession = new Map(
        Array.from(this.active, ([key, session]) => [session.sessionId, key]),
      );
      const tracked = new Map(
        Array.from(this.active.values(), (session) => [session.sessionId, session]),
      );
      const uptimeAtQuitMs = this.safeUptime();
      for (const session of getOpenSessions(appCtx())) {
        if (session.deviceId !== ownDeviceId || session.startedBy === 'timer') continue;
        // Lo seguido, con su reloj (H-009/H-010). Lo que abrió Play y aún no
        // se adoptó no tiene reloj propio: la pared, pero nunca antes de su
        // inicio, o la base no la cerraría y se quedaría abierta.
        const activeSession = tracked.get(session.sessionId);
        const endedAt = activeSession
          ? this.sessionNow(activeSession, at.getTime())
          : new Date(Math.max(at.getTime(), session.startedAt.getTime()));
        const closed = ownerClose(session.sessionId, endedAt, 'if-open');
        if (!closed) continue;
        closedCount += 1;
        console.log(
          `[watcher] [quit] sesion ${session.sessionId} cerrada al salir de la app (${closed.durationSec ?? 0}s)`,
        );
        if (session.gameId !== null) gameIds.add(session.gameId);
        const key = keyBySession.get(session.sessionId);
        const running = key !== undefined ? this.lastRunning.get(key) : undefined;
        if (key !== undefined && running?.processCreatedAtMs != null && closed.endedAt) {
          handoff.push({
            sessionId: session.sessionId,
            key,
            pid: running.pid,
            processCreatedAtMs: running.processCreatedAtMs,
            quitAtMs: new Date(closed.endedAt).getTime(),
            ...(uptimeAtQuitMs !== null ? { uptimeAtQuitMs } : {}),
          });
        }
      }
      for (const gameId of gameIds) void scheduleSaveBackup(gameId);
    } catch (error) {
      console.error('[watcher] no se pudieron cerrar las sesiones al salir:', describeError(error));
    }
    // Sin una primera vuelta todavía, el fichero aún guarda el relevo de la
    // ejecución anterior y no se ha leído: se deja como está para la próxima.
    if (this.reconciled) this.saveHandoff(handoff);
    // `active` ya no manda: el sondeo está parado y todo lo suyo está cerrado.
    this.active.clear();
    return closedCount;
  }

  private safeUptime(): number | null {
    try {
      const value = this.uptimeMs();
      return Number.isFinite(value) ? value : null;
    } catch {
      return null;
    }
  }

  private saveHandoff(entries: readonly HandoffEntry[]): void {
    const serialized = JSON.stringify(entries);
    if (serialized === this.handoffSaved) return;
    this.handoffSaved = serialized;
    this.handoff.save(entries);
  }

  // La ficha de cada sesión seguida con proceso conocido, sin hora de salida:
  // si Afterplay muere sin salir, la próxima vez se sabe si el proceso que
  // sigue vivo es el mismo. Solo escribe si cambió (un arranque, un cierre, el
  // relevo de un lanzador a su juego).
  private recordLiveHandoff(running: Map<string, RunningTarget>): void {
    const entries: HandoffEntry[] = [];
    for (const [key, session] of this.active) {
      const info = running.get(key);
      if (!info || info.processCreatedAtMs == null) continue;
      entries.push({
        sessionId: session.sessionId,
        key,
        pid: info.pid,
        processCreatedAtMs: info.processCreatedAtMs,
      });
    }
    this.saveHandoff(entries);
  }

  private async closeAllActive(reason: string): Promise<void> {
    if (this.active.size === 0) return;

    const wallMs = Date.now();
    {
      // Cada cierre en su try/catch: si uno falla (la DB justo en un swap, un
      // corte), los demás se cierran igual y `active` se vacía pase lo que
      // pase (finally). Sin esto, un solo rechazo dejaba `active` intacto —
      // sesiones fantasma vivas y la bandeja mostrando juegos "en marcha"
      // tras un bloqueo — y propagaba una promesa sin dueño desde pause().
      try {
        for (const [key, activeSession] of this.active) {
          try {
            const result = this.closeTracked(activeSession, wallMs);
            this.logTrackedClose(reason, `${key} pausado`, activeSession.sessionId, result);
            // La partida guardada también cambió al cerrar por bloqueo o
            // suspensión: el mismo disparo que el cierre normal. El backup ya
            // tiene su retardo y su deduplicación por juego.
            const backupGameId = gameIdToBackUp(key, activeSession);
            if (backupGameId !== null) void scheduleSaveBackup(backupGameId);
          } catch (error) {
            console.error(`[watcher] [${reason}] no se pudo cerrar ${key}:`, describeError(error));
          }
        }
      } finally {
        for (const key of Array.from(this.active.keys())) this.release(key);
      }
    }

    this.onActiveGamesChange?.(this.getActiveTitles());
  }

  private async poll(): Promise<void> {
    // Nada que hacer con la app apagándose.
    if (this.stopped) return;

    // Con el PC bloqueado/suspendido no se escanea — pause() ya cerró todo lo
    // que hubiera; hacerlo ahora solo reabriría sesiones sin querer. La vuelta
    // se decide AQUÍ y en ningún otro sitio: hace falta que alguien la haya
    // pedido ('resume'/'unlock-screen') Y que el sistema confirme que la
    // pantalla ya no está bloqueada. El tick de 5s sigue corriendo mientras
    // tanto, así que este mismo control reintenta solo hasta que el bloqueo
    // se levanta. Sin la primera condición, un tick que cayera entre el
    // 'suspend' y el sueño real de la máquina (Windows puede tardar) vería
    // "no bloqueado", despausaría y reabriría la sesión que pause() acababa
    // de cerrar — para dejarla abierta durante todo el sueño.
    if (this.paused) {
      if (!this.resumeRequested || isScreenLocked()) return;
      this.paused = false;
      this.resumeRequested = false;
      this.resumedAt = Date.now();
      console.log('[watcher] reanudado - el PC ya no esta bloqueado');
    }
    // Un ciclo puede tardar más que el intervalo si la consulta de rutas va
    // lenta (o el sistema tiene muchos procesos) — evito que dos ciclos se solapen.
    if (this.polling) return;
    this.polling = true;
    // Con qué generación corre este ciclo (ver isStale). Se toma aquí, con la
    // decisión de pausa ya tomada y antes del primer await.
    const generation = this.generation;

    try {
      // La base 2.0 es síncrona: leer y escribir no abre huecos. El único
      // hueco largo del ciclo es scan(), que puede tardar segundos.
      const targets = getWatchTargets(appCtx());
      this.vanishedNow = [];
      const running = await this.scan(targets);
      const vanished = this.vanishedNow;
      this.lastRunning = running;

      // scan() puede tardar segundos, y en ese hueco el PC ha podido
      // bloquearse (pause() cerró y vació `active`) o la app apagarse. Sin
      // este segundo control, seguiríamos con la foto PRE-pausa: todo lo que
      // corría se vería "sin seguir", abriríamos sesiones NUEVAS y las
      // latiríamos durante todo el bloqueo — justo lo que la pausa evita.
      // Por generación y no por el booleano: ver isStale.
      if (this.isStale(generation)) return;

      await (async (): Promise<boolean> => {
        let changed = false;

        // Foto única de las sesiones abiertas para todo el ciclo: la comparten
        // el barrido de cronómetros, la reconciliación del arranque y la
        // adopción de abajo. Antes solo se pedía cuando había algo sin seguir;
        // ahora sale en cada vuelta porque el barrido la necesita siempre — un
        // SELECT diminuto por índice sobre el SQLite local, del mismo orden que
        // el getWatchTargets que ya se paga cada 5s.
        let openSessions = getOpenSessions(appCtx());

        // Y otra vez, que este await también es un hueco por el que cabe una
        // pausa: de aquí para abajo todo lo que hace este bloque es ESCRIBIR
        // (adoptar, abrir, cerrar, latir) sobre una foto que ya no valdría.
        if (this.isStale(generation)) return false;

        // Quién es el dueño de lo que ya se está siguiendo: puede haber
        // cambiado por fuera del watcher desde el ciclo anterior.
        if (this.refreshAssignedGames(openSessions)) changed = true;
        // Y si lo que se seguía lo cerró una persona y luego volvió a pulsar
        // Play con el juego todavía abierto, la sesión nueva pasa a ser la
        // seguida (H-006).
        this.adoptReplacementSessions(openSessions, running);

        // Un proceso del juego que salió en la lista y se fue antes de leer
        // su ruta (V9-1): su sesión abierta se cierra ya, con lo que vivió.
        changed = this.closeVanishedSessions(openSessions, running, vanished) || changed;

        // Cronómetros abandonados (REMOTO.md §7.4): en CADA ciclo, no solo al
        // arrancar.
        changed = (await this.sweepStaleTimerSessions(openSessions)) || changed;

        // La primera vuelta reconcilia las sesiones que quedaron abiertas de una
        // ejecución anterior o de un Play manual colgado. De la segunda en
        // adelante manda la regla más estrecha del barrido: solo se cierran las
        // de un objetivo QUE SE VIGILA y que lleva un rato sin aparecer.
        if (!this.reconciled) {
          this.reconciled = true;
          this.handoffLoaded = new Map(
            this.handoff.load().map((entry) => [entry.sessionId, entry] as const),
          );
          // Lo que cerró el último Quit con su proceso todavía vivo sigue
          // siendo la misma sesión (sessionHandoff.ts).
          changed = (await this.resumeAfterQuit(openSessions, running, generation)) || changed;
          changed = (await this.reconcileOpenSessions(openSessions, running)) || changed;
          // La foto de antes ya no vale para los arranques: el relevo ha podido
          // reabrir una sesión y la reconciliación cerrar la de un proceso que
          // sigue vivo pero es otra ejecución (que abre la suya más abajo).
          openSessions = getOpenSessions(appCtx());
          // Los latidos locales de lo que ya no está abierto sobran (§10.3). Va
          // JUSTO después de reconciliar, que es quien los necesita para cerrar
          // en el último instante conocido.
          this.pruneBeats();
        } else {
          changed =
            (await this.sweepUnseenWatchedSessions(openSessions, running, targets)) || changed;
        }

        // Arranques: corriendo ahora y sin sesión que el watcher siga todavía.
        const untrackedKeys = Array.from(running.keys()).filter((key) => !this.active.has(key));
        const nowMs = Date.now();
        // La foto de este ciclo para `timerHeldKeys` (ver el campo): sustituye
        // a la anterior al terminar el bucle.
        const timerHeldNow = new Set<string>();
        // El sync rápido de antes de crear (§10.7) se paga como mucho UNA vez
        // por ciclo: con dos juegos arrancando a la vez el segundo ya se
        // beneficia del primero.
        let syncedThisCycle = false;
        if (untrackedKeys.length > 0) {
          // Alguno de estos puede tener YA una sesión abierta que el watcher
          // no esté siguiendo todavía — ej. el botón Play, que lanza el .exe
          // y abre su propia sesión automática (ver ActionBar/
          // startGameSession) antes de que este ciclo la vea. Sin esto,
          // startGameSession() de abajo la detectaría como "ya abierta" y
          // devolvería null (no se duplica) — pero sin quedar NUNCA en
          // `this.active`, así que su cierre no se detectaría jamás (la
          // sección de "Cierres" de más abajo solo mira `this.active`): había
          // que esperar SIEMPRE al botón Stop manual. Se ADOPTA en vez de
          // dejarla huérfana — misma idea que reconcileOpenSessions, pero
          // repetida en cada ciclo, no solo al arrancar la app.
          //
          // Los CRONÓMETROS quedan fuera: no los abrió el watcher y su vida no
          // depende de ningún proceso (REMOTO.md §7). Adoptar uno significaba
          // cerrarlo al morir el .exe con el startedAt del móvil, que puede ser
          // del día anterior — una sesión de veinte horas en el heatmap. Quien
          // se ocupa de ellos es sweepStaleTimerSessions, con la regla de
          // frescura; mientras siga fresco, el juego se queda sin sesión propia
          // a propósito: su tiempo ya lo está contando el cronómetro y dos
          // sesiones vivas del mismo juego serían horas contadas dos veces.
          // Ese "mientras" puede durar HORAS (hasta que el cronómetro se ponga
          // rancio), así que ese caso se corta abajo ANTES de llamar a la DB.
          for (const key of untrackedKeys) {
            // Cada vuelta abre o adopta una sesión y cada una espera a la DB:
            // una pausa a mitad del bucle no puede llevarse solo las que ya
            // estaban hechas.
            if (this.isStale(generation)) break;
            const info = running.get(key);
            if (!info) continue;

            const existingOpen = openSessions.find(
              (session) => session.startedBy !== 'timer' && openSessionKey(session) === key,
            );
            if (existingOpen) {
              this.track(
                key,
                {
                  pid: info.pid,
                  sessionId: existingOpen.sessionId,
                  title: info.target.title,
                  // De la sesión, no de la clave: bajo "emu:N" puede venir ya
                  // un juego asignado (bandeja Pending), y es el único sitio
                  // donde ese dato se conoce al adoptar.
                  gameId: existingOpen.gameId,
                },
                existingOpen.startedAt,
                knownElapsedMs(existingOpen),
              );
              console.log(
                `[watcher] [adopt] "${info.target.title}" (pid ${info.pid}) -> sesion ${existingOpen.sessionId}`,
              );
              continue;
            }

            // Un CRONÓMETRO VIVO por este mismo objetivo: el juego está en
            // marcha pero su tiempo lo lleva el móvil. No se adopta (filtro de
            // arriba) y tampoco se abre sesión propia — startGameSession
            // encontraría esa sesión abierta y devolvería null igual, así que
            // el resultado es el mismo. Se corta antes de llamarla porque esta
            // clave se queda en `untrackedKeys` hasta que el cronómetro se
            // pare o se ponga rancio, y llamar era pagar una transacción de la
            // DB cada 5s durante horas para no hacer nada. El aviso sale una
            // sola vez, no en cada vuelta: desde fuera el síntoma es "tengo el
            // juego abierto y Afterplay no me lo registra", y sin una línea que
            // lo explique no había ni rastro de por qué.
            //
            // El precio de no abrirla no es nuevo —llamar a startGameSession
            // tampoco la abría— pero conviene tenerlo escrito: mientras mande
            // el cronómetro, esta clave NO está en `active`, así que
            // isGameRunning (la guarda de restaurar partidas guardadas) y
            // getActiveGameIds (el sondeo en vivo de logros de Steam) no ven
            // este juego como "en marcha".
            //
            // Se vuelve a mirar la frescura (§7.4) porque `openSessions` es la
            // foto de ANTES del barrido: un cronómetro rancio ya lo cerró
            // sweepStaleTimerSessions en este mismo ciclo, y darlo aquí por
            // vivo retrasaría la sesión de verdad un ciclo entero y cantaría un
            // aviso falso.
            const timerOpen = openSessions.find(
              (session) =>
                session.startedBy === 'timer' &&
                openSessionKey(session) === key &&
                !isTimerStale(session, nowMs),
            );
            if (timerOpen) {
              timerHeldNow.add(key);
              if (!this.timerHeldKeys.has(key)) {
                console.log(
                  `[watcher] [info] "${info.target.title}" en marcha, pero su tiempo lo lleva el cronometro (sesion ${timerOpen.sessionId}) - no abro otra`,
                );
              }
              continue;
            }

            // La ÚNICA bifurcación juego/emulador de todo el watcher: un
            // juego deja su playthrough en "Playing" y cuelga la sesión de
            // él; un emulador crea una sesión sin juego asignado (bandeja
            // Pending, EMULADORES.md §4). Cierre, latido, adopción y
            // reconciliación son idénticos para los dos a partir de aquí.
            //
            // Antes de abrir un JUEGO (puede crear su playthrough), un ciclo
            // de sync rápido con tope (§10.7). Se hace siempre y no solo si el
            // juego no tiene playthrough activo: la capa de consultas no
            // ofrece esa lectura (la decide dentro de startGameSession).
            if (this.opening.has(key)) continue;
            this.opening.add(key);
            let session: Session<string> | null;
            let start: SessionStart;
            try {
              if (info.target.kind === 'game' && this.syncBeforeCreate && !syncedThisCycle) {
                syncedThisCycle = true;
                try {
                  await this.syncBeforeCreate(CREATE_SYNC_LIMIT_MS);
                } catch (error) {
                  console.error(
                    '[watcher] el sync rapido antes de abrir fallo:',
                    describeError(error),
                  );
                }
                // La espera es un hueco por el que cabe una pausa o el cierre
                // de la app: lo que sigue ESCRIBE, y ya no vale.
                if (this.isStale(generation)) break;
              }
              // Desde cuándo se está jugando de verdad (H-008). Puede
              // preguntarle a Windows, y esa espera es otro hueco: lo que
              // sigue escribe.
              start = await this.sessionStartFor(key, info);
              if (this.isStale(generation)) break;
              session = openSessionFor(info.target, start);
            } finally {
              this.opening.delete(key);
            }
            if (session) {
              // Lo fechado hacia atrás (H-008) entra en lo que ya llevaba: la
              // pared de AHORA menos el inicio que acaba de fijar la base. Con
              // la hora de Node atrasada (SYN-H12), la pared buena es la del
              // nacimiento, no `Date.now()`.
              const sessionStartMs = new Date(session.startedAt).getTime();
              this.track(
                key,
                {
                  pid: info.pid,
                  sessionId: session.id,
                  title: info.target.title,
                  // Un emulador recién detectado nace SIN juego (bandeja
                  // Pending): hasta que se le asigne uno no hay a quién
                  // imputarle nada, y refreshAssignedGames lo recogerá en
                  // cuanto lo haya.
                  gameId: info.target.kind === 'game' ? info.target.refId : null,
                },
                new Date(sessionStartMs),
                0,
                start.now ? Math.max(0, start.now.getTime() - sessionStartMs) : undefined,
              );
              console.log(
                `[watcher] [start] "${info.target.title}" (pid ${info.pid}) -> sesion ${session.id}`,
              );
              const backdatedMs = Date.now() - new Date(session.startedAt).getTime();
              if (backdatedMs >= 1000) {
                console.log(
                  `[watcher] [start] sesion ${session.id} fechada ${Math.round(backdatedMs / 1000)}s antes: el proceso ya estaba en marcha`,
                );
              }
              changed = true;
            }
          }
        }
        this.timerHeldKeys = timerHeldNow;

        // Cierres: seguíamos una sesión y el proceso ya no corre. Se cierra
        // con su reloj (closeTracked: la hora actual si la pared no se ha
        // movido; la detección es de ~5s, así que la duración es fiable).
        //
        // El registro dice lo que pasó: antes cantaba "cerrada" aunque la base
        // la hubiera dejado abierta (H-010). Si no se pudo cerrar se suelta
        // igual —el proceso ya no está y reintentarlo cada 5 s no arreglaría
        // nada—, y el barrido de las no vistas la cierra en su último latido.
        for (const [key, activeSession] of this.active) {
          if (running.has(key)) continue;

          const result = this.closeTracked(activeSession);
          const closed = result.kind === 'closed' ? result.session : null;
          this.release(key);
          this.logTrackedClose('stop', `${key} cerrado`, activeSession.sessionId, result);
          changed = true;

          // El momento del cierre: es cuando el diario de sesión ("dónde lo
          // dejé") se escribe en caliente. Solo con la sesión ya asignada a
          // un juego — una de emulador sin asignar no tiene de qué hablar
          // todavía, y su aviso saldría sin título.
          if (closed && closed.iterationId !== null) {
            const info = getSessionClosedInfo(appCtx(), closed.id);
            if (info) notifySessionClosed(info);
          }

          // Momento exacto en que la partida guardada ha cambiado y un
          // backup vale algo (PARTIDAS-GUARDADAS.md §10.2). Se dispara sin
          // esperar: la subida corre por su cuenta con su propio retardo y
          // NUNCA lanza, así que un fallo de nube no puede tumbar el ciclo
          // del watcher ni retrasar el cierre de sesión.
          //
          // La CONDICIÓN es la misma para el juego nativo y para el emulado, y
          // ahí estaba la cicatriz: la rama del emulador exigía además que
          // `closed` fuera truthy, o sea que la sesión siguiera abierta al
          // llegar aquí. Pulsar Beaten/Dropped con el emulador todavía vivo la
          // cierra en ese instante (addStateEvent), así que al cerrar RetroArch
          // closeSessionIfOpen devolvía null y ese juego se quedaba SIEMPRE sin
          // backup — justo lo contrario de lo que la rama nativa hace y sus
          // tests fijan: la sesión estaba cerrada, pero la partida guardada
          // acaba de cambiar en disco al salir del juego.
          //
          // El dueño sale de `active` cuando la clave no lo dice: un juego
          // emulado vive bajo "emu:N" toda la partida y su gameId lo mantiene
          // al día refreshAssignedGames en cada vuelta.
          const backupGameId = gameIdToBackUp(key, activeSession);
          if (backupGameId !== null) void scheduleSaveBackup(backupGameId);
        }

        // Latido de las sesiones que siguen vivas: deja constancia en la DB de
        // que llegaron hasta aquí, para poder cerrarlas en este punto si la app
        // muere de golpe antes del próximo ciclo (corte de luz, cuelgue).
        //
        // Latir es afirmar "esto seguía en marcha a esta hora", así que con una
        // pausa por medio es justo lo que no hay que escribir: sería sellar
        // como jugado el instante en que se bloqueó la pantalla.
        //
        // Cada sesión late con SU reloj (ver CLOCK_AGREEMENT_MS), no con la
        // pared: el latido es donde la cierra la recuperación tras un corte, y
        // con la pared un salto adelante se recuperaba como horas jugadas y uno
        // atrás dejaba un latido anterior al inicio, que la base no acepta como
        // fin (H-009/H-010). Con su reloj el latido nunca queda antes del
        // inicio ni se lleva el salto. Por sesión, porque cada una tiene su
        // instante; son una o dos.
        if (this.isStale(generation)) return changed;
        this.recordLiveHandoff(running);
        const wallMs = Date.now();
        for (const activeSession of this.active.values()) {
          const beat = withChangeOrigin('watcher', () =>
            heartbeatSessions(
              appCtx(),
              [activeSession.sessionId],
              this.sessionNow(activeSession, wallMs),
            ),
          );
          for (const failure of beat.failed) {
            console.error(
              `[watcher] la base rechazo el latido de la sesion ${failure.sessionId}:`,
              describeError(failure.error),
            );
          }
        }

        return changed;
      })();

      // La red final: entre el último control y la escritura que le sigue
      // siempre queda un hueco de un await, así que lo que este ciclo haya
      // llegado a meter en `active` después de la pausa se deshace aquí — que
      // es el único punto en el que ya no queda ningún await por delante.
      // Cerrar es idempotente (closeSession devuelve la fila ya cerrada tal
      // cual), así que repetirlo sobre lo que pause() ya cerró no toca nada.
      // Con la app apagándose NO se toca la DB: se está desmontando.
      if (this.stopped) return;
      if (this.isStale(generation)) {
        await this.closeAllActive('pausa a mitad de ciclo');
        return;
      }

      // Barato — solo lee el Map en memoria — así que se llama siempre, no
      // solo cuando el ciclo cambió algo: la reconciliación al arrancar puede adoptar un
      // juego que ya estaba en marcha sin que eso cuente como "cambio" (ver
      // reconcileOpenSessions), y el tooltip debe reflejarlo igual.
      this.onActiveGamesChange?.(this.getActiveTitles());
    } catch (error) {
      // Un fallo de un ciclo no debe tumbar el intervalo: se reintenta al
      // siguiente tick.
      console.error('[watcher] Error en el ciclo de sondeo:', describeError(error));
    } finally {
      this.polling = false;
      // Un vistazo de después del Play que cayó en mitad de este ciclo.
      if (this.pollAgain) {
        this.pollAgain = false;
        if (!this.stopped) void this.poll();
      }
    }
  }

  // Cuánto puede callarse un cronómetro antes de darlo por abandonado: el
  // umbral, la vara del último latido y el predicado de "rancia" ya NO viven
  // aquí, son los de src/shared/timerFreshness — los MISMOS que importa el
  // Worker para barrer contra Turso. Estuvieron duplicados (un
  // `TIMER_STALE_HOURS = 6` privado aquí y un `6 * 3_600_000` allí) y esa copia
  // privada no se podía importar desde ningún test, así que bajarla dejaba la
  // suite entera en verde mientras el PC y la web discrepaban durante horas
  // sobre si seguías jugando. El porqué de las 24 horas está en la cabecera
  // de ese fichero.

  // Las sesiones de CRONÓMETRO (REMOTO.md §7) no tienen proceso: las abre el
  // móvil para una consola física, GeForce Now o cualquier cosa que este
  // watcher no puede ver. Su única regla es la de frescura del §7.4: si latió
  // hace poco estás jugando y no se toca —ni aunque el PC se haya reiniciado
  // por medio—; si lleva horas mudo se da por abandonada y se cierra en su
  // último latido, que es lo más cerca del final real que se puede afinar sin
  // inventar.
  //
  // Corre en CADA ciclo, no dentro de la reconciliación del arranque: la app
  // vive días en la bandeja (SPEC 3E, la X la esconde y solo Quit cierra), así
  // que con la regla solo en el arranque un cronómetro olvidado por la noche
  // se quedaba abierto hasta el siguiente reinicio — el juego pintado LIVE en
  // la biblioteca y sus horas sin contar (durationSec null) todo ese tiempo.
  //
  // closeSessionIfOpen y no closeSession: `openSessions` es una FOTO tomada al
  // principio del ciclo (SELECT con endedAt IS NULL), y entre esa foto y este
  // UPDATE la sesión puede haberla cerrado OTRO. Los dos candidatos reales
  // llegan por el pull del ciclo de sync, que corre por su cuenta cada 60s y no
  // se serializa con este sondeo: el "parar" pulsado en el móvil —que manda
  // sobre el latido, §7.5— y el barrido gemelo del Worker, que aplica esta
  // MISMA regla de las 24h contra Turso (worker/src/queries/timer.ts). La hora
  // de fin no corre peligro en ninguno de los dos casos (closeSession devuelve
  // la fila ya cerrada tal cual, sin recalcular), pero al ser truthy cantaría
  // el log y marcaría `changed` por un cierre ajeno y con una hora que no es la
  // que quedó guardada. Lo que NO puede pasar es repetirse en bucle: la foto se
  // relee en cada vuelta, así que una sesión ya cerrada no vuelve a entrar
  // aquí.
  //
  // Y SOLO LOS PROPIOS: el cierre pasa por la regla del dueño (R-12), así que
  // el cronómetro de otro dispositivo (el móvil) no se cierra aquí —
  // closeSessionIfOpen devuelve null—; lo cierra su dueño con esta misma regla.
  private async sweepStaleTimerSessions(openSessions: OpenSession[]): Promise<boolean> {
    const now = Date.now();
    let changed = false;

    for (const session of openSessions) {
      if (session.startedBy !== 'timer') continue;
      if (!isTimerStale(session, now)) continue;

      const lastBeat = timerLastBeat(session);
      const closed = ownerClose(session.sessionId, lastBeat, 'if-open');
      if (!closed) continue;
      console.log(
        `[watcher] [info] sesion ${session.sessionId} de cronometro sin latir ${TIMER_STALE_MS / 3_600_000}h - cerrada en su ultimo latido`,
      );
      changed = true;
    }

    return changed;
  }

  // Al arrancar puede haber sesiones abiertas de antes: la app se cerró con un
  // juego en marcha (cierre brusco / corte de luz), o quedó un Play manual sin
  // parar. Por cada una: si el dueño (juego o emulador) está corriendo AHORA
  // se adopta (para cerrarla bien cuando muera); si no, ya no es válida y se
  // cierra en su último latido del watcher (recoveryEndFor) — así se
  // conserva el tiempo jugado hasta ~5s antes del corte, sin inflarlo con el
  // hueco app-apagada. Si nunca latió (sesión manual, o murió en el primer
  // ciclo) se cae a `startedAt` → duración 0, sin inventar horas que no se
  // midieron.
  private async reconcileOpenSessions(
    openSessions: OpenSession[],
    running: Map<string, RunningTarget>,
  ): Promise<boolean> {
    let changed = false;

    for (const session of openSessions) {
      // Los cronómetros no son del watcher y aquí no hay nada que decidir
      // sobre ellos: no hay proceso que buscar en `running`, así que cerrarlos
      // por no encontrarlo los mataría en el acto con duración 0 — justo el
      // obstáculo que documenta el §7.3. De ellos se ha encargado ya
      // sweepStaleTimerSessions, en este mismo ciclo y en todos los demás.
      if (session.startedBy === 'timer') continue;

      const key = openSessionKey(session);
      const runningTarget = key !== null ? running.get(key) : undefined;
      // Tras un cuelgue (o una versión anterior que dejó la sesión abierta al
      // actualizarse), el proceso que corre puede ser OTRA ejecución del
      // juego, o el mismo tras un hueco que no se puede contar: en los dos
      // casos la sesión se cierra en lo último que se sabe de ella, como si no
      // corriera, y lo que corre abre la suya (sessionStartFor).
      const split =
        key !== null && runningTarget
          ? await this.crashGapSplit(session, key, runningTarget)
          : null;
      if (key !== null && runningTarget && split === null) {
        // Lo de antes del reinicio sale de la pared, con el latido de suelo
        // (si el reloj se atrasó con la app cerrada, el latido sabe más).
        this.track(
          key,
          {
            pid: runningTarget.pid,
            sessionId: session.sessionId,
            title: runningTarget.target.title,
            gameId: session.gameId,
          },
          session.startedAt,
          knownElapsedMs(session),
        );
      } else {
        const closed = ownerClose(session.sessionId, recoveryEndFor(session), 'if-open');
        if (closed) {
          console.log(
            `[watcher] [info] sesion ${session.sessionId} (${key ?? 'sin dueno'}) recuperada al arrancar - cerrada en su ultimo latido (${closed.durationSec ?? 0}s)${split ? ` [${split}]` : ''}`,
          );
          changed = true;
        } else {
          console.error(
            `[watcher] [info] sesion ${session.sessionId} (${key ?? 'sin dueno'}) recuperada al arrancar - NO se ha podido cerrar`,
          );
        }
      }
    }

    return changed;
  }

  // El hueco entre `fromMs` y ahora (sessionHandoff.ts, judgeGap). Cuándo
  // despertó o arrancó el PC solo se le pregunta a Windows si el hueco es
  // mayor que un ciclo, y una sola vez por arranque de Afterplay.
  private async judgeHandoffGap(
    fromMs: number,
    uptimeFromMs: number | null = null,
  ): Promise<GapVerdict> {
    const nowMs = Date.now();
    const base = {
      fromMs,
      nowMs,
      capMs: MAX_BACKDATE_MS,
      uptimeFromMs,
      uptimeNowMs: uptimeFromMs === null ? null : this.safeUptime(),
    };
    if (nowMs - fromMs <= POLL_INTERVAL_MS && uptimeFromMs === null) {
      return judgeGap(base);
    }
    this.resumeTimesOnce ??= this.resumeTimes().catch((): SystemResumeTimes => ({
      bootMs: null,
      wakeMs: null,
    }));
    const { bootMs, wakeMs } = await this.resumeTimesOnce;
    return judgeGap({ ...base, bootMs, wakeMs });
  }

  // ¿Hay que cerrar la sesión que dejó abierta un cuelgue aunque su objetivo
  // esté corriendo? Devuelve el motivo, o null para seguirla como siempre.
  // - Otra ejecución (pid o nacimiento distintos de los apuntados): sí.
  // - El mismo proceso (o uno sin ficha: una sesión de Play aún sin adoptar,
  //   una versión anterior) tras un hueco que no se cuenta (judgeGap): sí; si
  //   el PC durmió, la sesión nueva puede empezar al despertar.
  private async crashGapSplit(
    session: OpenSession,
    key: string,
    running: RunningTarget,
  ): Promise<string | null> {
    const entry = this.handoffLoaded?.get(session.sessionId);
    if (
      entry !== undefined &&
      entry.key === key &&
      running.processCreatedAtMs != null &&
      !isSameRun(entry, running)
    ) {
      return 'otra ejecucion del juego';
    }
    const verdict = await this.judgeHandoffGap(recoveryEndFor(session).getTime());
    if (verdict.kind === 'bridge') return null;
    if (verdict.resumeAtMs !== null) this.resumeFloor.set(key, verdict.resumeAtMs);
    return `hueco sin contar: ${verdict.reason}`;
  }

  // EL RELEVO TRAS UN QUIT (sessionHandoff.ts). Por cada sesión que el último
  // Quit cerró con su proceso apuntado: si esa MISMA ejecución sigue viva y el
  // hueco se puede contar, se reabre la misma fila y se sigue, con lo jugado
  // antes de salir más el hueco (medido con el reloj del arranque del PC si la
  // pared se movió). Si no, se queda cerrada a la hora de salir y lo que corra
  // abre la suya en el bucle de arranques, con las reglas de siempre.
  private async resumeAfterQuit(
    openSessions: OpenSession[],
    running: Map<string, RunningTarget>,
    generation: number,
  ): Promise<boolean> {
    let changed = false;
    for (const entry of this.handoffLoaded?.values() ?? []) {
      const quitAtMs = entry.quitAtMs;
      if (quitAtMs === undefined) continue;
      if (this.isStale(generation)) break;
      const info = running.get(entry.key);
      if (!info || this.active.has(entry.key) || !isSameRun(entry, info)) continue;
      // Un cronómetro vivo o una sesión ya abierta para el mismo objetivo:
      // su tiempo ya lo lleva otra cosa.
      if (openSessions.some((open) => openSessionKey(open) === entry.key)) continue;
      const verdict = await this.judgeHandoffGap(quitAtMs, entry.uptimeAtQuitMs ?? null);
      if (this.isStale(generation)) break;
      if (verdict.kind === 'split') {
        if (verdict.resumeAtMs !== null) this.resumeFloor.set(entry.key, verdict.resumeAtMs);
        console.log(
          `[watcher] [relevo] sesion ${entry.sessionId} sigue cerrada a la hora de salir: ${verdict.reason}`,
        );
        continue;
      }
      const at = new Date();
      const result = captureStoreError(() =>
        withChangeOrigin('watcher', () =>
          reopenSessionClosedAtQuit(appCtx(), entry.sessionId, {
            closedAt: new Date(quitAtMs),
            at,
          }),
        ),
      );
      const reopened = result.ok ? result.value : null;
      if (!result.ok) {
        console.error(
          `[watcher] la base rechazo reabrir la sesion ${entry.sessionId}:`,
          describeError(result.error),
        );
      }
      if (!reopened) continue;
      const startedAt = new Date(reopened.startedAt);
      const playedBeforeMs = quitAtMs - startedAt.getTime();
      const open = getOpenSessions(appCtx()).find(
        (candidate) => candidate.sessionId === entry.sessionId,
      );
      this.track(
        entry.key,
        {
          pid: info.pid,
          sessionId: entry.sessionId,
          title: info.target.title,
          gameId: open?.gameId ?? null,
        },
        startedAt,
        0,
        playedBeforeMs + verdict.gapMs,
      );
      console.log(
        `[watcher] [relevo] "${info.target.title}" (pid ${info.pid}) seguia abierto -> sesion ${entry.sessionId} reabierta (+${Math.round(verdict.gapMs / 1000)}s con Afterplay cerrada)`,
      );
      changed = true;
    }
    return changed;
  }

  // Vuelve a preguntarle a la DB a QUÉ JUEGO pertenece cada sesión que ya se
  // está siguiendo. El mapa `active` sobrevive entre ciclos y nunca se
  // recalculaba, pero su dueño SÍ puede cambiar por fuera del watcher: la
  // bandeja Pending deja asignar a un juego una sesión de emulador TODAVÍA
  // VIVA (EMULADORES.md §5, badge LIVE). Sin este repaso, esa entrada se
  // quedaba con gameId null el resto de la partida y el juego no figuraba en
  // isGameRunning() — que es justo la guarda que impide RESTAURAR una partida
  // guardada encima del juego en marcha (PARTIDAS-GUARDADAS.md §10bis.3).
  //
  // La foto es la del PRINCIPIO del ciclo, así que una asignación hecha
  // mientras corría este ciclo se recoge en el siguiente (~5s). Lo que se abra
  // o se adopte más abajo ya nace con su gameId puesto, así que no hay hueco.
  // `undefined` (la sesión ya no está abierta) se deja como estaba: la cerró
  // otro y este mismo ciclo la sacará de `active`.
  //
  // Y suelta de `active` la sesión que ha DEJADO DE ESTAR VIVA sin haberla
  // cerrado nadie: su juego o su playthrough se borró en otro PC (la lápida
  // llega por sync) y `getOpenSessions` ya no la devuelve aunque su fila siga
  // sin `endedAt`. Soltarla es todo lo que hace falta: no se cierra nada (no es
  // de este ciclo decidir sobre una fila borrada) y, si el proceso sigue vivo y
  // el juego sigue siendo objetivo, la clave vuelve a quedar sin seguir y el
  // arranque de este mismo ciclo abre una sesión nueva. Una sesión CERRADA por
  // otro (el Stop manual, un hito terminal) NO se suelta: el juego sigue en
  // marcha y no se reabre sola, igual que antes. Devuelve si soltó alguna.
  private refreshAssignedGames(openSessions: OpenSession[]): boolean {
    if (this.active.size === 0) return false;

    const gameBySessionId = new Map(
      openSessions.map((session) => [session.sessionId, session.gameId]),
    );
    let released = false;
    for (const [key, activeSession] of this.active) {
      const gameId = gameBySessionId.get(activeSession.sessionId);
      if (gameId !== undefined) {
        // La bandeja dice el juego en cuanto la sesión del emulador es suya,
        // y vuelve al emulador si se desasigna (OVL-H5).
        if (gameId !== activeSession.gameId && key.startsWith('emu:')) {
          activeSession.emulatorTitle ??= activeSession.title;
          activeSession.title =
            (gameId === null ? null : this.gameTitleOf(gameId)) ?? activeSession.emulatorTitle;
        }
        activeSession.gameId = gameId;
        continue;
      }
      // Ausente de las abiertas: ¿cerrada por otro, o borrada? Solo la fila
      // sin `endedAt` que no sale es una lápida (liveSession(), F-11).
      let row: ReturnType<typeof readSessionRow>;
      try {
        row = readSessionRow(appCtx(), activeSession.sessionId);
      } catch {
        continue;
      }
      if (row !== undefined && row.endedAt !== null) continue;
      this.release(key);
      released = true;
      console.log(
        `[watcher] [info] sesion ${activeSession.sessionId} (${key}) borrada por fuera - la suelto, si el proceso sigue se abrira otra`,
      );
    }
    return released;
  }

  // Stop y Play otra vez con el juego todavía abierto (H-006, caso SEG-50).
  //
  // Tras el Stop, `active` se queda A PROPÓSITO con la sesión cerrada (ver
  // refreshAssignedGames): es lo que impide que el watcher reabra una sesión él
  // solo mientras el proceso viva (SEG-49). Pero esa misma entrada tapaba el
  // segundo Play: la clave seguía "seguida", así que la adopción del bucle de
  // arranques —que solo mira claves sin seguir— no veía nunca la sesión nueva.
  // No latía, el cierre del juego cerraba la VIEJA (ya cerrada: nada) y, pasada
  // la gracia, sweepUnseenWatchedSessions cerraba la nueva en su `startedAt`:
  // 0 s, y todo lo jugado tras el segundo Play perdido.
  //
  // La regla: si la sesión seguida ya no está abierta, el proceso sigue en
  // marcha y hay OTRA sesión abierta, que no es un cronómetro, para la misma
  // clave, esa pasa a ser la seguida. Sin sesión nueva no se hace nada —el
  // Stop sigue mandando—, y sin proceso tampoco: la entrada vieja la suelta la
  // sección de cierres y la nueva se adopta cuando su .exe aparezca, en vez de
  // cerrarla en el acto antes de que el juego haya llegado a arrancar.
  private adoptReplacementSessions(
    openSessions: OpenSession[],
    running: Map<string, RunningTarget>,
  ): void {
    if (this.active.size === 0) return;
    const openIds = new Set(openSessions.map((session) => session.sessionId));
    for (const [key, activeSession] of this.active) {
      if (openIds.has(activeSession.sessionId)) continue;
      const info = running.get(key);
      if (!info) continue;
      const replacement = openSessions.find(
        (session) => session.startedBy !== 'timer' && openSessionKey(session) === key,
      );
      if (!replacement) continue;
      this.track(
        key,
        {
          pid: info.pid,
          sessionId: replacement.sessionId,
          title: info.target.title,
          gameId: replacement.gameId,
        },
        replacement.startedAt,
        knownElapsedMs(replacement),
      );
      console.log(
        `[watcher] [adopt] "${info.target.title}" (pid ${info.pid}) -> sesion ${replacement.sessionId} (sustituye a ${activeSession.sessionId}, cerrada)`,
      );
    }
  }

  // V9-1. La sesión abierta de un objetivo que el watcher no sigue (la del
  // Play, que espera a ver el proceso para adoptarla) se cierra cuando la
  // lista trajo un proceso con el nombre de su .exe, sin ruta legible, y una
  // lista posterior ya no lo trae: el juego arrancó y se fue entre dos
  // vistazos. Se cierra con su aviso de sesión cerrada y su backup, como un
  // cierre seguido, y en la misma hora que uno (V10-1): la de la primera lista
  // que ya no lo traía (`vanishedEndOf`), no la de la última que sí, que se
  // quedaba corta todo lo que tardara el vistazo siguiente. Solo si la última
  // lista que lo traía es posterior al inicio de la sesión: un proceso visto
  // antes de que existiera no habla de ella. Lo que nunca salió en la lista (un
  // lanzador lento) sigue esperando la gracia de 120 s.
  private closeVanishedSessions(
    openSessions: OpenSession[],
    running: Map<string, RunningTarget>,
    vanished: readonly VanishedSighting[],
  ): boolean {
    let changed = false;
    for (const sighting of vanished) {
      const { key, lastListedAtMs } = sighting;
      if (running.has(key) || this.active.has(key)) continue;
      const session = openSessions.find(
        (open) => open.startedBy !== 'timer' && openSessionKey(open) === key,
      );
      if (!session || lastListedAtMs < session.startedAt.getTime()) continue;
      const closed = ownerClose(session.sessionId, new Date(vanishedEndOf(sighting)), 'if-open');
      if (!closed) continue;
      changed = true;
      this.releasedAt.set(key, Date.now());
      console.log(
        `[watcher] [stop] ${key} se fue antes de leer su ruta -> sesion ${session.sessionId} cerrada (${closed.durationSec ?? 0}s)`,
      );
      if (closed.iterationId !== null) {
        const info = getSessionClosedInfo(appCtx(), closed.id);
        if (info) notifySessionClosed(info);
      }
      if (session.gameId !== null) void scheduleSaveBackup(session.gameId);
    }
    return changed;
  }

  // Limpia los latidos locales que ya no sirven (queries/sessions/heartbeat.ts).
  // Una limpieza que falle no debe tumbar el ciclo del arranque.
  private pruneBeats(): void {
    try {
      pruneSessionBeats(appCtx());
    } catch (error) {
      console.error('[watcher] no se pudieron limpiar los latidos locales:', describeError(error));
    }
  }

  // Cuánto se espera a que aparezca el proceso de una sesión que el watcher no
  // abrió antes de darla por muerta. Generoso a propósito y ATADO al armado del
  // overlay: su gracia de Play son 90s (PLAY_ARM_GRACE_MS en overlay.ts) porque
  // con un lanzador de por medio —Steam, EA, Ubisoft— el .exe de verdad tarda
  // 20-40s en nacer, y a veces bastante más si toca compilar shaders. Cerrar
  // antes que esa gracia sería matar la sesión del juego que todavía está
  // arrancando, que es peor que el fallo que esto arregla.
  private static readonly UNSEEN_GRACE_MS = 120_000;

  // El agujero del guardián `reconciled`: la reconciliación solo corre en el
  // PRIMER ciclo y la adopción por ciclo solo mira claves que están en
  // `running`, así que una sesión abierta cuyo proceso no aparece NUNCA no la
  // cerraba nadie — el juego pintado LIVE en la biblioteca y sus horas sin
  // contar (durationSec null) hasta reiniciar Afterplay o pulsar Stop. Caso
  // real: pulsas Play, el .exe arranca y revienta antes del siguiente tick.
  //
  // La regla es MÁS ESTRECHA que la del arranque, y la diferencia es el punto
  // entero: aquí solo se cierran las sesiones de un objetivo QUE SE VIGILA (un
  // juego con executablePath, o un emulador). Un Play manual sobre un juego sin
  // .exe configurado —una consola, un juego que no se detecta— no tiene proceso
  // que buscar y NO se toca: matarlo a los 5 segundos es justo lo que el
  // guardián `reconciled` estaba protegiendo, y sigue protegido. Si hay .exe que
  // vigilar y en dos minutos no ha aparecido, o murió o nunca llegó a nacer.
  //
  // Lo que está en `active` no es asunto de aquí: de eso se encarga la sección
  // de "Cierres", que además canta el aviso de sesión cerrada y dispara el
  // backup. Una sesión que nunca llegó a verse en marcha no tiene ninguna de
  // las dos cosas que contar — se cierra en su último latido (que no lo hay:
  // `startedAt`, duración 0), sin diario que pedir ni partida guardada que
  // hubiera cambiado.
  //
  // closeSessionIfOpen y no closeSession, por lo mismo que el barrido de
  // cronómetros: entre la foto y este UPDATE la puede haber cerrado el Stop
  // manual o el pull del sync, y cantar un cierre ajeno sería mentir.
  private async sweepUnseenWatchedSessions(
    openSessions: OpenSession[],
    running: Map<string, RunningTarget>,
    targets: WatchTarget[],
  ): Promise<boolean> {
    const now = Date.now();
    const monoNow = this.monotonicNow();
    const watchedKeys = new Set(targets.map((target) => target.key));
    const unseenNow = new Map<string, number>();
    let changed = false;

    for (const session of openSessions) {
      // Los cronómetros no tienen proceso por definición (REMOTO.md §7): de
      // ellos se ocupa sweepStaleTimerSessions con su regla de frescura.
      if (session.startedBy === 'timer') continue;

      const key = openSessionKey(session);
      if (key === null || !watchedKeys.has(key)) continue;
      if (running.has(key) || this.active.has(key)) continue;

      // La gracia se cumple por la pared (lo que lleva abierta) O por el reloj
      // monótono (lo que lleva este barrido viéndola sin proceso). Solo con la
      // pared, una sesión con el reloj por detrás de su inicio (H-010: la hora
      // atrasada) no cumplía la gracia hasta que la pared lo alcanzara.
      const firstSeen = this.unseenSince.get(session.sessionId) ?? monoNow;
      unseenNow.set(session.sessionId, firstSeen);
      const graceByWall = now - session.startedAt.getTime() >= ProcessWatcher.UNSEEN_GRACE_MS;
      const graceByMono = monoNow - firstSeen >= ProcessWatcher.UNSEEN_GRACE_MS;
      if (!graceByWall && !graceByMono) continue;

      // En lo último que se sabe de ella y nunca antes de su inicio: la otra
      // mitad de por qué el barrido no recogía la sesión de H-010. Cerraba en
      // `lastHeartbeatAt`, que era un latido escrito con la hora atrasada,
      // anterior al inicio; la base no lo acepta, `closeSessionIfOpen`
      // devolvía null y aquí se pasaba de largo, en silencio, cada 5 s.
      const closed = ownerClose(session.sessionId, recoveryEndFor(session), 'if-open');
      if (!closed) continue;
      unseenNow.delete(session.sessionId);
      console.log(
        `[watcher] [info] sesion ${session.sessionId} (${key}) sin proceso a la vista - cerrada en su ultimo latido (${closed.durationSec ?? 0}s)`,
      );
      changed = true;
    }

    this.unseenSince = unseenNow;
    return changed;
  }

  // Fase 1 (barrido barato por nombre) + Fase 2 (verificación por ruta),
  // SPEC sección 7. Devuelve qué objetivos vigilados están corriendo ahora,
  // por clave ("game:12" / "emu:3").
  //
  // Fase 1: candidatos por el nombre del .exe vinculado y, para los juegos,
  // por el de los .exe de su carpeta (lo que un lanzador vinculado deja
  // corriendo, H-003). Barato porque ps-list solo da nombre, pid y padre de
  // todo el sistema. Fase 2: lo que hace falta saber de los candidatos (ruta
  // del EJECUTABLE, padre, nacimiento) en UNA consulta (processPaths.ts,
  // H-002/H-004/H-005) y la decisión en processMatch.ts y processFollow.ts.
  // Sin candidatos que consultar no se lanza nada: lo normal es que no haya
  // ningún juego abierto, y la Fase 2 cuesta un proceso de PowerShell.
  private async scan(targets: WatchTarget[]): Promise<Map<string, RunningTarget>> {
    if (targets.length === 0) return new Map();

    // En Linux la lista es propia: la de ps-list llama a todo juego de Windows
    // "wine64-preloader" (linuxProcesses.ts). En el resto, ps-list, que es ESM
    // puro y el main se empaqueta como CJS: import dinámico.
    const psList: () => Promise<ListedProcess[]> =
      process.platform === 'linux' ? listLinuxProcesses : (await import('ps-list')).default;
    const listed = await psList();
    // La hora de la lista: la de la última vez que se vio cada proceso (V9-1).
    const running = await this.tracker.scan(targets, listed, Date.now());
    this.vanishedNow.push(...this.tracker.takeVanished());
    // El relevo a medio ciclo (H-013, processFollow.ts): un lanzador vinculado
    // salió entre la lista y la consulta, y lo que abrió al salir no está en
    // esa lista. Sin esto, este ciclo cerraba la sesión y el siguiente abría
    // otra por el hijo. Se repite UNA vez con una lista nueva, y como mucho
    // una vez por pid: cuesta otra lista y, solo si trae algo que consultar,
    // otra consulta.
    if (!this.tracker.takeRelistRequest()) return onePerProcess(running);
    const relisted = await psList();
    const again = await this.tracker.scan(targets, relisted, Date.now());
    this.vanishedNow.push(...this.tracker.takeVanished());
    return onePerProcess(again);
  }

  // DESDE CUÁNDO se está jugando, para una sesión que el watcher va a abrir
  // (H-008). Hasta ahora era "cuando el watcher lo vio": entre 1 y 5 s tarde
  // en cada arranque normal, y todo lo jugado antes de abrir Afterplay se
  // perdía. Ahora es la hora de nacimiento del proceso (el más antiguo de los
  // que cuentan como el juego, processFollow.ts), pero sin inventar nada:
  //
  // - Si el proceso nació antes de algo que ya cortó la medida —la última
  //   sesión propia del juego en este PC (Quit, Stop, bloqueo, cierre), la
  //   última pausa o su vuelta, o la última vez que el watcher soltó esta
  //   clave— es el MISMO proceso que ya se midió o que se dejó de medir a
  //   propósito: se empieza al verlo, como siempre. Así, tras desbloquear la
  //   sesión nueva empieza al desbloquear, y tras un Stop lo que siga no
  //   cuenta aunque se reinicie Afterplay.
  // - Nunca más de MAX_BACKDATE_MS atrás.
  // - Si se va a fechar más de un ciclo atrás, ni antes del último arranque
  //   ni del último despertar de Windows (lo que el PC estuvo dormido con el
  //   juego abierto no se jugó). Si no se puede saber, queda el tope.
  //
  // El suelo de la última sesión y el del último evento de estado los vuelve
  // a aplicar startGameSession dentro de su transacción. undefined = ahora.
  // Solo para juegos: un emulador empieza cuando se ve, como siempre.
  private async sessionStartFor(key: string, info: RunningTarget): Promise<SessionStart> {
    const created = info.startedAtMs ?? null;
    const nowMs = Date.now();
    // SYN-H12: la hora de Node va atrasada (el reloj se acaba de adelantar).
    // El inicio es el nacimiento que da Windows, y ese es el "ahora" bueno.
    const fresh = freshWallFromBirth(created, nowMs);
    if (fresh !== null) {
      this.resumeFloor.delete(key);
      console.log(
        `[watcher] [reloj] "${info.target.title}" nacio ${Math.round((fresh - nowMs) / 1000)}s despues de la hora de este proceso: la hora del sistema se acaba de adelantar - la sesion empieza en su nacimiento`,
      );
      return { startedAt: new Date(fresh), now: new Date(fresh) };
    }
    return { startedAt: await this.backdatedStartFor(key, info, created, nowMs) };
  }

  private async backdatedStartFor(
    key: string,
    info: RunningTarget,
    created: number | null,
    nowMs: number,
  ): Promise<Date | undefined> {
    // El proceso siguió vivo con Afterplay cerrada y el PC durmió por medio
    // (sessionHandoff.ts): lo jugado desde que despertó sí cuenta, lo de
    // antes no. Una ejecución nacida después del despertar empieza al nacer.
    const floor = this.resumeFloor.get(key);
    if (floor !== undefined) {
      this.resumeFloor.delete(key);
      if (info.target.kind === 'game') {
        const start = Math.max(floor, created ?? floor, nowMs - MAX_BACKDATE_MS);
        return start < nowMs ? new Date(start) : undefined;
      }
    }
    if (info.target.kind !== 'game' || created === null) return undefined;
    if (created >= nowMs) return undefined;

    let lastEnd: number | null;
    try {
      lastEnd = latestOwnSessionEndForGame(appCtx(), info.target.refId)?.getTime() ?? null;
    } catch (error) {
      console.error(`[watcher] no se pudo leer la ultima sesion de ${key}:`, describeError(error));
      return undefined;
    }
    const alreadyMeasured = [lastEnd, this.pausedAt, this.resumedAt, this.releasedAt.get(key)];
    if (alreadyMeasured.some((floor) => floor != null && created < floor)) return undefined;

    let start = Math.max(created, nowMs - MAX_BACKDATE_MS);
    if (nowMs - start > POLL_INTERVAL_MS) {
      const { bootMs, wakeMs } = await this.resumeTimes().catch((): SystemResumeTimes => ({
        bootMs: null,
        wakeMs: null,
      }));
      start = Math.max(start, bootMs ?? 0, wakeMs ?? 0);
    }
    return start < nowMs ? new Date(start) : undefined;
  }

  // ¿Está corriendo AHORA este juego? Sale del mapa en memoria, sin escanear
  // procesos ni tocar la DB. Lo consume la guarda de restauración de partidas
  // guardadas vía watcher/runningGames.ts.
  //
  // Se recorre el mapa por VALOR en vez de buscar la clave "game:N", que era lo
  // que hacía antes: un juego emulado se sigue por el emulador ("emu:N", ver
  // openSessionKey), así que su clave nunca empieza por "game:" y esta guarda
  // —la que impide restaurar un backup encima del juego en marcha,
  // PARTIDAS-GUARDADAS.md §10bis.3— estaba SIEMPRE abierta para él: Chrono
  // Trigger corriendo bajo RetroArch dejaba restaurar por encima. El recorrido
  // es de un puñado de entradas (lo que estés jugando a la vez), no hay nada
  // que optimizar.
  isGameRunning(gameId: GameId): boolean {
    for (const session of this.active.values()) {
      if (session.gameId === gameId) return true;
    }
    return false;
  }

  // Qué JUEGOS están corriendo AHORA — los nativos y también los emulados con
  // su sesión ya asignada, por la misma razón que isGameRunning: quien decide
  // es el dueño de la sesión, no el prefijo de la clave. Mismo mapa en memoria,
  // sin escanear procesos ni tocar la DB. Un emulador sin juego asignado
  // (bandeja Pending) no aporta ningún id: se está jugando algo, pero todavía
  // no se sabe el qué.
  //
  // Lo consume el sondeo en vivo de logros de Steam (steam/livePoll.ts), que
  // filtra por steamAppId y por eso no se inmuta con un juego de consola, y el
  // conteo que arma el overlay (main/index.ts).
  getActiveGameIds(): GameId[] {
    const ids = new Set<GameId>();
    for (const session of this.active.values()) {
      if (session.gameId !== null) ids.add(session.gameId);
    }
    return Array.from(ids);
  }

  // Los juegos que pueden abrir el overlay: los de las sesiones que el
  // watcher sigue por el .exe DEL JUEGO. Una sesión de emulador queda fuera
  // aunque ya se haya asignado a un juego (OVL-H4): el overlay no se arma
  // sobre un emulador (§18, la misma regla que el botón Play en
  // ipc/sessions.ts), que al perder el foco se pausa y pierde los clics.
  getOverlayGameIds(): GameId[] {
    const ids = new Set<GameId>();
    for (const [key, session] of this.active) {
      if (!key.startsWith('emu:') && session.gameId !== null) ids.add(session.gameId);
    }
    return Array.from(ids);
  }

  // El título de un juego, para la bandeja (solo al cambiar de dueño).
  private gameTitleOf(gameId: GameId): string | null {
    try {
      return getGameById(appCtx(), gameId)?.title ?? null;
    } catch {
      return null;
    }
  }

  // ¿Hay ALGÚN emulador en marcha? Lo consume el sondeo en vivo de
  // RetroAchievements (ra/livePoll.ts): sin emulador no puede estar cayendo
  // ningún logro retro, y sondear en vacío sería ruido de red perpetuo.
  hasActiveEmulator(): boolean {
    for (const key of this.active.keys()) {
      if (key.startsWith('emu:')) return true;
    }
    return false;
  }

  private getActiveTitles(): string[] {
    return Array.from(this.active.values(), (session) => session.title);
  }
}

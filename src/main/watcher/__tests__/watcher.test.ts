import assert from 'node:assert/strict';
import { asc, eq } from 'drizzle-orm';
import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';
import { closeAppDbFixture, freshAppDb } from '../../db/v2/__tests__/appDbHarness';
import { currentChangeOrigin } from '../../lib/changeOrigin';
import {
  asOtherDevice,
  seedEmulator,
  seedGame,
  seedPlaythrough,
  seedSession,
  seedStateEvent,
  tombstoneOnly,
  type QueryFixture,
} from '../../db/v2/queries/common/__tests__/fixtures';
import { addStateEvent } from '../../db/v2/queries/playthroughs';
import { memoryHandoffStore, type HandoffStore } from '../sessionHandoff';
import { closeSession, stopSession } from '../../db/v2/queries/sessions';
import type { SessionId } from '../../../shared/entityIds';
import { assignSession } from '../../db/v2/queries/sessions/edit';
import {
  localSessionBeats,
  playthroughs,
  sessions as sessionsTable,
  stateEvents,
} from '../../db/v2/schema';
import type { StateEventType } from '../../db/v2/schema';
import type { SessionClosedEvent } from '../../../shared/types';

// EL CICLO DEL WATCHER, contra una lista de procesos de mentira y la BASE DE
// DATOS DE VERDAD (una base 2.0 en memoria, db/v2/__tests__/appDbHarness.ts).
//
// Por qué la base real y no dobles de las consultas: lo que hay que blindar
// aquí no son las llamadas, son las CONSECUENCIAS — que al arrancar un juego
// quede exactamente UNA sesión abierta y su playthrough en Playing, que al
// cerrarlo la duración salga medida y no inflada, que un cronómetro del móvil
// no acabe con dos sesiones vivas del mismo juego sumando las mismas horas dos
// veces. Todo eso es el estado que queda en las tablas, y un mock de las
// queries lo daría por bueno pase lo que pase.
//
// Lo único falso, aparte del reloj de la pantalla bloqueada, es EL SISTEMA:
// ps-list y la lectura de rutas de processPaths (los procesos),
// electron/powerMonitor (¿está la pantalla bloqueada?), el overlay y el
// disparador de backups. La decisión de la Fase 2 (processMatch.ts) es la de
// verdad, con el disco de verdad: lo que no existe no casa por identidad.
//
// El sondeo se llama A MANO, ciclo a ciclo (`cycle()`), en vez de arrancar el
// intervalo de 5s: así ningún test depende de cuánto tarde la máquina, y el
// orden "arranques -> cierres -> latido" se puede observar paso a paso.

// ── El sistema de mentira ─────────────────────────────────────────────────

type FakeProcess = {
  pid: number;
  // Tal cual lo escupe ps-list en Windows, con sus mayúsculas: el watcher las
  // baja a minúsculas para cruzarlas, y esa normalización es parte de lo que
  // se prueba aquí.
  name: string;
  // La ruta del EJECUTABLE que la Fase 2 sabe leer (processPaths). null = no
  // se pudo: juegos con anti-cheat que bloquean la introspección, un proceso
  // elevado, o un pid que murió entre la Fase 1 y la 2.
  path: string | null;
  // Quién lo lanzó (0 = nadie a la vista) y cuándo nació (null = no se sabe:
  // la sesión empieza al verlo, como antes de H-008).
  ppid?: number;
  createdAtMs?: number | null;
};

let systemProcesses: FakeProcess[] = [];
let screenLocked = false;
// Cada consulta de rutas que hizo el watcher, con los pids que pidió: en
// Windows cada una es un powershell.exe (H-005).
const pathQueries: number[][] = [];

mock.module('ps-list', {
  defaultExport: async (): Promise<{ pid: number; name: string; ppid: number }[]> =>
    systemProcesses.map((proc) => ({ pid: proc.pid, name: proc.name, ppid: proc.ppid ?? 0 })),
});

// Cuándo volvió Windows por última vez (H-008): lo que diga cada test.
let systemResume: { bootMs: number | null; wakeMs: number | null } = {
  bootMs: null,
  wakeMs: null,
};
let resumeQueries = 0;
// Lo que pasa en el sistema ENTRE la lista de procesos y la consulta de sus
// datos (H-013): en Windows son medio segundo de arranque de PowerShell, y ahí
// cabe que un lanzador abra el juego y se cierre. Se ejecuta una vez y se
// borra.
let betweenListAndQuery: (() => void) | null = null;

mock.module('../processPaths', {
  namedExports: {
    readProcessDetails: async (
      pids: readonly number[],
    ): Promise<
      Map<
        number,
        { path: string | null; parentPid: number | null; createdAtMs: number | null } | null
      >
    > => {
      const hook = betweenListAndQuery;
      betweenListAndQuery = null;
      hook?.();
      pathQueries.push([...pids]);
      return new Map(
        pids.map((pid) => {
          const proc = systemProcesses.find((candidate) => candidate.pid === pid);
          return [
            pid,
            proc
              ? {
                  path: proc.path,
                  parentPid: proc.ppid ? proc.ppid : null,
                  createdAtMs: proc.createdAtMs ?? null,
                }
              : null,
          ];
        }),
      );
    },
    readSystemResumeTimes: async (): Promise<{ bootMs: number | null; wakeMs: number | null }> => {
      resumeQueries += 1;
      return systemResume;
    },
  },
});

// getSystemIdleState es la ÚNICA fuente de "¿sigue bloqueada la pantalla?"
// (ver isScreenLocked en watcher.ts: se le pregunta al sistema en cada vuelta
// en vez de llevar la cuenta de los eventos de powerMonitor).
mock.module('electron', {
  namedExports: {
    powerMonitor: {
      getSystemIdleState: (): string => (screenLocked ? 'locked' : 'active'),
    },
  },
});

// El backup de partidas guardadas se dispara al cerrar sesión
// (PARTIDAS-GUARDADAS.md §10.2). Aquí solo se apunta A QUÉ JUEGO: con quién se
// dispara y con quién no es una regla del watcher, subirlo a R2 no.
const backupsScheduled: string[] = [];
mock.module('../../saves/sessionHook', {
  namedExports: {
    scheduleSaveBackup: (gameId: string): void => {
      backupsScheduled.push(gameId);
    },
  },
});

// El watcher canta cada arranque y cada cierre por consola. Correcto en la
// app, ruido de tres líneas por test aquí.
const realConsoleLog = console.log;
const realConsoleError = console.error;
console.log = (): void => {};
console.error = (): void => {};

// ── Los módulos reales, DESPUÉS de registrar los mocks ────────────────────

let ProcessWatcher: typeof import('../watcher').ProcessWatcher;
let vanishedEndOf: typeof import('../watcher').vanishedEndOf;

const closedEvents: SessionClosedEvent[] = [];

before(async () => {
  ({ ProcessWatcher, vanishedEndOf } = await import('../watcher'));
  const { setSessionClosedNotifier } = await import('../notifySession');
  // Por la misma puerta que usa main/index.ts: notifySession es puro
  // (lib/makeNotifier), así que no hace falta doblarlo.
  setSessionClosedNotifier((event) => closedEvents.push(event));
});

after(() => {
  closeAppDbFixture();
  console.log = realConsoleLog;
  console.error = realConsoleError;
});

// ── Fábricas del mundo ────────────────────────────────────────────────────

const EXE_CELESTE = 'C:\\Games\\Celeste\\Celeste.exe';
const EXE_HOLLOW = 'C:\\Games\\Hollow\\hollow_knight.exe';
const EXE_RETROARCH = 'C:\\Emu\\RetroArch\\retroarch.exe';

// "Arranca el juego": mete su proceso en la lista del sistema, con la ruta de
// ejecutable que la Fase 2 sabrá reconocer.
const launch = (
  pid: number,
  exePath: string,
  options: { readablePath?: boolean; ppid?: number; createdAtMs?: number | null } = {},
): void => {
  systemProcesses.push({
    pid,
    name: basename(exePath),
    path: options.readablePath === false ? null : exePath,
    ppid: options.ppid ?? 0,
    createdAtMs: options.createdAtMs ?? null,
  });
};

// "Cierra el juego".
const quit = (pid: number): void => {
  systemProcesses = systemProcesses.filter((proc) => proc.pid !== pid);
};

// La regla de frescura del §7.4 se mide contra el reloj del sistema (y la base
// del test usa ese mismo reloj, ver beforeEach), así que los cronómetros son
// los únicos casos que no pueden llevar fecha fija. El
// ancla se toma una vez, y las horas elegidas (1h / 26h) quedan lejísimos del
// borde de las 24h: ningún retraso de la máquina puede cambiar el veredicto, y
// las duraciones siguen saliendo exactas porque las dos fechas salen de aquí.
const ANCHOR_MS = Date.now();
const hoursAgo = (hours: number): Date => new Date(ANCHOR_MS - hours * 3_600_000);

// Los .exe de la carpeta de cada juego (gameFolders.ts), por carpeta
// normalizada: el índice de verdad lee el disco en segundo plano, y aquí cada
// test dice qué hay sin tocar el disco.
const folderExes = new Map<string, Map<string, string[]>>();
// Las carpetas que el watcher pidió releer (el .exe vinculado apareció).
const folderTouches: string[] = [];
const folderIndex = {
  get: (folder: string): Map<string, string[]> | null => folderExes.get(folder) ?? null,
  touch: (folder: string): void => {
    folderTouches.push(folder);
  },
};

// ── Estado por test ───────────────────────────────────────────────────────

let fx: QueryFixture;
let watcher: InstanceType<typeof ProcessWatcher>;
// Los avisos de cambio que la puerta de escritura confirmó, con el origen con
// el que se escribieron (lo que el main convierte en 'data:changed', §15.4).
const committed: { tables: readonly string[]; origin: string }[] = [];
let stopListening: (() => void) | null = null;
const trayUpdates: string[][] = [];

beforeEach(async () => {
  // Con el reloj del sistema: el watcher mide la gracia de arranque y el
  // abandono de los cronómetros contra Date.now(), y la base tiene que fechar
  // las sesiones que abre con ese mismo reloj.
  fx = freshAppDb({ realClock: true });
  systemProcesses = [];
  pathQueries.length = 0;
  screenLocked = false;
  committed.length = 0;
  stopListening?.();
  stopListening = fx.local.store.onChange((change) => {
    committed.push({ tables: change.tables, origin: currentChangeOrigin() });
  });
  trayUpdates.length = 0;
  closedEvents.length = 0;
  backupsScheduled.length = 0;
  folderExes.clear();
  folderTouches.length = 0;
  systemResume = { bootMs: null, wakeMs: null };
  resumeQueries = 0;
  betweenListAndQuery = null;
  watcher = new ProcessWatcher((titles) => trayUpdates.push(titles), { folderIndex });
});

// ── Utilidades ────────────────────────────────────────────────────────────

// El sondeo es privado y su intervalo real es de 5s. Los tests lo llaman tick
// a tick: cero temporizadores, cero esperas al azar.
type WatcherInternals = { poll: () => Promise<void>; polling: boolean };
const internals = (): WatcherInternals => watcher as unknown as WatcherInternals;
const cycle = (): Promise<void> => internals().poll();

const nextTick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 1));

const waitUntil = async (
  condition: () => boolean | Promise<boolean>,
  what: string,
): Promise<void> => {
  // Con performance.now y no con Date: los tests del reloj (H-009/H-010)
  // congelan Date, y una espera que no se cumpliera no acabaría nunca.
  const deadline = performance.now() + 5000;
  while (!(await condition())) {
    if (performance.now() > deadline) throw new Error(`timeout esperando: ${what}`);
    await nextTick();
  }
};

// pause() y resume() lanzan su trabajo con `void` (los llaman los oyentes de
// powerMonitor, que son síncronos). Se espera al resultado observable en vez
// de dormir un rato a ojo.
const pauseAndSettle = async (): Promise<void> => {
  watcher.pause();
  await waitUntil(async () => (await openSessions()).length === 0, 'la pausa cerró lo activo');
  await nextTick();
};

const resumeAndSettle = async (): Promise<void> => {
  watcher.resume();
  // poll() marca su cerrojo antes del primer await, así que si el ciclo llegó
  // a arrancar esto espera a que termine; y si el resume no despausó (pantalla
  // todavía bloqueada), no hay nada que esperar y sale en el acto.
  const deadline = performance.now() + 5000;
  while (internals().polling) {
    if (performance.now() > deadline) throw new Error('el ciclo lanzado por resume() no terminó');
    await nextTick();
  }
  await nextTick();
};

// Lo que se lee de una sesión. `iterationId` es el playthrough (el nombre de
// la 1.x se conserva para que los casos se lean igual que antes) y
// `lastHeartbeatAt` el latido local de este PC, o el último visto si no lo hay.
type SessionRow = {
  id: string;
  iterationId: string | null;
  emulatorId: string | null;
  startedAt: Date;
  endedAt: Date | null;
  durationSec: number | null;
  lastHeartbeatAt: Date | null;
  startedBy: 'watcher' | 'timer' | 'play';
};

// Orden de creación: los ids son UUIDv7.
const sessions = async (): Promise<SessionRow[]> =>
  fx.ctx.db
    .select({
      id: sessionsTable.id,
      iterationId: sessionsTable.playthroughId,
      emulatorId: sessionsTable.emulatorId,
      startedAt: sessionsTable.startedAt,
      endedAt: sessionsTable.endedAt,
      durationSec: sessionsTable.durationSec,
      beatAt: localSessionBeats.beatAt,
      lastSeenAt: sessionsTable.lastSeenAt,
      startedBy: sessionsTable.startedBy,
    })
    .from(sessionsTable)
    .leftJoin(localSessionBeats, eq(localSessionBeats.sessionId, sessionsTable.id))
    .orderBy(asc(sessionsTable.id))
    .all()
    .map(({ beatAt, lastSeenAt, ...row }) => ({ ...row, lastHeartbeatAt: beatAt ?? lastSeenAt }));

const openSessions = async (): Promise<SessionRow[]> =>
  (await sessions()).filter((session) => session.endedAt === null);

// El log de estado de un playthrough, en orden. Es donde se ve si el watcher
// dejó el juego en Playing — y si lo dejó DOS veces.
const stateLog = async (iterationId: string): Promise<string[]> =>
  fx.ctx.db
    .select({ type: stateEvents.type })
    .from(stateEvents)
    .where(eq(stateEvents.playthroughId, iterationId))
    .orderBy(asc(stateEvents.occurredAt), asc(stateEvents.id))
    .all()
    .map((row) => row.type);

const iterationIds = async (gameId: string): Promise<string[]> =>
  fx.ctx.db
    .select({ id: playthroughs.id })
    .from(playthroughs)
    .where(eq(playthroughs.gameId, gameId))
    .orderBy(asc(playthroughs.id))
    .all()
    .map((row) => row.id);

// Las fábricas del mundo, con la forma de las de la 1.x: un juego con su .exe
// instalado en ESTE PC, un playthrough, un evento, una sesión abierta.
const makeGame = async (options: {
  title: string;
  executablePath?: string;
  isEmulated?: boolean;
  planned?: boolean;
}): Promise<string> =>
  seedGame(fx.ctx, {
    title: options.title,
    isEmulated: options.isEmulated ?? false,
    planned: options.planned ?? false,
    ...(options.executablePath ? { install: { executablePath: options.executablePath } } : {}),
  });

const makeIteration = async (
  gameId: string,
  options: { label?: string; playedPlatform?: string } = {},
): Promise<string> =>
  seedPlaythrough(fx.ctx, {
    gameId,
    ...(options.label ? { customLabel: options.label } : {}),
    ...(options.playedPlatform ? { playedPlatform: options.playedPlatform } : {}),
  });

const makeStateEvent = async (
  playthroughId: string,
  type: StateEventType,
  occurredAt: string,
): Promise<string> =>
  seedStateEvent(fx.ctx, { playthroughId, type, occurredAt: new Date(occurredAt) });

const makeEmulator = async (options: { executablePath: string }): Promise<string> =>
  seedEmulator(fx.ctx, { name: 'RetroArch', executablePath: options.executablePath });

// Una sesión abierta de ESTE PC. `lastHeartbeatAt` es su último visto: el
// latido local (local_session_beats) solo lo escribe el watcher en marcha.
const makeOpenSession = async (
  playthroughId: string | null,
  startedAt: string,
  options: {
    lastHeartbeatAt?: Date;
    startedBy?: 'watcher' | 'play' | 'timer';
    emulatorId?: string;
  } = {},
): Promise<string> =>
  seedSession(fx.ctx, {
    playthroughId,
    emulatorId: options.emulatorId ?? null,
    startedAt: new Date(startedAt),
    endedAt: null,
    startedBy: options.startedBy ?? 'play',
    ...(options.lastHeartbeatAt ? { lastSeenAt: options.lastHeartbeatAt } : {}),
  });

// Un cronómetro del MÓVIL: otra máquina, que lo abrió y es su dueña (R-12).
const makePhoneTimer = async (
  playthroughId: string,
  startedAt: Date,
  lastSeenAt: Date,
): Promise<string> =>
  asOtherDevice(fx.ctx, { name: 'Móvil' }).seedSession({
    playthroughId,
    startedAt,
    endedAt: null,
    startedBy: 'timer',
    lastSeenAt,
  });

// Lo que hace un hito terminal (Beaten, Stop) con la sesión abierta: la cierra
// una persona, en ese instante.
const closeByMilestone = (sessionId: string, endedAt: Date): void => {
  assert.ok(closeSession(fx.ctx, sessionId, { endedAt, closedBy: 'user' }));
};

// ══ El ciclo: arranque, cierre y latido ═══════════════════════════════════

describe('un proceso vigilado que arranca', () => {
  it('abre una sesion, deja el playthrough en Playing y avisa a la ventana Y al HUD', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4100, EXE_CELESTE);

    await cycle();

    const rows = await sessions();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].endedAt, null);
    assert.equal(rows[0].startedBy, 'watcher');
    assert.equal(watcher.isGameRunning(gameId), true);
    assert.deepEqual(watcher.getActiveGameIds(), [gameId]);

    // Sin el 'started' el juego se quedaría pintado como "sin empezar"
    // mientras lo estás jugando: la sesión sola no cambia el estado.
    const [iterationId] = await iterationIds(gameId);
    assert.equal(rows[0].iterationId, iterationId);
    assert.deepEqual(await stateLog(iterationId), ['started']);

    // El aviso a la interfaz ya no lo manda el watcher: sale de la puerta de
    // escritura al confirmar, marcado con su origen (§15.4).
    assert.ok(
      committed.some((change) => change.origin === 'watcher' && change.tables.includes('sessions')),
      'la sesion se escribe con origen watcher',
    );
    assert.deepEqual(trayUpdates.at(-1), ['Celeste']);
  });

  it('no abre una segunda sesion en los ciclos siguientes mientras el proceso viva', async () => {
    // SPEC 4.5: como mucho UNA sesión abierta por juego. Dos sesiones vivas
    // del mismo juego son las mismas horas contadas dos veces.
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4101, EXE_CELESTE);

    await cycle();
    await cycle();
    await cycle();

    assert.equal((await sessions()).length, 1);
    const [iterationId] = await iterationIds(gameId);
    // Ni un 'started' de más: cada uno pinta un "Started" en el Journey y
    // mueve el ancla de las horas manuales.
    assert.deepEqual(await stateLog(iterationId), ['started']);
    assert.equal((await iterationIds(gameId)).length, 1);
  });

  it('retomar un juego ya terminado abre un playthrough NUEVO, y solo uno activo', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const finished = await makeIteration(gameId, { label: 'Playthrough 1' });
    await makeStateEvent(finished, 'started', '2026-01-01T10:00:00Z');
    await makeStateEvent(finished, 'completed', '2026-02-01T10:00:00Z');
    launch(4102, EXE_CELESTE);

    await cycle();

    const all = await iterationIds(gameId);
    assert.equal(all.length, 2);
    const [session] = await sessions();
    assert.equal(session.iterationId, all[1]);
    // El que estaba terminado sigue terminado: reactivarlo sería reescribir el
    // pasado, y dos playthroughs con 'started' de último evento romperían
    // "como mucho uno activo" (SPEC 4.5).
    assert.deepEqual(await stateLog(finished), ['started', 'completed']);
    assert.deepEqual(await stateLog(all[1]), ['started']);
  });
});

describe('un proceso vigilado que se cierra', () => {
  it('cierra su sesion con duracion medida, canta el aviso y dispara el backup', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4200, EXE_CELESTE);
    await cycle();
    quit(4200);

    await cycle();

    const [session] = await sessions();
    assert.notEqual(session.endedAt, null);
    // Nunca negativa, pase lo que pase con el reloj (computeDurationSec).
    assert.ok((session.durationSec ?? -1) >= 0);
    assert.equal(watcher.isGameRunning(gameId), false);
    assert.deepEqual(trayUpdates.at(-1), []);

    // El toast de "dónde lo dejé" y el backup salen del cierre, no de un
    // sondeo aparte: si el watcher deja de detectarlo, los dos desaparecen.
    assert.equal(closedEvents.length, 1);
    assert.equal(closedEvents[0].gameId, gameId);
    assert.equal(closedEvents[0].gameTitle, 'Celeste');
    assert.deepEqual(backupsScheduled, [gameId]);
  });

  it('no vuelve a cantar el aviso si la sesion ya la habia cerrado un hito terminal', async () => {
    // El caso real de closeSessionIfOpen: pulsas Beaten/Stop con el juego
    // TODAVÍA abierto (la sesión se cierra ahí). Horas después cierras el
    // juego de verdad y el watcher pasa por aquí: sin la guarda volvería a
    // cantar "sesión cerrada" con una sesión que terminó hace horas, y el
    // diario se pediría por segunda vez.
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4201, EXE_CELESTE);
    await cycle();

    const [live] = await sessions();
    const hito = new Date(live.startedAt.getTime() + 1000);
    closeByMilestone(live.id, hito);

    quit(4201);
    await cycle();

    const [session] = await sessions();
    // La hora de fin que puso el hito se respeta: no se pisa con "ahora".
    assert.equal(session.endedAt?.getTime(), hito.getTime());
    assert.equal(session.durationSec, 1);
    assert.deepEqual(closedEvents, []);
    assert.equal(watcher.isGameRunning(gameId), false);
    // El backup SÍ se dispara: la sesión estaba cerrada, pero la partida
    // guardada acaba de cambiar en disco al salir del juego.
    assert.deepEqual(backupsScheduled, [gameId]);
  });

  it('dos juegos a la vez se siguen por separado: cerrar uno no toca al otro', async () => {
    const celeste = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const hollow = await makeGame({ title: 'Hollow Knight', executablePath: EXE_HOLLOW });
    launch(4210, EXE_CELESTE);
    launch(4211, EXE_HOLLOW);

    await cycle();
    assert.deepEqual([...watcher.getActiveGameIds()].sort(), [celeste, hollow].sort());
    assert.deepEqual([...(trayUpdates.at(-1) ?? [])].sort(), ['Celeste', 'Hollow Knight']);

    quit(4210);
    await cycle();

    assert.deepEqual(watcher.getActiveGameIds(), [hollow]);
    assert.equal((await sessions()).length, 2);
    assert.equal((await openSessions()).length, 1);
    assert.deepEqual(backupsScheduled, [celeste]);
  });

  it('late en cada ciclo mientras vive, y deja de latir en cuanto se cierra', async () => {
    // El latido es lo único que salva las horas si la app muere de golpe: sin
    // él, la reconciliación del próximo arranque cerraría la sesión en su
    // startedAt y la partida entera valdría cero.
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4220, EXE_CELESTE);

    await cycle();
    const first = (await sessions())[0].lastHeartbeatAt;
    assert.notEqual(first, null);

    await cycle();
    const second = (await sessions())[0].lastHeartbeatAt;
    assert.ok((second?.getTime() ?? 0) >= (first?.getTime() ?? 0));

    quit(4220);
    await cycle();
    const third = (await sessions())[0].lastHeartbeatAt;
    assert.equal(third?.getTime(), second?.getTime());
  });
});

// ══ Adopción: sesiones abiertas que el watcher no abrió ═══════════════════

describe('adopcion de sesiones ajenas, ciclo a ciclo', () => {
  it('adopta la sesion que abrio el boton Play, para que su cierre se detecte alguna vez', async () => {
    // La cicatriz: startGameSession ve la sesión del botón Play y devuelve
    // null (no duplica), pero sin adoptarla nunca entra en `active` — y la
    // sección de cierres solo mira `active`. Resultado: había que esperar
    // SIEMPRE al botón Stop manual, aunque el juego llevara horas cerrado.
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);

    // Un ciclo en vacío primero: a partir de aquí la reconciliación del
    // arranque ya está hecha, así que lo que pase después es adopción por
    // ciclo y no el barrido del primer arranque.
    await cycle();

    const playSessionId = await makeOpenSession(iterationId, '2026-03-01T18:00:00Z');
    launch(4300, EXE_CELESTE);
    await cycle();

    assert.equal((await sessions()).length, 1, 'no se abre una segunda sesion');
    assert.equal((await sessions())[0].id, playSessionId);
    assert.equal(watcher.isGameRunning(gameId), true);

    quit(4300);
    await cycle();
    assert.notEqual((await sessions())[0].endedAt, null);
  });

  it('una sesion de emulador YA asignada se sigue por el emulador, pero su juego SI figura como en marcha', async () => {
    // EMULADORES.md §5 + openSessionKey: la bandeja Pending deja asignar una
    // sesión todavía viva (badge LIVE), y assignSession conserva el
    // emulatorId — así que la fila acaba con gameId Y emulatorId. Con gameId
    // primero, su clave pasaba a ser "game:X" mientras el objetivo vigilado
    // seguía siendo "emu:N": un juego emulado no tiene executablePath, así que
    // "game:X" NO EXISTE como objetivo, nadie la adoptaba, y el mismo ciclo
    // que la dejaba huérfana abría otra por el emulador.
    //
    // ARREGLADO (esto antes fijaba getActiveGameIds() === [] con el juego
    // vivo): que se SIGA por el emulador no puede significar que el juego no
    // esté en marcha. isGameRunning() leía el prefijo de la clave, así que para
    // un juego emulado devolvía false durante toda la partida — y es justo la
    // guarda que impide RESTAURAR una partida guardada encima de un juego
    // abierto (PARTIDAS-GUARDADAS.md §10bis.3). O sea: con Chrono Trigger
    // corriendo bajo RetroArch, la app te dejaba escribirle el backup por
    // debajo. Ahora quien contesta es el dueño de la sesión, no la clave.
    const gameId = await makeGame({ title: 'Chrono Trigger', isEmulated: true });
    const iterationId = await makeIteration(gameId, { playedPlatform: 'Emulated' });
    const emulatorId = await makeEmulator({ executablePath: EXE_RETROARCH });

    await cycle();

    const sessionId = await makeOpenSession(iterationId, '2026-03-02T20:00:00Z', {
      emulatorId,
    });
    launch(4310, EXE_RETROARCH);
    await cycle();

    assert.equal((await sessions()).length, 1, 'ni se duplica ni se queda huerfana');
    assert.equal((await sessions())[0].id, sessionId);
    assert.equal(watcher.hasActiveEmulator(), true);
    // El proceso vigilado sigue siendo el emulador (la clave es "emu:N"), pero
    // las dos preguntas que importan van por el juego.
    assert.equal(watcher.isGameRunning(gameId), true);
    assert.deepEqual(watcher.getActiveGameIds(), [gameId]);

    quit(4310);
    await cycle();

    assert.notEqual((await sessions())[0].endedAt, null);
    // La otra mitad de la cicatriz: la clave nunca empieza por "game:", así
    // que sin la rama que resuelve el juego desde la iteración este juego se
    // quedaba SIEMPRE sin backup automático.
    assert.deepEqual(backupsScheduled, [gameId]);
    assert.equal(closedEvents.length, 1);
    assert.equal(closedEvents[0].gameId, gameId);
    // Y al morir el emulador deja de estar en marcha, claro.
    assert.equal(watcher.isGameRunning(gameId), false);
    assert.deepEqual(watcher.getActiveGameIds(), []);
  });

  it('el backup de un juego emulado se dispara aunque un hito terminal ya hubiera cerrado la sesion', async () => {
    // El mismo caso que el test del juego nativo ("no vuelve a cantar el aviso
    // si la sesion ya la habia cerrado un hito terminal") por el otro objetivo
    // vigilado, y la regla tiene que ser LA MISMA: la partida guardada acaba de
    // cambiar en disco al salir del emulador, la haya cerrado quien la haya
    // cerrado. La rama del emulador exigia ademas que closeSessionIfOpen
    // devolviera fila, asi que pulsar Beaten/Dropped con RetroArch todavia
    // abierto —que cierra la sesion en ese instante— dejaba a ese juego SIN
    // backup automatico para siempre.
    const gameId = await makeGame({ title: 'Chrono Trigger', isEmulated: true });
    const iterationId = await makeIteration(gameId, { playedPlatform: 'Emulated' });
    const emulatorId = await makeEmulator({ executablePath: EXE_RETROARCH });

    await cycle();

    const sessionId = await makeOpenSession(iterationId, '2026-03-02T20:00:00Z', {
      emulatorId,
    });
    launch(4340, EXE_RETROARCH);
    await cycle();
    assert.equal(watcher.isGameRunning(gameId), true, 'la sesion asignada se adopta con su juego');

    // Beaten con el emulador vivo: el hito cierra la sesion abierta del
    // playthrough en ese mismo instante.
    closeByMilestone(sessionId, new Date('2026-03-02T22:00:00Z'));

    quit(4340);
    await cycle();

    assert.deepEqual(backupsScheduled, [gameId]);
    // El aviso de sesion cerrada SI se calla: ese ya lo dio el hito, y repetirlo
    // pediria el diario por segunda vez.
    assert.deepEqual(closedEvents, []);
    // Y la hora de fin que puso el hito se respeta.
    assert.equal((await sessions())[0].endedAt?.toISOString(), '2026-03-02T22:00:00.000Z');
  });

  it('asignar la sesion del emulador EN CALIENTE pone al juego en marcha en el ciclo siguiente', async () => {
    // El otro borde del mismo arreglo. La asignación llega por FUERA del
    // watcher (bandeja Pending, sesión con badge LIVE) y su mapa de sesiones
    // activas sobrevive entre ciclos sin recalcularse: la entrada nació sin
    // juego, cuando el emulador se detectó a secas. Sin volver a mirar quién es
    // su dueño en cada vuelta, ese juego se quedaba fuera de isGameRunning()
    // el resto de la partida aunque la fila de la DB ya dijera a quién
    // pertenece.
    const gameId = await makeGame({ title: 'Chrono Trigger', isEmulated: true });
    await makeEmulator({ executablePath: EXE_RETROARCH });
    launch(4330, EXE_RETROARCH);

    await cycle();
    const [pending] = await sessions();
    assert.equal(pending.iterationId, null, 'nace en la bandeja Pending, sin juego');
    assert.equal(watcher.isGameRunning(gameId), false);

    // assignSession de verdad: cuelga la sesión de un playthrough del juego y
    // CONSERVA el emulatorId (EMULADORES.md §5).
    assert.ok(assignSession(fx.ctx, pending.id, gameId));
    await cycle();

    assert.equal((await sessions()).length, 1, 'no se abre otra: se sigue la misma');
    assert.equal(watcher.isGameRunning(gameId), true);
    assert.deepEqual(watcher.getActiveGameIds(), [gameId]);
    // OVL-H4: aunque ya sea de un juego, se sigue por el emulador: el overlay
    // no se arma encima de él.
    assert.deepEqual(watcher.getOverlayGameIds(), []);
    // OVL-H5: la bandeja ya dice el juego, no el emulador.
    assert.deepEqual(trayUpdates.at(-1), ['Chrono Trigger']);
  });

  it('OVL-H4: un juego nativo sí arma el overlay', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4335, EXE_CELESTE);
    await cycle();
    assert.deepEqual(watcher.getOverlayGameIds(), [gameId]);
    quit(4335);
  });

  it('un emulador suelto abre una sesion sin juego (bandeja Pending) y no canta nada al cerrarse', async () => {
    const emulatorId = await makeEmulator({ executablePath: EXE_RETROARCH });
    launch(4320, EXE_RETROARCH);

    await cycle();

    const [session] = await sessions();
    assert.equal(session.iterationId, null);
    assert.equal(session.emulatorId, emulatorId);
    assert.equal(watcher.hasActiveEmulator(), true);
    assert.deepEqual(watcher.getActiveGameIds(), []);

    quit(4320);
    await cycle();

    assert.notEqual((await sessions())[0].endedAt, null);
    assert.equal(watcher.hasActiveEmulator(), false);
    // Sin juego no hay de qué hablar: el aviso saldría sin título y no hay
    // partida guardada que respaldar.
    assert.deepEqual(closedEvents, []);
    assert.deepEqual(backupsScheduled, []);
  });
});

// ══ Reconciliación del primer ciclo ═══════════════════════════════════════

describe('sesiones que quedaron abiertas de la ejecucion anterior', () => {
  it('se cierran en su ULTIMO LATIDO, sin sumar el hueco con la app apagada', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);
    await makeOpenSession(iterationId, '2026-01-10T18:00:00Z', {
      lastHeartbeatAt: new Date('2026-01-10T20:30:00Z'),
    });
    // Nada corriendo: la app se cerró de golpe (corte de luz) con el juego vivo.

    await cycle();

    const [session] = await sessions();
    assert.equal(session.endedAt?.toISOString(), '2026-01-10T20:30:00.000Z');
    // 2h30 de partida, no los meses que van hasta hoy.
    assert.equal(session.durationSec, 9000);
  });

  it('si nunca llegaron a latir se cierran en su arranque: cero, sin inventar horas', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);
    await makeOpenSession(iterationId, '2026-01-10T18:00:00Z');

    await cycle();

    const [session] = await sessions();
    assert.equal(session.endedAt?.toISOString(), '2026-01-10T18:00:00.000Z');
    assert.equal(session.durationSec, 0);
  });

  it('se ADOPTAN si su juego sigue corriendo, en vez de cerrarse a lo tonto', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);
    // A crash an hour ago (within the 12 h hand-off cap), the game still open.
    const sessionId = await makeOpenSession(iterationId, hoursAgo(3).toISOString(), {
      lastHeartbeatAt: hoursAgo(1),
    });
    launch(4400, EXE_CELESTE);

    await cycle();

    assert.equal((await openSessions()).length, 1, 'sigue viva');
    assert.equal((await sessions()).length, 1, 'y no se le abre otra al lado');
    assert.equal(watcher.isGameRunning(gameId), true);

    // Y ahora sí se cierra bien, cuando el proceso muere de verdad.
    quit(4400);
    await cycle();
    const [session] = await sessions();
    assert.equal(session.id, sessionId);
    assert.notEqual(session.endedAt, null);
  });

  // La "sesión sin dueño reconocible" de la 1.x (emulatorId a null tras borrar
  // el emulador) no existe en la 2.0: borrar deja lápida y la sesión de un
  // emulador o un playthrough borrado ya no es una sesión viva (liveSession),
  // así que el watcher ni la ve.

  it('un juego SIN .exe configurado conserva su sesion manual para siempre: no hay proceso que echar de menos', async () => {
    // La mitad BUENA del guardián `reconciled`, y sigue intacta: pulsar Play en
    // un juego sin .exe (una consola, un juego que no detectas) abre una sesión
    // que ningún proceso va a respaldar nunca. No es un objetivo vigilado, así
    // que el barrido por ciclo ni la mira — si la cerrara, la mataría a los
    // cinco segundos de empezar a jugar. Solo el Stop manual la cierra.
    const gameId = await makeGame({ title: 'Celeste' });
    const iterationId = await makeIteration(gameId);

    await cycle();
    await makeOpenSession(iterationId, '2026-03-01T18:00:00Z');
    await cycle();
    await cycle();

    assert.equal((await openSessions()).length, 1);
  });

  it('un juego CON .exe cuyo proceso no aparece nunca se cierra solo, sin esperar a reiniciar la app', async () => {
    // ARREGLADO (esto antes fijaba "pasado el primer ciclo ya NO se cierra
    // sola", sin distinguir de quién era la sesión). El guardián `reconciled`
    // cubría dos casos con una sola regla, y el segundo era un fallo: pulsas
    // Play en un juego CON executablePath, el .exe arranca y revienta antes del
    // siguiente tick (o lo cierras en dos segundos). Nadie la cerraba — la
    // reconciliación solo corre en el primer ciclo y la adopción solo mira lo
    // que está en `running` — así que quedaba con endedAt y durationSec null:
    // el juego pintado LIVE en la biblioteca y sus horas sin contar hasta
    // reiniciar Afterplay o pulsar Stop.
    //
    // Se cierra en su último latido, que no lo hay: `startedAt`. Duración cero,
    // que es la verdad de lo que se jugó.
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);

    await cycle();
    // Muy anterior a la gracia de dos minutos: el .exe tuvo tiempo de sobra.
    await makeOpenSession(iterationId, '2026-03-01T18:00:00Z');
    await cycle();

    const [session] = await sessions();
    assert.equal(session.endedAt?.toISOString(), '2026-03-01T18:00:00.000Z');
    assert.equal(session.durationSec, 0);
    assert.equal(watcher.isGameRunning(gameId), false);
    assert.ok(
      committed.some((change) => change.origin === 'watcher'),
      'la biblioteca tiene que repintarse',
    );
  });

  it('pero espera la gracia: un lanzador lento no pierde la sesion que acaba de abrir', async () => {
    // El borde contrario, y el que hace que el arreglo no sea peor que el
    // fallo. Con Steam/EA/Ubisoft de por medio el .exe de verdad tarda 20-40s
    // en nacer (y más si compila shaders): cerrar en el primer ciclo que no lo
    // ve mataría la sesión del juego que todavía está arrancando. La gracia son
    // dos minutos, atada a los 90s del armado del overlay.
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);

    await cycle();
    // Recién pulsado Play: la hora de ahora mismo, no una fija — lo que se
    // mide es el rato que lleva abierta contra el reloj real.
    await makeOpenSession(iterationId, new Date().toISOString());
    await cycle();
    await cycle();

    assert.equal((await openSessions()).length, 1, 'sigue viva mientras el lanzador trabaja');

    // Y cuando el .exe por fin sale, se adopta: la sesión es la misma.
    launch(4450, EXE_CELESTE);
    await cycle();
    assert.equal((await sessions()).length, 1);
    assert.equal(watcher.isGameRunning(gameId), true);
  });

  it('la sesion de un EMULADOR que no llego a verse tambien se cierra sola', async () => {
    // Mismo agujero por el otro objetivo vigilado: una sesión de emulador
    // (bandeja Pending) cuyo proceso ya no está. Aquí no hay Play manual que
    // proteger — un emulador SIEMPRE tiene .exe configurado, así que si no
    // aparece es que no está.
    const emulatorId = await makeEmulator({ executablePath: EXE_RETROARCH });
    await cycle();

    await makeOpenSession(null, '2026-03-01T18:00:00Z', {
      emulatorId,
      startedBy: 'watcher',
      lastHeartbeatAt: new Date('2026-03-01T19:00:00Z'),
    });
    await cycle();

    const [session] = await sessions();
    // En su último latido, no en "ahora": el tiempo que se sabe que se jugó.
    assert.equal(session.endedAt?.toISOString(), '2026-03-01T19:00:00.000Z');
    assert.equal(session.durationSec, 3600);
    // Nada que cantar: la sesión nunca llegó a seguirse, no hay diario que
    // pedir ni partida guardada que haya cambiado en disco.
    assert.deepEqual(closedEvents, []);
    assert.deepEqual(backupsScheduled, []);
  });
});

// ══ Cronómetros del móvil (REMOTO.md §7) ══════════════════════════════════

describe('cronometros del movil, que no tienen proceso que vigilar', () => {
  it('§7.3: uno fresco sobrevive a la reconciliacion del arranque aunque no haya proceso', async () => {
    // Sin la marca startedBy, reconcileOpenSessions no encontraba su proceso
    // (nunca lo habrá: es una Switch, o GeForce Now) y la cerraba en el acto
    // con endedAt = startedAt. Duración 0, cada vez que arrancabas la app.
    const gameId = await makeGame({ title: 'Tears of the Kingdom' });
    const iterationId = await makeIteration(gameId, { playedPlatform: 'Switch' });
    await makePhoneTimer(iterationId, hoursAgo(3), hoursAgo(1));

    await cycle();

    assert.equal((await openSessions()).length, 1);
  });

  it('§7.4 y R-12: uno sin latir 24h lo cierra su dueño, no este PC', async () => {
    // En la 1.x el PC barría los cronómetros abandonados del móvil, y como su
    // copia de Turso podía ir atrasada (PC suspendido mientras el móvil seguía
    // midiendo) hacía falta esperar a un pull reciente para no pisar horas
    // buenas. En la 2.0 eso lo resuelve la regla del dueño: una sesión solo la
    // cierra el dispositivo que la abrió, así que el PC ni lo intenta.
    const gameId = await makeGame({ title: 'Tears of the Kingdom' });
    const iterationId = await makeIteration(gameId, { playedPlatform: 'Switch' });
    await cycle();

    await makePhoneTimer(iterationId, hoursAgo(28), hoursAgo(26));
    await cycle();
    await cycle();

    const [session] = await sessions();
    assert.equal(session.endedAt, null, 'el cronometro del movil sigue abierto');
    assert.equal(session.durationSec, null);
  });

  it('§7.4: un cronometro PROPIO sin latir 24h se cierra en su ultimo latido, y no solo al arrancar', async () => {
    // El barrido corre en CADA ciclo a propósito: la app vive días en la
    // bandeja, así que con la regla solo en el arranque un cronómetro
    // olvidado por la noche se quedaba LIVE y sin horas hasta el siguiente
    // reinicio. Este cronómetro nace DESPUÉS del primer ciclo justamente para
    // demostrarlo.
    const gameId = await makeGame({ title: 'Tears of the Kingdom' });
    const iterationId = await makeIteration(gameId, { playedPlatform: 'Switch' });
    await cycle();

    await makeOpenSession(iterationId, hoursAgo(28).toISOString(), {
      startedBy: 'timer',
      lastHeartbeatAt: hoursAgo(26),
    });
    await cycle();

    const [session] = await sessions();
    assert.equal(session.endedAt?.getTime(), hoursAgo(26).getTime());
    // 28h - 26h: lo que se sabe que jugó, no las 28h hasta ahora.
    assert.equal(session.durationSec, 7200);
  });

  it('mientras el cronometro este fresco, su juego en marcha NO abre sesion propia', async () => {
    // REMOTO.md §7 + el bucle de arranques: el .exe está vivo pero su tiempo
    // lo lleva el móvil. Abrirle sesión propia serían dos sesiones vivas del
    // mismo juego, o sea las mismas horas contadas dos veces.
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);
    await cycle();

    const timerSessionId = await makePhoneTimer(iterationId, hoursAgo(2), hoursAgo(0.5));
    launch(4500, EXE_CELESTE);
    await cycle();
    await cycle();

    assert.equal((await sessions()).length, 1);
    assert.equal((await sessions())[0].id, timerSessionId);
    assert.equal((await sessions())[0].endedAt, null);
    // El precio, documentado y asumido: mientras mande el cronómetro el juego
    // NO figura como en marcha, así que la guarda de restaurar partidas y el
    // sondeo en vivo de logros de Steam no lo ven.
    assert.equal(watcher.isGameRunning(gameId), false);
    assert.deepEqual(watcher.getActiveGameIds(), []);

    // Y tampoco se adopta: si se adoptara, al morir el .exe se cerraría el
    // cronómetro con el startedAt del móvil — que puede ser de ayer.
    quit(4500);
    await cycle();
    assert.equal((await sessions())[0].endedAt, null, 'el cronometro sobrevive al .exe');
  });

  it('en cuanto se pone rancio, el MISMO ciclo le devuelve al juego su sesion propia', async () => {
    // La foto `openSessions` se toma ANTES del barrido de rancios, así que el
    // bucle de arranques vuelve a mirar la frescura por su cuenta: un
    // cronómetro rancio ya no retiene al juego, lo cierre quien lo cierre.
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);
    await cycle();

    const timerSessionId = await makeOpenSession(iterationId, hoursAgo(28).toISOString(), {
      startedBy: 'timer',
      lastHeartbeatAt: hoursAgo(26),
    });
    launch(4510, EXE_CELESTE);
    await cycle();

    const rows = await sessions();
    assert.equal(rows.length, 2);
    assert.equal(rows[0].id, timerSessionId);
    assert.equal(rows[0].endedAt?.getTime(), hoursAgo(26).getTime());
    assert.equal(rows[1].startedBy, 'watcher');
    assert.equal(rows[1].endedAt, null);
    // Mismo playthrough: el relevo no abre uno nuevo.
    assert.equal(rows[1].iterationId, iterationId);
    assert.equal(watcher.isGameRunning(gameId), true);
  });
});

// ══ Pausa por bloqueo de pantalla (SPEC-2 §7.2) ═══════════════════════════

describe('el tiempo con la pantalla bloqueada no es tiempo jugado', () => {
  it('bloquear cierra YA las sesiones activas, aunque el juego siga corriendo detras', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4600, EXE_CELESTE);
    await cycle();
    assert.equal(watcher.isGameRunning(gameId), true);

    // El proceso NO muere: te vas a comer y bloqueas con Win+L.
    screenLocked = true;
    await pauseAndSettle();

    assert.equal((await openSessions()).length, 0);
    assert.equal(watcher.isGameRunning(gameId), false);
    assert.deepEqual(trayUpdates.at(-1), []);
  });

  it('con el PC bloqueado el sondeo ni escanea: no se reabre nada a los 5 segundos', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4610, EXE_CELESTE);
    await cycle();
    screenLocked = true;
    await pauseAndSettle();

    await cycle();
    await cycle();

    assert.equal((await sessions()).length, 1, 'ninguna sesion nueva durante el bloqueo');
    assert.equal((await openSessions()).length, 0);
  });

  it('un resume con la pantalla TODAVIA bloqueada no despausa (Windows lo manda antes)', async () => {
    // La cicatriz gorda del §7.2: al despertar con contraseña, Windows manda
    // 'resume' ANTES que 'unlock-screen'. Con un solo booleano, ese primer
    // aviso despausaba con la pantalla aún bloqueada y el juego seguía sumando
    // todos los minutos que tardaras en teclear. Quien decide es poll(),
    // preguntándole al sistema si la pantalla sigue bloqueada.
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4620, EXE_CELESTE);
    await cycle();
    const closedId = (await sessions())[0].id;

    screenLocked = true;
    await pauseAndSettle();

    // Llega el 'resume' mientras la contraseña sigue sin teclear.
    await resumeAndSettle();
    assert.equal((await sessions()).length, 1, 'nada nuevo mientras la pantalla sigue bloqueada');

    // Se teclea. El tick normal de 5s recoge el desbloqueo él solo, aunque el
    // 'unlock-screen' se pierda o llegue tarde: la petición sobrevive.
    screenLocked = false;
    await cycle();

    const rows = await sessions();
    assert.equal(rows.length, 2);
    assert.notEqual(rows[1].id, closedId);
    assert.equal(rows[1].endedAt, null);
    // El rato bloqueado quedó FUERA: es un hueco entre dos sesiones, no
    // tiempo dentro de una.
    assert.ok(rows[1].startedAt.getTime() >= (rows[0].endedAt?.getTime() ?? 0));
  });

  it('una pausa invalida el ciclo EN VUELO, aunque un resume rapido lo despause por debajo', async () => {
    // La carrera: withDbAccess es un contador y no un mutex, asi que pause()
    // puede colarse en cualquiera de los awaits de poll(). El ciclo en vuelo
    // reanudaba con la foto de ANTES —`active` ya vaciado, la sesion ya
    // cerrada— y volvia a abrir una sesion nueva por el mismo juego, que se
    // quedaba viva durante todo el bloqueo: el rato con la pantalla bloqueada
    // contado como jugado, que es justo lo que la pausa existe para impedir
    // (SPEC-2 §7.2).
    //
    // Releer el booleano `paused` no bastaba, y por eso el ciclo lleva su
    // GENERACION: al despertar con contrasena Windows manda 'resume' antes que
    // 'unlock-screen', y ese resume despausa el booleano mientras el ciclo
    // viejo sigue en vuelo — se creia vigente otra vez.
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4640, EXE_CELESTE);
    await cycle();
    assert.equal((await openSessions()).length, 1);

    // El ciclo arranca y se queda en su primer await (la DB): a partir de aqui
    // todo lo que pase, pasa "a mitad de ciclo".
    const inflight = internals().poll();
    screenLocked = true;
    watcher.pause();
    // Sin esperar a que la pausa termine de cerrar: el resume llega pisandole
    // los talones, como el de Windows.
    screenLocked = false;
    watcher.resume();

    await inflight;
    await waitUntil(async () => (await openSessions()).length === 0, 'la pausa cerro lo activo');
    await nextTick();

    assert.equal(
      (await sessions()).length,
      1,
      'el ciclo caducado no abre ninguna sesion despues de la pausa',
    );
    assert.equal((await openSessions()).length, 0);
    assert.equal(watcher.isGameRunning(gameId), false);
  });

  it('resume() con la app apagandose no abre sesiones fantasma', async () => {
    // Los oyentes de powerMonitor siguen vivos durante el cierre de la app, y
    // un unlock/resume tardío llamaba a resume() -> poll() con la base
    // desmontándose. El ScanWatcher hermano ya se blindaba con este flag;
    // este no lo tenía.
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4630, EXE_CELESTE);
    await cycle();
    screenLocked = true;
    await pauseAndSettle();

    watcher.stop();
    screenLocked = false;
    await resumeAndSettle();
    await cycle();

    assert.equal((await sessions()).length, 1);
    assert.equal((await openSessions()).length, 0);
  });
});

// ══ Qué se vigila y qué no (barrido de dos fases, SPEC-2 §7.1) ════════════

describe('el barrido de dos fases descarta lo que no es', () => {
  it('un .exe con el mismo nombre desde otra carpeta no cuenta como el juego', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    // Mismo nombre de exe, otra ruta: otro programa. La Fase 1 lo propone y
    // la Fase 2 tiene que tirarlo.
    systemProcesses.push({ pid: 4700, name: 'celeste.exe', path: 'D:\\Otros\\celeste.exe' });

    await cycle();
    assert.deepEqual(await sessions(), []);
    assert.equal(watcher.isGameRunning(gameId), false);

    // Y el de verdad sí, con el impostor todavía en la lista: el cruce va por
    // nombre en minúsculas contra una ruta en minúsculas, y ps-list devuelve
    // el nombre tal cual lo tenga Windows.
    launch(4701, EXE_CELESTE);
    await cycle();
    assert.equal((await sessions()).length, 1);
    assert.equal(watcher.isGameRunning(gameId), true);
  });

  it('si no se puede leer la ruta del proceso, la Fase 2b no se inventa nada', async () => {
    // Fase 2b solo mira si el .exe CONCRETO configurado está bloqueado contra
    // escritura (EBUSY = proceso vivo). Aquí ese archivo no existe siquiera,
    // así que el error es ENOENT y no cuenta — igual que un EACCES por
    // permisos. Tratar cualquier fallo como señal daría falsos positivos
    // permanentes: un juego marcado "en marcha" para siempre.
    const gameId = await makeGame({
      title: 'Neverness to Everness',
      executablePath: 'C:\\Games\\NoExiste\\nte.exe',
    });
    launch(4710, 'C:\\Games\\NoExiste\\nte.exe', { readablePath: false });

    await cycle();

    assert.deepEqual(await sessions(), []);
    assert.equal(watcher.isGameRunning(gameId), false);
  });

  // H-004: la línea de órdenes ya no se mira. Un `D:\Otros\Celeste.exe
  // "C:\Games\Celeste\Celeste.exe"` contaba como el juego porque la ruta
  // vigilada aparecía entre sus ARGUMENTOS; lo que decide ahora es qué fichero
  // corre, y ese es otro.
  it('otro programa con el mismo nombre no cuenta aunque lleve la ruta del juego como argumento', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    systemProcesses.push({ pid: 4702, name: 'Celeste.exe', path: 'D:\\Otros\\Celeste.exe' });

    await cycle();

    assert.deepEqual(await sessions(), []);
    assert.equal(watcher.isGameRunning(gameId), false);
  });

  // H-002: lanzado como `.\Celeste.exe` o con barras normales, la línea de
  // órdenes no contenía la ruta configurada tal cual y el juego no se
  // detectaba nunca. La ruta del ejecutable se compara normalizada.
  it('casa por la ruta del ejecutable aunque llegue con barras normales y otras mayusculas', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    systemProcesses.push({
      pid: 4703,
      name: 'CELESTE.EXE',
      path: 'c:/GAMES/celeste/./CELESTE.EXE',
    });

    await cycle();

    assert.equal((await sessions()).length, 1);
    assert.equal(watcher.isGameRunning(gameId), true);
  });

  it('una ruta con acentos y kanji en otra unidad casa igual', async () => {
    const exe = 'E:\\Juegos\\Ñandú ゲーム\\Juego.exe';
    const gameId = await makeGame({ title: 'Ñandú', executablePath: exe });
    systemProcesses.push({
      pid: 4704,
      name: 'Juego.exe',
      path: 'e:\\JUEGOS\\ÑANDÚ ゲーム\\juego.exe',
    });

    await cycle();

    assert.equal(watcher.isGameRunning(gameId), true);
  });

  // Una unidad `subst`, un nombre corto 8.3 o una unión (junction) dan una
  // ruta que no se parece en nada a la configurada y es el MISMO fichero. Se
  // prueba con una unión de verdad en disco: crearla no pide permisos de
  // administrador, al contrario que un `subst` o un enlace simbólico.
  it('el mismo fichero por otra ruta (una union) casa por identidad del fichero', async () => {
    const root = mkdtempSync(join(tmpdir(), 'afterplay-watcher-test-'));
    const realDir = join(root, 'real');
    const linkDir = join(root, 'link');
    mkdirSync(realDir);
    writeFileSync(join(realDir, 'Lantern.exe'), '');
    symlinkSync(realDir, linkDir, 'junction');
    try {
      const gameId = await makeGame({
        title: 'Lantern',
        executablePath: join(realDir, 'Lantern.exe'),
      });
      systemProcesses.push({ pid: 4705, name: 'Lantern.exe', path: join(linkDir, 'Lantern.exe') });

      await cycle();

      assert.equal(watcher.isGameRunning(gameId), true);
    } finally {
      unlinkSync(linkDir);
      rmSync(root, { recursive: true, force: true });
    }
  });

  // H-005: cada candidato costaba su propio powershell.exe, en serie, y con
  // diez gemelos el ciclo pasaba de 5 s. Ahora va UNA consulta por ciclo con
  // todos los pids, y sin candidatos ninguna.
  it('con diez procesos del mismo nombre hace UNA consulta de rutas por ciclo', async () => {
    const real = 'C:\\Juegos\\Dos iguales A\\game.exe';
    const gameId = await makeGame({ title: 'Dos iguales', executablePath: real });
    for (let i = 0; i < 10; i += 1) launch(4740 + i, 'C:\\Juegos\\Dos iguales B\\game.exe');
    launch(4750, real);

    await cycle();

    assert.equal(pathQueries.length, 1);
    assert.equal(pathQueries[0].length, 11);
    assert.equal(watcher.isGameRunning(gameId), true);
    assert.equal((await sessions()).length, 1);
  });

  it('sin candidatos no consulta nada', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    systemProcesses.push({ pid: 4760, name: 'explorer.exe', path: 'C:\\Windows\\explorer.exe' });

    await cycle();
    await cycle();

    assert.deepEqual(pathQueries, []);
  });

  // H-012: lanzado como `C:\Juegos\LANTER~1\LANTER~1.EXE`, Windows lista el
  // proceso con el nombre corto y la Fase 1 no lo proponía. Si el disco genera
  // nombres 8.3, se usa el de verdad; si no, se imita con un enlace duro con
  // ese nombre junto al .exe: es el MISMO fichero (mismo índice), y crearlo no
  // pide permisos de administrador.
  it('un juego lanzado por su nombre corto 8.3 se detecta (H-012)', async () => {
    const root = mkdtempSync(join(tmpdir(), 'afterplay-watcher-test-'));
    const realExe = join(root, 'LanternHollow.exe');
    const shortExe = join(root, 'LANTER~1.EXE');
    writeFileSync(realExe, '');
    if (!existsSync(shortExe)) linkSync(realExe, shortExe);
    try {
      const gameId = await makeGame({ title: 'Lantern Hollow', executablePath: realExe });
      systemProcesses.push({ pid: 4770, name: 'LANTER~1.EXE', path: shortExe });

      await cycle();

      assert.equal(watcher.isGameRunning(gameId), true);
      assert.equal((await openSessions()).length, 1);

      // Y se cierra cuando se cierra, como cualquier otro.
      quit(4770);
      await cycle();
      assert.equal(watcher.isGameRunning(gameId), false);
      assert.equal((await openSessions()).length, 0);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('coste: un proceso con nombre corto que no es el juego se consulta una vez y ya', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    systemProcesses.push({ pid: 4780, name: 'PROGRA~1.EXE', path: 'C:\\Otros\\PROGRA~1.EXE' });

    await cycle();
    await cycle();
    await cycle();

    assert.deepEqual(pathQueries, [[4780]]);
    assert.deepEqual(await sessions(), []);
  });

  it('un juego de Plan to Play no se vigila aunque tenga .exe configurado', async () => {
    // Un juego planeado, por definición, todavía no lo juegas dentro de la
    // app: abrirle una sesión lo sacaría solo del Plan.
    await makeGame({ title: 'Silksong', planned: true, executablePath: EXE_CELESTE });
    launch(4720, EXE_CELESTE);

    await cycle();

    assert.deepEqual(await sessions(), []);
  });
});

// ══ Arranque: limpieza de latidos locales (§10.3) ═════════════════════════

describe('el arranque limpia los latidos locales que ya no sirven', () => {
  const beatRows = async (): Promise<string[]> =>
    fx.ctx.db
      .select({ sessionId: localSessionBeats.sessionId })
      .from(localSessionBeats)
      .orderBy(asc(localSessionBeats.sessionId))
      .all()
      .map((row) => row.sessionId);

  const insertBeat = (sessionId: string, beatAt: Date): void => {
    fx.ctx.db.insert(localSessionBeats).values({ sessionId, beatAt }).run();
  };

  it('la poda va DESPUES de reconciliar: el cierre aun usa el latido, y luego se borra', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);
    const crashed = await makeOpenSession(iterationId, '2026-01-10T18:00:00Z');
    insertBeat(crashed, new Date('2026-01-10T20:30:00Z'));
    // Un latido huérfano de una sesión que se cerró hace tiempo.
    const old = seedSession(fx.ctx, {
      playthroughId: iterationId,
      startedAt: new Date('2026-01-09T18:00:00Z'),
      endedAt: new Date('2026-01-09T19:00:00Z'),
      startedBy: 'watcher',
    });
    insertBeat(old, new Date('2026-01-09T19:00:00Z'));

    await cycle();

    const closed = (await sessions()).find((session) => session.id === crashed);
    // Si la poda hubiera ido antes, habría cerrado en `startedAt`.
    assert.equal(closed?.endedAt?.toISOString(), '2026-01-10T20:30:00.000Z');
    assert.deepEqual(await beatRows(), []);
  });

  it('no toca el latido de una sesion que sigue viva (adoptada)', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);
    // Within the 12 h hand-off cap: a crash an hour ago, the game still open.
    const live = await makeOpenSession(iterationId, hoursAgo(3).toISOString());
    insertBeat(live, hoursAgo(1));
    launch(4800, EXE_CELESTE);

    await cycle();

    assert.deepEqual(await beatRows(), [live]);
    assert.equal(watcher.isGameRunning(gameId), true);
  });

  it('solo una vez, en el primer ciclo', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    await cycle();
    const gameId = await makeGame({ title: 'Hollow Knight', executablePath: EXE_HOLLOW });
    const iterationId = await makeIteration(gameId);
    const closed = seedSession(fx.ctx, {
      playthroughId: iterationId,
      startedAt: new Date('2026-01-09T18:00:00Z'),
      endedAt: new Date('2026-01-09T19:00:00Z'),
      startedBy: 'watcher',
    });
    insertBeat(closed, new Date('2026-01-09T19:00:00Z'));

    await cycle();

    assert.deepEqual(await beatRows(), [closed]);
  });
});

// ══ Sesiones borradas por fuera mientras se siguen (F-11) ═════════════════

describe('una sesion seguida que se borra en otro PC', () => {
  it('se suelta, y si el proceso sigue vivo el ciclo siguiente abre una nueva', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4810, EXE_CELESTE);
    await cycle();
    const [first] = await sessions();
    // Llega la lápida por sync: la sesión sigue sin `endedAt` pero ya no vive.
    tombstoneOnly(fx.ctx, 'sessions', first.id);

    await cycle();

    const live = (await openSessions()).filter((session) => session.id !== first.id);
    assert.equal(live.length, 1);
    assert.equal(watcher.isGameRunning(gameId), true);
    // Lo ajeno no se toca: la fila borrada no se cierra desde aquí.
    assert.equal((await sessions()).find((s) => s.id === first.id)?.endedAt, null);
  });

  it('con el juego borrado tambien se suelta, sin cerrar nada ni lanzar backup', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4811, EXE_CELESTE);
    await cycle();
    const [first] = await sessions();
    backupsScheduled.length = 0;
    tombstoneOnly(fx.ctx, 'games', gameId);

    await cycle();

    assert.equal(watcher.isGameRunning(gameId), false);
    assert.deepEqual(watcher.getActiveGameIds(), []);
    const rows = await sessions();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].id, first.id);
    assert.equal(rows[0].endedAt, null);
    assert.deepEqual(backupsScheduled, []);
    assert.deepEqual(trayUpdates.at(-1), []);
  });

  it('una sesion CERRADA por otro (Stop manual) no se suelta: no se reabre sola', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4812, EXE_CELESTE);
    await cycle();
    const [first] = await sessions();
    closeByMilestone(first.id, new Date());

    await cycle();
    await cycle();

    assert.equal((await sessions()).length, 1);
    assert.equal(watcher.isGameRunning(gameId), true);
  });
});

// ══ Stop y Play otra vez con el juego todavía abierto (H-006) ═════════════

describe('Stop y Play otra vez con el juego abierto', () => {
  it('la sesion del segundo Play se adopta y se mide hasta que el juego se cierra', async () => {
    // El caso real (SEG-50): Play, 20 s, Stop sin cerrar el juego, Play otra
    // vez, 40 s y cerrar. `active` seguía apuntando a la sesión del primer
    // Play, ya cerrada: la clave no salía como "sin seguir", así que la nueva
    // no se adoptaba nunca, no latía, y al cerrar el juego el barrido de las
    // nunca vistas la cerraba en su `startedAt`: 0 s, y los 40 s perdidos.
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);
    await cycle();

    const first = await makeOpenSession(iterationId, new Date(Date.now() - 60_000).toISOString());
    launch(4830, EXE_CELESTE);
    await cycle();
    assert.equal(watcher.isGameRunning(gameId), true);

    // Stop con el juego abierto: el watcher NO reabre nada él solo (SEG-49).
    closeByMilestone(first, new Date(Date.now() - 41_000));
    await cycle();
    assert.deepEqual(await openSessions(), []);

    // Play otra vez: el botón abre su sesión. El siguiente ciclo la adopta.
    const second = await makeOpenSession(iterationId, new Date(Date.now() - 40_000).toISOString());
    await cycle();
    assert.equal(watcher.isGameRunning(gameId), true);
    assert.equal((await sessions()).length, 2, 'no se abre una tercera');

    quit(4830);
    await cycle();

    const closed = (await sessions()).find((session) => session.id === second);
    assert.notEqual(closed?.endedAt ?? null, null, 'el cierre del juego cierra la segunda');
    assert.ok(
      (closed?.durationSec ?? 0) >= 39,
      `la segunda mide sus ~40 s, no ${closed?.durationSec}`,
    );
    assert.equal(watcher.isGameRunning(gameId), false);
  });

  it('si el proceso ya no corre, la sesion del segundo Play espera a que aparezca', async () => {
    // Stop, cerrar el juego y Play otra vez dentro del mismo ciclo: la
    // entrada vieja de `active` no tiene proceso, así que adoptar la nueva
    // sería cerrarla en el acto, antes de que su .exe llegue a arrancar.
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);
    await cycle();
    const first = await makeOpenSession(iterationId, new Date(Date.now() - 60_000).toISOString());
    launch(4831, EXE_CELESTE);
    await cycle();

    closeByMilestone(first, new Date());
    quit(4831);
    const second = await makeOpenSession(iterationId, new Date().toISOString());
    await cycle();

    assert.equal((await sessions()).find((session) => session.id === second)?.endedAt, null);

    // Y en cuanto el juego vuelve a estar en marcha, se adopta.
    launch(4832, EXE_CELESTE);
    await cycle();
    assert.equal(watcher.isGameRunning(gameId), true);
    assert.equal((await sessions()).length, 2);
  });
});

// ══ Cierre por bloqueo: también programa el backup de partidas ════════════

describe('cerrar por bloqueo o suspension', () => {
  it('programa el backup de partidas igual que el cierre normal', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4820, EXE_CELESTE);
    await cycle();
    assert.deepEqual(backupsScheduled, []);

    screenLocked = true;
    await pauseAndSettle();

    assert.deepEqual(backupsScheduled, [gameId]);
  });

  it('un emulador sin juego asignado no programa nada', async () => {
    await makeEmulator({ executablePath: EXE_RETROARCH });
    launch(4821, EXE_RETROARCH);
    await cycle();

    screenLocked = true;
    await pauseAndSettle();

    assert.deepEqual(backupsScheduled, []);
  });
});

// ══ Sync rápido antes de crear un playthrough (§10.7) ═════════════════════

describe('el sync rapido antes de abrir la sesion de un juego', () => {
  const withSync = (syncBeforeCreate: (limitMs: number) => Promise<void>): void => {
    watcher = new ProcessWatcher((titles) => trayUpdates.push(titles), {
      syncBeforeCreate,
      folderIndex,
    });
  };

  it('se pide con tope de 3 s ANTES de abrir, y la sesion se abre al volver', async () => {
    const events: string[] = [];
    withSync(async (limitMs) => {
      events.push(`sync:${limitMs}:sesiones=${(await sessions()).length}`);
    });
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4830, EXE_CELESTE);

    await cycle();

    assert.deepEqual(events, ['sync:3000:sesiones=0']);
    assert.equal((await sessions()).length, 1);
  });

  it('no se pide si la sesion ya existia (la abrio Play): se adopta sin esperar', async () => {
    let calls = 0;
    withSync(async () => {
      calls += 1;
    });
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);
    await makeOpenSession(iterationId, new Date().toISOString());
    launch(4831, EXE_CELESTE);

    await cycle();

    assert.equal(calls, 0);
    assert.equal(watcher.isGameRunning(gameId), true);
  });

  it('no se pide para un emulador (no crea playthrough)', async () => {
    let calls = 0;
    withSync(async () => {
      calls += 1;
    });
    await makeEmulator({ executablePath: EXE_RETROARCH });
    launch(4832, EXE_RETROARCH);

    await cycle();

    assert.equal(calls, 0);
    assert.equal((await sessions()).length, 1);
  });

  it('con dos juegos arrancando a la vez se paga una sola vez por ciclo', async () => {
    let calls = 0;
    withSync(async () => {
      calls += 1;
    });
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    await makeGame({ title: 'Hollow Knight', executablePath: EXE_HOLLOW });
    launch(4833, EXE_CELESTE);
    launch(4834, EXE_HOLLOW);

    await cycle();

    assert.equal(calls, 1);
    assert.equal((await sessions()).length, 2);
  });

  it('mientras espera, otro ciclo no abre la misma sesion dos veces', async () => {
    let release: () => void = () => {};
    let calls = 0;
    withSync(
      () =>
        new Promise<void>((resolve) => {
          calls += 1;
          release = resolve;
        }),
    );
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4835, EXE_CELESTE);

    const first = cycle();
    await nextTick();
    // Es el tick de 5 s volviendo a pasar mientras el primero sigue esperando.
    await cycle();
    await cycle();
    assert.equal(calls, 1);
    assert.equal((await sessions()).length, 0);

    release();
    await first;

    assert.equal((await sessions()).length, 1);
    await cycle();
    assert.equal((await sessions()).length, 1);
  });

  it('si el PC se bloquea durante la espera, no se abre nada', async () => {
    let release: () => void = () => {};
    withSync(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4836, EXE_CELESTE);

    const first = cycle();
    await nextTick();
    screenLocked = true;
    watcher.pause();
    release();
    await first;

    assert.deepEqual(await sessions(), []);
  });

  it('si el sync falla, la sesion se abre igualmente', async () => {
    withSync(() => Promise.reject(new Error('sin red')));
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4837, EXE_CELESTE);

    await cycle();

    assert.equal((await sessions()).length, 1);
  });
});

// ══ Cierre ordenado de la app (§10.6, paso 1) ═════════════════════════════

describe('closeAllForQuit', () => {
  const closedByOf = (sessionId: string): string | null =>
    fx.ctx.db
      .select({ closedBy: sessionsTable.closedBy })
      .from(sessionsTable)
      .where(eq(sessionsTable.id, sessionId))
      .get()?.closedBy ?? null;

  it('cierra las seguidas Y las abiertas por Play que aun no se adoptaron, como owner', async () => {
    const celeste = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const hollow = await makeGame({ title: 'Hollow Knight', executablePath: EXE_HOLLOW });
    launch(4840, EXE_CELESTE);
    await cycle();
    // Play acaba de abrir esta y el watcher no ha tenido ciclo para adoptarla.
    const hollowIteration = await makeIteration(hollow);
    const fromPlay = await makeOpenSession(hollowIteration, '2026-01-10T18:00:00Z');
    // Después del arranque real de la sesión del watcher (que usa el reloj de pared).
    const at = new Date(Date.now() + 60_000);
    backupsScheduled.length = 0;

    const closed = watcher.closeAllForQuit(at);

    assert.equal(closed, 2);
    assert.equal((await openSessions()).length, 0);
    for (const session of await sessions()) {
      assert.equal(closedByOf(session.id), 'owner');
    }
    const play = (await sessions()).find((session) => session.id === fromPlay);
    assert.equal(play?.endedAt?.toISOString(), at.toISOString());
    assert.deepEqual([...backupsScheduled].sort(), [celeste, hollow].sort());
    assert.deepEqual(watcher.getActiveGameIds(), []);
  });

  it('no toca ni los cronometros ni lo de otro dispositivo', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);
    const timer = await makePhoneTimer(iterationId, new Date(), new Date());
    const otherPc = asOtherDevice(fx.ctx, { name: 'Otro PC' }).seedSession({
      playthroughId: iterationId,
      startedAt: new Date(),
      endedAt: null,
      startedBy: 'watcher',
    });

    assert.equal(watcher.closeAllForQuit(new Date()), 0);

    const open = (await openSessions()).map((session) => session.id);
    assert.deepEqual(open.sort(), [timer, otherPc].sort());
  });

  it('para el sondeo: con el juego aun corriendo no se reabre nada durante la espera', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(4841, EXE_CELESTE);
    await cycle();

    watcher.closeAllForQuit(new Date());
    await cycle();
    await cycle();

    assert.equal((await sessions()).length, 1);
    assert.equal((await openSessions()).length, 0);
  });

  it('sin sesiones abiertas devuelve 0 y no programa backups', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });

    assert.equal(watcher.closeAllForQuit(new Date()), 0);
    assert.deepEqual(backupsScheduled, []);
  });
});

// ══ Un lanzador vinculado: se sigue lo que arranca (H-003) ═════════════════

describe('un lanzador vinculado: cuenta lo que arranca desde la carpeta del juego', () => {
  // El banco de pruebas: Launcher.exe abre bin\Brassline-Win64.exe y se
  // cierra a los ~3 s. En la carpeta hay además un editor y un ayudante.
  const BRASS_DIR = 'C:\\Juegos\\Brassline';
  const LAUNCHER = `${BRASS_DIR}\\Launcher.exe`;
  const GAME = `${BRASS_DIR}\\bin\\Brassline-Win64.exe`;
  const WORKER = `${BRASS_DIR}\\bin\\Worker.exe`;
  const EDITOR = `${BRASS_DIR}\\Brassline-Editor.exe`;
  // Un proceso de fuera que vive todo el rato: el Explorador, una consola.
  const SHELL_PID = 100;

  beforeEach(() => {
    folderExes.set(
      'c:\\juegos\\brassline',
      new Map(
        [LAUNCHER, GAME, WORKER, EDITOR].map((path) => [
          basename(path).toLowerCase(),
          [path.toLowerCase()],
        ]),
      ),
    );
    launch(SHELL_PID, 'C:\\Windows\\explorer.exe', { createdAtMs: Date.now() - 3_600_000 });
  });

  const makeBrassline = (): Promise<string> =>
    makeGame({ title: 'Brassline', executablePath: LAUNCHER });

  it('lanzador visto vivo y el juego sigue tras cerrarse: UNA sesion, sin hueco', async () => {
    const gameId = await makeBrassline();
    launch(5000, LAUNCHER, { ppid: SHELL_PID });
    await cycle();
    const [first] = await openSessions();
    assert.ok(first);

    launch(5001, GAME, { ppid: 5000 });
    await cycle();
    quit(5000);
    await cycle();
    await cycle();

    const rows = await sessions();
    assert.equal(rows.length, 1, 'el relevo del lanzador al juego no cierra ni abre nada');
    assert.equal(rows[0].id, first.id);
    assert.equal(rows[0].endedAt, null);
    assert.equal(watcher.isGameRunning(gameId), true);

    // Se cierra cuando se cierra el ultimo proceso que cuenta.
    quit(5001);
    await cycle();
    const [closed] = await sessions();
    assert.notEqual(closed.endedAt, null);
    assert.equal(watcher.isGameRunning(gameId), false);
  });

  it('lanzador que nunca se llega a ver: el huerfano de la carpeta abre la sesion', async () => {
    const gameId = await makeBrassline();
    // Su padre (el lanzador, pid 5010) ya no esta en la lista.
    launch(5011, GAME, { ppid: 5010 });

    await cycle();

    assert.equal((await openSessions()).length, 1);
    assert.equal(watcher.isGameRunning(gameId), true);
    quit(5011);
    await cycle();
    assert.equal((await openSessions()).length, 0);
  });

  it('solo el editor, abierto desde un proceso vivo: ninguna sesion, ni cuando ese proceso se cierra', async () => {
    await makeBrassline();
    launch(5021, EDITOR, { ppid: SHELL_PID, createdAtMs: Date.now() - 1000 });

    await cycle();
    await cycle();
    assert.equal((await sessions()).length, 0);

    // La consola se cierra: el editor se queda huerfano, pero ya se juzgo.
    quit(SHELL_PID);
    await cycle();
    assert.equal((await sessions()).length, 0);
  });

  it('pid reutilizado: si el que tiene el pid del padre nacio despues que el hijo, el padre ya no esta', async () => {
    const gameId = await makeBrassline();
    const childBorn = Date.now() - 10_000;
    launch(5030, 'C:\\Windows\\notepad.exe', { createdAtMs: childBorn + 5_000 });
    launch(5031, GAME, { ppid: 5030, createdAtMs: childBorn });

    await cycle();

    assert.equal(watcher.isGameRunning(gameId), true);
  });

  it('pero si ese proceso nacio ANTES que el hijo, es su padre de verdad y es ajeno', async () => {
    const gameId = await makeBrassline();
    const childBorn = Date.now() - 10_000;
    launch(5035, 'C:\\Windows\\notepad.exe', { createdAtMs: childBorn - 5_000 });
    launch(5036, GAME, { ppid: 5035, createdAtMs: childBorn });

    await cycle();

    assert.equal(watcher.isGameRunning(gameId), false);
    assert.equal((await sessions()).length, 0);
  });

  it('un .exe con el mismo nombre fuera de la carpeta no cuenta', async () => {
    const gameId = await makeBrassline();
    launch(5041, 'C:\\Otros\\Brassline-Win64.exe', { ppid: 5040 });

    await cycle();

    assert.equal(watcher.isGameRunning(gameId), false);
    assert.equal((await sessions()).length, 0);
  });

  it('los nietos cuentan mientras sigan en la carpeta, en el mismo ciclo', async () => {
    const gameId = await makeBrassline();
    launch(5050, LAUNCHER, { ppid: SHELL_PID });
    // El nieto aparece en la lista ANTES que su padre: el orden no importa.
    launch(5052, WORKER, { ppid: 5051 });
    launch(5051, GAME, { ppid: 5050 });
    await cycle();
    quit(5050);
    quit(5051);

    await cycle();

    assert.equal(watcher.isGameRunning(gameId), true);
    assert.equal((await sessions()).length, 1);
  });

  it('lo que lanza el editor no cuenta aunque este en la carpeta', async () => {
    const gameId = await makeBrassline();
    launch(5060, EDITOR, { ppid: SHELL_PID });
    launch(5061, WORKER, { ppid: 5060 });

    await cycle();

    assert.equal(watcher.isGameRunning(gameId), false);
  });

  it('la carpeta se pide releer cuando aparece el lanzador, no en cada vuelta', async () => {
    await makeBrassline();
    launch(5090, LAUNCHER, { ppid: SHELL_PID });
    await cycle();
    await cycle();
    await cycle();
    assert.deepEqual(folderTouches, ['c:\\juegos\\brassline']);

    quit(5090);
    await cycle();
    launch(5091, LAUNCHER, { ppid: SHELL_PID });
    await cycle();
    assert.equal(folderTouches.length, 2);
  });

  it('un emulador no sigue a nadie', async () => {
    await makeEmulator({ executablePath: 'C:\\Emu\\RetroArch\\retroarch.exe' });
    folderExes.set('c:\\emu\\retroarch', new Map([['core.exe', ['c:\\emu\\retroarch\\core.exe']]]));
    launch(5070, 'C:\\Emu\\RetroArch\\core.exe', { ppid: 5069 });

    await cycle();

    assert.equal(watcher.hasActiveEmulator(), false);
  });

  it('coste: sin el juego abierto no se consulta nada, y un proceso de la carpeta se consulta una sola vez', async () => {
    await makeBrassline();
    await cycle();
    assert.deepEqual(pathQueries, [], 'nada que mirar: ningun powershell');

    // Un proceso que se llama como uno de la carpeta pero corre desde otra.
    launch(5081, 'C:\\Otros\\Worker.exe', { ppid: SHELL_PID });
    await cycle();
    await cycle();
    await cycle();
    assert.equal(pathQueries.length, 1, 'juzgado una vez, no se vuelve a consultar');

    // Con el juego en marcha solo por lo que lanzo el lanzador, tampoco.
    launch(5082, GAME, { ppid: 5080 });
    await cycle();
    const afterStart = pathQueries.length;
    await cycle();
    await cycle();
    assert.equal(pathQueries.length, afterStart);
    assert.equal((await openSessions()).length, 1);
  });

  // ── H-013: el lanzador lento abre el juego y se cierra en el mismo ciclo ──

  // El lanzador visto vivo un rato, con su sesión abierta.
  const launcherRunning = async (pid: number): Promise<{ sessionId: string; gameId: string }> => {
    const gameId = await makeBrassline();
    launch(pid, LAUNCHER, { ppid: SHELL_PID, createdAtMs: Date.now() - 40_000 });
    await cycle();
    await cycle();
    const [open] = await openSessions();
    assert.ok(open, 'el lanzador abre la sesion');
    return { sessionId: open.id, gameId };
  };

  // Lo que se espera después del relevo: la MISMA sesión, abierta, y ninguna
  // otra; y que siga así en los ciclos siguientes.
  const assertSameSessionContinues = async (sessionId: string, gameId: string): Promise<void> => {
    for (let i = 0; i < 2; i += 1) {
      const rows = await sessions();
      assert.equal(rows.length, 1, 'ni se cierra ni se abre otra');
      assert.equal(rows[0].id, sessionId);
      assert.equal(rows[0].endedAt, null);
      assert.equal(watcher.isGameRunning(gameId), true);
      await cycle();
    }
  };

  it('H-013: el lanzador sale entre la lista y la consulta, con el juego recien nacido: la sesion sigue', async () => {
    const { sessionId, gameId } = await launcherRunning(5100);
    // La lista del ciclo aún tiene al lanzador y no al juego; antes de que la
    // consulta llegue, el lanzador abre el juego y se cierra.
    betweenListAndQuery = (): void => {
      launch(5101, GAME, { ppid: 5100, createdAtMs: Date.now() });
      quit(5100);
    };

    await cycle();
    await assertSameSessionContinues(sessionId, gameId);
  });

  it('H-013: el juego aparece en el mismo ciclo en que el lanzador ya no esta: la sesion sigue', async () => {
    const { sessionId, gameId } = await launcherRunning(5110);
    quit(5110);
    launch(5111, GAME, { ppid: 5110, createdAtMs: Date.now() });

    await cycle();
    await assertSameSessionContinues(sessionId, gameId);
  });

  it('H-013: lanzador y juego en la lista, el lanzador muere antes de la consulta: la sesion sigue', async () => {
    const { sessionId, gameId } = await launcherRunning(5120);
    launch(5121, GAME, { ppid: 5120, createdAtMs: Date.now() });
    betweenListAndQuery = (): void => quit(5120);

    await cycle();
    await assertSameSessionContinues(sessionId, gameId);
  });

  it('H-013: sesion abierta por un seguidor (el lanzador nunca se vio) que releva a otro: la sesion sigue', async () => {
    const gameId = await makeBrassline();
    // Un primer proceso de la carpeta, huérfano: el lanzador ya no estaba.
    launch(5130, WORKER, { ppid: 5129, createdAtMs: Date.now() - 20_000 });
    await cycle();
    const [open] = await openSessions();
    assert.ok(open);

    // Abre el juego y se va entre la lista y la consulta.
    launch(5131, GAME, { ppid: 5130, createdAtMs: Date.now() });
    betweenListAndQuery = (): void => quit(5130);
    await cycle();
    await assertSameSessionContinues(open.id, gameId);

    // Y si el relevo cae entre dos ciclos, igual.
    launch(5132, WORKER, { ppid: 5131, createdAtMs: Date.now() });
    quit(5131);
    await cycle();
    await assertSameSessionContinues(open.id, gameId);
  });

  it('H-013: el lanzador sale entre la lista y la consulta sin abrir nada: se cierra en ese ciclo', async () => {
    const gameId = await makeBrassline();
    launch(5140, LAUNCHER, { ppid: SHELL_PID });
    await cycle();
    assert.equal((await openSessions()).length, 1);
    betweenListAndQuery = (): void => quit(5140);

    await cycle();

    assert.equal((await openSessions()).length, 0, 'no se alarga un ciclo');
    assert.equal(watcher.isGameRunning(gameId), false);
    // La lista repetida no trae nada que consultar: ningún PowerShell más.
    // (La primera trae también al padre del lanzador, que está en la carpeta.)
    assert.deepEqual(pathQueries, [[5140, SHELL_PID], [5140]]);
  });

  it('H-013: el relevo no adopta un editor abierto desde un proceso vivo', async () => {
    const gameId = await makeBrassline();
    launch(5150, LAUNCHER, { ppid: SHELL_PID });
    await cycle();
    assert.equal((await openSessions()).length, 1);
    // Mientras el lanzador sale, alguien abre el editor desde el Explorador.
    betweenListAndQuery = (): void => {
      quit(5150);
      launch(5151, EDITOR, { ppid: SHELL_PID, createdAtMs: Date.now() });
    };

    await cycle();
    await cycle();

    assert.equal((await openSessions()).length, 0);
    assert.equal((await sessions()).length, 1);
    assert.equal(watcher.isGameRunning(gameId), false);
  });
});

// ══ Lo jugado antes de que el watcher lo viera (H-008) ═════════════════════

describe('la sesion empieza cuando nacio el proceso, sin inventar tiempo', () => {
  // La hora de inicio que guardó la sesión abierta.
  const openStart = async (): Promise<number> => {
    const [open] = await openSessions();
    assert.ok(open, 'hay una sesion abierta');
    return open.startedAt.getTime();
  };

  it('un arranque normal visto 3 s tarde empieza cuando nacio el proceso', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const born = Date.now() - 3_000;
    launch(6000, EXE_CELESTE, { createdAtMs: born });

    await cycle();

    assert.equal(await openStart(), born);
    // Dentro de un ciclo no hace falta preguntarle nada a Windows.
    assert.equal(resumeQueries, 0);
    // El 'started' del playthrough comparte el instante con la sesion.
    const [open] = await openSessions();
    assert.ok(open.iterationId);
    const events = fx.ctx.db
      .select({ occurredAt: stateEvents.occurredAt })
      .from(stateEvents)
      .where(eq(stateEvents.playthroughId, open.iterationId))
      .all();
    assert.deepEqual(
      events.map((event) => event.occurredAt.getTime()),
      [born],
    );
  });

  it('un juego abierto 42 s antes que Afterplay cuenta esos 42 s', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const born = Date.now() - 42_000;
    systemResume = { bootMs: Date.now() - 3_600_000, wakeMs: null };
    launch(6010, EXE_CELESTE, { createdAtMs: born });

    await cycle();

    assert.equal(await openStart(), born);
    assert.equal(resumeQueries, 1);
  });

  it('ni antes del ultimo despertar de Windows', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const wake = Date.now() - 20_000;
    systemResume = { bootMs: Date.now() - 3_600_000, wakeMs: wake };
    launch(6020, EXE_CELESTE, { createdAtMs: Date.now() - 600_000 });

    await cycle();

    assert.equal(await openStart(), wake);
  });

  it('sin saber cuando volvio Windows, el tope son 12 horas', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(6030, EXE_CELESTE, { createdAtMs: Date.now() - 20 * 3_600_000 });

    const before = Date.now();
    await cycle();
    const after = Date.now();

    const start = await openStart();
    assert.ok(start >= before - 12 * 3_600_000 && start <= after - 12 * 3_600_000);
  });

  it('sin hora de nacimiento, empieza al verlo, como antes', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(6040, EXE_CELESTE);

    const before = Date.now();
    await cycle();

    assert.ok((await openStart()) >= before);
    assert.equal(resumeQueries, 0);
  });

  it('no pisa la ultima sesion del juego: un proceso que nacio despues empieza al nacer', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const playthroughId = await makeIteration(gameId);
    seedSession(fx.ctx, {
      playthroughId,
      startedAt: new Date(Date.now() - 600_000),
      endedAt: new Date(Date.now() - 60_000),
    });
    const born = Date.now() - 30_000;
    launch(6050, EXE_CELESTE, { createdAtMs: born });

    await cycle();

    assert.equal(await openStart(), born);
  });

  it('el mismo proceso que ya midio una sesion anterior (Quit, Stop) empieza al verlo', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const playthroughId = await makeIteration(gameId);
    seedSession(fx.ctx, {
      playthroughId,
      startedAt: new Date(Date.now() - 600_000),
      endedAt: new Date(Date.now() - 60_000),
      closedBy: 'user',
    });
    launch(6060, EXE_CELESTE, { createdAtMs: Date.now() - 300_000 });

    const before = Date.now();
    await cycle();

    assert.ok((await openStart()) >= before);
  });

  it('tras desbloquear, la sesion nueva empieza al desbloquear, no al nacer el proceso', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(6070, EXE_CELESTE, { createdAtMs: Date.now() - 30_000 });
    await cycle();
    screenLocked = true;
    await pauseAndSettle();

    const beforeUnlock = Date.now();
    screenLocked = false;
    await resumeAndSettle();

    const rows = await sessions();
    assert.equal(rows.length, 2);
    assert.ok(rows[1].startedAt.getTime() >= beforeUnlock);
    assert.ok(rows[0].endedAt);
    assert.ok(rows[1].startedAt.getTime() >= rows[0].endedAt.getTime());
  });

  it('con un lanzador, cuenta desde el proceso mas antiguo que sigue vivo', async () => {
    const dir = 'C:\\Juegos\\Brassline';
    folderExes.set(
      'c:\\juegos\\brassline',
      new Map([['brassline-win64.exe', ['c:\\juegos\\brassline\\bin\\brassline-win64.exe']]]),
    );
    await makeGame({ title: 'Brassline', executablePath: `${dir}\\Launcher.exe` });
    const born = Date.now() - 30_000;
    launch(6081, `${dir}\\bin\\Brassline-Win64.exe`, { ppid: 6080, createdAtMs: born });

    await cycle();

    assert.equal(await openStart(), born);
  });

  it('un emulador empieza al verlo, como siempre', async () => {
    await makeEmulator({ executablePath: EXE_RETROARCH });
    launch(6090, EXE_RETROARCH, { createdAtMs: Date.now() - 60_000 });

    const before = Date.now();
    await cycle();

    assert.ok((await openStart()) >= before);
  });
});

// ══ El reloj del sistema se mueve con un juego abierto (H-009, H-010) ═══════

describe('un salto del reloj del sistema no inventa ni pierde tiempo jugado', () => {
  // Dos relojes que se mueven por separado: el de pared (Date: el de la base y
  // el de `new Date()` en el watcher) y el monótono que se le inyecta al
  // watcher. Jugar es que avancen los dos; cambiar la hora es que salte solo
  // el de pared.
  let mono = 0;
  const play = (ms: number): void => {
    mono += ms;
    mock.timers.tick(ms);
  };
  const jumpWall = (ms: number): void => {
    mock.timers.setTime(Date.now() + ms);
  };
  const withMonotonicClock = (): void => {
    watcher = new ProcessWatcher((titles) => trayUpdates.push(titles), {
      folderIndex,
      monotonicNow: () => mono,
    });
  };
  // Lo que el watcher escribe por consola durante el test (está silenciada).
  let logged: string[] = [];

  beforeEach(() => {
    mono = 1_000_000;
    mock.timers.enable({ apis: ['Date'], now: Date.now() });
    withMonotonicClock();
    logged = [];
    console.log = (...args: unknown[]): void => {
      logged.push(args.map(String).join(' '));
    };
    console.error = (...args: unknown[]): void => {
      logged.push(`ERROR ${args.map(String).join(' ')}`);
    };
  });

  afterEach(() => {
    mock.timers.reset();
    console.log = (): void => {};
    console.error = (): void => {};
  });

  const onlySession = async (): Promise<SessionRow> => {
    const rows = await sessions();
    assert.equal(rows.length, 1, 'una sola sesion');
    return rows[0];
  };

  // Inicio + duración = fin, siempre, y la duración la jugada (± 1 s).
  const assertMeasured = (session: SessionRow, realSec: number): void => {
    assert.notEqual(session.endedAt, null, 'la sesion esta cerrada');
    assert.ok(
      Math.abs((session.durationSec ?? -1) - realSec) <= 1,
      `dura ${session.durationSec} s y se jugaron ${realSec} s`,
    );
    assert.equal(
      session.endedAt?.getTime(),
      session.startedAt.getTime() + (session.durationSec ?? 0) * 1000,
      'inicio + duracion = fin',
    );
  };

  it('H-009: adelantar el reloj 2 h a mitad de partida no suma esas 2 h', async () => {
    await makeGame({ title: 'Lantern Hollow', executablePath: EXE_CELESTE });
    launch(7000, EXE_CELESTE);
    await cycle();
    const startedAt = (await onlySession()).startedAt.getTime();

    play(40_000);
    await cycle();
    jumpWall(2 * 3_600_000);
    play(75_000);
    await cycle();
    // El latido tampoco se lleva el salto: es lo que usaría la recuperación.
    const beat = (await onlySession()).lastHeartbeatAt?.getTime() ?? 0;
    assert.ok(beat - startedAt <= 116_000, `el latido va ${beat - startedAt} ms tras el inicio`);

    play(2_000);
    quit(7000);
    await cycle();

    const session = await onlySession();
    assertMeasured(session, 117);
    // El inicio no se toca: lo que se corrige es el fin.
    assert.equal(session.startedAt.getTime(), startedAt);
  });

  it('H-010: atrasar el reloj 1 h y cerrar el juego cierra la sesion con lo jugado, y el registro no miente', async () => {
    const gameId = await makeGame({ title: 'Lantern Hollow', executablePath: EXE_CELESTE });
    launch(7010, EXE_CELESTE);
    await cycle();

    play(40_000);
    await cycle();
    jumpWall(-3_600_000);
    play(75_000);
    await cycle();
    play(2_000);
    quit(7010);
    await cycle();

    assert.deepEqual(await openSessions(), [], 'no queda ninguna sesion abierta');
    assertMeasured(await onlySession(), 117);
    assert.equal(watcher.isGameRunning(gameId), false);
    assert.equal(closedEvents.length, 1, 'el aviso de sesion cerrada sale');

    // Y sigue cerrada: ningún ciclo posterior la reabre ni la recalcula.
    play(200_000);
    await cycle();
    assertMeasured(await onlySession(), 117);
    const stops = logged.filter((line) => line.includes('[stop]'));
    assert.equal(stops.length, 1);
    assert.match(stops[0], /sesion \S+ cerrada/);
  });

  it('el registro dice "ya estaba cerrada" si la cerro un Stop, no que la ha cerrado el watcher', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(7020, EXE_CELESTE);
    await cycle();
    play(10_000);
    const [live] = await sessions();
    closeByMilestone(live.id, new Date());
    play(5_000);
    quit(7020);
    await cycle();

    const stops = logged.filter((line) => line.includes('[stop]'));
    assert.equal(stops.length, 1);
    assert.match(stops[0], /ya estaba cerrada/);
    assertMeasured(await onlySession(), 10);
  });

  // Lo que hace `sessions:close` (ipc/sessions.ts): el ahora de la sesión lo
  // pone el watcher si la sigue; si no, la pared.
  const stopLikeTheButton = (sessionId: string): ReturnType<typeof stopSession> =>
    stopSession(fx.ctx, sessionId, watcher.sessionNowFor(sessionId as SessionId) ?? new Date());

  it('Stop con el reloj atrasado 1 h cierra la sesion con lo jugado, y el watcher no la reabre', async () => {
    const gameId = await makeGame({ title: 'Lantern Hollow', executablePath: EXE_CELESTE });
    launch(7015, EXE_CELESTE);
    await cycle();

    play(40_000);
    await cycle();
    jumpWall(-3_600_000);
    play(77_000);
    const [live] = await sessions();
    const stopped = stopLikeTheButton(live.id);

    assert.equal(stopped?.closedBy, 'user');
    assert.deepEqual(await openSessions(), [], 'el Stop la deja cerrada');
    assertMeasured(await onlySession(), 117);

    // El juego sigue abierto: el watcher no abre otra él solo (SEG-49)...
    play(30_000);
    await cycle();
    assert.deepEqual(await openSessions(), []);
    assertMeasured(await onlySession(), 117);

    // ...y Play otra vez se adopta y se mide con su propio reloj (H-006).
    const iterationId = (await sessions())[0].iterationId;
    const second = await makeOpenSession(iterationId, new Date().toISOString());
    await cycle();
    assert.equal(watcher.isGameRunning(gameId), true);
    play(50_000);
    quit(7015);
    await cycle();
    const closed = (await sessions()).find((session) => session.id === second);
    assert.ok(closed);
    assertMeasured(closed, 50);
  });

  // Lo que hace `stateEvents:add` (ipc/stateEvents.ts) con un estado marcado
  // ahora desde el menú Status: el ahora de cada sesión lo pone el watcher.
  const markNowLikeTheMenu = (iterationId: string, type: 'completed' | 'dropped'): void => {
    addStateEvent(
      fx.ctx,
      { iterationId, type, occurredAt: 'now', datePrecision: 'datetime', note: null },
      { sessionNow: (sessionId) => watcher.sessionNowFor(sessionId as SessionId) },
    );
  };

  it('Beaten ahora con el reloj atrasado 1 h cierra con lo jugado; el watcher no la reabre ni avisa al salir', async () => {
    await makeGame({ title: 'Lantern Hollow', executablePath: EXE_CELESTE });
    launch(7017, EXE_CELESTE);
    await cycle();

    play(40_000);
    await cycle();
    jumpWall(-3_600_000);
    play(77_000);
    const [live] = await sessions();
    assert.ok(live.iterationId);
    markNowLikeTheMenu(live.iterationId, 'completed');

    assert.deepEqual(await openSessions(), [], 'el cambio de estado la deja cerrada');
    assertMeasured(await onlySession(), 117);
    // El hito no queda antes de su started: el juego se lee Beaten.
    assert.deepEqual(await stateLog(live.iterationId), ['started', 'completed']);

    // El juego sigue abierto: el watcher no abre otra él solo...
    play(30_000);
    await cycle();
    assert.deepEqual(await openSessions(), []);

    // ...y al salir no se recalcula ni se canta el aviso por segunda vez.
    quit(7017);
    await cycle();
    assertMeasured(await onlySession(), 117);
    assert.deepEqual(closedEvents, []);
  });

  it('Stop con el reloj adelantado 2 h no suma esas 2 h', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(7016, EXE_CELESTE);
    await cycle();
    play(20_000);
    jumpWall(2 * 3_600_000);
    play(5_000);
    const [live] = await sessions();
    stopLikeTheButton(live.id);

    assertMeasured(await onlySession(), 25);
  });

  it('la sesion de Play adoptada conserva lo que llevaba y no se lleva el salto', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);
    await cycle();
    await makeOpenSession(iterationId, new Date(Date.now() - 30_000).toISOString());
    launch(7030, EXE_CELESTE);
    await cycle();

    play(60_000);
    await cycle();
    jumpWall(2 * 3_600_000);
    play(10_000);
    quit(7030);
    await cycle();

    assertMeasured(await onlySession(), 100);
  });

  it('la sesion readoptada al arrancar conserva lo de antes del reinicio aunque el reloj vuelva atras', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);
    const sessionId = await makeOpenSession(
      iterationId,
      new Date(Date.now() - 600_000).toISOString(),
      { startedBy: 'watcher', lastHeartbeatAt: new Date(Date.now() - 5_000) },
    );
    launch(7040, EXE_CELESTE);
    await cycle();
    assert.equal(watcher.isGameRunning(gameId), true);

    play(60_000);
    await cycle();
    jumpWall(-3_600_000);
    play(5_000);
    quit(7040);
    await cycle();

    const session = await onlySession();
    assert.equal(session.id, sessionId);
    assertMeasured(session, 665);
  });

  // SYN-H12: la hora de Windows y la de Node no son la misma. Un ADELANTO del
  // reloj del sistema Node lo ve hasta un minuto tarde; un RETRASO, al momento.
  // La hora de Windows es la del nacimiento del proceso (`createdAtMs`); la de
  // Node, `Date` (aquí, la del mock).
  const ELEVEN_MIN = 11 * 60_000;

  it('SYN-H12: con el reloj recién adelantado 11 min y Node aún atrasado, la sesión empieza cuando nació el juego', async () => {
    await makeGame({ title: 'Glasswork', executablePath: EXE_CELESTE });
    // Windows ya va 11 min por delante de lo que cree Node.
    const born = Date.now() + ELEVEN_MIN;
    launch(7100, EXE_CELESTE, { createdAtMs: born });
    await cycle();
    assert.equal((await onlySession()).startedAt.getTime(), born, 'el inicio es su nacimiento');

    // Node se pone en hora a los 40 s; el juego se cierra a los 60.
    play(40_000);
    await cycle();
    jumpWall(ELEVEN_MIN);
    play(20_000);
    quit(7100);
    await cycle();

    const session = await onlySession();
    assertMeasured(session, 60);
    assert.equal(session.startedAt.getTime(), born, 'el inicio no se toca');
    assert.ok(logged.some((line) => line.includes('[reloj]') && line.includes('nacio')));
  });

  it('SYN-H12: si el juego se cierra antes de que Node se ponga en hora, cuenta lo jugado desde su nacimiento', async () => {
    await makeGame({ title: 'Glasswork', executablePath: EXE_CELESTE });
    const born = Date.now() + ELEVEN_MIN;
    launch(7110, EXE_CELESTE, { createdAtMs: born });
    await cycle();
    play(20_000);
    quit(7110);
    await cycle();

    const session = await onlySession();
    assertMeasured(session, 20);
    assert.equal(session.startedAt.getTime(), born);
    assert.equal(session.endedAt?.getTime(), born + 20_000, 'el fin, en la hora buena');
  });

  it('SYN-H12: con el reloj recién atrasado 11 min (Node lo sigue al momento), la sesión empieza al nacer y mide lo jugado', async () => {
    await makeGame({ title: 'Glasswork', executablePath: EXE_CELESTE });
    jumpWall(-ELEVEN_MIN);
    const born = Date.now();
    launch(7120, EXE_CELESTE, { createdAtMs: born });
    await cycle();
    assert.equal((await onlySession()).startedAt.getTime(), born);
    play(20_000);
    quit(7120);
    await cycle();

    const session = await onlySession();
    assertMeasured(session, 20);
    assert.equal(session.startedAt.getTime(), born);
  });

  it('SYN-H12: el reloj adelantado y atrasado 11 min con la sesión en marcha no mueve su inicio ni su duración', async () => {
    await makeGame({ title: 'Glasswork', executablePath: EXE_CELESTE });
    const born = Date.now();
    launch(7130, EXE_CELESTE, { createdAtMs: born });
    await cycle();
    play(30_000);
    await cycle();
    // Adelanto: Node lo ve un rato después.
    play(30_000);
    jumpWall(ELEVEN_MIN);
    play(20_000);
    await cycle();
    // Y vuelta atrás, que Node ve al momento.
    jumpWall(-ELEVEN_MIN);
    play(20_000);
    quit(7130);
    await cycle();

    const session = await onlySession();
    assertMeasured(session, 100);
    assert.equal(session.startedAt.getTime(), born);
  });

  it('una sesion fechada al nacer el proceso conserva ese tiempo y no se lleva el salto', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(7050, EXE_CELESTE, { createdAtMs: Date.now() - 300_000 });
    await cycle();

    play(60_000);
    await cycle();
    jumpWall(2 * 3_600_000);
    play(5_000);
    quit(7050);
    await cycle();

    assertMeasured(await onlySession(), 365);
  });

  it('cruzar la medianoche no cambia nada: la duracion es la jugada', async () => {
    mock.timers.setTime(new Date('2026-12-01T23:59:00Z').getTime());
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(7055, EXE_CELESTE);
    await cycle();
    play(120_000);
    quit(7055);
    await cycle();

    const session = await onlySession();
    assertMeasured(session, 120);
    assert.equal(session.endedAt?.toISOString(), '2026-12-02T00:01:00.000Z');
  });

  it('bloquear con el reloj atrasado cierra con lo jugado', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(7060, EXE_CELESTE);
    await cycle();
    play(30_000);
    jumpWall(-3_600_000);
    play(3_000);

    screenLocked = true;
    await pauseAndSettle();

    assertMeasured(await onlySession(), 33);
    assert.ok(logged.some((line) => /\[pause\].*cerrada/.test(line)));
  });

  it('salir de la app con el reloj adelantado cierra con lo jugado', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(7070, EXE_CELESTE);
    await cycle();
    play(50_000);
    jumpWall(2 * 3_600_000);
    play(5_000);

    assert.equal(watcher.closeAllForQuit(new Date()), 1);

    assertMeasured(await onlySession(), 55);
  });

  it('salir de la app con el reloj por detras de una sesion de Play no la deja abierta', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);
    await makeOpenSession(iterationId, new Date(Date.now() + 3_600_000).toISOString());

    assert.equal(watcher.closeAllForQuit(new Date()), 1);

    assert.deepEqual(await openSessions(), []);
    assertMeasured(await onlySession(), 0);
  });

  describe('la recuperacion tras un cierre brusco, por el latido', () => {
    // La app muere con el juego abierto: queda la fila abierta y su latido. El
    // arranque siguiente (otro watcher, otro reloj monótono) la cierra ahí.
    const crashAndRestart = async (): Promise<void> => {
      mono += 10_000_000;
      withMonotonicClock();
      await cycle();
    };

    it('con el reloj adelantado 2 h durante la partida, no se recuperan 2 h de mas', async () => {
      await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
      launch(7100, EXE_CELESTE);
      await cycle();
      play(40_000);
      await cycle();
      jumpWall(2 * 3_600_000);
      play(20_000);
      await cycle();

      quit(7100);
      play(600_000);
      await crashAndRestart();

      assertMeasured(await onlySession(), 60);
    });

    it('con el reloj atrasado 1 h durante la partida, se cierra igual con lo jugado', async () => {
      await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
      launch(7110, EXE_CELESTE);
      await cycle();
      play(40_000);
      await cycle();
      jumpWall(-3_600_000);
      play(20_000);
      await cycle();

      quit(7110);
      play(600_000);
      await crashAndRestart();

      assert.deepEqual(await openSessions(), []);
      assertMeasured(await onlySession(), 60);
    });

    it('un latido viejo anterior al inicio (de antes del arreglo) no deja la sesion abierta para siempre', async () => {
      const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
      const iterationId = await makeIteration(gameId);
      const startedAt = Date.now() - 600_000;
      const sessionId = await makeOpenSession(iterationId, new Date(startedAt).toISOString(), {
        startedBy: 'watcher',
        lastHeartbeatAt: new Date(startedAt + 40_000),
      });
      fx.ctx.db
        .insert(localSessionBeats)
        .values({ sessionId, beatAt: new Date(startedAt - 3_600_000 + 117_000) })
        .run();

      await cycle();

      assert.deepEqual(await openSessions(), []);
      // Lo último que se sabe con certeza: la señal de vida de antes del salto.
      assertMeasured(await onlySession(), 40);
      assert.ok(!logged.some((line) => line.startsWith('ERROR')), logged.join('\n'));
    });
  });

  describe('el barrido de las nunca vistas (por que no recogia la sesion de H-010)', () => {
    it('con el reloj por detras del inicio, la cierra pasada la gracia en tiempo real', async () => {
      const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
      const iterationId = await makeIteration(gameId);
      await cycle();
      // Abierta, sin proceso, con el reloj una hora por detrás de su inicio.
      await makeOpenSession(iterationId, new Date(Date.now() + 3_600_000).toISOString());
      await cycle();
      assert.equal((await openSessions()).length, 1, 'dentro de la gracia sigue abierta');

      play(121_000);
      await cycle();

      assert.deepEqual(await openSessions(), []);
      assertMeasured(await onlySession(), 0);
    });

    it('con el reloj ya devuelto, un latido anterior al inicio no la deja abierta', async () => {
      // El caso de SEG-79: latidos escritos con el reloj atrasado, y el reloj
      // ya otra vez por delante del inicio.
      const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
      const iterationId = await makeIteration(gameId);
      await cycle();
      const startedAt = Date.now() - 7 * 60_000;
      const sessionId = await makeOpenSession(iterationId, new Date(startedAt).toISOString(), {
        startedBy: 'watcher',
        lastHeartbeatAt: new Date(startedAt + 40_000),
      });
      fx.ctx.db
        .insert(localSessionBeats)
        .values({ sessionId, beatAt: new Date(startedAt - 3_600_000 + 117_000) })
        .run();

      await cycle();

      assert.deepEqual(await openSessions(), []);
      assertMeasured(await onlySession(), 40);
    });
  });
});

// ══ BIB-H13: el Play pide que se mire pronto ══════════════════════════════
describe('el Play pide vistazos pronto (BIB-H13, V9-1)', () => {
  // Los vistazos son temporizadores: se adelantan con el reloj falso de
  // node:test (solo setTimeout), y se espera al ciclo con setImmediate, que
  // ese reloj no toca.
  const settle = async (): Promise<void> => {
    const deadline = performance.now() + 5000;
    await new Promise((resolve) => setImmediate(resolve));
    while (internals().polling) {
      if (performance.now() > deadline) throw new Error('el vistazo no termino');
      await new Promise((resolve) => setImmediate(resolve));
    }
    await new Promise((resolve) => setImmediate(resolve));
  };

  const playSession = async (): Promise<{ gameId: string; sessionId: string }> => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);
    // El primer ciclo es el de la reconciliación del arranque.
    await cycle();
    const sessionId = await makeOpenSession(iterationId, new Date().toISOString(), {
      startedBy: 'play',
    });
    return { gameId, sessionId };
  };

  afterEach(() => {
    mock.timers.reset();
    watcher.stop();
  });

  it('un juego que vive 2 s tras Play se cierra en el vistazo siguiente, sin esperar la gracia', async () => {
    const { gameId } = await playSession();
    mock.timers.enable({ apis: ['setTimeout'] });
    launch(4700, EXE_CELESTE);
    watcher.nudgeAfterPlay();

    // A los 1,5 s: el proceso está y la sesión del Play se adopta.
    mock.timers.tick(1_500);
    await settle();
    assert.equal(watcher.isGameRunning(gameId), true, 'adoptada en el primer vistazo');
    assert.equal((await openSessions()).length, 1);

    // Se cierra limpio a los 2 s; el vistazo de los 4 s lo ve y la cierra.
    quit(4700);
    mock.timers.tick(2_500);
    await settle();
    assert.deepEqual(await openSessions(), [], 'cerrada en el vistazo siguiente');
    assert.equal(watcher.isGameRunning(gameId), false);
    const [row] = await sessions();
    assert.equal(row.startedBy, 'play');
    assert.notEqual(row.durationSec, null);
    // Cerrada por el seguimiento (con su aviso de sesión cerrada), no por el
    // barrido de las nunca vistas, que no avisa.
    assert.equal(closedEvents.length, 1);
  });

  it('un lanzador lento (el juego aparece a los 40 s) sigue igual: los vistazos no la cierran', async () => {
    const { gameId, sessionId } = await playSession();
    mock.timers.enable({ apis: ['setTimeout'] });
    watcher.nudgeAfterPlay();
    mock.timers.tick(1_500);
    await settle();
    mock.timers.tick(2_500);
    await settle();
    mock.timers.reset();
    assert.equal((await openSessions()).length, 1, 'sin proceso todavía, sigue abierta');

    // A los 40 s aparece el juego de verdad: la sesión del Play se adopta.
    launch(4701, EXE_CELESTE);
    await cycle();
    assert.equal(watcher.isGameRunning(gameId), true);
    assert.equal((await openSessions())[0].id, sessionId);
    quit(4701);
    await cycle();
    assert.deepEqual(await openSessions(), []);
  });

  // V9-1: en una máquina virtual la consulta de datos tarda hasta 2 s. El
  // juego sale en la lista y, cuando llegan sus datos, ya no está: sin ruta
  // nada lo probaba y la sesión del Play esperaba la gracia de 120 s.
  const playStartedAgo = async (ms: number): Promise<{ gameId: string; sessionId: string }> => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);
    await cycle();
    const sessionId = await makeOpenSession(iterationId, new Date(Date.now() - ms).toISOString(), {
      startedBy: 'play',
    });
    return { gameId, sessionId };
  };

  it('listado y desaparecido antes de leer su ruta: se cierra en el vistazo siguiente con lo que vivio (V9-1)', async () => {
    // La sesión del Play empezó hace 2 s; el juego sale en la lista de este
    // vistazo y se va mientras se consultan sus datos.
    const { gameId } = await playStartedAgo(2_000);
    mock.timers.enable({ apis: ['setTimeout'] });
    launch(4710, EXE_CELESTE);
    betweenListAndQuery = (): void => quit(4710);
    watcher.nudgeAfterPlay();

    mock.timers.tick(500);
    await settle();
    assert.equal(watcher.isGameRunning(gameId), false, 'sin ruta no se adopta');
    assert.equal((await openSessions()).length, 1);

    // El vistazo siguiente ya no lo ve en la lista: cerrada, con unos 2 s.
    mock.timers.tick(1_000);
    await settle();
    assert.deepEqual(await openSessions(), [], 'cerrada en el vistazo siguiente');
    const [row] = await sessions();
    assert.ok(
      row.durationSec !== null && row.durationSec >= 1 && row.durationSec <= 3,
      `duracion ${row.durationSec}`,
    );
    assert.equal(closedEvents.length, 1, 'con su aviso de sesion cerrada');
  });

  it('la hora de cierre de un desaparecido es la de la primera lista sin él, acotada (V10-1)', () => {
    // El caso del banco: visto a los 0,5 s, el vistazo siguiente aplazado a
    // los 2,5 s por una consulta lenta; el juego salió a los 2,05 s. Antes se
    // cerraba a los 0,5 s (1 s de sesión); ahora a los 2,5 s, como un cierre seguido.
    assert.equal(vanishedEndOf({ lastListedAtMs: 500, goneAtMs: 2_500 }), 2_500);
    // Un hueco mayor que un sondeo (el PC se suspendió): solo se sabe lo visto.
    assert.equal(vanishedEndOf({ lastListedAtMs: 500, goneAtMs: 60_000 }), 500);
    // Un reloj que va hacia atrás no alarga nada.
    assert.equal(vanishedEndOf({ lastListedAtMs: 500, goneAtMs: 400 }), 500);
  });

  it('un proceso del mismo nombre con su ruta legible en otra carpeta no cuenta (V9-1)', async () => {
    const { sessionId } = await playStartedAgo(2_000);
    mock.timers.enable({ apis: ['setTimeout'] });
    launch(4711, 'D:\\Other\\Celeste.exe');
    watcher.nudgeAfterPlay();
    mock.timers.tick(500);
    await settle();
    quit(4711);
    mock.timers.tick(1_000);
    await settle();
    mock.timers.tick(1_500);
    await settle();
    const open = await openSessions();
    assert.equal(open.length, 1, 'sigue abierta: aquel no era el juego');
    assert.equal(open[0]?.id, sessionId);
  });

  it('un proceso visto antes de que empezara la sesion no la cierra (V9-1)', async () => {
    const gameId = await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const iterationId = await makeIteration(gameId);
    await cycle();
    // Listado sin ruta legible y vivo (la consulta no lo encuentra)...
    launch(4712, EXE_CELESTE);
    betweenListAndQuery = (): void => quit(4712);
    await cycle();
    // ...y la sesión se abre después.
    await makeOpenSession(iterationId, new Date(Date.now() + 1_000).toISOString(), {
      startedBy: 'play',
    });
    await cycle();
    assert.equal((await openSessions()).length, 1);
  });

  it('un vistazo que cae en mitad de un ciclo se repite al acabar, sin solaparse', async () => {
    await playSession();
    launch(4702, EXE_CELESTE);
    const before = pathQueries.length;
    const inflight = internals().poll();
    assert.equal(internals().polling, true);
    (watcher as unknown as { pollSoon: () => void }).pollSoon();
    await inflight;
    await settle();
    // Dos ciclos (el que corría y el repetido), uno detrás de otro.
    assert.equal(pathQueries.length - before, 2);
  });
});

// ══ Afterplay closed while a game is timed (decision of 2026-12-02) ════════
//
// Quit closes the session at the time of quitting and notes which run of the
// game it was (pid + process creation time, sessionHandoff.ts). When Afterplay
// starts again and THAT run is still alive, the same row is reopened and the
// session covers the gap; otherwise it stays ended where it was.
describe('Afterplay closed and reopened while the game keeps running', () => {
  let mono = 0;
  let uptime = 0;
  let handoff: HandoffStore;
  // Afterplay open or closed, the game keeps running: every clock moves.
  const pass = (ms: number): void => {
    mono += ms;
    uptime += ms;
    mock.timers.tick(ms);
  };
  const startAfterplay = (): void => {
    watcher = new ProcessWatcher((titles) => trayUpdates.push(titles), {
      folderIndex,
      monotonicNow: () => mono,
      handoff,
      uptimeMs: () => uptime,
    });
  };
  const quitAfterplay = (): Date => {
    const at = new Date();
    watcher.closeAllForQuit(at);
    return at;
  };
  const closedByOf = (sessionId: string): string | null =>
    fx.ctx.db
      .select({ closedBy: sessionsTable.closedBy })
      .from(sessionsTable)
      .where(eq(sessionsTable.id, sessionId))
      .get()?.closedBy ?? null;

  beforeEach(() => {
    mono = 1_000_000;
    uptime = 50_000_000;
    handoff = memoryHandoffStore();
    mock.timers.enable({ apis: ['Date'], now: Date.now() });
    startAfterplay();
  });

  afterEach(() => {
    mock.timers.reset();
  });

  // The game launched a second before Afterplay saw it, played 10 minutes,
  // then Afterplay quits.
  const playThenQuit = async (pid: number): Promise<{ born: number; quitAt: Date }> => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const born = Date.now() - 1_000;
    launch(pid, EXE_CELESTE, { createdAtMs: born });
    await cycle();
    pass(10 * 60_000);
    await cycle();
    const quitAt = quitAfterplay();
    assert.deepEqual(await openSessions(), [], 'quitting closes it now');
    return { born, quitAt };
  };

  it('same process still running: ONE continuous session that covers the gap', async () => {
    const { born, quitAt } = await playThenQuit(9100);
    const [closed] = await sessions();
    assert.equal(closed.endedAt?.getTime(), quitAt.getTime());

    pass(20 * 60_000);
    startAfterplay();
    await cycle();

    const [reopened, ...others] = await sessions();
    assert.deepEqual(others, [], 'no second session');
    assert.equal(reopened.id, closed.id, 'the same row');
    assert.equal(reopened.endedAt, null, 'timing again');
    assert.equal(closedByOf(reopened.id), null);

    pass(5 * 60_000);
    quit(9100);
    await cycle();

    const [final] = await sessions();
    assert.equal(final.startedAt.getTime(), born);
    // 1 s before it was seen + 10 min + 20 min closed + 5 min.
    assert.equal(final.durationSec, 1 + 35 * 60);
    assert.equal(closedByOf(final.id), 'owner');
  });

  it('process gone: the session stays ended at the time of quitting', async () => {
    const { quitAt } = await playThenQuit(9110);
    quit(9110);
    pass(20 * 60_000);
    startAfterplay();
    await cycle();

    const rows = await sessions();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].endedAt?.getTime(), quitAt.getTime());
    assert.equal(rows[0].durationSec, 1 + 10 * 60);
  });

  it('a different run (same exe and even the same pid, new creation time): old ended, new from its birth', async () => {
    const { quitAt } = await playThenQuit(9120);
    quit(9120);
    pass(15 * 60_000);
    const reborn = Date.now();
    launch(9120, EXE_CELESTE, { createdAtMs: reborn });
    pass(5 * 60_000);
    startAfterplay();
    await cycle();

    const [old, fresh] = await sessions();
    assert.equal(old.endedAt?.getTime(), quitAt.getTime(), 'old one untouched');
    assert.ok(fresh, 'a new session for the new run');
    assert.equal(fresh.endedAt, null);
    // The existing backdating rule: it started when the process was born.
    assert.equal(fresh.startedAt.getTime(), reborn);
  });

  it('an explicit Stop before quitting stays ended: reopening never resurrects it', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(9130, EXE_CELESTE, { createdAtMs: Date.now() - 1_000 });
    await cycle();
    pass(10 * 60_000);
    const [open] = await openSessions();
    const stoppedAt = new Date();
    assert.ok(stopSession(fx.ctx, open.id, stoppedAt));
    pass(60_000);
    quitAfterplay();
    pass(20 * 60_000);
    const restartedAt = Date.now();
    startAfterplay();
    await cycle();

    const [stopped, ...after] = await sessions();
    assert.equal(stopped.endedAt?.getTime(), stoppedAt.getTime());
    assert.equal(closedByOf(stopped.id), 'user');
    // Whatever follows starts no earlier than this start of Afterplay: the
    // gap after a Stop never counts.
    for (const session of after) assert.ok(session.startedAt.getTime() >= restartedAt);
  });

  it('a gap longer than the 12 h cap is not bridged', async () => {
    const { quitAt } = await playThenQuit(9140);
    pass(13 * 3_600_000);
    const restartedAt = Date.now();
    startAfterplay();
    await cycle();

    const [old, fresh] = await sessions();
    assert.equal(old.endedAt?.getTime(), quitAt.getTime());
    // The same process keeps running, so it is timed again from now on.
    assert.equal(fresh?.startedAt.getTime(), restartedAt);
  });

  it('time the PC slept in the gap does not count: old ended at quit, new from the wake', async () => {
    const { quitAt } = await playThenQuit(9150);
    pass(30 * 60_000);
    // Two hours asleep, then awake again with the game still open.
    pass(2 * 3_600_000);
    const wake = Date.now();
    systemResume = { bootMs: null, wakeMs: wake };
    pass(10 * 60_000);
    startAfterplay();
    await cycle();

    const [old, fresh] = await sessions();
    assert.equal(old.endedAt?.getTime(), quitAt.getTime(), 'nothing of the gap added');
    assert.equal(fresh?.startedAt.getTime(), wake);
    assert.equal(fresh?.endedAt, null);
  });

  it('a clock moved while Afterplay was closed: the gap is the real time that passed', async () => {
    const { born } = await playThenQuit(9160);
    pass(20 * 60_000);
    // Someone moves the clock two hours ahead.
    mock.timers.setTime(Date.now() + 2 * 3_600_000);
    startAfterplay();
    await cycle();
    pass(5 * 60_000);
    quit(9160);
    await cycle();

    const [final, ...others] = await sessions();
    assert.deepEqual(others, []);
    assert.equal(final.startedAt.getTime(), born);
    assert.equal(final.durationSec, 1 + 35 * 60);
  });

  it('a crash (no clean quit) with the same process alive continues the session', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    const born = Date.now() - 1_000;
    launch(9170, EXE_CELESTE, { createdAtMs: born });
    await cycle();
    pass(10 * 60_000);
    await cycle();
    // Afterplay dies here: no quit, the session is left open with its beat.
    pass(3 * 60_000);
    startAfterplay();
    await cycle();
    pass(2 * 60_000);
    quit(9170);
    await cycle();

    const [final, ...others] = await sessions();
    assert.deepEqual(others, [], 'one session');
    assert.equal(final.startedAt.getTime(), born);
    assert.equal(final.durationSec, 1 + 15 * 60);
  });

  it('a crash and then a different run of the game: old ended at its last beat, new from its birth', async () => {
    await makeGame({ title: 'Celeste', executablePath: EXE_CELESTE });
    launch(9180, EXE_CELESTE, { createdAtMs: Date.now() - 1_000 });
    await cycle();
    pass(10 * 60_000);
    await cycle();
    const lastBeat = Date.now();
    quit(9180);
    pass(3 * 60_000);
    const reborn = Date.now();
    launch(9181, EXE_CELESTE, { createdAtMs: reborn });
    pass(60_000);
    startAfterplay();
    await cycle();

    const [old, fresh] = await sessions();
    assert.equal(old.endedAt?.getTime(), lastBeat);
    assert.equal(fresh?.startedAt.getTime(), reborn);
    assert.equal(fresh?.endedAt, null);
  });
});

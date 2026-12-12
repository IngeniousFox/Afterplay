import { existsSync } from 'fs';
import { open } from 'fs/promises';
import { shell } from 'electron';
import type { LaunchExecutableResult } from '../../shared/types';
import type { LinuxLaunchSettings } from '../../shared/linuxLaunch';
import { launchOnLinux } from './linuxLaunch';

// Compartido por "Play" (games:launchExecutable) y "abrir carpeta"
// (games:openInstallDirectory) — el mismo comprobar-existir + shell.openPath
// sirve igual de bien para un .exe que para un directorio (openPath abre
// carpetas en el explorador del sistema en vez de intentar "ejecutarlas"),
// así que ambos botones reusan exactamente este resultado en vez de repetir
// el guard dos veces.
export const openPathResult = async (path: string): Promise<LaunchExecutableResult> => {
  if (!existsSync(path)) {
    return { ok: false, reason: 'missing' };
  }
  const error = await shell.openPath(path);
  if (error) {
    return { ok: false, reason: 'error', message: error };
  }
  return { ok: true };
};

// ── Lanzar un juego ─────────────────────────────────────────────────────────
//
// HOM-H6: un .exe de 0 bytes (o cualquier fichero que no es un programa) hace
// que Windows saque su propio cuadro «No se puede ejecutar esta aplicación en
// el equipo», y shell.openPath no responde hasta que alguien lo cierra: el
// botón se quedaba en «Launching…» más de un minuto. Dos guardas:
//
//   1. Antes de abrirlo, un .exe tiene que empezar por «MZ» (la firma de
//      todo ejecutable de Windows). Si no, ni se intenta: no sale el cuadro
//      de Windows y el mensaje es nuestro.
//   2. Si Windows no ha respondido en `LAUNCH_TIMEOUT_MS` (otro cuadro suyo,
//      un aviso de permisos sin contestar), se deja de esperar y se dice. Si
//      el juego arranca después, el watcher lo ve en marcha como a cualquier
//      juego abierto fuera de la app; Play no abre sesión por su cuenta.

/** Lo que se espera a Windows antes de dar el lanzamiento por fallido. */
export const LAUNCH_TIMEOUT_MS = 15_000;

/** Lo que dice el botón cuando el fichero no es un programa (tras «Couldn’t launch the game: »). */
export const NOT_A_PROGRAM =
  process.platform === 'win32'
    ? 'Windows can’t run this file. It isn’t a working program; check the path in Edit.'
    : 'This file isn’t a working Windows program; check the path in Edit.';
/** What it says when the system doesn't answer in time (on Linux it is not called Windows). */
export const LAUNCH_TOO_SLOW =
  process.platform === 'linux'
    ? 'This PC hadn’t started it after 15 seconds. If it opens later, Afterplay will notice it running.'
    : 'Windows hadn’t started it after 15 seconds. If it opens later, Afterplay will notice it running.';

/**
 * Si el fichero puede ser un programa de Windows: un .exe que empieza por
 * «MZ». Lo que no es .exe (un acceso directo, un .bat) lo decide Windows. Si
 * no se puede leer, también: mejor el mensaje de Windows que un falso «no».
 */
export const isRunnableProgram = async (path: string): Promise<boolean> => {
  if (!/\.exe$/i.test(path)) return true;
  let file: Awaited<ReturnType<typeof open>> | null = null;
  try {
    file = await open(path, 'r');
    const head = Buffer.alloc(2);
    const { bytesRead } = await file.read(head, 0, 2, 0);
    return bytesRead === 2 && head[0] === 0x4d && head[1] === 0x5a;
  } catch {
    return true;
  } finally {
    await file?.close().catch(() => {});
  }
};

const TIMED_OUT = Symbol('timed out');

/** Play: comprobar que existe y que es un programa, abrirlo y no esperar a Windows para siempre. */
export const launchProgram = async (
  path: string,
  {
    openPath = (target: string) => shell.openPath(target),
    timeoutMs = LAUNCH_TIMEOUT_MS,
    linuxPrefix,
    steamAppId,
    linuxSettings,
  }: {
    openPath?: (target: string) => Promise<string>;
    timeoutMs?: number;
    /** En Linux: dónde guarda Afterplay el prefijo de este juego si no tiene uno propio. */
    linuxPrefix?: string;
    /** On Linux: the game's Steam app id, for a game in a Steam library. */
    steamAppId?: number | null;
    /** On Linux: the Proton, options and prefix chosen for the game. */
    linuxSettings?: LinuxLaunchSettings;
  } = {},
): Promise<LaunchExecutableResult> => {
  if (!existsSync(path)) return { ok: false, reason: 'missing' };
  if (!(await isRunnableProgram(path))) {
    return { ok: false, reason: 'error', message: NOT_A_PROGRAM };
  }
  // En Linux un juego de Windows no se «abre»: lo arranca Afterplay con Proton
  // o Wine, y uno nativo se ejecuta tal cual (lib/linuxLaunch.ts). Lo que no
  // sea ninguna de las dos cosas sigue por el camino de siempre, de abajo.
  if (process.platform === 'linux' && linuxPrefix !== undefined) {
    return launchOnLinux(path, {
      ownPrefix: linuxPrefix,
      steamAppId,
      settings: linuxSettings,
      openWithSystem: async (target) => {
        const error = await openPath(target);
        return error ? { ok: false, reason: 'error', message: error } : { ok: true };
      },
      openUrl: async (url) => {
        try {
          await shell.openExternal(url);
          return { ok: true };
        } catch (error) {
          return {
            ok: false,
            reason: 'error',
            message: error instanceof Error ? error.message : String(error),
          };
        }
      },
    });
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), timeoutMs);
  });
  try {
    const outcome = await Promise.race([openPath(path), timeout]);
    if (outcome === TIMED_OUT) return { ok: false, reason: 'error', message: LAUNCH_TOO_SLOW };
    if (outcome) return { ok: false, reason: 'error', message: outcome };
    return { ok: true };
  } finally {
    clearTimeout(timer);
  }
};

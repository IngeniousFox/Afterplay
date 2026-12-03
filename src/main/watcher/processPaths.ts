import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describeError } from '../lib/safeLog';
import { parseBootTime, readLinuxDetails } from './linuxProcesses';

// LO QUE SE SABE DE CADA PROCESO CANDIDATO (Fase 2 del barrido, watcher.ts):
// la ruta de su ejecutable, quién lo lanzó (pid del padre) y cuándo nació.
// Una sola consulta por ciclo para TODOS los candidatos, no una por proceso:
// con diez procesos llamados igual que el juego, preguntar uno a uno —un
// powershell.exe cada vez, en serie— alargaba el ciclo muy por encima de sus
// 5 s y la sesión empezaba 12,5 s tarde (H-005).
//
// Se pide la ruta del EJECUTABLE y no la línea de órdenes: la línea dice cómo
// se lanzó el proceso (".\Juego.exe", barras normales, otra letra de unidad,
// la ruta del juego como argumento de otro programa), no qué fichero corre
// (H-002, H-004).
//
// El padre y la hora de nacimiento vienen en la MISMA consulta: con ellos se
// sigue lo que arranca un lanzador vinculado (H-003, processFollow.ts) y se
// fecha el inicio de la sesión cuando el proceso nació antes de que Afterplay
// lo viera (H-008, watcher.ts).
//
// Sin dependencias: en Windows, un solo `Get-CimInstance Win32_Process`
// filtrado por los pids, con la salida en UTF-8 para que una ruta con ñ o con
// kanji llegue entera; en Linux (la puerta abierta de AFTERPLAY-2.0.md P-01),
// lo que cuenta /proc de cada pid (linuxProcesses.ts), con el .exe de verdad
// cuando corre dentro de Wine o Proton. En el resto de sistemas no se sabe leer y
// todo sale null, que el watcher trata como "ruta ilegible" (su Fase 2b).
//
// El mapa trae SIEMPRE una entrada por pid pedido: lo que se supo, o null si
// la consulta no devolvió ese proceso — el pid pudo morir entre la Fase 1 y
// esta, o la consulta entera falló. Dentro, `path` null = ruta ilegible (un
// juego con anti-cheat o elevado no deja leerla sin ser administrador). Nunca
// lanza.

export type ProcessDetails = {
  /** Ruta del ejecutable, o null si no se pudo leer. */
  readonly path: string | null;
  /** Pid del proceso que lo lanzó, o null si no se sabe. */
  readonly parentPid: number | null;
  /** Hora de nacimiento (ms desde 1970), o null si no se sabe. */
  readonly createdAtMs: number | null;
};

export type ProcessDetailsMap = Map<number, ProcessDetails | null>;

// La forma que consume processMatch.ts: solo la ruta.
export type ExecutablePaths = Map<number, string | null>;

// Holgado: arrancar PowerShell cuesta medio segundo en una máquina normal y
// varios en una cargada. Si se agota, ese ciclo cae entero a la Fase 2b y el
// siguiente lo vuelve a intentar.
const QUERY_TIMEOUT_MS = 15_000;

const powershellPath = (): string =>
  join(
    process.env.SystemRoot ?? 'C:\\Windows',
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe',
  );

// El guion va por -EncodedCommand (UTF-16LE en base64) para no pelearse con
// las comillas de la línea de órdenes de Windows. Los pids son enteros
// validados, así que el filtro WQL no puede traer nada inyectado. @(...) con
// -InputObject para que salga SIEMPRE un array JSON, también con 0 o 1
// resultados. La hora de nacimiento sale ya en milisegundos UTC: CIM la da
// como DateTime local, y la conversión a DateTimeOffset le aplica el huso de
// esta máquina (comprobado contra Get-Process .StartTime).
const windowsScript = (pids: readonly number[]): string => {
  const filter = pids.map((pid) => `ProcessId=${pid}`).join(' OR ');
  return [
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    "$ErrorActionPreference = 'SilentlyContinue'",
    `$found = @(Get-CimInstance -ClassName Win32_Process -Filter '${filter}' | ForEach-Object { [pscustomobject]@{ pid = [int]$_.ProcessId; ppid = [int]$_.ParentProcessId; created = $(if ($_.CreationDate) { ([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds() } else { $null }); path = $_.ExecutablePath } })`,
    'ConvertTo-Json -Compress -InputObject $found',
  ].join('; ');
};

const runPowershell = (script: string): Promise<string> =>
  new Promise((resolve, reject) => {
    execFile(
      powershellPath(),
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-EncodedCommand',
        Buffer.from(script, 'utf16le').toString('base64'),
      ],
      {
        windowsHide: true,
        timeout: QUERY_TIMEOUT_MS,
        maxBuffer: 4 * 1024 * 1024,
        encoding: 'utf8',
      },
      (error, stdout) => (error ? reject(error) : resolve(stdout)),
    );
  });

const positiveInt = (value: unknown): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null;

// Lo que devuelve el guion de arriba. Exportado para los tests: es la parte
// que puede romperse con un cambio de PowerShell sin que nada más lo note.
export const parseCimOutput = (stdout: string, pids: readonly number[]): ProcessDetailsMap => {
  const result: ProcessDetailsMap = new Map(pids.map((pid) => [pid, null]));
  // Una BOM o un salto de línea al principio no deben tumbar el JSON.
  const text = stdout.replace(/^\uFEFF/, '').trim();
  if (text === '') return result;
  const parsed: unknown = JSON.parse(text);
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  for (const row of rows) {
    if (typeof row !== 'object' || row === null) continue;
    const { pid, path, ppid, created } = row as {
      pid?: unknown;
      path?: unknown;
      ppid?: unknown;
      created?: unknown;
    };
    if (typeof pid !== 'number' || !result.has(pid)) continue;
    result.set(pid, {
      path: typeof path === 'string' && path.trim() !== '' ? path : null,
      parentPid: positiveInt(ppid),
      createdAtMs: positiveInt(created),
    });
  }
  return result;
};

const readOnWindows = async (pids: readonly number[]): Promise<ProcessDetailsMap> =>
  parseCimOutput(await runPowershell(windowsScript(pids)), pids);

// Linux lee de /proc, y sabe qué .exe corre dentro de Wine o Proton
// (linuxProcesses.ts).
const readOnLinux = (pids: readonly number[]): Promise<ProcessDetailsMap> => readLinuxDetails(pids);

// Un fallo de la consulta se anota UNA vez hasta que vuelva a funcionar: si
// PowerShell está roto en este PC, fallaría cada 5 s durante toda la partida.
let failureLogged = false;

export const readProcessDetails = async (pids: readonly number[]): Promise<ProcessDetailsMap> => {
  const unique = Array.from(new Set(pids)).filter((pid) => Number.isSafeInteger(pid) && pid > 0);
  if (unique.length === 0) return new Map();
  try {
    let details: ProcessDetailsMap | null = null;
    if (process.platform === 'win32') details = await readOnWindows(unique);
    else if (process.platform === 'linux') details = await readOnLinux(unique);
    if (details) {
      failureLogged = false;
      return details;
    }
  } catch (error) {
    // Solo ASCII en los logs del watcher (ver watcher.ts, start()).
    if (!failureLogged) {
      failureLogged = true;
      console.error(
        '[watcher] no se pudo leer la ruta de los procesos candidatos:',
        describeError(error),
      );
    }
  }
  return new Map(unique.map((pid) => [pid, null]));
};

// ── Cuándo volvió el sistema por última vez (H-008) ────────────────────────
//
// Fechar una sesión hacia atrás no puede contar el rato que el PC estuvo
// dormido o hibernado con el juego abierto: si Afterplay estaba en marcha lo
// sabe por la pausa ('suspend'/'resume'), pero si no lo estaba solo lo sabe
// Windows. Se lee aparte y SOLO cuando hay algo que fechar hacia atrás (abrir
// una sesión cuyo proceso nació más de un ciclo antes), no en cada vuelta.
//
// - `bootMs`: el último arranque (Win32_OperatingSystem.LastBootUpTime). Con
//   el inicio rápido de Windows no se mueve al apagar, pero un proceso no
//   sobrevive a ese apagado, así que no estorba.
// - `wakeMs`: el último despertar, del registro de sucesos System: Power-
//   Troubleshooter 1 (vuelta de suspensión o hibernación), Kernel-Power 107
//   (vuelta de suspensión) y Kernel-Power 507 (salida de Modern Standby). Se
//   toma la hora del SUCESO, que Windows escribe unos segundos después de
//   despertar: más tarde que el despertar real, así que nunca cuenta de más.
//
// null = no se pudo saber; quien llama se queda entonces con el tope fijo.
export type SystemResumeTimes = { bootMs: number | null; wakeMs: number | null };

const RESUME_TIMES_SCRIPT = [
  '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
  "$ErrorActionPreference = 'SilentlyContinue'",
  '$boot = (Get-CimInstance -ClassName Win32_OperatingSystem).LastBootUpTime',
  "$events = @(Get-WinEvent -MaxEvents 1 -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-Power-Troubleshooter'; Id = 1 }) + @(Get-WinEvent -MaxEvents 1 -FilterHashtable @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-Kernel-Power'; Id = 107, 507 })",
  '$wake = $events | Where-Object { $_ } | ForEach-Object { $_.TimeCreated } | Sort-Object -Descending | Select-Object -First 1',
  'ConvertTo-Json -Compress -InputObject ([pscustomobject]@{ boot = $(if ($boot) { ([DateTimeOffset]$boot).ToUnixTimeMilliseconds() } else { $null }); wake = $(if ($wake) { ([DateTimeOffset]$wake).ToUnixTimeMilliseconds() } else { $null }) })',
].join('; ');

export const parseResumeTimes = (stdout: string): SystemResumeTimes => {
  const text = stdout.replace(/^\uFEFF/, '').trim();
  if (text === '') return { bootMs: null, wakeMs: null };
  const parsed = JSON.parse(text) as { boot?: unknown; wake?: unknown } | null;
  return { bootMs: positiveInt(parsed?.boot), wakeMs: positiveInt(parsed?.wake) };
};

// LINUX. The boot is the "btime" of /proc/stat. The last wake is in the
// system journal: systemd-sleep logs SD_MESSAGE_SLEEP_STOP ("System returned
// from sleep operation…") when the PC comes back from suspend or hibernation,
// stamped when it is written, so — as on Windows — a little after the real
// wake. Reading the system journal needs the user to be in the `adm` or
// `systemd-journal` group (the first user of Ubuntu is in `adm`); without it
// journalctl shows nothing and the wake stays unknown (null), as before.
const SLEEP_STOP_MESSAGE_ID = '8811e6df2a8e40f58a94cea26f8ebf14';

/** The time of the last line of `journalctl -o short-unix` (seconds.micro first). */
export const parseJournalTime = (stdout: string): number | null => {
  const lines = stdout.split('\n').filter((line) => line.trim() !== '');
  const seconds = Number(/^(\d+(?:\.\d+)?)\s/.exec(lines.at(-1)?.trim() ?? '')?.[1]);
  return Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 1000) : null;
};

const runJournalctl = (args: readonly string[]): Promise<string> =>
  new Promise((resolve, reject) => {
    execFile(
      'journalctl',
      [...args],
      { timeout: QUERY_TIMEOUT_MS, maxBuffer: 1024 * 1024, encoding: 'utf8' },
      (error, stdout) => (error ? reject(error) : resolve(stdout)),
    );
  });

const readResumeTimesOnLinux = async (): Promise<SystemResumeTimes> => {
  let bootMs: number | null = null;
  try {
    bootMs = parseBootTime(await readFile('/proc/stat', 'utf8'));
  } catch {
    // Unknown, as on any other failure.
  }
  let wakeMs: number | null = null;
  try {
    wakeMs = parseJournalTime(
      await runJournalctl([
        '--no-pager',
        '--quiet',
        '--boot=0',
        '--lines=1',
        '--output=short-unix',
        `MESSAGE_ID=${SLEEP_STOP_MESSAGE_ID}`,
      ]),
    );
  } catch {
    // No journalctl, or no right to read it: unknown.
  }
  return { bootMs, wakeMs };
};

export const readSystemResumeTimes = async (): Promise<SystemResumeTimes> => {
  if (process.platform === 'linux') return readResumeTimesOnLinux();
  if (process.platform !== 'win32') return { bootMs: null, wakeMs: null };
  try {
    return parseResumeTimes(await runPowershell(RESUME_TIMES_SCRIPT));
  } catch (error) {
    console.error(
      '[watcher] no se pudo leer el ultimo arranque o despertar:',
      describeError(error),
    );
    return { bootMs: null, wakeMs: null };
  }
};

import { execFile } from 'node:child_process';
import { readlink } from 'node:fs/promises';
import { join } from 'node:path';

// LA RUTA DEL EJECUTABLE de cada proceso candidato (Fase 2 del barrido,
// watcher.ts). Una sola consulta por ciclo para TODOS los candidatos, no una
// por proceso: con diez procesos llamados igual que el juego, preguntar uno a
// uno —un powershell.exe cada vez, en serie— alargaba el ciclo muy por encima
// de sus 5 s y la sesión empezaba 12,5 s tarde (H-005).
//
// Se pide la ruta del EJECUTABLE y no la línea de órdenes: la línea dice cómo
// se lanzó el proceso (".\Juego.exe", barras normales, otra letra de unidad,
// la ruta del juego como argumento de otro programa), no qué fichero corre
// (H-002, H-004).
//
// Sin dependencias: en Windows, un solo `Get-CimInstance Win32_Process`
// filtrado por los pids, con la salida en UTF-8 para que una ruta con ñ o con
// kanji llegue entera; en Linux (la puerta abierta de AFTERPLAY-2.0.md P-01),
// el enlace /proc/<pid>/exe. En el resto de sistemas no se sabe leer y todo
// sale null, que el watcher trata como "ruta ilegible" (su Fase 2b).
//
// El mapa trae SIEMPRE una entrada por pid pedido: la ruta, o null si no se
// pudo leer — un juego con anti-cheat o elevado no deja leerla sin ser
// administrador, el pid pudo morir entre la Fase 1 y esta, o la consulta
// entera falló. Nunca lanza.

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
// resultados.
const windowsScript = (pids: readonly number[]): string => {
  const filter = pids.map((pid) => `ProcessId=${pid}`).join(' OR ');
  return [
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    "$ErrorActionPreference = 'SilentlyContinue'",
    `$found = @(Get-CimInstance -ClassName Win32_Process -Filter '${filter}' | ForEach-Object { [pscustomobject]@{ pid = [int]$_.ProcessId; path = $_.ExecutablePath } })`,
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

// Lo que devuelve el guion de arriba. Exportado para los tests: es la parte
// que puede romperse con un cambio de PowerShell sin que nada más lo note.
export const parseCimOutput = (stdout: string, pids: readonly number[]): ExecutablePaths => {
  const result: ExecutablePaths = new Map(pids.map((pid) => [pid, null]));
  // Una BOM o un salto de línea al principio no deben tumbar el JSON.
  const text = stdout.replace(/^\uFEFF/, '').trim();
  if (text === '') return result;
  const parsed: unknown = JSON.parse(text);
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  for (const row of rows) {
    if (typeof row !== 'object' || row === null) continue;
    const { pid, path } = row as { pid?: unknown; path?: unknown };
    if (typeof pid !== 'number' || !result.has(pid)) continue;
    result.set(pid, typeof path === 'string' && path.trim() !== '' ? path : null);
  }
  return result;
};

const readOnWindows = async (pids: readonly number[]): Promise<ExecutablePaths> =>
  parseCimOutput(await runPowershell(windowsScript(pids)), pids);

const readOnLinux = async (pids: readonly number[]): Promise<ExecutablePaths> =>
  new Map(
    await Promise.all(
      pids.map(async (pid): Promise<[number, string | null]> => {
        try {
          return [pid, await readlink(`/proc/${pid}/exe`)];
        } catch {
          return [pid, null];
        }
      }),
    ),
  );

// Un fallo de la consulta se anota UNA vez hasta que vuelva a funcionar: si
// PowerShell está roto en este PC, fallaría cada 5 s durante toda la partida.
let failureLogged = false;

export const readExecutablePaths = async (pids: readonly number[]): Promise<ExecutablePaths> => {
  const unique = Array.from(new Set(pids)).filter((pid) => Number.isSafeInteger(pid) && pid > 0);
  if (unique.length === 0) return new Map();
  try {
    let paths: ExecutablePaths | null = null;
    if (process.platform === 'win32') paths = await readOnWindows(unique);
    else if (process.platform === 'linux') paths = await readOnLinux(unique);
    if (paths) {
      failureLogged = false;
      return paths;
    }
  } catch (error) {
    // Solo ASCII en los logs del watcher (ver watcher.ts, start()).
    if (!failureLogged) {
      failureLogged = true;
      console.error('[watcher] no se pudo leer la ruta de los procesos candidatos:', error);
    }
  }
  return new Map(unique.map((pid) => [pid, null]));
};

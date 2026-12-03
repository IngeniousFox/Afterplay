import { open, readdir, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';

// Adivinar el .exe de un juego a partir de su carpeta. Al contrario que el
// listado de carpetas (que NO baja de nivel a propósito), esto sí recorre en
// profundidad: casi ningún juego deja su ejecutable en la raíz — está en
// Binaries/Win64, en Retail, en un subdirectorio con el nombre del motor…
//
// No hay forma de acertar siempre, así que esto PUNTÚA en vez de decidir: lo
// que devuelve es el candidato más probable, y el usuario lo ve y lo puede
// cambiar en el formulario antes de guardar. Preferimos no proponer nada a
// proponer un desinstalador.

// Cosas que NUNCA son el juego. Se comparan en minúsculas, tramo a tramo,
// contra el nombre del ejecutable y contra la ruta DENTRO de la carpeta del
// juego — nunca contra la ruta absoluta, y descontando antes el nombre del
// propio juego. Las dos cicatrices están en score().
const NEVER = [
  'unins',
  'uninstall',
  'setup',
  'install',
  'redist',
  'vcredist',
  'directx',
  'dxsetup',
  'dotnet',
  'crashreport',
  'crashhandler',
  'crash_report',
  'error',
  'report',
  'launcher_installer',
  'benchmark',
  'config',
  'settings',
  'editor',
  'server',
  'dedicated',
  'anticheat',
  'easyanticheat',
  'battleye',
  'activation',
  'keygen',
  'patch',
];

// Carpetas que no vale la pena ni recorrer: engordan el escaneo y nunca
// tienen el ejecutable del juego.
const SKIP_DIRS = new Set([
  '_commonredist',
  'commonredist',
  'redist',
  '_redist',
  'directx',
  'dotnet',
  'vcredist',
  '_crack',
  'crack',
  'engine',
  'content',
  'plugins',
  'mods',
  'saves',
  'savegames',
  'screenshots',
  'logs',
  'cache',
]);

// ── Linux ───────────────────────────────────────────────────────────────────
//
// On Linux a game folder holds either a Windows program run through Proton or
// Wine (an .exe, proposed exactly as on Windows) or a native one. A native
// program is a regular file with the executable bit, and usually has no
// extension (`Celeste`), or one of a handful that say what it is
// (`Game.x86_64`, `start.sh`, `Game.AppImage`). The bit alone is not enough:
// a Windows library on an NTFS or exFAT drive is mounted with every file
// executable, .dll and .pak included. So, on top of the name, the file must
// start like a program: an ELF binary (`\x7fELF`) or a script (`#!`). Shared
// libraries (`.so`, `.so.6`) never pass the name rule. Installers,
// uninstallers and crash handlers fall to NEVER like their Windows twins;
// LINUX_NEVER adds the helpers that only exist in Linux builds.

/** Extensions (lowercase, without the dot) a native program may have; '' is none. */
const NATIVE_EXTENSIONS = new Set(['', 'x86_64', 'x86', 'x64', 'amd64', 'sh', 'appimage', 'bin']);

// Helpers bundled with Linux builds of Chromium/CEF and Electron games, and
// desktop-integration scripts. Compared like NEVER, only for native files.
const LINUX_NEVER = ['crashpad', 'chrome-sandbox', 'chrome_sandbox', 'xdg-'];

const extensionOf = (name: string): string => {
  const dot = name.lastIndexOf('.');
  // A leading dot is a hidden file, not an extension.
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
};

const isWindowsProgramName = (name: string): boolean => name.toLowerCase().endsWith('.exe');

/** Whether the name alone lets a file be a native program of `platform` (only Linux has them here). */
export const mayBeNativeProgramName = (name: string, platform: string): boolean =>
  platform === 'linux' && !isWindowsProgramName(name) && NATIVE_EXTENSIONS.has(extensionOf(name));

/** A native program: some executable bit set, and it starts as an ELF binary or a `#!` script. */
export const isNativeProgram = (mode: number, head: Uint8Array): boolean => {
  if ((mode & 0o111) === 0) return false;
  const elf =
    head.length >= 4 &&
    head[0] === 0x7f &&
    head[1] === 0x45 &&
    head[2] === 0x4c &&
    head[3] === 0x46;
  const script = head.length >= 2 && head[0] === 0x23 && head[1] === 0x21;
  return elf || script;
};

const readHead = async (path: string): Promise<Uint8Array> => {
  const file = await open(path, 'r');
  try {
    const head = Buffer.alloc(4);
    const { bytesRead } = await file.read(head, 0, 4, 0);
    return head.subarray(0, bytesRead);
  } finally {
    await file.close().catch(() => {});
  }
};

/** The name a candidate is scored by: without `.exe`, or without a native program's extension. */
const programName = (candidate: Candidate): string => {
  const name = candidate.name.toLowerCase();
  if (!candidate.native) return name.replace(/\.exe$/, '');
  const extension = extensionOf(name);
  return extension === '' ? name : name.slice(0, -(extension.length + 1));
};

const MAX_DEPTH = 5;
// Cortafuegos: una carpeta de juego con decenas de miles de ficheros no debe
// convertir esto en un paseo de minutos. Con este tope se cubren de sobra
// los layouts reales y se sale antes en los patológicos.
const MAX_ENTRIES = 4000;

// `relDir` es la ruta de la carpeta contenedora RELATIVA a la carpeta del
// juego ('' si el .exe está en la raíz): es lo único que se puede comparar
// contra NEVER sin arrastrar la raíz de escaneo. Ver score().
// `native`: a Linux program rather than a Windows .exe.
type Candidate = {
  path: string;
  name: string;
  relDir: string;
  size: number;
  depth: number;
  native: boolean;
};

const collect = async (
  root: string,
  dir: string,
  depth: number,
  found: Candidate[],
  budget: { left: number },
  platform: string,
): Promise<void> => {
  if (depth > MAX_DEPTH || budget.left <= 0) return;

  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    // Carpeta sin permisos o que desapareció a mitad — no es motivo para
    // tumbar el escaneo entero.
    return;
  }

  for (const entry of entries) {
    if (budget.left-- <= 0) return;
    const full = join(dir, entry.name);

    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name.toLowerCase())) continue;
      await collect(root, full, depth + 1, found, budget, platform);
      continue;
    }

    if (entry.name.toLowerCase().endsWith('.exe')) {
      try {
        const info = await stat(full);
        found.push({
          path: full,
          name: entry.name,
          relDir: relative(root, dir),
          size: info.size,
          depth,
          native: false,
        });
      } catch {
        // idem: un fichero ilegible no invalida el resto.
      }
      continue;
    }

    // Linux only: a native program (see mayBeNativeProgramName / isNativeProgram).
    if (!mayBeNativeProgramName(entry.name, platform)) continue;
    try {
      const info = await stat(full);
      if (!info.isFile() || !isNativeProgram(info.mode, await readHead(full))) continue;
      found.push({
        path: full,
        name: entry.name,
        relDir: relative(root, dir),
        size: info.size,
        depth,
        native: true,
      });
    } catch {
      // Same: an unreadable file doesn't spoil the rest.
    }
  }
};

// Normaliza para comparar nombre de exe contra nombre de carpeta: fuera
// separadores y espacios, todo junto y en minúsculas. Así "BomberCrew.exe"
// casa con "Bomber Crew" y "dotage.exe" con "dotAge".
const squash = (value: string): string => value.toLowerCase().replace(/[^a-z0-9]/g, '');

// Un tramo de ruta (o el nombre del exe) listo para comparar contra NEVER,
// con el nombre del juego DESCONTADO. Es lo que impide que un juego se
// descalifique a sí mismo: NEVER se busca por subcadena, así que "Patch
// Quest"/PatchQuest.exe puntuaba -1 por 'patch' y ese juego se quedaba sin
// UN SOLO candidato — y sin candidatos, needsDescribe (cache.ts) lo hace
// recorrer entero en disco en cada barrido durante dos horas.
//
// Se descuenta el nombre y no se perdona el tramo entero, que es donde el
// filtro sigue haciendo falta: en esa misma carpeta, PatchQuestServer.exe
// queda en 'server' y PatchQuest_Setup.exe en 'setup', y los dos siguen
// descalificados.
const withoutGameName = (segment: string, squashedFolder: string): string => {
  const squashed = squash(segment);
  // Un nombre de tres letras se comería medio tramo por casualidad ("Ico"
  // dentro de "unicode"): por debajo de cuatro no se descuenta nada. Es el
  // mismo umbral que usan las reglas de puntuación de abajo.
  if (squashedFolder.length < 4 || !squashed.includes(squashedFolder)) return segment.toLowerCase();
  return squashed.split(squashedFolder).join('');
};

const score = (candidate: Candidate, folderName: string): number => {
  const name = programName(candidate);
  const squashedName = squash(name);
  const squashedFolder = squash(folderName);

  // SOLO lo que hay de la carpeta del juego hacia abajo, y tramo a tramo.
  // Con la ruta absoluta se comparaba también la unidad y todas las carpetas
  // de arriba, y como NEVER se busca por subcadena bastaba una raíz llamada
  // "D:\Installed Games" ('install') para descalificar a TODOS los candidatos
  // de TODOS los juegos: biblioteca entera sin ejecutable propuesto y, de
  // paso, recorrida en disco cada barrido durante dos horas.
  const segments = [...candidate.relDir.split(/[\\/]/), name];

  // Descalificación directa: mejor no proponer nada que proponer el
  // desinstalador o el instalador de DirectX.
  const banned = segments.some((segment) => {
    const clean = withoutGameName(segment, squashedFolder);
    return (
      NEVER.some((bad) => clean.includes(bad)) ||
      (candidate.native && LINUX_NEVER.some((bad) => clean.includes(bad)))
    );
  });
  if (banned) return -1;

  let points = 0;

  // Coincidir con el nombre de la carpeta es la señal más fuerte que hay.
  if (squashedName === squashedFolder) points += 100;
  else if (squashedFolder.includes(squashedName) && squashedName.length >= 4) points += 60;
  else if (squashedName.includes(squashedFolder) && squashedFolder.length >= 4) points += 50;

  // Los shippings de Unreal (`FooGame-Win64-Shipping.exe`) son el ejecutable
  // de verdad; el `Foo.exe` de la raíz suele ser un lanzador de dos líneas.
  if (name.includes('shipping')) points += 45;
  if (name.endsWith('-win64') || name.includes('win64')) points += 10;

  // Un ejecutable de juego pesa; un lanzador o una utilidad, no. Escala
  // suave (log) para que un binario enorme no gane solo por serlo.
  points += Math.min(35, Math.log10(Math.max(1, candidate.size)) * 5);

  // A igualdad de todo, lo que está más arriba en el árbol suele ser el
  // punto de entrada.
  points -= candidate.depth * 3;

  // Linux: a folder that ships both builds (`Game.exe` and `Game.x86_64`)
  // proposes the native one first; the .exe stays in the list for Proton.
  if (candidate.native) points += 5;

  return points;
};

// Cuántos candidatos se devuelven para que el usuario pueda elegir. Los de
// más abajo del ranking son ruido puro (herramientas sueltas del motor), y
// una lista larga convertiría "corrige la apuesta" en otro problema.
const MAX_CANDIDATES = 6;

// Los ejecutables plausibles, EN ORDEN: el primero es la apuesta. Se
// devuelven varios y no solo el ganador porque el heurístico acierta mucho
// pero no siempre —"best guess of 2" no sirve de nada si no puedes ver cuál
// es el otro— y elegirlo aquí es un clic frente a ir a buscarlo a mano por
// carpetas anidadas.
export const guessExecutables = async (
  gameDir: string,
  folderName: string,
  platform: string = process.platform,
): Promise<string[]> => {
  const found: Candidate[] = [];
  await collect(gameDir, gameDir, 0, found, { left: MAX_ENTRIES }, platform);

  return found
    .map((candidate) => ({ candidate, points: score(candidate, folderName) }))
    .filter((entry) => entry.points >= 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, MAX_CANDIDATES)
    .map((entry) => entry.candidate.path);
};

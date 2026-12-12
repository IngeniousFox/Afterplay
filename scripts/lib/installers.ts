import axios from 'axios';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  cpSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Compila los instaladores de Afterplay en ESTE PC: el de Windows (también
// desde Linux) y los de Linux (solo desde Linux). No sube nada; publicar es
// cosa de scripts/release.ts.
//
// EL DE WINDOWS, DESDE LINUX. El código (out/) es el mismo, pero node_modules
// trae los binarios del sistema donde se instaló, y con ellos la app de Windows
// saldría sin mandos. Por eso se monta aparte, en dist/win-app, una copia del
// proyecto con las dependencias de Windows, y electron-builder empaqueta esa.
//
// EL DESINSTALADOR. electron-builder lo obtiene ejecutando un instalador a
// medias, y fuera de Windows lo ejecuta con Wine. El que él mismo se baja para
// Linux (toolsets.wine 1.0.1) viene sin las DLL de Windows y no arranca. Pero
// también sabe sacarlo leyendo el fichero, sin ejecutar nada (UninstallerReader,
// lo que usa en macOS): aquí se le da, en el sitio de Wine, un programa que hace
// eso (nsisUninstaller.ts).

export const projectRoot = resolve(fileURLToPath(import.meta.url), '../../..');
const distDir = join(projectRoot, 'dist');

export type InstallerTarget = 'win' | 'linux';

/** Lo que este PC sabe compilar: los paquetes de Linux solo salen desde Linux. */
export const buildableTargets = (): InstallerTarget[] =>
  process.platform === 'linux' ? ['win', 'linux'] : ['win'];

// El binario de Windows de @kmamal/sdl (los mandos). Su instalador solo baja el
// del sistema donde corre, así que aquí se baja a mano, con el hash fijado. Al
// subir la versión del paquete la compilación falla hasta poner aquí el nuevo
// (`digest` del asset en la release de kmamal/node-sdl).
const SDL_WINDOWS = {
  version: '0.11.13',
  sha256: '9e365b1c08f54fd96ddd77ffd9b1be291ec5ddb5036460db3ad75e1786b466ee',
};

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf-8')) as T;

const appVersion = (): string =>
  readJson<{ version: string }>(join(projectRoot, 'package.json')).version;

export const run = (command: string, args: string[], cwd = projectRoot): void => {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    // En Windows npm es un .cmd, que solo se lanza con una shell.
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    throw new Error(`\`${command} ${args.join(' ')}\` falló (${result.status ?? result.error})`);
  }
};

const runElectronBuilder = (args: string[]): void =>
  run(process.execPath, [
    join(projectRoot, 'node_modules', 'electron-builder', 'cli.js'),
    ...args,
    '--x64',
    '--publish',
    'never',
  ]);

/**
 * El «Wine» que electron-builder usará para el desinstalador (ver arriba): una
 * carpeta con la forma que espera y un bin/wine que es nsisUninstaller.ts.
 */
const setUpUninstallerReader = (): void => {
  if (process.platform === 'win32') return;
  const toolDir = join(distDir, 'uninstaller-tool');
  for (const name of ['bin', 'lib', 'wine-home']) {
    mkdirSync(join(toolDir, name), { recursive: true });
  }
  const script = join(projectRoot, 'scripts', 'lib', 'nsisUninstaller.ts');
  const tsx = join(projectRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const wine = join(toolDir, 'bin', 'wine');
  writeFileSync(wine, `#!/bin/sh\nexec '${process.execPath}' '${tsx}' '${script}' "$@"\n`);
  chmodSync(wine, 0o755);
  process.env.ELECTRON_BUILDER_WINE_TOOLSET_DIR = toolDir;
};

const fetchWindowsSdl = async (sdlDir: string): Promise<void> => {
  const { version } = readJson<{ version: string }>(join(sdlDir, 'package.json'));
  if (version !== SDL_WINDOWS.version) {
    throw new Error(
      `@kmamal/sdl es ${version} y el hash fijado es de ${SDL_WINDOWS.version}: actualiza SDL_WINDOWS en scripts/lib/installers.ts.`,
    );
  }
  const name = `sdl.node-v${version}-win32-x64.tar.gz`;
  const response = await axios.get<ArrayBuffer>(
    `https://github.com/kmamal/node-sdl/releases/download/v${version}/${name}`,
    { responseType: 'arraybuffer' },
  );
  const archive = Buffer.from(response.data);
  const digest = createHash('sha256').update(archive).digest('hex');
  if (digest !== SDL_WINDOWS.sha256) {
    throw new Error(`${name}: SHA256 ${digest}, esperado ${SDL_WINDOWS.sha256}.`);
  }
  const sdlDist = join(sdlDir, 'dist');
  rmSync(sdlDist, { recursive: true, force: true });
  mkdirSync(sdlDist, { recursive: true });
  writeFileSync(join(sdlDir, name), archive);
  // Con nombre relativo: el tar de Git para Windows toma «C:» por un servidor.
  run('tar', ['-xzf', name, '-C', 'dist'], sdlDir);
  rmSync(join(sdlDir, name));
};

/** dist/win-app: el proyecto con las dependencias y los binarios de Windows. */
const prepareWindowsApp = async (): Promise<string> => {
  const appDir = join(distDir, 'win-app');
  mkdirSync(appDir, { recursive: true });

  const lockHash = createHash('sha256')
    .update(readFileSync(join(projectRoot, 'package-lock.json')))
    .update(SDL_WINDOWS.sha256)
    .digest('hex');
  const marker = join(appDir, '.dependencies');
  const upToDate = existsSync(marker) && readFileSync(marker, 'utf-8') === lockHash;

  for (const name of ['package.json', 'package-lock.json']) {
    cpSync(join(projectRoot, name), join(appDir, name));
  }
  if (!upToDate) {
    console.log('[installers] instalando las dependencias de Windows...');
    rmSync(marker, { force: true });
    // Sin scripts: los de instalación bajarían los binarios de este sistema.
    run(
      'npm',
      ['ci', '--omit=dev', '--os=win32', '--cpu=x64', '--ignore-scripts', '--no-audit'],
      appDir,
    );
    await fetchWindowsSdl(join(appDir, 'node_modules', '@kmamal', 'sdl'));
    writeFileSync(marker, lockHash);
  }

  for (const name of ['out', 'drizzle-v2', 'resources', 'build']) {
    rmSync(join(appDir, name), { recursive: true, force: true });
    cpSync(join(projectRoot, name), join(appDir, name), { recursive: true });
  }
  cpSync(join(projectRoot, 'electron-builder.yml'), join(appDir, 'electron-builder.yml'));
  run('npm', [
    'run',
    'ludusavi:fetch',
    '--',
    '--platform',
    'win32',
    '--into',
    join(appDir, 'ludusavi'),
  ]);
  return appDir;
};

const isWindowsBinary = (path: string): boolean => {
  const file = openSync(path, 'r');
  try {
    const head = Buffer.alloc(2);
    readSync(file, head, 0, 2, 0);
    return head.toString('latin1') === 'MZ';
  } finally {
    closeSync(file);
  }
};

/** Que dentro del paquete de Windows no se haya colado un binario de este sistema. */
const checkWindowsApp = (outputDir: string): void => {
  const resources = join(outputDir, 'win-unpacked', 'resources');
  const sdl = join(resources, 'app.asar.unpacked', 'node_modules', '@kmamal', 'sdl', 'dist');
  for (const path of [
    join(sdl, 'sdl.node'),
    join(sdl, 'SDL2.dll'),
    join(resources, 'ludusavi', 'ludusavi.exe'),
  ]) {
    if (!existsSync(path)) throw new Error(`al paquete de Windows le falta ${path}`);
    if (!isWindowsBinary(path)) throw new Error(`${path} no es un binario de Windows`);
  }
};

const buildWindows = async (): Promise<string[]> => {
  const appDir = await prepareWindowsApp();
  const outputDir = join(distDir, 'win');
  rmSync(outputDir, { recursive: true, force: true });
  // dist/win-app no tiene Electron instalado: se le dice la versión.
  const electron = readJson<{ version: string }>(
    join(projectRoot, 'node_modules', 'electron', 'package.json'),
  );
  setUpUninstallerReader();
  runElectronBuilder([
    '--win',
    '--projectDir',
    appDir,
    `-c.electronVersion=${electron.version}`,
    `-c.directories.output=${outputDir}`,
  ]);
  checkWindowsApp(outputDir);
  const setup = `Afterplay-${appVersion()}-setup.exe`;
  return [setup, `${setup}.blockmap`, 'latest.yml'].map((name) => join(outputDir, name));
};

const buildLinux = (): string[] => {
  const outputDir = join(distDir, 'linux');
  rmSync(outputDir, { recursive: true, force: true });
  runElectronBuilder(['--linux', `-c.directories.output=${outputDir}`]);
  const version = appVersion();
  return [
    `Afterplay-${version}-amd64.deb`,
    `Afterplay-${version}-x86_64.AppImage`,
    'latest-linux.yml',
  ].map((name) => join(outputDir, name));
};

/**
 * Compila la app una vez y saca los instaladores pedidos. Devuelve los ficheros
 * que necesita la release, ya comprobados; lanza si falta alguno.
 */
export const buildInstallers = async (targets: InstallerTarget[]): Promise<string[]> => {
  const impossible = targets.filter((target) => !buildableTargets().includes(target));
  if (impossible.length > 0) {
    throw new Error(`desde ${process.platform} no se puede compilar: ${impossible.join(', ')}`);
  }
  // Ludusavi está en 0.x y ha roto su CLI ~1 vez al año: la prueba de humo va
  // antes que nada, con el binario de este sistema (la misma versión fijada).
  run('npm', ['run', 'ludusavi:fetch', '--', '--smoke']);
  run('npm', ['run', 'build']);

  const files: string[] = [];
  if (targets.includes('win')) files.push(...(await buildWindows()));
  if (targets.includes('linux')) files.push(...buildLinux());

  const missing = files.filter((path) => !existsSync(path) || statSync(path).size === 0);
  if (missing.length > 0) throw new Error(`no se generó ${missing.join(', ')}`);
  return files;
};

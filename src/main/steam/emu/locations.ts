import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { prefixUser } from '../../saves/winePaths';
import type { EmuUnlock } from './parsers';
import {
  parse3Dm,
  parseCreamApi,
  parseDefaultIni,
  parseGoldbergJson,
  parseOnlineFix,
  parseRazor1911,
  parseRld,
  parseSkidrow,
  parseUserStats,
} from './parsers';

// Dónde escribe cada emulador de Steam sus desbloqueos (LOGROS.md §7).
// Portado del mapa de Hydra (find-achievement-files.ts, MIT) — años de prueba
// y error de su comunidad sobre dónde guarda cada crack sus cosas.
//
// Dos familias de rutas:
//   · Por APPID en carpetas del sistema (la mayoría): <base>/<appid>/...
//   · Junto al EXE del juego (userstats, 3DM): <carpeta del exe>/...
//
// En Windows las bases salen de las variables de entorno de Windows
// directamente; en Linux, del prefijo de Wine o Proton del juego (emuBasesFor).

export type EmuFile = {
  emu: string;
  filePath: string;
  parse: (filePath: string) => EmuUnlock[];
};

export type AppIdLocation = {
  emu: string;
  base: string;
  // Segmentos tras <base>/<appid>/ hasta el fichero.
  tail: string[];
  parse: (filePath: string) => EmuUnlock[];
};

const env = (name: string): string => process.env[name] ?? '';

// THE SYSTEM FOLDERS the emulators write under. On Windows, this PC's own
// (environment variables, as always). On LINUX a Windows game runs in a Wine
// or Proton prefix, and its emulator writes inside it: %APPDATA% is
// `<prefix>/drive_c/users/<user>/AppData/Roaming`, and so on. Without a
// prefix (a native game, or one never started) there are no Windows folders
// to look in, and none is made up: a relative path would be read against
// whatever folder Afterplay runs from.
export type EmuBases = {
  readonly appData: string;
  readonly localAppData: string;
  readonly programData: string;
  readonly publicDocs: string;
  readonly documents: string;
  readonly join: (...parts: string[]) => string;
};

export const emuBasesFor = (
  platform: NodeJS.Platform,
  winePrefix: string | null | undefined,
  userOfPrefix: (prefix: string) => string | null = prefixUser,
): EmuBases | null => {
  if (platform !== 'linux') {
    return {
      appData: env('APPDATA'),
      localAppData: env('LOCALAPPDATA'),
      programData: env('ProgramData'),
      publicDocs: join(env('PUBLIC') || 'C:\\Users\\Public', 'Documents'),
      documents: join(env('USERPROFILE'), 'Documents'),
      join,
    };
  }
  if (!winePrefix || !posix.isAbsolute(winePrefix)) return null;
  const user = userOfPrefix(winePrefix);
  if (!user) return null;
  const driveC = posix.join(winePrefix, 'drive_c');
  const home = posix.join(driveC, 'users', user);
  return {
    appData: posix.join(home, 'AppData', 'Roaming'),
    localAppData: posix.join(home, 'AppData', 'Local'),
    programData: posix.join(driveC, 'ProgramData'),
    publicDocs: posix.join(driveC, 'users', 'Public', 'Documents'),
    documents: posix.join(home, 'Documents'),
    join: posix.join,
  };
};

// The Linux builds of Goldberg and its successor GSE (a native Linux game)
// keep their saves under the XDG data folder: `~/.local/share/Goldberg
// SteamEmu Saves/<appid>/achievements.json`. Empty off Linux or without a home.
export const linuxNativeEmuLocations = (
  platform: NodeJS.Platform,
  dataHome: string | undefined = process.env.XDG_DATA_HOME,
  home: string = homedir(),
): AppIdLocation[] => {
  if (platform !== 'linux') return [];
  const data =
    dataHome && posix.isAbsolute(dataHome)
      ? dataHome
      : posix.isAbsolute(home)
        ? posix.join(home, '.local', 'share')
        : null;
  if (!data) return [];
  return [
    {
      emu: 'Goldberg',
      base: posix.join(data, 'Goldberg SteamEmu Saves'),
      tail: ['achievements.json'],
      parse: parseGoldbergJson,
    },
    {
      emu: 'GSE',
      base: posix.join(data, 'GSE Saves'),
      tail: ['achievements.json'],
      parse: parseGoldbergJson,
    },
  ];
};

// Las bases se calculan en cada llamada (no como const de módulo) a
// propósito: es barato, y así un test puede manipular el entorno.
export const appIdLocations = (bases: EmuBases): AppIdLocation[] => {
  const { appData, localAppData, programData, publicDocs, documents, join } = bases;

  return [
    {
      emu: 'CODEX',
      base: join(publicDocs, 'Steam', 'CODEX'),
      tail: ['achievements.ini'],
      parse: parseDefaultIni,
    },
    {
      emu: 'CODEX',
      base: join(appData, 'Steam', 'CODEX'),
      tail: ['achievements.ini'],
      parse: parseDefaultIni,
    },
    {
      emu: 'RUNE',
      base: join(publicDocs, 'Steam', 'RUNE'),
      tail: ['achievements.ini'],
      parse: parseDefaultIni,
    },
    { emu: 'RLE', base: join(appData, 'RLE'), tail: ['achievements.ini'], parse: parseDefaultIni },
    { emu: 'RLE', base: join(appData, 'RLE'), tail: ['Achievements.ini'], parse: parseDefaultIni },
    {
      emu: 'OnlineFix',
      base: join(publicDocs, 'OnlineFix'),
      tail: ['Stats', 'Achievements.ini'],
      parse: parseOnlineFix,
    },
    {
      emu: 'OnlineFix',
      base: join(publicDocs, 'OnlineFix'),
      tail: ['Achievements.ini'],
      parse: parseOnlineFix,
    },
    {
      emu: 'Goldberg',
      base: join(appData, 'Goldberg SteamEmu Saves'),
      tail: ['achievements.json'],
      parse: parseGoldbergJson,
    },
    {
      emu: 'GSE',
      base: join(appData, 'GSE Saves'),
      tail: ['achievements.json'],
      parse: parseGoldbergJson,
    },
    {
      emu: 'EMPRESS',
      base: join(appData, 'EMPRESS', 'remote'),
      tail: ['achievements.json'],
      parse: parseGoldbergJson,
    },
    { emu: 'RLD!', base: join(programData, 'RLD!'), tail: ['achievements.ini'], parse: parseRld },
    {
      emu: 'RLD!',
      base: join(programData, 'Steam', 'Player'),
      tail: ['stats', 'achievements.ini'],
      parse: parseRld,
    },
    {
      emu: 'RLD!',
      base: join(programData, 'Steam', 'RLD!'),
      tail: ['stats', 'achievements.ini'],
      parse: parseRld,
    },
    {
      emu: 'DODI',
      base: join(programData, 'Steam', 'dodi'),
      tail: ['stats', 'achievements.ini'],
      parse: parseRld,
    },
    {
      emu: 'SKIDROW',
      base: join(documents, 'SKIDROW'),
      tail: ['SteamEmu', 'UserStats', 'achiev.ini'],
      parse: parseSkidrow,
    },
    {
      emu: 'SKIDROW',
      base: join(documents, 'Player'),
      tail: ['SteamEmu', 'UserStats', 'achiev.ini'],
      parse: parseSkidrow,
    },
    {
      emu: 'SKIDROW',
      base: join(localAppData, 'SKIDROW'),
      tail: ['SteamEmu', 'UserStats', 'achiev.ini'],
      parse: parseSkidrow,
    },
    {
      emu: 'CreamAPI',
      base: join(appData, 'CreamAPI'),
      tail: ['stats', 'CreamAPI.Achievements.cfg'],
      parse: parseCreamApi,
    },
    {
      emu: 'SmartSteamEmu',
      base: join(appData, 'SmartSteamEmu'),
      tail: ['User', 'Achievements.ini'],
      parse: parseDefaultIni,
    },
    {
      emu: 'Razor1911',
      base: join(appData, '.1911'),
      tail: ['achievement'],
      parse: parseRazor1911,
    },
  ];
};

// EMPRESS tiene una segunda forma con el appid repetido:
// <publicDocs>/EMPRESS/<appid>/remote/<appid>/achievements.json — se trata
// aparte porque el <appid> aparece dos veces y el modelo de tail no lo cubre.
//
// La BASE se saca a su propia función a propósito. Fuera de appIdLocations()
// se leen tres sitios más —este y los dos de junto al EXE del final—, pero
// este es el único con carpeta FIJA y el appid en el primer segmento, o sea el
// único que el vigilante puede vigilar. Estaba escrito solo dentro de
// empressPublicFile, y por eso se quedó fuera de existingEmuBases: sus logros
// se leían al arrancar pero no se veían en vivo, que es justo el fallo que el
// vigilante existe para evitar. Con la base en un solo sitio, las dos
// funciones beben de ella.
const empressPublicBase = (bases: EmuBases): string => bases.join(bases.publicDocs, 'EMPRESS');

const empressPublicFile = (bases: EmuBases, appId: number): string =>
  bases.join(empressPublicBase(bases), String(appId), 'remote', String(appId), 'achievements.json');

/**
 * Every folder where an emulator may keep `appId`'s unlocks on this PC, with
 * the file each one would be (whether it exists or not). `winePrefix`: on
 * Linux, the prefix of the game (see emuBasesFor).
 */
export const emuCandidateFiles = (
  appId: number,
  executablePath: string | null,
  options: {
    readonly platform?: NodeJS.Platform;
    readonly winePrefix?: string | null;
    readonly userOfPrefix?: (prefix: string) => string | null;
    readonly linuxNative?: AppIdLocation[];
  } = {},
): EmuFile[] => {
  const platform = options.platform ?? process.platform;
  const bases = emuBasesFor(platform, options.winePrefix, options.userOfPrefix);
  const files: EmuFile[] = [];
  const locations = [
    ...(bases ? appIdLocations(bases) : []),
    ...(options.linuxNative ?? linuxNativeEmuLocations(platform)),
  ];
  for (const location of locations) {
    const pathJoin = platform === 'linux' ? posix.join : join;
    files.push({
      emu: location.emu,
      filePath: pathJoin(location.base, String(appId), ...location.tail),
      parse: location.parse,
    });
  }
  if (bases) {
    files.push({
      emu: 'EMPRESS',
      filePath: empressPublicFile(bases, appId),
      parse: parseGoldbergJson,
    });
  }

  // Las dos fuentes que viven JUNTO AL EXE, no en carpetas del sistema.
  if (executablePath && (platform !== 'linux' || posix.isAbsolute(executablePath))) {
    const pathJoin = platform === 'linux' ? posix.join : join;
    const exeDir = platform === 'linux' ? posix.dirname(executablePath) : dirname(executablePath);
    files.push({
      emu: 'userstats',
      filePath: pathJoin(exeDir, 'SteamData', 'user_stats.ini'),
      parse: parseUserStats,
    });
    files.push({
      emu: '3DM',
      filePath: pathJoin(exeDir, '3DMGAME', 'Player', 'stats', 'achievements.ini'),
      parse: parse3Dm,
    });
  }
  return files;
};

// Las carpetas base que EXISTEN en este PC, sin repetir. Es lo que hay que
// vigilar para enterarse en vivo de un desbloqueo: son cuatro o cinco rutas
// locales, no una por juego.
//
// Cubre las bases por appid y la de EMPRESS. NO cubre —ni puede— las dos
// rutas de junto al EXE (userstats y 3DM): cuelgan de executablePath, que es
// de la FILA del juego, así que no hay carpeta fija que vigilar. Para esas
// dos, los logros entran igual al cerrar la sesión (main/index.ts llama
// entonces a queueAchievementsRefreshForGame) o en el barrido del arranque; lo
// que se pierde es el aviso en el momento, no el dato.
//
// Una base nueva en appIdLocations() aparece aquí sola. Una fuente nueva de
// carpeta fija escrita a mano fuera de ese mapa hay que añadirla aquí también,
// o se leerá al arrancar y no en vivo — que es exactamente lo que le pasó a
// EMPRESS.
//
// On Linux: the native Goldberg/GSE folders, and those inside the prefixes
// given (none today: the live watcher does not know the games' prefixes yet,
// so a Windows game's unlocks under Wine come in at the end of the session
// or in the start-up sweep, like the two that live beside the .exe).
export const existingEmuBases = (winePrefixes: readonly string[] = []): string[] => {
  const bases = new Set<string>();
  const add = (emuBases: EmuBases | null): void => {
    if (!emuBases) return;
    for (const location of appIdLocations(emuBases)) {
      if (existsSync(location.base)) bases.add(location.base);
    }
    // Vale igual para el vigilante aunque su tail sea raro: bajo esta base el
    // PRIMER segmento sigue siendo el appid, que es lo único que necesita para
    // saber de qué juego viene el evento.
    const empress = empressPublicBase(emuBases);
    if (existsSync(empress)) bases.add(empress);
  };
  if (process.platform === 'linux') {
    for (const location of linuxNativeEmuLocations(process.platform)) {
      if (existsSync(location.base)) bases.add(location.base);
    }
    for (const prefix of winePrefixes) add(emuBasesFor(process.platform, prefix));
  } else {
    add(emuBasesFor(process.platform, null));
  }
  return [...bases];
};

// Los ficheros de desbloqueos que existen AHORA MISMO para un juego concreto.
// `winePrefix`: on Linux, the prefix the (Windows) game runs in.
export const findEmuFilesForGame = (
  appId: number,
  executablePath: string | null,
  winePrefix?: string | null,
): EmuFile[] =>
  emuCandidateFiles(appId, executablePath, { winePrefix }).filter((file) =>
    existsSync(file.filePath),
  );

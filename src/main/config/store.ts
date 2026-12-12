import { app } from 'electron';
import { existsSync, readFileSync, renameSync } from 'fs';
import { basename, dirname, join } from 'path';
import type { ConfigNotice, SaveStorageProvider, TimeFormat } from '../../shared/types';
import { RECAP_VOICES, type RecapVoice } from '../../shared/memory/payload';
import { LIBRARY_COVER_SIZE_DEFAULT } from '../../shared/libraryCoverSize';
import { UPCOMING_PLATFORMS, type UpcomingPlatform } from '../../shared/upcoming';
import { writeFileAtomicSync } from '../lib/atomicWrite';
import { TALK_SETTINGS_DEFAULTS, type TalkSettings } from '../../shared/companion';
import { describeError } from '../lib/safeLog';
import { isLinuxPlatform } from '../../shared/platformWords';
import type { LinuxLaunchSettings } from '../../shared/linuxLaunch';

// Preferencias de la app que NO son ajustes del sistema operativo (a
// diferencia de "iniciar con Windows", que vive en el registro vía
// app.setLoginItemSettings — ver ipc/settings.ts). Fichero plano en
// userData, igual que la DB — vale para lo poco que hay hoy y para lo que
// se añada después (SPEC 1.5.D, tema claro/oscuro, sigue pendiente).
// Tamaño/posición de la ventana SIN maximizar (ver lib/windowState.ts) —
// null hasta el primer resize/move/cierre real, o si el monitor donde
// estaba ya no está conectado.
type WindowBounds = { x: number; y: number; width: number; height: number };

type AppConfig = {
  // Configuración local: los usuarios existentes carecen de este campo y
  // siguen en Cloudflare R2 exactamente como antes.
  saveStorageProvider: SaveStorageProvider;
  timeFormat: TimeFormat;
  // La voz del narrador de los recaps (J8): solo cambia un bloque del system
  // prompt de lo que se escriba DESPUÉS; no marca nada como desactualizado.
  recapVoice: RecapVoice;
  // Ancho mínimo (px) de las portadas de Library, del slider de su cabecera.
  libraryCoverSize: number;
  // Las plataformas que Plan > Upcoming enseña en ESTE PC (todas de serie).
  // Se sanea al leer y al escribir con sanitizeUpcomingPlatforms.
  upcomingPlatforms: UpcomingPlatform[];
  windowBounds: WindowBounds | null;
  windowMaximized: boolean;
  // Carpetas de juegos del modo "Scan your folders" (Add Game). Van aquí y
  // no en la DB a propósito: son rutas de ESTA máquina, y la DB sincroniza
  // entre PCs — el mismo motivo por el que las partidas guardadas tienen su
  // machine-saves.json (PARTIDAS-GUARDADAS.md §7.2).
  scanFolders: string[];
  // Minutos sin tocar la app antes de que entre el modo ambiente, o 0 para
  // no encenderlo nunca. En segundos sería más preciso pero el ajuste se
  // elige en minutos y guardar la misma unidad que se enseña evita
  // conversiones repartidas por el código.
  ambientIdleMinutes: number;
  // Cuándo corrió por última vez el radar de secuelas (PLAN-TO-PLAY.md §4.2),
  // en epoch ms. 0 = nunca — y esa primera pasada SIEMBRA EN SILENCIO, ver
  // radar/pass.ts. Va aquí y no en la DB a propósito: es el reloj de ESTA
  // máquina para no repetir la pasada, no un dato tuyo que deba viajar entre
  // PCs (lo que sí viaja son los descubrimientos, que están en radar_games).
  radarLastRunAt: number;
  // Overlay in-game (OVERLAY.md §12). off por defecto A PROPÓSITO: es una
  // función que pinta encima de juegos — que la encienda quien la quiera, y
  // una mala experiencia no queme a nadie que no la pidió (§14.13).
  overlayEnabled: boolean;
  // Accelerator de Electron para invocar el HUD (§6.1). Configurable porque
  // ningún atajo global está libre en todas las máquinas.
  overlayShortcut: string;
  // Los sonidos del modo TV (tv/sound.ts: la música de fondo y los tics de la
  // interfaz), on/off (TV-H17). Por PC: es cosa del salón de cada uno.
  tvSoundsOn: boolean;
  // ── Copia de seguridad LOCAL automática (db/dailyBackup.ts) ─────────────
  // Cada cuántas HORAS toca una copia nueva — en horas y no en días para
  // poder bajar de "una vez al día" (cada 6h, cada 12h). 24 = el
  // comportamiento de siempre. El disparo sigue viviendo en el arranque —
  // esto no crea un temporizador de fondo, solo decide si al abrir la app
  // AHORA ya toca o todavía no— así que un intervalo largo en una app que se
  // abre poco puede saltarse ventanas enteras sin que pase nada raro:
  // simplemente la próxima vez que se abra, si ya pasaron suficientes horas,
  // se hace la copia.
  backupIntervalHours: number;
  // Cuántas copias locales conservar, rotando (borra la más vieja al pasar
  // de este número). 0 = apagado del todo: no se crea ninguna copia nueva
  // — las que ya hubiera de antes NO se borran solas, apagar esto no es
  // pedir que se destruya nada, es solo dejar de generar más.
  backupCount: number;
  // Cuándo (ms desde epoch) cambió una persona por última vez cada credencial
  // sincronizada (shared/sync/credentialsBundle.ts): es lo que decide, clave a
  // clave, qué PC gana al fusionar con el hub. No es secreto: solo nombres y
  // fechas. Las claves que se reciben del hub conservan el sello de origen.
  credentialStamps: Record<string, number>;
  // El compañero Talk (AFTERPLAY-2.0.md §15.10): interruptor maestro, motor y
  // modelo. Por PC y SIN sincronizar a propósito: cada PC decide si habla con
  // Claude y con cuál. Apagado de serie. Se lee siempre saneado
  // (`companion/settings.ts`), nunca a pelo.
  talk: TalkSettings;
  // REC-H11: el aviso de «la X deja Afterplay en la bandeja» ya salió una vez
  // en este PC (solo se da la primera vez que se cierra la ventana).
  trayHintShown: boolean;
  // REC-H9: la última carpeta de la que se eligió cada clase de fichero
  // (ejecutable, carpeta de instalación…), para abrir ahí el selector la
  // próxima vez. Rutas de ESTE PC: por eso aquí y no en la DB.
  lastPickerFolders: Record<string, string>;
  // Linux: Proton, opciones de lanzamiento y prefijo elegidos para cada juego,
  // por gameId (shared/linuxLaunch.ts). Son programas y rutas de ESTE PC.
  linuxLaunch: Record<string, LinuxLaunchSettings>;
};

const DEFAULT_CONFIG: AppConfig = {
  saveStorageProvider: 'cloudflare',
  timeFormat: '24h',
  recapVoice: 'friend',
  libraryCoverSize: LIBRARY_COVER_SIZE_DEFAULT,
  upcomingPlatforms: [...UPCOMING_PLATFORMS],
  windowBounds: null,
  windowMaximized: false,
  scanFolders: [],
  ambientIdleMinutes: 3,
  radarLastRunAt: 0,
  overlayEnabled: false,
  overlayShortcut: 'CommandOrControl+Shift+Space',
  tvSoundsOn: true,
  // El comportamiento de siempre, antes de que esto fuera configurable: una
  // copia al día (24h), 5 en rotación.
  backupIntervalHours: 24,
  backupCount: 5,
  credentialStamps: {},
  talk: { ...TALK_SETTINGS_DEFAULTS },
  trayHintShown: false,
  lastPickerFolders: {},
  linuxLaunch: {},
};

// Lazy por el mismo motivo que getDbPath() en db/index.ts: app.getPath
// depende de app.setName(), que corre al principio de main/index.ts pero
// después de que este módulo se importe.
const getConfigPath = (): string => join(app.getPath('userData'), 'config.json');

let cached: AppConfig | null = null;

// ── Avisos a la persona (RES-H6, RES-H7) ─────────────────────────────────────
// El fichero de ajustes ilegible y los ajustes que no se pudieron guardar se
// le DICEN, una vez cada uno, en la ventana (hooks/useConfigNoticeToast.ts). El
// main los guarda aquí hasta que el renderer los recoge: al arrancar todavía no
// hay ventana, y con la app en la bandeja tampoco.
let pendingNotices: ConfigNotice[] = [];
let writeFailureAnnounced = false;
let noticeListener: (() => void) | null = null;

/** Los avisos pendientes; se entregan una vez y se olvidan. */
export const takeConfigNotices = (): ConfigNotice[] => {
  const notices = pendingNotices;
  pendingNotices = [];
  return notices;
};

/** Quien quiera enterarse de que hay un aviso nuevo (el IPC, para la ventana). */
export const onConfigNotice = (listener: (() => void) | null): void => {
  noticeListener = listener;
};

const addNotice = (notice: ConfigNotice): void => {
  pendingNotices.push(notice);
  noticeListener?.();
};

const stampOf = (date: Date): string => date.toISOString().replace(/[:.]/g, '-');

// RES-H6: el fichero que no se deja leer se APARTA antes de que se escriba uno
// nuevo encima (antes, el primer ajuste guardado lo pisaba y se perdía). Mover,
// nunca borrar; si ni moverlo se puede, se deja donde está y no se escribe
// encima en toda la sesión (los ajustes viven en memoria hasta cerrar).
let mustNotOverwrite = false;

const setAsideUnreadable = (path: string): void => {
  const aside = `${path}.unreadable-${stampOf(new Date())}`;
  try {
    renameSync(path, aside);
    addNotice({
      title: 'Your settings file couldn’t be read',
      description:
        `Afterplay started with its default settings. The damaged file was kept as ` +
        `${basename(aside)} in ${dirname(aside)}.`,
    });
  } catch (error) {
    console.warn('[config] no se pudo apartar el config.json ilegible:', describeError(error));
    mustNotOverwrite = true;
    addNotice({
      title: 'Your settings file couldn’t be read',
      description:
        `Afterplay started with its default settings and left ${path} as it was. ` +
        'Changes you make now last until you close Afterplay.',
    });
  }
};

/** Por qué no se pudo escribir, en una frase (sin el texto del error). */
export const configWriteReason = (error: unknown, platform: string = process.platform): string => {
  // On Linux the one refusing is not called Windows: "this PC" is the app's word.
  const system = isLinuxPlatform(platform) ? 'This PC' : 'Windows';
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'EPERM' || code === 'EACCES' || code === 'EROFS') {
    return `${system} doesn’t allow changes to the settings file (it may be read-only)`;
  }
  if (code === 'ENOSPC') return 'The disk is full';
  return `${system} reported a problem writing the settings file`;
};

const readConfig = (): AppConfig => {
  if (cached) return cached;

  let next: AppConfig;
  if (existsSync(getConfigPath())) {
    try {
      next = { ...DEFAULT_CONFIG, ...JSON.parse(readFileSync(getConfigPath(), 'utf-8')) };
    } catch (error) {
      // Existe pero no parsea (un corte a mitad de escritura, o alguien lo
      // editó a mano): se aparta con fecha y se le dice a la persona.
      console.warn(
        '[config] config.json ilegible, arranco con los valores por defecto:',
        describeError(error),
      );
      setAsideUnreadable(getConfigPath());
      next = { ...DEFAULT_CONFIG };
    }
  } else {
    // No existe todavía: primer arranque, sin ruido. El próximo
    // setConfigValue() lo crea.
    next = { ...DEFAULT_CONFIG };
  }
  if (next.saveStorageProvider !== 'cloudflare' && next.saveStorageProvider !== 's3') {
    next.saveStorageProvider = 'cloudflare';
  }
  if (!(RECAP_VOICES as readonly string[]).includes(next.recapVoice)) next.recapVoice = 'friend';
  cached = next;
  return next;
};

export const getConfigValue = <K extends keyof AppConfig>(key: K): AppConfig[K] =>
  readConfig()[key];

// RES-H7: escribir NUNCA lanza. Antes, con config.json en solo lectura, cada
// guardado de la posición de la ventana (desde un temporizador) acababa en un
// «A JavaScript error occurred in the main process», y un ajuste cambiado
// volvía atrás sin decir nada. Ahora el valor se queda en memoria (la app lo
// usa hasta cerrar) y la persona lo sabe, una vez, con el motivo.
export const setConfigValue = <K extends keyof AppConfig>(key: K, value: AppConfig[K]): void => {
  const config = { ...readConfig(), [key]: value };
  cached = config;
  if (mustNotOverwrite) return;
  try {
    writeFileAtomicSync(getConfigPath(), JSON.stringify(config, null, 2));
  } catch (error) {
    console.warn('[config] no se pudo guardar config.json:', describeError(error));
    if (writeFailureAnnounced) return;
    writeFailureAnnounced = true;
    addNotice({
      title: 'Your settings couldn’t be saved',
      description:
        `${configWriteReason(error)}: ${getConfigPath()}. ` +
        'Your changes work until you close Afterplay.',
    });
  }
};

/** Solo para tests: vuelve al estado de un proceso recién arrancado. */
export const resetConfigStoreForTests = (): void => {
  cached = null;
  pendingNotices = [];
  writeFailureAnnounced = false;
  mustNotOverwrite = false;
  noticeListener = null;
};

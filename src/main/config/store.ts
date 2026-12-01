import { app } from 'electron';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import type { SaveStorageProvider, TimeFormat } from '../../shared/types';
import { RECAP_VOICES, type RecapVoice } from '../../shared/memory/payload';
import { LIBRARY_COVER_SIZE_DEFAULT } from '../../shared/libraryCoverSize';
import { UPCOMING_PLATFORMS, type UpcomingPlatform } from '../../shared/upcoming';
import { writeFileAtomicSync } from '../lib/atomicWrite';
import { TALK_SETTINGS_DEFAULTS, type TalkSettings } from '../../shared/companion';
import { describeError } from '../lib/safeLog';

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
  // El comportamiento de siempre, antes de que esto fuera configurable: una
  // copia al día (24h), 5 en rotación.
  backupIntervalHours: 24,
  backupCount: 5,
  credentialStamps: {},
  talk: { ...TALK_SETTINGS_DEFAULTS },
};

// Lazy por el mismo motivo que getDbPath() en db/index.ts: app.getPath
// depende de app.setName(), que corre al principio de main/index.ts pero
// después de que este módulo se importe.
const getConfigPath = (): string => join(app.getPath('userData'), 'config.json');

let cached: AppConfig | null = null;

const readConfig = (): AppConfig => {
  if (cached) return cached;

  let next: AppConfig;
  if (existsSync(getConfigPath())) {
    try {
      next = { ...DEFAULT_CONFIG, ...JSON.parse(readFileSync(getConfigPath(), 'utf-8')) };
    } catch (error) {
      // Existe pero no parsea (un corte a mitad de escritura): antes esto
      // reseteaba a DEFAULT_CONFIG en SILENCIO y el usuario perdía carpetas de
      // escaneo, posición de ventana y formato de hora sin enterarse de nada.
      // El writeFileAtomicSync de abajo ya casi lo impide, pero si aún pasa,
      // que al menos quede constancia en el log.
      console.warn(
        '[config] config.json ilegible, arranco con los valores por defecto:',
        describeError(error),
      );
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

export const setConfigValue = <K extends keyof AppConfig>(key: K, value: AppConfig[K]): void => {
  const config = { ...readConfig(), [key]: value };
  cached = config;
  writeFileAtomicSync(getConfigPath(), JSON.stringify(config, null, 2));
};

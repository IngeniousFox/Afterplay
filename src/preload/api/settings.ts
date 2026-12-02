import type { RecapVoice } from '../../shared/memory/payload';
import type { TalkSettings } from '../../shared/companion';
import type { CheckableKey, KeyHealth, KeyState } from '../../shared/keyHealth';
import { invoke, subscribe } from '../ipc';
import type {
  ConfigNotice,
  CredentialsImportResult,
  CredentialsValues,
  SaveCredentialsResult,
  SaveStorageProvider,
  StorageCheck,
  StorageMigrationProgress,
  OverlayShortcutStatus,
  StartupKeysImport,
  SyncFailureInfo,
  TimeFormat,
} from '../../shared/types';

export const settingsApi = {
  getOpenAtLogin: (): Promise<boolean> => invoke('settings:getOpenAtLogin'),
  setOpenAtLogin: (enabled: boolean): Promise<void> => invoke('settings:setOpenAtLogin', enabled),
  getTimeFormat: (): Promise<TimeFormat> => invoke('settings:getTimeFormat'),
  setTimeFormat: (format: TimeFormat): Promise<void> => invoke('settings:setTimeFormat', format),
  // Los sonidos del modo TV (música de fondo y tics), on/off. Por PC.
  getTvSounds: (): Promise<boolean> => invoke('settings:getTvSounds'),
  setTvSounds: (on: boolean): Promise<void> => invoke('settings:setTvSounds', on),
  getRecapVoice: (): Promise<RecapVoice> => invoke('settings:getRecapVoice'),
  setRecapVoice: (voice: RecapVoice): Promise<void> => invoke('settings:setRecapVoice', voice),
  getLibraryCoverSize: (): Promise<number> => invoke('settings:getLibraryCoverSize'),
  setLibraryCoverSize: (size: number): Promise<void> =>
    invoke('settings:setLibraryCoverSize', size),
  // Modo ambiente: minutos de inactividad antes de entrar, 0 = apagado.
  getAmbientIdleMinutes: (): Promise<number> => invoke('settings:getAmbientIdleMinutes'),
  setAmbientIdleMinutes: (minutes: number): Promise<void> =>
    invoke('settings:setAmbientIdleMinutes', minutes),
  // Overlay in-game (OVERLAY.md §12).
  getOverlayEnabled: (): Promise<boolean> => invoke('settings:getOverlayEnabled'),
  setOverlayEnabled: (enabled: boolean): Promise<void> =>
    invoke('settings:setOverlayEnabled', enabled),
  getOverlayShortcut: (): Promise<string> => invoke('settings:getOverlayShortcut'),
  setOverlayShortcut: (accelerator: string): Promise<void> =>
    invoke('settings:setOverlayShortcut', accelerator),
  getOverlayShortcutStatus: (): Promise<OverlayShortcutStatus> =>
    invoke('settings:getOverlayShortcutStatus'),
  // El compañero Talk: por PC, no sincroniza. `setTalk` devuelve el ajuste guardado.
  getTalk: (): Promise<TalkSettings> => invoke('settings:getTalk'),
  setTalk: (patch: Partial<TalkSettings>): Promise<TalkSettings> =>
    invoke('settings:setTalk', patch),
  // Cadencia y retención de la copia local automática.
  getBackupIntervalHours: (): Promise<number> => invoke('settings:getBackupIntervalHours'),
  setBackupIntervalHours: (hours: number): Promise<void> =>
    invoke('settings:setBackupIntervalHours', hours),
  getBackupCount: (): Promise<number> => invoke('settings:getBackupCount'),
  setBackupCount: (count: number): Promise<void> => invoke('settings:setBackupCount', count),
  // null = el último ciclo de sync fue bien (o todavía no hubo ninguno).
  getSyncFailure: (): Promise<SyncFailureInfo | null> => invoke('settings:getSyncFailure'),
  getCredentials: (): Promise<CredentialsValues> => invoke('settings:getCredentials'),
  getSaveStorageProvider: (): Promise<SaveStorageProvider> =>
    invoke('settings:getSaveStorageProvider'),
  // Devuelve los valores ya guardados (normalizados: '' pasa a null) y, si
  // las claves de las partidas no se guardaron, por qué (CLV-H6).
  setCredentials: (
    input: CredentialsValues,
    provider?: SaveStorageProvider,
  ): Promise<SaveCredentialsResult> => invoke('settings:setCredentials', input, provider),
  onStorageMigrationProgress: (
    callback: (progress: StorageMigrationProgress) => void,
  ): (() => void) => subscribe('settings:storageMigrationProgress', callback),
  // CLV-H5: whether the saved cloud-save destination answers.
  getStorageCheck: (): Promise<StorageCheck | null> => invoke('settings:getStorageCheck'),
  checkStorage: (): Promise<StorageCheck> => invoke('settings:checkStorage'),
  getKeyHealth: (): Promise<KeyHealth> => invoke('settings:getKeyHealth'),
  checkKey: (service: CheckableKey): Promise<KeyState> => invoke('settings:checkKey', service),
  // Llevarse las claves a otro PC (main/config/credentials.ts): exportar
  // escribe afterplay-keys.json en la carpeta elegida y devuelve su ruta;
  // importar lo lee del fichero elegido y FUSIONA con lo que ya hubiera.
  exportCredentials: (directory: string): Promise<string> =>
    invoke('settings:exportCredentials', directory),
  importCredentials: (filePath: string): Promise<CredentialsImportResult> =>
    invoke('settings:importCredentials', filePath),
  // Qué pasó con los ficheros de claves importados en el arranque (el soltado
  // en la carpeta de datos y el .env de la 1.x): vacío cuando no había
  // ninguno (o cuando ya se preguntó una vez).
  getStartupKeysImport: (): Promise<StartupKeysImport[]> => invoke('settings:getStartupKeysImport'),
  openDataFolder: (): Promise<void> => invoke('settings:openDataFolder'),
  // RES-H6/H7: los avisos del fichero de ajustes (se entregan una vez).
  takeConfigNotices: (): Promise<ConfigNotice[]> => invoke('settings:takeConfigNotices'),
  onConfigNoticesPending: (callback: () => void): (() => void) =>
    subscribe('settings:configNoticesPending', callback),
};

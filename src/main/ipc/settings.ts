import { app, type IpcMainInvokeEvent } from 'electron';
import { overlayShortcutProblem } from '../../shared/overlayShortcut';
import { emit, handle } from './contractHandlers';
import {
  exportCredentialsTo,
  getCredentials,
  importCredentialsFromFile,
  setCredentials,
  stampCredentialKeys,
  takeStartupKeysImport,
} from '../config/credentials';
import { getConfigValue, onConfigNotice, setConfigValue, takeConfigNotices } from '../config/store';
import { forwardToWindow } from '../windows/forward';
import { getTalkSettings, setTalkSettings } from '../companion/settings';
import { shutdownTalk } from '../companion/talkApp';
import { clampLibraryCoverSize } from '../../shared/libraryCoverSize';
import { invalidateCredentialClients } from '../config/credentialsInvalidate';
import { appCtx } from '../db/v2/appDb';
import { hasIndexedSaveBackups } from '../db/v2/queries/saves';
import { HIDDEN_LAUNCH_ARG } from '../lib/loginItem';
import { isDevProfile } from '../lib/devProfileRules';
import { isLinuxOpenAtLogin, setLinuxOpenAtLogin } from '../lib/linuxAutostart';
import { isE2E } from '../lib/e2e';
import { openPathResult } from '../lib/openPath';
import { getOverlayShortcutStatus, refreshOverlaySettings } from '../windows/overlay';
import { beginStorageMigration, checkStorage, getStorageCheck } from '../saves/r2';
import { KEY_SERVICE_NAMES, type CheckableKey, type KeyState } from '../../shared/keyHealth';
import { getKeyHealth } from '../config/keyHealth';
import { describeError } from '../lib/safeLog';
import { checkIgdbKeys } from '../igdb/auth';
import { checkSgdbKey } from '../sgdb/api';
import { probeSteamKey } from '../steam/api';
import { checkRaKey } from '../ra/api';
import { migrateStorageObjects } from '../saves/migrateStorage';
import { verifyMigratedRestore } from '../saves/verifyStorageRestore';
import { destinationChanged, planStorageSave, storageTargetFrom } from '../saves/storageConfig';
import { savesUserMessage } from '../saves/userMessage';
import { markIdentityReconciled } from '../saves/machine';
import { getSyncRuntime } from '../sync/instance';
import type {
  CredentialsValues,
  SaveCredentialsResult,
  SaveStorageProvider,
  TimeFormat,
} from '../../shared/types';

// SPEC 3E — "iniciar con Windows" como opción activable desde el modal de
// ajustes, no forzada al primer arranque. app.setLoginItemSettings es la API
// nativa de Electron: persiste a nivel de sistema operativo (registro de
// Windows), no en la DB de la app.
//
// En Windows se registra con el argumento marcador (HIDDEN_LAUNCH_ARG) para
// que loginItem.ts pueda reconocer luego "esto lo arrancó Windows solo" en
// process.argv — ver ese archivo para el porqué. getLoginItemSettings()
// tiene que consultarse con los MISMOS args que se usaron al registrar, o
// `openAtLogin` viene mal (así lo dice la propia documentación de Electron).
const loginItemQueryOptions =
  process.platform === 'win32' ? { args: [HIDDEN_LAUNCH_ARG] } : undefined;

// Cada vez que CAMBIAN las credenciales por una acción de la persona (teclearlas
// o importar un fichero): se despiertan los clientes cacheados y se sube el
// cambio al hub para que lo reciban los demás PCs.
const applyCredentialsChange = (): void => {
  invalidateCredentialClients();
  void getSyncRuntime()?.syncCredentials();
};

const hasIndexedBackups = async (): Promise<boolean> => hasIndexedSaveBackups(appCtx());

export const registerSettingsHandlers = (): void => {
  // Linux has no login item API: an XDG autostart entry instead
  // (lib/linuxAutostart.ts), and the setting is whether that entry exists.
  handle('settings:getOpenAtLogin', () =>
    process.platform === 'linux'
      ? isLinuxOpenAtLogin()
      : app.getLoginItemSettings(loginItemQueryOptions).openAtLogin,
  );

  handle('settings:setOpenAtLogin', (_event, enabled: boolean) => {
    // Lo ÚNICO de la app que escribe fuera de la carpeta de datos (el
    // registro de Windows), así que es lo único que el sandbox de e2e.ts no
    // puede aislar por sí solo: aquí se corta. Un test puede pulsar el
    // interruptor y comprobar la UI; el sistema operativo no se entera.
    if (isE2E()) return;
    // Un perfil de desarrollo tampoco: registraría en el arranque de Windows
    // el Electron de desarrollo, no la app.
    if (isDevProfile()) return;
    if (process.platform === 'linux') {
      setLinuxOpenAtLogin(enabled, app.getName());
      return;
    }
    app.setLoginItemSettings(
      process.platform === 'win32'
        ? { openAtLogin: enabled, args: enabled ? [HIDDEN_LAUNCH_ARG] : [] }
        : { openAtLogin: enabled },
    );
  });

  // Formato de hora (12h/24h) — preferencia de la app, no del sistema
  // operativo: se persiste en config/store.ts, no en el registro.
  handle('settings:getTimeFormat', () => getConfigValue('timeFormat'));

  handle('settings:setTimeFormat', (_event, format: TimeFormat) => {
    setConfigValue('timeFormat', format);
  });

  // Los sonidos del modo TV, on/off (TV-H17): se cambian desde su menú Start.
  // Un valor raro en config.json (a mano) cuenta como encendido, el de serie.
  handle('settings:getTvSounds', () => getConfigValue('tvSoundsOn') !== false);

  handle('settings:setTvSounds', (_event, on: boolean) => {
    setConfigValue('tvSoundsOn', on);
  });

  // La voz del narrador de los recaps (J8). Solo afecta a lo que se escriba
  // después: nada se marca como desactualizado al cambiarla.
  handle('settings:getRecapVoice', () => getConfigValue('recapVoice'));

  handle('settings:setRecapVoice', (_event, voice) => {
    setConfigValue('recapVoice', voice);
  });

  // Tamaño de las portadas de Library (slider de su cabecera).
  handle('settings:getLibraryCoverSize', () =>
    clampLibraryCoverSize(getConfigValue('libraryCoverSize')),
  );

  handle('settings:setLibraryCoverSize', (_event, size: number) => {
    setConfigValue('libraryCoverSize', clampLibraryCoverSize(size));
  });

  // Modo ambiente: minutos sin tocar la app antes de que entre, 0 = apagado.
  handle('settings:getAmbientIdleMinutes', () => getConfigValue('ambientIdleMinutes'));

  handle('settings:setAmbientIdleMinutes', (_event, minutes: number) => {
    setConfigValue('ambientIdleMinutes', minutes);
  });

  // Overlay in-game (OVERLAY.md §12): toggle maestro + atajo. Los setters
  // avisan al módulo del overlay para que registre/suelte el atajo EN
  // CALIENTE — con un juego corriendo, cambiar el ajuste debe notarse ya,
  // no en la próxima sesión.
  handle('settings:getOverlayEnabled', () => getConfigValue('overlayEnabled'));

  handle('settings:setOverlayEnabled', (_event, enabled: boolean) => {
    setConfigValue('overlayEnabled', enabled);
    refreshOverlaySettings();
  });

  handle('settings:getOverlayShortcut', () => getConfigValue('overlayShortcut'));

  handle('settings:setOverlayShortcut', (_event, accelerator: string) => {
    // Uno que la pantalla no dejaría grabar (Shift + A, una tecla sola) no
    // se guarda tampoco por aquí (AJU-H1, shared/overlayShortcut.ts).
    const next = accelerator.trim();
    if (next !== '' && overlayShortcutProblem(next) === null) {
      setConfigValue('overlayShortcut', next);
    }
    refreshOverlaySettings();
  });

  handle('settings:getOverlayShortcutStatus', () => getOverlayShortcutStatus());

  // El compañero Talk (AFTERPLAY-2.0.md §15.10): por PC, no sincroniza.
  // Apagarlo cierra el conector local si estaba en marcha.
  handle('settings:getTalk', () => getTalkSettings());

  handle('settings:setTalk', (_event, patch) => {
    const next = setTalkSettings(patch);
    // Apagado: se cortan los turnos en marcha (y su Claude Code) y se para el conector.
    if (!next.enabled) void shutdownTalk();
    return next;
  });

  // Cadencia y retención de la copia local automática (db/dailyBackup.ts).
  // Sin efecto en caliente que avisar: la próxima comprobación es en el
  // próximo arranque, no hay temporizador de fondo que despertar aquí.
  handle('settings:getBackupIntervalHours', () => getConfigValue('backupIntervalHours'));

  handle('settings:setBackupIntervalHours', (_event, hours: number) => {
    setConfigValue('backupIntervalHours', Math.max(1, Math.round(hours)));
  });

  handle('settings:getBackupCount', () => getConfigValue('backupCount'));

  handle('settings:setBackupCount', (_event, count: number) => {
    setConfigValue('backupCount', Math.max(0, Math.round(count)));
  });

  // El escritorio 2.0 ya no sincroniza con Turso (AFTERPLAY-2.0.md, fase 2):
  // no hay fallo de sync que enseñar. El canal se queda hasta que el sync
  // nuevo (fase 3) tenga su propio estado.
  handle('settings:getSyncFailure', () => null);

  // Credenciales de servicios externos (ver config/credentials.ts). Los
  // valores viajan al renderer para poder editarlos en Ajustes — app
  // personal, preload propio, sin contenido remoto: mismo perímetro de
  // confianza que el .env que sustituyen.
  handle('settings:getCredentials', () => getCredentials());

  handle('settings:getSaveStorageProvider', () => getConfigValue('saveStorageProvider'));

  // CLV-H6: every group of keys saves on its own. The cloud-save keys go
  // through their validation (saves/storageConfig.ts, the same one imports
  // use) and, if they are refused, or switching destination fails, they stay
  // as they were while every other key is saved; the reason goes back to be
  // shown next to the Cloud saves group. Before, one half-filled R2 field
  // rejected the whole save, IGDB and Steam included.
  handle(
    'settings:setCredentials',
    async (
      event,
      rawInput: CredentialsValues,
      requestedProvider?: SaveStorageProvider,
    ): Promise<SaveCredentialsResult> => {
      const currentProvider = getConfigValue('saveStorageProvider');
      const provider = requestedProvider ?? currentProvider;
      if (provider !== 'cloudflare' && provider !== 's3') {
        throw new Error('Unknown cloud save provider.');
      }
      const input: CredentialsValues = {
        ...rawInput,
        s3AddressingMode: rawInput.s3AddressingMode?.trim().toLowerCase() || null,
      };
      const currentCredentials = getCredentials();
      const plan = planStorageSave(input, currentCredentials, provider, currentProvider);
      const storageChanged = plan.changed;
      let storageProblem = plan.problem;
      // Everything but the cloud-save keys first, which keep their saved values.
      await setCredentials(storageChanged ? plan.withoutStorage : input);
      if (storageChanged && storageProblem === null) {
        try {
          await saveStorageKeys(event, input, provider, currentProvider, currentCredentials);
        } catch (error) {
          storageProblem = storagePlainMessage(error);
        }
      }
      applyCredentialsChange();
      return { values: getCredentials(), storageProblem };
    },
  );

  // CLV-H5: whether the saved destination answers. Asked on demand only.
  handle('settings:getStorageCheck', () => getStorageCheck());
  handle('settings:checkStorage', () => checkStorage());

  // V19-8: lo que se sabe de cada clave guardada (config/keyHealth.ts), y el
  // «Check now» de las que tienen una petición gratuita que la prueba. Anthropic
  // no está: probarla costaría dinero, la prueban las funciones que la usan.
  handle('settings:getKeyHealth', () => getKeyHealth());
  handle('settings:checkKey', async (_event, service: CheckableKey) => {
    const checks: Record<CheckableKey, () => Promise<KeyState>> = {
      igdb: checkIgdbKeys,
      sgdb: checkSgdbKey,
      steam: probeSteamKey,
      ra: checkRaKey,
    };
    try {
      return await checks[service]();
    } catch (error) {
      console.warn(`[keys] no se pudo comprobar ${service}:`, describeError(error));
      throw new Error(
        `Couldn’t reach ${KEY_SERVICE_NAMES[service]}. Check your internet connection and try again.`,
        { cause: error },
      );
    }
  });

  // Llevarse las claves a otro PC (config/credentials.ts). La carpeta de
  // destino y el fichero de origen los pide el renderer con los MISMOS
  // diálogos que ya usan Backups y Game saves (dialog:pickFolder y
  // dialog:pickFile), así que aquí no hay diálogo propio que mantener.
  handle('settings:exportCredentials', (_event, directory: string) =>
    exportCredentialsTo(directory),
  );

  handle('settings:importCredentials', async (_event, filePath: string) => {
    const result = await importCredentialsFromFile(filePath);
    applyCredentialsChange();
    return result;
  });

  // El fichero soltado en la carpeta de datos (y el .env de la 1.x) se
  // importan en el arranque, cuando todavía no hay ventana: el renderer
  // pregunta al montarse si pasó algo que contar. Se entrega una vez y se olvida.
  handle('settings:getStartupKeysImport', () => takeStartupKeysImport());

  // RES-H6/H7: el fichero de ajustes ilegible o sin poder guardarse. El main
  // guarda el aviso y avisa a la ventana de que hay uno; ella lo recoge (una
  // vez) cuando está a la vista.
  handle('settings:takeConfigNotices', () => takeConfigNotices());
  onConfigNotice(forwardToWindow('settings:configNoticesPending'));

  // Para el camino automático hay que saber DÓNDE se suelta el fichero, y la
  // ruta de userData no se la sabe nadie de memoria — este botón la abre.
  handle('settings:openDataFolder', async (): Promise<void> => {
    const result = await openPathResult(app.getPath('userData'));
    if (!result.ok) {
      console.warn('[settings] no se pudo abrir la carpeta de datos:', result);
    }
  });
};

// The errors of switching or migrating a destination, as a sentence: ours are
// already written for a person; the S3 client's and the sockets' are not.
const storagePlainMessage = (error: unknown): string =>
  error instanceof Error && error.name === 'Error' ? error.message : savesUserMessage(error);

// Saves the cloud-save keys once they passed validation: when the destination
// changes, the backups are migrated and verified first (unchanged from before
// CLV-H6, only moved out of the handler). Throws if the switch cannot be made.
const saveStorageKeys = async (
  event: IpcMainInvokeEvent,
  input: CredentialsValues,
  provider: SaveStorageProvider,
  currentProvider: SaveStorageProvider,
  currentCredentials: CredentialsValues,
): Promise<void> => {
  let source;
  try {
    source = storageTargetFrom(currentProvider, currentCredentials);
  } catch {
    // Un endpoint local antiguo mal escrito se puede corregir, pero no
    // se puede leer de él para migrar copias ya indexadas.
    source = null;
  }
  const destination = storageTargetFrom(provider, input);
  if (provider !== currentProvider && !destination) {
    throw new Error('Complete the new storage credentials before switching.');
  }
  if (!source && destination) {
    const oldAddress =
      currentProvider === 'cloudflare'
        ? `${currentCredentials.r2AccountId ?? ''}|${currentCredentials.r2Bucket ?? ''}`
        : `${currentCredentials.s3Endpoint ?? ''}|${currentCredentials.s3Bucket ?? ''}`;
    const newAddress =
      provider === 'cloudflare'
        ? `${input.r2AccountId ?? ''}|${input.r2Bucket ?? ''}`
        : `${input.s3Endpoint ?? ''}|${input.s3Bucket ?? ''}`;
    if (
      (provider !== currentProvider || (oldAddress !== '|' && oldAddress !== newAddress)) &&
      (await hasIndexedBackups())
    ) {
      throw new Error(
        'Existing backups are indexed, but the current bucket cannot be read. Restore its credentials before changing destination.',
      );
    }
  }
  let migrated = false;
  if (source && destination && destinationChanged(source, destination)) {
    const release = await beginStorageMigration();
    try {
      const result = await migrateStorageObjects(source, destination, (progress) => {
        try {
          if (!event.sender.isDestroyed())
            emit(event.sender, 'settings:storageMigrationProgress', progress);
        } catch {
          // Cerrar Ajustes no interrumpe la copia ni cambia el destino.
        }
      });
      if (result.total === 0 && (await hasIndexedBackups())) {
        throw new Error(
          'Backups are indexed, but the current bucket is empty. Reconcile the old destination before switching.',
        );
      }
      migrated = result.total > 0;
      if (migrated) await verifyMigratedRestore(destination);
    } finally {
      release();
    }
  }
  await setCredentials(input);
  if (provider !== currentProvider) {
    setConfigValue('saveStorageProvider', provider);
    // El destino también viaja al resto de PCs (y con él, qué claves usar).
    stampCredentialKeys(['saveStorageProvider']);
  }
  if (migrated && destination) markIdentityReconciled(destination.identity);
};

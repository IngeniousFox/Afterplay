import { app, safeStorage } from 'electron';
import { parse } from 'dotenv';
import { existsSync, readFileSync, unlinkSync } from 'fs';
import { writeFileAtomicSync } from '../lib/atomicWrite';
import { isDevProfile } from '../lib/devProfileRules';
import { isE2E } from '../lib/e2e';
import { getConfigValue, setConfigValue } from './store';
import {
  CREDENTIAL_KEYS as SHARED_CREDENTIAL_KEYS,
  ENV_BY_CREDENTIAL_KEY,
  SYNC_CREDENTIAL_KEYS,
  type SyncCredentialKey,
} from '../../shared/credentialKeys';
import {
  isSyncedCredentialKey,
  type SyncedCredentialKey,
} from '../../shared/sync/credentialsBundle';
import { join } from 'path';
import type {
  CredentialsImportResult,
  CredentialsValues,
  SaveStorageProvider,
  SkippedKeys,
  StartupKeysImport,
} from '../../shared/types';
import { describeError } from '../lib/safeLog';
import {
  effectiveAddressingMode,
  parseStorageProvider,
  PROVIDER_LABELS,
  STORAGE_KEYS,
  storageFieldsProblem,
  storageIncompleteProblem,
  storageTargetFrom,
} from '../saves/storageConfig';

// Credenciales de servicios externos (Twitch/IGDB, SteamGridDB, Turso),
// guardadas en userData/credentials.json cifradas con safeStorage (DPAPI en
// Windows) — sustituye al .env para SIEMPRE en la app: una instalación
// virgen arranca sin nada, funciona en local, y las claves se meten desde
// Ajustes. El .env del PROYECTO sigue existiendo solo para tooling de
// desarrollo (drizzle-kit, scripts/) que corre fuera de Electron y no puede
// leer safeStorage.
//
// El resto del código NO cambia: todo sigue leyendo process.env en el
// momento de usarlo (igdb/auth, sgdb/client, db/index). Este módulo solo
// decide DE DÓNDE salen esos valores: los carga al arrancar y los actualiza
// en caliente cuando se guardan desde Ajustes.

// El mapa vive en shared/credentialKeys.ts: lo comparte el andamio de los
// tests E2E, que fabrica el credentials.json de su sandbox desde un
// .env.test y no puede importar este fichero (arrastra electron).
const ENV_BY_KEY = ENV_BY_CREDENTIAL_KEY;

const CREDENTIAL_KEYS = SHARED_CREDENTIAL_KEYS;

type StoredKey = keyof CredentialsValues | SyncCredentialKey;

type CredentialsFile = {
  version: 1;
  // false solo si safeStorage no estaba disponible al guardar (raro en
  // Windows) — los valores van entonces en claro, como iba el .env de antes.
  encrypted: boolean;
  values: Partial<Record<StoredKey, string>>;
};

const getFilePath = (): string => join(app.getPath('userData'), 'credentials.json');

// safeStorage solo es asíncrono desde Electron 45 (las variantes síncronas están
// obsoletas y se van a quitar). Para no volver asíncrono a todo el que lee una
// clave, el fichero se descifra UNA vez en initCredentials y los valores en
// claro viven en memoria (como ya vivían en process.env); cada escritura
// actualiza la memoria al momento y cifra y guarda el fichero detrás, en cola.

type DecryptedValue = { value: string | null; reEncrypt: boolean };

const decryptValue = async (stored: string, encrypted: boolean): Promise<DecryptedValue> => {
  if (!encrypted) return { value: stored, reEncrypt: false };
  try {
    const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(
      Buffer.from(stored, 'base64'),
    );
    return { value: result, reEncrypt: shouldReEncrypt };
  } catch (error) {
    // Cifrado con otra cuenta de usuario/máquina (DPAPI es por usuario) o
    // fichero corrupto — se trata como "sin valor" y se re-teclea en Ajustes.
    console.warn('[credentials] no se pudo descifrar un valor guardado:', describeError(error));
    return { value: null, reEncrypt: false };
  }
};

// Los valores en claro de credentials.json. null = initCredentials no ha
// terminado: leer o escribir antes es un error de orden de arranque, y escribir
// pisaría el fichero con solo lo nuevo.
let plainValues: Partial<Record<StoredKey, string>> | null = null;

const loadedValues = (): Partial<Record<StoredKey, string>> => {
  if (!plainValues) throw new Error('[credentials] usadas antes de initCredentials()');
  return plainValues;
};

const readFile = (): CredentialsFile | null => {
  try {
    return JSON.parse(readFileSync(getFilePath(), 'utf-8')) as CredentialsFile;
  } catch {
    return null;
  }
};

const STORED_KEYS: readonly StoredKey[] = [...CREDENTIAL_KEYS, ...SYNC_CREDENTIAL_KEYS];

const persist = async (values: Partial<Record<StoredKey, string>>): Promise<void> => {
  // false solo si no hay cifrado (raro): entonces todo va en claro, como antes.
  const canEncrypt = await safeStorage.isAsyncEncryptionAvailable();
  const stored: CredentialsFile['values'] = {};
  for (const key of STORED_KEYS) {
    const value = values[key];
    if (!value) continue;
    stored[key] = canEncrypt
      ? (await safeStorage.encryptStringAsync(value)).toString('base64')
      : value;
  }
  const file: CredentialsFile = { version: 1, encrypted: canEncrypt, values: stored };
  // Atómico: un credentials.json truncado por un cierre a mitad de escritura
  // es justo lo que dispara la reimportación del .env legado en el arranque
  // (ver initCredentials) — y en desarrollo eso puede acabar apuntando a la
  // base de producción. Mejor que no exista a que exista a medias.
  writeFileAtomicSync(getFilePath(), JSON.stringify(file, null, 2));
};

// Las escrituras se guardan EN ORDEN: una más nueva nunca acaba pisada en el
// fichero por una anterior que tardó más en cifrarse.
let persistQueue: Promise<void> = Promise.resolve();

/**
 * Deja `values` como el contenido entero de credentials.json: en memoria al
 * momento, en el fichero cuando se resuelve la promesa (que falla si no se pudo
 * guardar). Quien necesite saberlo guardado —antes de borrar un fichero en
 * claro, antes de responder a Ajustes— la espera.
 */
const writeAll = (values: Partial<Record<StoredKey, string>>): Promise<void> => {
  loadedValues();
  const snapshot: Partial<Record<StoredKey, string>> = {};
  for (const key of STORED_KEYS) {
    const value = values[key];
    if (value) snapshot[key] = value;
  }
  plainValues = snapshot;
  const job = persistQueue.then(() => persist(snapshot));
  persistQueue = job.catch((error: unknown) => {
    console.error('[credentials] no se pudo guardar credentials.json:', describeError(error));
  });
  return job;
};

/** Se resuelve cuando todo lo escrito hasta ahora está en el fichero. */
export const credentialsSaved = (): Promise<void> => persistQueue;

// Las claves de servicios (IGDB, R2…). Las del sync se CONSERVAN tal como
// estaban: ninguna ruta que reescribe estas (guardar desde Ajustes, importar un
// fichero de claves, el .env legado) debe poder borrar el emparejado del hub.
const writeValues = (values: Partial<Record<keyof CredentialsValues, string>>): Promise<void> =>
  writeAll({ ...values, ...getSyncCredentials() });

// ── SELLOS PARA EL SYNC DE CREDENCIALES ─────────────────────────────────────
//
// Cada clave sincronizada lleva el momento en que una PERSONA la cambió por
// última vez (config.json → credentialStamps). Con eso el hub decide, clave a
// clave, cuál es la más nueva entre los PCs (shared/sync/credentialsBundle.ts).
// Solo se sella lo que cambia de verdad: guardar Ajustes sin tocar una clave no
// le pone fecha nueva, o un PC con el formulario viejo pisaría a otro.

const normalize = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
};

export const getCredentialStamps = (): Record<string, number> => ({
  ...getConfigValue('credentialStamps'),
});

/** Sella `keys` con la hora de ahora (también el destino de las partidas guardadas). */
export const stampCredentialKeys = (keys: readonly SyncedCredentialKey[]): void => {
  if (keys.length === 0) return;
  const stamps = getCredentialStamps();
  const now = Date.now();
  for (const key of keys) stamps[key] = now;
  setConfigValue('credentialStamps', stamps);
};

// Escribe las claves de servicios y sella las SINCRONIZADAS cuyo valor cambió.
const writeStampedValues = (
  values: Partial<Record<keyof CredentialsValues, string>>,
): Promise<void> => {
  const before = getCredentials();
  const saved = writeValues(values);
  const changed = CREDENTIAL_KEYS.filter(
    (key) => isSyncedCredentialKey(key) && normalize(before[key]) !== normalize(values[key]),
  ) as SyncedCredentialKey[];
  stampCredentialKeys(changed);
  return saved;
};

// Los valores en claro actuales (descifrados). null = sin configurar.
export const getCredentials = (): CredentialsValues => {
  const values = loadedValues();
  const result = {} as CredentialsValues;
  for (const key of CREDENTIAL_KEYS) result[key] = values[key] ?? null;
  return result;
};

// El emparejado con el hub del sync 2.0 (main/sync/runtime.ts). Nunca pasa por
// `CredentialsValues` ni por process.env: ver SYNC_CREDENTIAL_KEYS.
export type SyncCredentials = { hubUrl: string; token: string };

const getSyncCredentials = (): Partial<Record<SyncCredentialKey, string>> => {
  const values = loadedValues();
  const out: Partial<Record<SyncCredentialKey, string>> = {};
  for (const key of SYNC_CREDENTIAL_KEYS) {
    const value = values[key];
    if (value) out[key] = value;
  }
  return out;
};

/** null si este PC no está emparejado (o falta una de las dos, o no se pudo descifrar). */
export const readSyncCredentials = (): SyncCredentials | null => {
  const { syncHubUrl, syncHubToken } = getSyncCredentials();
  return syncHubUrl && syncHubToken ? { hubUrl: syncHubUrl, token: syncHubToken } : null;
};

const serviceValues = (): Partial<Record<keyof CredentialsValues, string>> => {
  const all = getCredentials();
  const out: Partial<Record<keyof CredentialsValues, string>> = {};
  for (const key of CREDENTIAL_KEYS) {
    const value = all[key];
    if (value) out[key] = value;
  }
  return out;
};

export const writeSyncCredentials = (credentials: SyncCredentials): Promise<void> =>
  writeAll({ ...serviceValues(), syncHubUrl: credentials.hubUrl, syncHubToken: credentials.token });

export const clearSyncCredentials = (): Promise<void> => writeAll(serviceValues());

const applyToEnv = (values: CredentialsValues): void => {
  for (const key of CREDENTIAL_KEYS) {
    const envName = ENV_BY_KEY[key];
    const value = values[key];
    if (value) process.env[envName] = value;
    else delete process.env[envName];
  }
};

// Guardado desde Ajustes: persiste y actualiza process.env EN CALIENTE — el
// que llama (ipc/settings) se encarga además de invalidar los clientes
// cacheados que capturaron la clave vieja (token de Twitch, cliente SGDB).
export const setCredentials = (input: CredentialsValues): Promise<void> => {
  const normalized = {} as CredentialsValues;
  for (const key of CREDENTIAL_KEYS) {
    const trimmed = input[key]?.trim() ?? '';
    normalized[key] = trimmed === '' ? null : trimmed;
  }
  const toStore: Partial<Record<keyof CredentialsValues, string>> = {};
  for (const key of CREDENTIAL_KEYS) {
    const value = normalized[key];
    if (value) toStore[key] = value;
  }
  const saved = writeStampedValues(toStore);
  applyToEnv(normalized);
  return saved;
};

// Aplica lo que llegó del hub (main/sync/appRuntime.ts): escribe los valores
// dados SIN poner sello nuevo —se queda el sello de origen que traen— y
// actualiza process.env como `setCredentials`. `null` borra la clave. Solo
// admite claves sincronizadas: Turso y el emparejado del hub se conservan tal
// cual, venga lo que venga. El que llama invalida los clientes cacheados.
export const applySyncedCredentials = (
  values: Partial<Record<keyof CredentialsValues, string | null>>,
  stamps: Partial<Record<string, number>>,
): Promise<void> => {
  const current = getCredentials();
  const next = { ...current };
  for (const key of CREDENTIAL_KEYS) {
    if (!isSyncedCredentialKey(key) || !(key in values)) continue;
    next[key] = normalize(values[key]);
  }
  const toStore: Partial<Record<keyof CredentialsValues, string>> = {};
  for (const key of CREDENTIAL_KEYS) {
    const value = next[key];
    if (value) toStore[key] = value;
  }
  const saved = writeValues(toStore);
  const merged = getCredentialStamps();
  for (const [key, stamp] of Object.entries(stamps)) {
    if (typeof stamp === 'number') merged[key] = stamp;
  }
  setConfigValue('credentialStamps', merged);
  applyToEnv(next);
  return saved;
};

// El HOST de una base remota, para el log. Los dos caminos que IMPORTAN
// claves de fuera (el .env legado de abajo y el fichero de traslado de más
// abajo) deciden con qué base habla la app, y el 3-ago-2026 nos costó un
// susto: una instancia de prueba con carpeta de datos nueva importó el .env
// del proyecto —que entonces tenía la base REAL activa— y acabó empujándole
// una migración a producción. Desde entonces se dice en voz alta QUÉ base
// entra. Solo el host, jamás el token: esto acaba pegado en informes de error.
//
// EXPORTADA porque el tercer sitio que anuncia base —db/index.ts, en cada log
// de conexión— tenía su propia copia byte a byte de esto, con este mismo
// incidente contado otra vez encima. Es la función que decide qué base se
// canta, o sea el dato exacto que costó el susto: cambiarle el formato (por
// ejemplo, distinguir prod de test con algo más que el primer segmento del
// host) tenía que hacerse dos veces o no servía de nada. Esta firma es la
// buena de las dos: recibe la url en vez de leer process.env por dentro.
export const remoteLabel = (databaseUrl: string | null | undefined): string => {
  if (!databaseUrl) return 'sin remota';
  try {
    return new URL(databaseUrl).hostname.split('.')[0];
  } catch {
    return 'remota desconocida';
  }
};

// ── LLEVARSE LAS CLAVES A OTRO PC ──────────────────────────────────────────
//
// credentials.json NO se puede copiar y ya: safeStorage cifra con DPAPI, que
// es por usuario y por máquina, así que en el PC de destino no descifra nada
// (decryptValue lo trata como "sin valor" y te quedas sin claves creyendo
// que las llevas). El traslado tiene por eso su propio fichero, en claro,
// que la app vuelve a cifrar en cuanto lo importa.
//
// Que vaya en claro es deliberado y es la parte incómoda: el destino tiene
// que poder leerlo sin saber nada del origen, y el camino automático
// —soltarlo en la carpeta de datos— ocurre en el arranque, sin nadie delante
// a quien pedirle una contraseña. Es el mismo trato que tenía el .env al que
// esto sustituyó, con dos mejoras: vive donde tú lo dejes, y en cuanto se
// aplica se BORRA (ver importDroppedKeysFile — "retirarlo" fue durante un
// tiempo renombrarlo, que dejaba las claves legibles ahí para siempre).
export const KEYS_FILE_NAME = 'afterplay-keys.json';

// Se escribe con los NOMBRES DE ENTORNO, no con las claves internas del tipo:
// son los que ya reconoce cualquiera que haya visto un .env de esto, así el
// fichero se puede escribir a mano y sigue valiendo. De paso, renombrar un
// campo de CredentialsValues no invalida los ficheros exportados ayer.
type KeysFileShape = {
  afterplayKeys: 1;
  exportedAt: string;
  keys: Record<string, string>;
};

// Escribe afterplay-keys.json en la carpeta elegida y devuelve la ruta. Si ya
// había uno, se pisa a propósito: es el mismo fichero con las claves de
// ahora, no una copia más que confunda sobre cuál es la buena.
// CLV-H8: the cloud-save destination chosen on this PC is not a key (it lives
// in config.json) but another PC needs it to restore the same setup, so it
// travels in the file under this name.
export const STORAGE_PROVIDER_ENV = 'SAVE_STORAGE_PROVIDER';

const hasStorageValues = (values: CredentialsValues): boolean =>
  [...STORAGE_KEYS.cloudflare, ...STORAGE_KEYS.s3].some((key) => Boolean(values[key]));

export const exportCredentialsTo = (directory: string): string => {
  const current = getCredentials();
  const keys: Record<string, string> = {};
  for (const key of CREDENTIAL_KEYS) {
    // CLV-H8: the addressing an S3 destination really uses, even when it was
    // never changed from the default (path) and so never stored.
    const value = key === 's3AddressingMode' ? effectiveAddressingMode(current) : current[key];
    if (value) keys[ENV_BY_KEY[key]] = value;
  }
  // Exportar la nada escribiría un fichero de aspecto correcto que en el otro
  // PC no importa nada — y ahí ya no hay forma de saber de quién fue la
  // culpa. Mejor negarse aquí, con el usuario delante.
  if (Object.keys(keys).length === 0) {
    throw new Error('There are no keys to export yet — add some above first.');
  }
  if (hasStorageValues(current)) keys[STORAGE_PROVIDER_ENV] = getConfigValue('saveStorageProvider');

  const file: KeysFileShape = {
    afterplayKeys: 1,
    exportedAt: new Date().toISOString(),
    keys,
  };
  const path = join(directory, KEYS_FILE_NAME);
  writeFileAtomicSync(path, JSON.stringify(file, null, 2));
  console.log(`[credentials] exportadas ${Object.keys(keys).length} claves a ${path}`);
  return path;
};

// Qué se acepta al importar, en este orden: nuestro export (objeto con
// `keys`), un JSON plano de NOMBRE -> valor (escrito a mano) y un .env de
// toda la vida, que es lo que mucha gente ya tiene de antes y no cuesta nada
// admitir. Lo que no sea una cadena se ignora en vez de reventar: un campo de
// más en el fichero no puede tumbar la importación entera.
const parseKeysFile = (text: string): Record<string, string> => {
  const trimmed = text.trim();
  if (!trimmed.startsWith('{')) return parse(trimmed);

  const parsed = JSON.parse(trimmed) as Record<string, unknown>;
  const source = (
    typeof parsed.keys === 'object' && parsed.keys !== null ? parsed.keys : parsed
  ) as Record<string, unknown>;
  const values: Record<string, string> = {};
  for (const [name, value] of Object.entries(source)) {
    if (typeof value === 'string') values[name] = value;
  }
  return values;
};

// Importar FUSIONA, nunca reemplaza: un fichero que solo trae la key de Steam
// no puede dejarte sin la de IGDB. Lo que no venga en el fichero se queda
// exactamente como estaba.
//
// CLV-H1: the storage block goes through the same validation as the form
// (saves/storageConfig.ts). A destination whose values are wrong is not
// imported at all —what was saved stays— while the rest of the file is, and
// the result says which part was skipped and why. The destination chosen on
// the other PC (CLV-H8) is applied only where nothing is set up yet: on a PC
// that already backs up somewhere, switching moves the backups, and that is
// done in Integrations, where it migrates them.
type PreparedImport = {
  incoming: Partial<Record<keyof CredentialsValues, string>>;
  skipped: SkippedKeys[];
  provider: SaveStorageProvider | null;
};

const prepareImport = (raw: Record<string, string>, current: CredentialsValues): PreparedImport => {
  const incoming: Partial<Record<keyof CredentialsValues, string>> = {};
  for (const key of CREDENTIAL_KEYS) {
    const value = raw[ENV_BY_KEY[key]]?.trim();
    if (value) incoming[key] = key === 's3AddressingMode' ? value.toLowerCase() : value;
  }

  const skipped: SkippedKeys[] = [];
  for (const provider of ['cloudflare', 's3'] as const) {
    const keys = STORAGE_KEYS[provider];
    if (!keys.some((key) => incoming[key])) continue;
    const problem = storageFieldsProblem(provider, { ...current, ...incoming });
    if (problem === null) continue;
    skipped.push({ part: `Cloud saves (${PROVIDER_LABELS[provider]})`, reason: problem });
    for (const key of keys) delete incoming[key];
  }

  let provider: SaveStorageProvider | null = null;
  const rawProvider = raw[STORAGE_PROVIDER_ENV];
  if (rawProvider?.trim()) {
    const requested = parseStorageProvider(rawProvider);
    const currentProvider = getConfigValue('saveStorageProvider');
    const after = { ...current, ...incoming };
    let currentWorks: boolean;
    try {
      currentWorks = storageTargetFrom(currentProvider, current) !== null;
    } catch {
      currentWorks = false;
    }
    const part = 'Cloud saves destination';
    if (requested === null) {
      skipped.push({ part, reason: `“${rawProvider.trim()}” is not cloudflare or s3.` });
    } else if (requested !== currentProvider) {
      const incomplete = storageIncompleteProblem(requested, after);
      if (currentWorks) {
        skipped.push({
          part,
          reason: `This PC keeps backing up to ${PROVIDER_LABELS[currentProvider]}. Switching moves your backups, so it is done in Settings › Integrations.`,
        });
      } else if (incomplete !== null) {
        skipped.push({ part, reason: incomplete });
      } else {
        provider = requested;
      }
    }
  }
  return { incoming, skipped, provider };
};

/** Applies a prepared import: merged with what was there, stamped, in process.env. */
const applyImport = (
  { incoming, provider }: PreparedImport,
  current: CredentialsValues,
): Promise<void> => {
  const merged: Partial<Record<keyof CredentialsValues, string>> = {};
  for (const key of CREDENTIAL_KEYS) {
    const value = incoming[key] ?? current[key];
    if (value) merged[key] = value;
  }
  const saved = writeStampedValues(merged);
  if (provider !== null) {
    setConfigValue('saveStorageProvider', provider);
    stampCredentialKeys(['saveStorageProvider']);
  }
  applyToEnv(getCredentials());
  return saved;
};

const importKeys = async (raw: Record<string, string>): Promise<CredentialsImportResult> => {
  const current = getCredentials();
  const prepared = prepareImport(raw, current);
  const imported = Object.keys(prepared.incoming).length;
  // Ni una sola clave conocida: casi seguro el fichero equivocado (otro json
  // cualquiera, el export de otra cosa). Fallar aquí es lo único que
  // distingue "te has traído el fichero que no era" de "ya estaba importado".
  // Un fichero cuyas claves se saltaron todas sí es de los nuestros: se dice
  // qué se saltó.
  if (imported === 0 && prepared.skipped.length === 0 && prepared.provider === null) {
    throw new Error("That file doesn't have any Afterplay keys in it.");
  }

  await applyImport(prepared, current);
  for (const { part, reason } of prepared.skipped) {
    console.warn(`[credentials] no importado: ${part}: ${reason}`);
  }
  return { imported, values: getCredentials(), skipped: prepared.skipped };
};

export const importCredentialsFromFile = async (path: string): Promise<CredentialsImportResult> => {
  let text: string;
  try {
    text = readFileSync(path, 'utf-8');
  } catch {
    throw new Error("Couldn't read that file.");
  }

  let raw: Record<string, string>;
  try {
    raw = parseKeysFile(text);
  } catch {
    throw new Error("That file isn't a keys file — expected the JSON that Export writes.");
  }

  const result = await importKeys(raw);
  console.log(
    `[credentials] importadas ${result.imported} claves de ${path} -> DB [${remoteLabel(result.values.databaseUrl)}]`,
  );
  return result;
};

// Los avisos de los ficheros importados en el arranque, esperando a que exista
// un renderer al que contárselos: la importación ocurre mucho antes de que
// haya ventana. Se consumen una vez (ver takeStartupKeysImport).
let startupKeysImports: StartupKeysImport[] = [];

export const takeStartupKeysImport = (): StartupKeysImport[] => {
  const pending = startupKeysImports;
  startupKeysImports = [];
  return pending;
};

// CLV-H7 / ARM-67: the two files imported at startup (afterplay-keys.json and
// the 1.x `.env`) hold every key in clear text. Both are DELETED once their
// keys are saved (encrypted), and the notice says so; if the deletion fails
// the notice says that too, so a readable copy never stays behind silently.
// (The `.env` used to be renamed to `.env.imported.bak`, which kept it
// readable next to the encrypted credentials.json forever.)
const removeImportedFile = (path: string): boolean => {
  try {
    unlinkSync(path);
    return true;
  } catch (error) {
    console.warn(
      '[credentials] no se pudo borrar el fichero de claves importado:',
      describeError(error),
    );
    return false;
  }
};

// El camino AUTOMÁTICO: dejas afterplay-keys.json en la carpeta de datos y
// abres la app. Se mira en CADA arranque —no solo cuando faltan credenciales,
// como el .env legado de abajo— porque soltar el fichero es una orden
// explícita de "usa estas", y el caso normal es una app que ya tenía las
// suyas: las viejas, o las de otra cuenta.
const importDroppedKeysFile = async (): Promise<void> => {
  const path = join(app.getPath('userData'), KEYS_FILE_NAME);
  if (!existsSync(path)) return;

  try {
    // Esperado hasta que las claves están GUARDADAS (cifradas): solo entonces
    // se puede borrar el fichero en claro.
    const { imported, skipped } = await importCredentialsFromFile(path);
    // BORRADO en cuanto se aplica, no renombrado (también con una parte
    // saltada: el aviso dice cuál y por qué, y se teclea en Integrations).
    //
    // Retirarlo es obligatorio por lo de siempre: si se quedara, cada arranque
    // volvería a pisar con él lo que hayas cambiado en Ajustes desde entonces.
    // Pero aquí se renombraba a `.imported.bak` y eso dejaba el fichero EN
    // CLARO —con el token de Turso, la key de Anthropic y las de R2 dentro—
    // tirado para siempre en la misma carpeta userData, al lado del
    // credentials.json que safeStorage cifra precisamente para que esos
    // valores no estén legibles en reposo. Las claves ya están guardadas y
    // cifradas cuando se llega aquí, así que la copia legible no salva nada
    // que no esté salvado: solo alarga la ventana en la que basta con leer un
    // fichero de texto.
    const removed = removeImportedFile(path);
    startupKeysImports.push({ ok: true, fileName: KEYS_FILE_NAME, imported, skipped, removed });
  } catch (error) {
    // NO se retira: se deja donde está para poder corregirlo y volver a
    // arrancar. Y el fallo viaja al renderer, que es quien puede decirlo.
    const message = error instanceof Error ? error.message : String(error);
    startupKeysImports.push({ ok: false, fileName: KEYS_FILE_NAME, message });
    console.error(`[credentials] no se pudo importar ${path}: ${message}`);
  }
};

// Migración única desde el mundo .env: si todavía no existe credentials.json
// pero hay un .env con valores (el de userData que la app instalada usaba, o
// el del proyecto en desarrollo), se importan con la misma validación que el
// fichero de claves y el de userData se BORRA (CLV-H7) — a partir de ahí el
// .env deja de leerse para siempre, y el aviso lo cuenta.
const importLegacyEnv = async (): Promise<void> => {
  // En un test de extremo a extremo, JAMÁS. Su carpeta de datos es virgen, o
  // sea que sin esta salida caería aquí y adoptaría el .env del proyecto —
  // que lleva la base que el dueño tenga activa ese día. Es el escenario
  // exacto del 3-ago-2026, y la razón de que el modo E2E exista (ver e2e.ts).
  if (isE2E()) return;
  // Y en un perfil de desarrollo tampoco, por el mismo motivo: su carpeta
  // nace sin credentials.json y el .env del proyecto puede apuntar a la base
  // real. Las claves de un perfil son las de su carpeta (ver devProfile.ts).
  if (isDevProfile()) return;

  const userDataEnvPath = join(app.getPath('userData'), '.env');
  const candidates = [userDataEnvPath];
  if (!app.isPackaged) candidates.push(join(process.cwd(), '.env'));

  for (const envPath of candidates) {
    if (!existsSync(envPath)) continue;
    try {
      const parsed = parse(readFileSync(envPath, 'utf-8'));
      const current = getCredentials();
      const prepared = prepareImport(parsed, current);
      const imported = Object.keys(prepared.incoming).length;
      if (imported === 0 && prepared.skipped.length === 0) continue;

      await applyImport(prepared, current);
      // Se dice QUÉ base remota traen, no solo de dónde vienen: este es el
      // punto exacto donde un .env decide con qué base habla la app (ver
      // remoteLabel para el susto que lo trajo).
      console.log(
        `[credentials] importadas del .env legado (${envPath}) -> DB [${remoteLabel(getCredentials().databaseUrl)}]`,
      );
      if (envPath === userDataEnvPath) {
        // Solo se retira (y se avisa) el de userData — el del proyecto es la
        // fuente del tooling de desarrollo (drizzle-kit/scripts) y no se toca.
        const removed = removeImportedFile(userDataEnvPath);
        startupKeysImports.push({
          ok: true,
          fileName: '.env',
          imported,
          skipped: prepared.skipped,
          removed,
        });
      }
      return;
    } catch (error) {
      console.warn(`[credentials] no se pudo importar ${envPath}:`, describeError(error));
      if (envPath === userDataEnvPath) {
        startupKeysImports.push({
          ok: false,
          fileName: '.env',
          message: "Afterplay couldn't read it. It is still in the app folder.",
        });
      }
    }
  }
};

// Llamar UNA vez en el arranque, tras app.whenReady() (safeStorage lo exige),
// ESPERARLA, y ANTES de runMigrations() — la conexión con Turso y el push de
// migraciones leen process.env en ese momento.
export const initCredentials = async (): Promise<void> => {
  // Todo se descifra aquí, una vez (ver plainValues). Un valor que no
  // descifra se queda sin valor, como antes.
  const file = readFile();
  const values: Partial<Record<StoredKey, string>> = {};
  let reEncrypt = false;
  for (const key of STORED_KEYS) {
    const stored = file?.values[key];
    if (!stored) continue;
    const { value, reEncrypt: again } = await decryptValue(stored, file?.encrypted ?? false);
    if (value) values[key] = value;
    if (again) reEncrypt = true;
  }
  plainValues = values;
  // La clave del sistema cambió (safeStorage lo dice al descifrar): se guarda
  // otra vez con la nueva.
  if (reEncrypt) void writeAll(values);

  // Gatear por PRESENCIA del fichero, no por readFile(): readFile() devuelve
  // null tanto si falta como si está corrupto, y un credentials.json truncado
  // (un cierre a mitad de escritura) disparaba importLegacyEnv() — que en
  // desarrollo relee el .env del PROYECTO y puede adoptar la DATABASE_URL de
  // producción (el incidente del 3-ago-2026). Si existe pero no parsea, se
  // avisa fuerte y NO se importa: mejor arrancar sin credenciales (se
  // re-teclean en Ajustes) que hablar con la base equivocada.
  if (existsSync(getFilePath())) {
    if (!file) {
      console.error(
        '[credentials] credentials.json existe pero no se pudo leer/parsear — NO se importa el .env legado. Re-introduce las claves en Ajustes.',
      );
    }
  } else {
    await importLegacyEnv();
  }
  // Y el traslado desde otro PC, que va aparte del bloque de arriba a
  // propósito: no se condiciona a que falten credenciales (ver
  // importDroppedKeysFile). Nunca lanza — un fichero mal escrito no puede
  // impedir que la app arranque con lo que ya tenía.
  await importDroppedKeysFile();
  applyToEnv(getCredentials());
};

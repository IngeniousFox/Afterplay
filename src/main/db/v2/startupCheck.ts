import {
  closeSync,
  constants as fsConstants,
  copyFileSync,
  existsSync,
  openSync,
  readdirSync,
  renameSync,
  statSync,
  unlinkSync,
} from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { LOCAL_DATABASE_FILE } from './importer/appData';

// LA BASE ANTES DE ABRIRLA (RES-H2, RES-H4, RES-H5, RES-H10).
//
// Un solo camino, decidido ANTES de que nada escriba: se mira el fichero en
// SOLO LECTURA y se dice en qué estado está. Quien llama (bootstrap/
// databaseGate.ts) pregunta a la persona cuando hace falta; este módulo no
// enseña nada y no depende de Electron, para poder probarlo entero.
//
// Lo único que escribe este fichero es `setAside` (mover a un lado con un
// nombre con fecha) y `restoreBackup` (copiar una copia a un sitio VACÍO). No
// borra ni pisa nunca una base: si el destino existe, se para.

/** Lo que SQLite puede dejar junto a una base. */
const SIDECARS = ['-wal', '-shm', '-journal'] as const;

export type DatabaseInspection =
  /** Existe, se lee entera y todas sus migraciones son conocidas. */
  | { readonly kind: 'healthy' }
  /** No hay base (o 0 bytes, o un fichero sin ninguna tabla). */
  | { readonly kind: 'absent'; readonly detail: 'missing' | 'empty' }
  /** Existe pero no se puede leer como base: dañada o truncada. */
  | { readonly kind: 'damaged'; readonly reason: string }
  /** Otro programa la tiene bloqueada. */
  | { readonly kind: 'busy'; readonly reason: string }
  /** Windows no deja leerla (permisos). */
  | { readonly kind: 'denied'; readonly reason: string }
  /** La escribió una versión más nueva: tiene migraciones que esta no conoce. */
  | {
      readonly kind: 'newer';
      readonly unknownMigrations: readonly string[];
      /** La versión de Afterplay que la escribió, si la base lo dice. */
      readonly writtenBy: string | null;
    };

/** Las migraciones que conoce este build: carpetas `AAAAMMDDhhmmss_nombre/migration.sql`. */
export interface KnownMigrations {
  readonly names: ReadonlySet<string>;
  readonly millis: ReadonlySet<number>;
}

// El mismo cálculo que `formatToMillis` de drizzle-orm (no se exporta): el
// `created_at` que el migrador guarda en `__drizzle_migrations`.
const folderMillis = (name: string): number =>
  Date.UTC(
    Number(name.slice(0, 4)),
    Number(name.slice(4, 6)) - 1,
    Number(name.slice(6, 8)),
    Number(name.slice(8, 10)),
    Number(name.slice(10, 12)),
    Number(name.slice(12, 14)),
  );

export function readKnownMigrations(migrationsFolder: string): KnownMigrations {
  const names = readdirSync(migrationsFolder).filter((name) =>
    existsSync(join(migrationsFolder, name, 'migration.sql')),
  );
  return { names: new Set(names), millis: new Set(names.map(folderMillis)) };
}

/** El código de SQLite de un error de `node:sqlite` (el primario, sin el extendido). */
export const sqliteCode = (error: unknown): number | null => {
  const code = (error as { errcode?: unknown } | null)?.errcode;
  return typeof code === 'number' ? code & 0xff : null;
};

const SQLITE_PERM = 3;
const SQLITE_BUSY = 5;
const SQLITE_LOCKED = 6;
const SQLITE_READONLY = 8;
const SQLITE_IOERR = 10;
const SQLITE_CORRUPT = 11;
const SQLITE_CANTOPEN = 14;
const SQLITE_NOTADB = 26;

/** ¿Es un error de permisos (del sistema o de SQLite)? */
export const isPermissionError = (error: unknown): boolean => {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'EPERM' || code === 'EACCES' || code === 'EROFS') return true;
  const sqlite = sqliteCode(error);
  return sqlite === SQLITE_PERM || sqlite === SQLITE_READONLY || sqlite === SQLITE_CANTOPEN;
};

const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * El estado de `Afterplay2.db` en `userDataDir`, mirado en solo lectura. No
 * cambia nada del fichero (abrir en solo lectura una base en WAL puede crear su
 * `-shm`, como cualquier apertura normal).
 */
export function inspectLocalDatabase(
  userDataDir: string,
  known: KnownMigrations,
): DatabaseInspection {
  return inspectDatabaseFile(join(userDataDir, LOCAL_DATABASE_FILE), known);
}

/** Lo mismo para cualquier fichero (una copia de seguridad antes de usarla). */
export function inspectDatabaseFile(path: string, known: KnownMigrations): DatabaseInspection {
  let size: number;
  try {
    size = statSync(path).size;
  } catch (error) {
    if ((error as { code?: unknown }).code === 'ENOENT')
      return { kind: 'absent', detail: 'missing' };
    return isPermissionError(error)
      ? { kind: 'denied', reason: reasonOf(error) }
      : { kind: 'damaged', reason: reasonOf(error) };
  }
  if (size === 0) return { kind: 'absent', detail: 'empty' };

  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(path, { readOnly: true });
    // Recorre la base entera en solo lectura: una base de texto falla al
    // abrir, una truncada aquí («malformed»), antes de que el migrador o la
    // primera consulta escriban nada en ella.
    const check = db.prepare('PRAGMA quick_check(1)').all() as Record<string, unknown>[];
    const verdict = check.length > 0 ? Object.values(check[0])[0] : 'ok';
    if (verdict !== 'ok') return { kind: 'damaged', reason: String(verdict) };

    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as {
      name: string;
    }[];
    if (tables.length === 0) return { kind: 'absent', detail: 'empty' };
    if (!tables.some((table) => table.name === '__drizzle_migrations')) {
      // Tablas pero ninguna migración: no es una base de Afterplay 2.0.
      return { kind: 'damaged', reason: 'no migrations table' };
    }

    const applied = db
      .prepare('SELECT name, created_at AS createdAt FROM "__drizzle_migrations"')
      .all() as { name: unknown; createdAt: unknown }[];
    const unknown = applied.filter((row) =>
      typeof row.name === 'string' && row.name !== ''
        ? !known.names.has(row.name)
        : !known.millis.has(Number(row.createdAt)),
    );
    if (unknown.length > 0) {
      return {
        kind: 'newer',
        unknownMigrations: unknown.map((row) =>
          typeof row.name === 'string' && row.name !== '' ? row.name : String(row.createdAt),
        ),
        writtenBy: newestAppVersion(db),
      };
    }
    return { kind: 'healthy' };
  } catch (error) {
    const code = sqliteCode(error);
    if (code === SQLITE_BUSY || code === SQLITE_LOCKED) {
      return { kind: 'busy', reason: reasonOf(error) };
    }
    if (isPermissionError(error)) return { kind: 'denied', reason: reasonOf(error) };
    if (code === SQLITE_CORRUPT || code === SQLITE_NOTADB || code === SQLITE_IOERR) {
      return { kind: 'damaged', reason: reasonOf(error) };
    }
    return { kind: 'damaged', reason: reasonOf(error) };
  } finally {
    try {
      db?.close();
    } catch {
      // nada que hacer
    }
  }
}

// La versión más alta que se ha apuntado en `devices` (la escribe cada
// arranque en la fila de su dispositivo). Mejor esfuerzo: null si no se sabe.
function newestAppVersion(db: DatabaseSync): string | null {
  try {
    const rows = db.prepare('SELECT "appVersion" AS version FROM "devices"').all() as {
      version: unknown;
    }[];
    const versions = rows
      .map((row) => row.version)
      .filter((version): version is string => typeof version === 'string' && version !== '');
    if (versions.length === 0) return null;
    return versions.sort(compareVersions).at(-1) ?? null;
  } catch {
    return null;
  }
}

/** Compara `1.10.0` con `1.9.3` por números; lo que no sea número, como texto. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(/[.-]/);
  const pb = b.split(/[.-]/);
  for (let index = 0; index < Math.max(pa.length, pb.length); index++) {
    const x = pa[index] ?? '';
    const y = pb[index] ?? '';
    const nx = Number(x);
    const ny = Number(y);
    if (x !== '' && y !== '' && Number.isFinite(nx) && Number.isFinite(ny)) {
      if (nx !== ny) return nx - ny;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

/** Sello para los nombres de lo que se aparta: `2026-12-02T05-14-00-000Z`. */
export const asideStamp = (date: Date): string => date.toISOString().replace(/[:.]/g, '-');

/**
 * Mueve la base y lo que SQLite deja a su lado a `Afterplay2.db.<label>-<sello>`
 * (con los mismos sufijos `-wal`/`-shm`, así lo apartado se sigue pudiendo
 * abrir con lo suyo). Nunca pisa nada: si el nombre existe, prueba otro.
 * Devuelve el nombre de la base apartada, o null si no había nada que apartar.
 */
export function setAside(userDataDir: string, label: string, now: Date): string | null {
  const path = join(userDataDir, LOCAL_DATABASE_FILE);
  const present = ['', ...SIDECARS].filter((suffix) => existsSync(`${path}${suffix}`));
  if (present.length === 0) return null;
  let base = `${path}.${label}-${asideStamp(now)}`;
  for (let attempt = 2; ['', ...SIDECARS].some((s) => existsSync(`${base}${s}`)); attempt++) {
    base = `${path}.${label}-${asideStamp(now)}-${attempt}`;
  }
  // La base la última: si mover un acompañante falla, la base sigue en su
  // sitio con lo que le queda y nada se ha perdido.
  for (const suffix of [...SIDECARS, ''] as const) {
    if (present.includes(suffix)) renameSync(`${path}${suffix}`, `${base}${suffix}`);
  }
  return base;
}

/**
 * Copia una copia de seguridad como la base de la app. Solo con el sitio
 * VACÍO (quien llama aparta antes lo que hubiera): `COPYFILE_EXCL` hace que
 * falle antes que pisar una base.
 */
export function restoreBackup(userDataDir: string, backupPath: string): void {
  const path = join(userDataDir, LOCAL_DATABASE_FILE);
  for (const suffix of SIDECARS) {
    if (existsSync(`${path}${suffix}`)) {
      throw new Error(`restoreBackup: ${LOCAL_DATABASE_FILE}${suffix} is still there`);
    }
  }
  copyFileSync(backupPath, path, fsConstants.COPYFILE_EXCL);
}

/**
 * ¿Se puede escribir en la carpeta de datos? Con un fichero de prueba propio,
 * de nombre único, que se crea y se quita (RES-H10). `access(W_OK)` no sirve en
 * Windows: solo mira el atributo de solo lectura, no los permisos.
 */
export function canWriteFolder(dir: string): { ok: true } | { ok: false; error: unknown } {
  const probe = join(dir, `.afterplay-write-check-${process.pid}-${Date.now()}`);
  try {
    closeSync(openSync(probe, 'wx'));
  } catch (error) {
    return { ok: false, error };
  }
  try {
    unlinkSync(probe);
  } catch {
    // Si no se deja quitar, se queda: es un fichero vacío nuestro.
  }
  return { ok: true };
}

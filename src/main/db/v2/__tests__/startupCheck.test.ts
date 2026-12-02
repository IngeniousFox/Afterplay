import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, it } from 'node:test';
import { openLocalDatabase } from '../connection';
import {
  canWriteFolder,
  compareVersions,
  inspectLocalDatabase,
  readKnownMigrations,
  restoreBackup,
  setAside,
} from '../startupCheck';
import { MIGRATIONS_FOLDER, tempDir } from './helpers';

// La base antes de abrirla (RES-H2, RES-H4, RES-H5): cada estado se reconoce en
// solo lectura y nada de lo mirado cambia. Carpetas temporales, datos inventados.
//   npx tsx --test src/main/db/v2/__tests__/startupCheck.test.ts

const DEVICE = '0194c2f0-aaaa-7000-8000-00000000000a';
const known = readKnownMigrations(MIGRATIONS_FOLDER);
const dirs: { cleanup(): void }[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) dir.cleanup();
});

const folder = (): string => {
  const dir = tempDir();
  dirs.push(dir);
  return dir.path;
};

/** Una base 2.0 de verdad, migrada y con unas filas, cerrada. */
const realDatabase = (dir: string): string => {
  const path = join(dir, 'Afterplay2.db');
  const local = openLocalDatabase({ path, deviceId: DEVICE, migrationsFolder: MIGRATIONS_FOLDER });
  for (let index = 0; index < 400; index++) {
    local.store.create('games', {
      title: `Juego ${index} ${'x'.repeat(80)}`,
      addedAt: new Date(0),
    });
  }
  local.db.$client.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  local.close();
  return path;
};

const fingerprint = (path: string): string => {
  const s = statSync(path);
  return `${s.size}:${s.mtimeMs}:${readFileSync(path).toString('base64').length}`;
};

describe('inspectLocalDatabase', () => {
  it('una base buena: healthy', () => {
    const dir = folder();
    realDatabase(dir);
    assert.deepEqual(inspectLocalDatabase(dir, known), { kind: 'healthy' });
  });

  it('sin base: absent/missing; con 0 bytes: absent/empty (RES-H5)', () => {
    const dir = folder();
    assert.deepEqual(inspectLocalDatabase(dir, known), { kind: 'absent', detail: 'missing' });
    writeFileSync(join(dir, 'Afterplay2.db'), '');
    assert.deepEqual(inspectLocalDatabase(dir, known), { kind: 'absent', detail: 'empty' });
  });

  it('texto en lugar de base: damaged, y el fichero no cambia (RES-H2)', () => {
    const dir = folder();
    const path = join(dir, 'Afterplay2.db');
    writeFileSync(path, 'esto no es una base de datos '.repeat(40));
    const before = fingerprint(path);
    assert.equal(inspectLocalDatabase(dir, known).kind, 'damaged');
    assert.equal(fingerprint(path), before);
    assert.deepEqual(readdirSync(dir), ['Afterplay2.db']);
  });

  it('truncada a la mitad: damaged antes de que nada escriba en ella (RES-H2)', () => {
    const dir = folder();
    const path = realDatabase(dir);
    const bytes = readFileSync(path);
    writeFileSync(path, bytes.subarray(0, Math.floor(bytes.length / 2)));
    const before = fingerprint(path);
    assert.equal(inspectLocalDatabase(dir, known).kind, 'damaged');
    assert.equal(fingerprint(path), before);
  });

  it('una migración que este build no conoce: newer, con la versión que la escribió (RES-H4)', () => {
    const dir = folder();
    const path = realDatabase(dir);
    const local = openLocalDatabase({
      path,
      deviceId: DEVICE,
      migrationsFolder: MIGRATIONS_FOLDER,
    });
    local.store.create('devices', {
      id: DEVICE,
      name: 'PC',
      kind: 'desktop',
      os: 'windows',
      firstSeenAt: new Date(0),
      appVersion: '2.4.0',
    });
    local.close();
    const db = new DatabaseSync(path);
    // El caso de la pasada: una fila con una fecha futura y sin nombre.
    db.exec(`INSERT INTO "__drizzle_migrations" (hash, created_at) VALUES ('x', 1900000000000)`);
    db.close();
    const before = fingerprint(path);
    const inspection = inspectLocalDatabase(dir, known);
    assert.equal(inspection.kind, 'newer');
    assert.ok(
      inspection.kind === 'newer' && inspection.unknownMigrations.includes('1900000000000'),
    );
    assert.ok(inspection.kind === 'newer' && inspection.writtenBy === '2.4.0');
    assert.equal(fingerprint(path), before, 'la base de la versión nueva no se ha tocado');
  });

  it('con un nombre de migración desconocido también es newer', () => {
    const dir = folder();
    const path = realDatabase(dir);
    const db = new DatabaseSync(path);
    db.exec(
      `INSERT INTO "__drizzle_migrations" (hash, created_at, name) VALUES ('y', 1, '20290101000000_futuro')`,
    );
    db.close();
    assert.equal(inspectLocalDatabase(dir, known).kind, 'newer');
  });
});

describe('apartar y restaurar: nunca se borra ni se pisa', () => {
  it('setAside mueve la base y su -wal con fecha y no deja nada en el sitio', () => {
    const dir = folder();
    writeFileSync(join(dir, 'Afterplay2.db'), 'dañada');
    writeFileSync(join(dir, 'Afterplay2.db-wal'), 'wal');
    const aside = setAside(dir, 'damaged', new Date(Date.UTC(2026, 11, 2, 5, 14)));
    assert.equal(aside, join(dir, 'Afterplay2.db.damaged-2026-12-02T05-14-00-000Z'));
    assert.equal(existsSync(join(dir, 'Afterplay2.db')), false);
    assert.equal(readFileSync(`${aside}`, 'utf-8'), 'dañada');
    assert.equal(readFileSync(`${aside}-wal`, 'utf-8'), 'wal');
  });

  it('dos veces en el mismo instante no pisa lo apartado antes', () => {
    const dir = folder();
    const when = new Date(Date.UTC(2026, 11, 2));
    writeFileSync(join(dir, 'Afterplay2.db'), 'uno');
    const first = setAside(dir, 'damaged', when);
    writeFileSync(join(dir, 'Afterplay2.db'), 'dos');
    const second = setAside(dir, 'damaged', when);
    assert.notEqual(first, second);
    assert.equal(readFileSync(first as string, 'utf-8'), 'uno');
    assert.equal(readFileSync(second as string, 'utf-8'), 'dos');
  });

  it('restoreBackup se niega a pisar una base que siga ahí', () => {
    const dir = folder();
    writeFileSync(join(dir, 'Afterplay2.db'), 'la de verdad');
    writeFileSync(join(dir, 'copia.db'), 'copia');
    assert.throws(() => restoreBackup(dir, join(dir, 'copia.db')));
    assert.equal(readFileSync(join(dir, 'Afterplay2.db'), 'utf-8'), 'la de verdad');
  });

  it('restoreBackup copia la copia en el sitio vacío y la copia sigue', () => {
    const dir = folder();
    writeFileSync(join(dir, 'copia.db'), 'copia');
    restoreBackup(dir, join(dir, 'copia.db'));
    assert.equal(readFileSync(join(dir, 'Afterplay2.db'), 'utf-8'), 'copia');
    assert.ok(existsSync(join(dir, 'copia.db')));
  });
});

describe('utilidades', () => {
  it('canWriteFolder en una carpeta normal: sí, sin dejar el fichero de prueba', () => {
    const dir = folder();
    assert.deepEqual(canWriteFolder(dir), { ok: true });
    assert.deepEqual(readdirSync(dir), []);
  });

  it('canWriteFolder en una carpeta que no existe: no', () => {
    assert.equal(canWriteFolder(join(folder(), 'no', 'existe')).ok, false);
  });

  it('compareVersions compara por números', () => {
    assert.ok(compareVersions('2.10.0', '2.9.3') > 0);
    assert.ok(compareVersions('2.0.0', '2.0.0') === 0);
    assert.ok(compareVersions('1.7.3', '2.0.0-playtest.10') < 0);
  });
});

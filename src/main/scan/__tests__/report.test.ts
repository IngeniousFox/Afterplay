import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isDriveRoot, isSystemFolderAt } from '../../../shared/scanRoots';
import { pendingFolders, reportScannedAt } from '../report';

// Lo que la pantalla de escaneo ya no se calla (ESC-H1, ESC-H2) y las carpetas
// del sistema que no se proponen como juegos (ESC-H5).

describe('pendingFolders (ESC-H2)', () => {
  it('lo listado que la caché aún no conoce sale pendiente, con su nombre y su ruta', () => {
    const listed = Array.from({ length: 320 }, (_, index) => {
      const name = `Carpeta ${String(index + 1).padStart(3, '0')}`;
      return { folderName: name, path: `D:\\Muchas\\${name}`, root: 'Muchas' };
    });
    const cached = new Set(listed.slice(0, 298).map((ref) => ref.path));
    const pending = pendingFolders(listed, (path) => cached.has(path));
    assert.equal(pending.length, 22);
    assert.equal(pending[0]?.folderName, 'Carpeta 299');
    assert.deepEqual(
      { size: pending[0]?.sizeBytes, exe: pending[0]?.executablePath },
      { size: 0, exe: null },
    );
  });
});

describe('reportScannedAt (ESC-H1)', () => {
  const listing = (
    at: string,
    unreadable: string[] = [],
  ): { at: string; roots: string[]; unreadableRoots: string[] } => ({
    at,
    roots: ['C:\\Juegos\\Lantern Hollow'],
    unreadableRoots: unreadable,
  });

  it('una raíz sin subcarpetas tiene fecha: la de su listado', () => {
    assert.equal(
      reportScannedAt(null, listing('2026-12-01T10:00:00.000Z')),
      '2026-12-01T10:00:00.000Z',
    );
  });

  it('gana la más reciente de las dos', () => {
    assert.equal(
      reportScannedAt('2026-12-01T09:00:00.000Z', listing('2026-12-01T10:00:00.000Z')),
      '2026-12-01T10:00:00.000Z',
    );
    assert.equal(
      reportScannedAt('2026-12-01T11:00:00.000Z', listing('2026-12-01T10:00:00.000Z')),
      '2026-12-01T11:00:00.000Z',
    );
  });

  it('un listado en el que no se pudo leer nada no cuenta como mirado', () => {
    const dead = listing('2026-12-01T10:00:00.000Z', ['C:\\Juegos\\Lantern Hollow']);
    assert.equal(reportScannedAt(null, dead), null);
    assert.equal(reportScannedAt(null, null), null);
  });
});

describe('carpetas del sistema en la raíz de un disco (ESC-H5)', () => {
  it('reconoce la raíz de una unidad', () => {
    for (const root of ['C:\\', 'c:/', 'D:', ' E:\\ ']) assert.equal(isDriveRoot(root), true, root);
    for (const root of ['C:\\Juegos', '\\\\server\\share', '/home', '']) {
      assert.equal(isDriveRoot(root), false, root);
    }
  });

  it('en C:\\ se saltan Windows, Program Files, Users…, y los juegos no', () => {
    for (const name of [
      'Windows',
      'Program Files',
      'Program Files (x86)',
      'ProgramData',
      'Users',
    ]) {
      assert.equal(isSystemFolderAt('C:\\', name), true, name);
    }
    assert.equal(isSystemFolderAt('C:\\', 'Juegos'), false);
    assert.equal(isSystemFolderAt('C:\\', 'Hollow Knight'), false);
  });

  it('fuera de la raíz de un disco no se salta nada por su nombre', () => {
    assert.equal(isSystemFolderAt('D:\\Juegos', 'Windows'), false);
  });
});

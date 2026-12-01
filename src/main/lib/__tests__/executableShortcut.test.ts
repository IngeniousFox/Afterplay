import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkExecutablePath, type ShortcutReader } from '../executableShortcut';

// UN ACCESO DIRECTO NO ES UN EJECUTABLE (ALT-24).
//
// REAL: checkExecutablePath. DOBLADO: la lectura del acceso directo (en la app,
// shell.readShortcutLink de Electron, que solo existe en Windows).

const reads =
  (targets: Record<string, string>): ShortcutReader =>
  (path) => {
    const target = targets[path];
    if (target === undefined) throw new Error(`Failed to read shortcut link: ${path}`);
    return { target };
  };

const windows = (targets: Record<string, string> = {}) =>
  ({ platform: 'win32', readShortcutLink: reads(targets) }) as const;

describe('checkExecutablePath', () => {
  it('lets an .exe (or anything that is not a shortcut) through without reading it', () => {
    const neverRead: ShortcutReader = () => {
      throw new Error('should not be read');
    };
    for (const path of ['C:\\Games\\Tide\\Tide.exe', 'C:\\Games\\Tide\\launch.bat', '']) {
      assert.deepEqual(
        checkExecutablePath(path, { platform: 'win32', readShortcutLink: neverRead }),
        { kind: 'ok' },
      );
    }
  });

  it('swaps a shortcut to an .exe for its target, whatever the case of the extension', () => {
    const deps = windows({ 'C:\\Users\\me\\Desktop\\Tide.LNK': 'C:\\Games\\Tide\\Tide.exe' });
    assert.deepEqual(checkExecutablePath('  C:\\Users\\me\\Desktop\\Tide.LNK ', deps), {
      kind: 'shortcut',
      target: 'C:\\Games\\Tide\\Tide.exe',
    });
  });

  it('refuses a shortcut that cannot be read, or has no target', () => {
    assert.deepEqual(checkExecutablePath('C:\\broken.lnk', windows()), {
      kind: 'shortcut-unreadable',
    });
    assert.deepEqual(checkExecutablePath('C:\\empty.lnk', windows({ 'C:\\empty.lnk': ' ' })), {
      kind: 'shortcut-unreadable',
    });
  });

  it('refuses a shortcut to something that is not an .exe', () => {
    const deps = windows({ 'C:\\folder.lnk': 'C:\\Games\\Tide', 'C:\\script.lnk': 'C:\\go.bat' });
    assert.deepEqual(checkExecutablePath('C:\\folder.lnk', deps), {
      kind: 'shortcut-not-executable',
      target: 'C:\\Games\\Tide',
    });
    assert.deepEqual(checkExecutablePath('C:\\script.lnk', deps), {
      kind: 'shortcut-not-executable',
      target: 'C:\\go.bat',
    });
  });

  it('refuses a shortcut to an .exe that is no longer there (an uninstalled game)', () => {
    const deps = {
      ...windows({ 'C:\\Desktop\\Gone.lnk': 'D:\\Games\\Gone\\Gone.exe' }),
      exists: (path: string) => path !== 'D:\\Games\\Gone\\Gone.exe',
    };
    assert.deepEqual(checkExecutablePath('C:\\Desktop\\Gone.lnk', deps), {
      kind: 'shortcut-target-missing',
      target: 'D:\\Games\\Gone\\Gone.exe',
    });
  });

  it('says a typed path that does not exist, without refusing it (a drive may be unplugged)', () => {
    const deps = { ...windows(), exists: (path: string) => path === 'C:\\Games\\Tide\\Tide.exe' };
    assert.deepEqual(checkExecutablePath('E:\\Games\\Tide\\Tide.exe', deps), { kind: 'missing' });
    assert.deepEqual(checkExecutablePath('C:\\Games\\Tide\\Tide.exe', deps), { kind: 'ok' });
    assert.deepEqual(checkExecutablePath('  ', deps), { kind: 'ok' });
  });

  it('outside Windows a .lnk is just a file and passes as it is', () => {
    const neverRead: ShortcutReader = () => {
      throw new Error('should not be read');
    };
    for (const platform of ['linux', 'darwin'] as const) {
      assert.deepEqual(
        checkExecutablePath('/home/me/game.lnk', { platform, readShortcutLink: neverRead }),
        { kind: 'ok' },
      );
    }
  });
});

import assert from 'node:assert/strict';
import { after, before, describe, it, mock } from 'node:test';

// The restore-destination guard on Linux: the system's own folders and
// Afterplay's folders are refused there too, with no mention of Windows.
// Invented paths.

mock.module('electron', {
  namedExports: {
    app: {
      getPath: () => '/home/ana/.config/Afterplay',
      getAppPath: () => '/home/ana/Apps/Afterplay/resources/app.asar',
    },
  },
});

type Paths = typeof import('../paths');
let paths: Paths;

before(async () => {
  paths = await import('../paths');
});
after(() => mock.reset());

const onLinux = (target: string): string | null => paths.forbiddenTargetReason(target, 'linux');

describe('forbiddenTargetReason on Linux', () => {
  it('refuses the root of the file system', () => {
    for (const target of ['/', '//', '/./', '/home/..']) {
      assert.equal(onLinux(target), "You can't restore into the root of the file system.", target);
    }
  });

  it('refuses the system folders and everything under them', () => {
    for (const target of [
      '/usr',
      '/usr/local/share/juego',
      '/etc',
      '/etc/juego',
      '/bin',
      '/sbin/x',
      '/lib',
      '/lib64/x',
      '/lib32',
      '/libx32/x',
      '/boot',
      '/dev/shm/x',
      '/proc/self',
      '/sys/x',
      '/var',
      '/var/lib/juego',
      '/opt/Juego/saves',
      '/root',
      '/root/.local/share/x',
    ]) {
      assert.equal(onLinux(target), "You can't restore into system folders.", target);
    }
  });

  it('`..`, `.` and doubled slashes do not walk around the check', () => {
    for (const target of ['/home/ana/../../etc/x', '//etc/x', '/./usr/x', '/home/ana/../../var/']) {
      assert.equal(onLinux(target), "You can't restore into system folders.", target);
    }
  });

  it("refuses Afterplay's own folders", () => {
    for (const target of [
      '/home/ana/.config/Afterplay',
      '/home/ana/.config/Afterplay/saves',
      '/home/ana/Apps/Afterplay/resources/app.asar/x',
    ]) {
      assert.equal(onLinux(target), "You can't restore into Afterplay's own folder.", target);
    }
  });

  it('no message on Linux says Windows', () => {
    for (const target of ['/', '/usr/x', '/home/ana/.config/Afterplay/x']) {
      assert.doesNotMatch(onLinux(target) ?? '', /windows/i, target);
    }
  });

  it('allows ordinary folders, case-sensitively and by whole segment', () => {
    for (const target of [
      '/home/ana/.local/share/Steam/steamapps/compatdata/900001/pfx/drive_c/users/steamuser',
      '/home/ana/Games/saves',
      '/home/ana/.config/Afterplay-otro/x',
      '/media/ana/Disco/Partidas',
      '/mnt/juegos/x',
      '/Etc/juego',
      '/usrlocal/x',
      '/variety/x',
      '/optional/x',
      '/rooted/x',
    ]) {
      assert.equal(onLinux(target), null, target);
    }
  });

  it('Windows keeps its own rules when asked for win32', () => {
    assert.equal(
      paths.forbiddenTargetReason('C:/Program Files/x', 'win32'),
      "You can't restore into Windows system folders.",
    );
    assert.equal(paths.forbiddenTargetReason('/usr/x', 'win32'), null);
  });
});

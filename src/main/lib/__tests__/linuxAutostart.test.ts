import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  autostartCommand,
  autostartDesktopEntry,
  autostartFilePath,
  desktopExec,
  isAutostartEnabled,
  setAutostart,
  type AutostartFs,
} from '../linuxAutostart';
import { HIDDEN_LAUNCH_ARG } from '../loginItem';

// "Start with the system" on Linux: an XDG autostart entry. Invented paths.

const memoryFs = (): AutostartFs & { files: Map<string, string>; dirs: Set<string> } => {
  const files = new Map<string, string>();
  const dirs = new Set<string>();
  return {
    files,
    dirs,
    exists: (path) => files.has(path),
    mkdir: (dir) => dirs.add(dir),
    writeFile: (path, text) => files.set(path, text),
    remove: (path) => files.delete(path),
  };
};

describe('autostartFilePath', () => {
  it('goes under ~/.config/autostart by default', () => {
    assert.equal(
      autostartFilePath({}, '/home/ana'),
      '/home/ana/.config/autostart/afterplay.desktop',
    );
  });

  it('respects XDG_CONFIG_HOME', () => {
    assert.equal(
      autostartFilePath({ XDG_CONFIG_HOME: '/data/ana/config' }, '/home/ana'),
      '/data/ana/config/autostart/afterplay.desktop',
    );
  });

  it('ignores an empty or relative XDG_CONFIG_HOME, as the spec says', () => {
    for (const XDG_CONFIG_HOME of ['', 'config', './x']) {
      assert.equal(
        autostartFilePath({ XDG_CONFIG_HOME }, '/home/ana'),
        '/home/ana/.config/autostart/afterplay.desktop',
        XDG_CONFIG_HOME,
      );
    }
  });
});

describe('autostartCommand', () => {
  it('a packaged app starts its own executable, hidden in the tray', () => {
    assert.deepEqual(
      autostartCommand('/opt/Afterplay/afterplay', {}, ['/opt/Afterplay/afterplay']),
      ['/opt/Afterplay/afterplay', HIDDEN_LAUNCH_ARG],
    );
  });

  it('an AppImage starts the .AppImage file, not its temporary mount', () => {
    assert.deepEqual(
      autostartCommand(
        '/tmp/.mount_AfterpXYZ/afterplay',
        { APPIMAGE: '/home/ana/Apps/Afterplay-2.0.0.AppImage' },
        [],
      ),
      ['/home/ana/Apps/Afterplay-2.0.0.AppImage', HIDDEN_LAUNCH_ARG],
    );
  });

  it('keeps --no-sandbox when this process needed it to start', () => {
    assert.deepEqual(
      autostartCommand('/opt/a/afterplay', {}, ['/opt/a/afterplay', '--no-sandbox']),
      ['/opt/a/afterplay', HIDDEN_LAUNCH_ARG, '--no-sandbox'],
    );
  });
});

describe('desktopExec', () => {
  it('leaves plain arguments alone', () => {
    assert.equal(
      desktopExec(['/opt/Afterplay/afterplay', '--hidden']),
      '/opt/Afterplay/afterplay --hidden',
    );
  });

  it('quotes paths with spaces and escapes what the spec reserves', () => {
    assert.equal(
      desktopExec(['/home/ana/My Apps/Afterplay.AppImage', '--hidden']),
      '"/home/ana/My Apps/Afterplay.AppImage" --hidden',
    );
    // `$` and `"` escaped inside the quotes; that backslash escaped once more
    // for the desktop-file string.
    assert.equal(desktopExec(['/home/a$b/"x"']), '"/home/a\\\\$b/\\\\"x\\\\""');
  });

  it('doubles % so it is not read as a field code', () => {
    assert.equal(desktopExec(['/home/ana/100%/app']), '/home/ana/100%%/app');
  });

  it('refuses a line break', () => {
    assert.throws(() => desktopExec(['/home/ana/a\nb']));
  });
});

describe('autostartDesktopEntry', () => {
  it('is an application entry that runs the command', () => {
    const entry = autostartDesktopEntry('Afterplay', ['/opt/Afterplay/afterplay', '--hidden']);
    const lines = entry.split('\n');
    assert.equal(lines[0], '[Desktop Entry]');
    assert.ok(lines.includes('Type=Application'));
    assert.ok(lines.includes('Name=Afterplay'));
    assert.ok(lines.includes('Exec=/opt/Afterplay/afterplay --hidden'));
    assert.ok(lines.includes('Terminal=false'));
    assert.ok(entry.endsWith('\n'));
  });
});

describe('setAutostart / isAutostartEnabled', () => {
  const path = '/home/ana/.config/autostart/afterplay.desktop';

  it('turning it on writes the entry (creating the folder) and reads back as on', () => {
    const fs = memoryFs();
    assert.equal(isAutostartEnabled(path, fs), false);
    setAutostart(true, path, () => 'ENTRY', fs);
    assert.ok(fs.dirs.has('/home/ana/.config/autostart'));
    assert.equal(fs.files.get(path), 'ENTRY');
    assert.equal(isAutostartEnabled(path, fs), true);
  });

  it('turning it on again rewrites it, so a moved app is picked up', () => {
    const fs = memoryFs();
    setAutostart(true, path, () => 'OLD', fs);
    setAutostart(true, path, () => 'NEW', fs);
    assert.equal(fs.files.get(path), 'NEW');
  });

  it('turning it off removes the entry and reads back as off', () => {
    const fs = memoryFs();
    setAutostart(true, path, () => 'ENTRY', fs);
    setAutostart(false, path, () => 'unused', fs);
    assert.equal(isAutostartEnabled(path, fs), false);
  });

  it('turning it off when there is nothing is fine', () => {
    const fs = memoryFs();
    setAutostart(false, path, () => 'unused', fs);
    assert.equal(fs.files.size, 0);
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readLinuxMachineFingerprint } from '../linuxMachineId';

const ID = '4f1c2d3e4a5b6c7d8e9f00112233aabb';

const files =
  (contents: Record<string, string>) =>
  (path: string): string => {
    const text = contents[path];
    if (text === undefined) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
    return text;
  };

describe('readLinuxMachineFingerprint', () => {
  it('reads /etc/machine-id and never returns the raw id', () => {
    const value = readLinuxMachineFingerprint(files({ '/etc/machine-id': `${ID}\n` }));
    assert.match(value ?? '', /^machine-id:[0-9a-f]{32}$/);
    assert.ok(!value?.includes(ID));
  });

  it('the same machine always gives the same value; another machine another one', () => {
    const a = readLinuxMachineFingerprint(files({ '/etc/machine-id': ID }));
    const b = readLinuxMachineFingerprint(files({ '/etc/machine-id': `${ID.toUpperCase()}\n` }));
    const c = readLinuxMachineFingerprint(
      files({ '/etc/machine-id': '00000000000000000000000000000001' }),
    );
    assert.equal(a, b);
    assert.notEqual(a, c);
  });

  it('falls back to the D-Bus copy', () => {
    const fromDbus = readLinuxMachineFingerprint(files({ '/var/lib/dbus/machine-id': ID }));
    const fromEtc = readLinuxMachineFingerprint(files({ '/etc/machine-id': ID }));
    assert.equal(fromDbus, fromEtc);
  });

  it('an empty or uninitialized /etc/machine-id falls back too', () => {
    for (const etc of ['', '\n', 'uninitialized\n']) {
      const value = readLinuxMachineFingerprint(
        files({ '/etc/machine-id': etc, '/var/lib/dbus/machine-id': ID }),
      );
      assert.equal(value, readLinuxMachineFingerprint(files({ '/etc/machine-id': ID })));
    }
  });

  it('nothing readable is null: nothing is decided with it', () => {
    assert.equal(readLinuxMachineFingerprint(files({})), null);
    assert.equal(readLinuxMachineFingerprint(files({ '/etc/machine-id': 'garbage' })), null);
  });
});

import assert from 'node:assert/strict';
import type { ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { after, afterEach, describe, it } from 'node:test';
import {
  isLinuxScreenLocked,
  makeScreenLockParser,
  monitorCommands,
  resetLinuxScreenLockForTests,
  startLinuxScreenLockMonitor,
  stopLinuxScreenLockMonitor,
} from '../linuxScreenLock';

// The lock screen on Linux, from the desktop's screen saver signal on D-Bus.
// The samples are the output format of dbus-monitor and gdbus monitor.

const realLog = console.log;
console.log = (): void => {};
afterEach(() => resetLinuxScreenLockForTests());
after(() => {
  console.log = realLog;
});

const feed = (lines: string[]): (boolean | null)[] => {
  const parse = makeScreenLockParser();
  return lines.map(parse);
};

describe('makeScreenLockParser', () => {
  it('reads GNOME and KDE signals as dbus-monitor prints them', () => {
    assert.deepEqual(
      feed([
        'signal time=1764800000.123 sender=org.freedesktop.DBus -> destination=:1.99 serial=2 path=/org/freedesktop/DBus; interface=org.freedesktop.DBus; member=NameAcquired',
        '   string ":1.99"',
        'signal time=1764800001.5 sender=:1.30 -> destination=(null destination) serial=987 path=/org/gnome/ScreenSaver; interface=org.gnome.ScreenSaver; member=ActiveChanged',
        '   boolean true',
        'signal time=1764800090.5 sender=:1.12 -> destination=(null destination) serial=55 path=/ScreenSaver; interface=org.freedesktop.ScreenSaver; member=ActiveChanged',
        '   boolean false',
      ]),
      [null, null, null, true, null, false],
    );
  });

  it('ignores a boolean of any other message', () => {
    assert.deepEqual(
      feed([
        'signal time=1 sender=:1.5 -> destination=(null destination) serial=3 path=/x; interface=org.gnome.ScreenSaver; member=WakeUpScreen',
        '   boolean true',
        'method return time=2 sender=:1.5 -> destination=:1.9 serial=4 reply_serial=2',
        '   boolean true',
      ]),
      [null, null, null, null],
    );
  });

  it('reads gdbus monitor lines', () => {
    assert.deepEqual(
      feed([
        'Monitoring signals on all objects owned by org.gnome.ScreenSaver',
        'The name org.gnome.ScreenSaver is owned by :1.30',
        '/org/gnome/ScreenSaver: org.gnome.ScreenSaver.ActiveChanged (true,)',
        '/org/gnome/ScreenSaver: org.gnome.ScreenSaver.WakeUpScreen ()',
        '/ScreenSaver: org.freedesktop.ScreenSaver.ActiveChanged (false,)',
      ]),
      [null, null, true, null, false],
    );
  });
});

describe('monitorCommands', () => {
  it('dbus-monitor for both interfaces first, then gdbus for the desktop in use', () => {
    const gnome = monitorCommands('ubuntu:GNOME');
    assert.equal(gnome[0]?.command, 'dbus-monitor');
    assert.deepEqual(gnome[1]?.args.slice(-1), ['org.gnome.ScreenSaver']);
    assert.deepEqual(monitorCommands('KDE')[1]?.args.slice(-1), ['org.freedesktop.ScreenSaver']);
  });
});

// A child process that the test drives by hand.
type FakeChild = ChildProcess & { out: PassThrough; killed: boolean };
const fakeChild = (): FakeChild => {
  const child = new EventEmitter() as FakeChild;
  child.out = new PassThrough();
  Object.assign(child, {
    stdout: child.out,
    exitCode: null,
    signalCode: null,
    killed: false,
    kill: (): boolean => {
      child.killed = true;
      return true;
    },
  });
  return child;
};

const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe('startLinuxScreenLockMonitor', () => {
  it('falls back to gdbus when dbus-monitor is missing, reports changes and is killed on stop', async () => {
    const spawned: { command: string; child: FakeChild }[] = [];
    const changes: boolean[] = [];
    startLinuxScreenLockMonitor((locked) => changes.push(locked), {
      currentDesktop: 'GNOME',
      spawn: (command) => {
        const child = fakeChild();
        spawned.push({ command, child });
        return child;
      },
    });
    assert.equal(spawned[0]?.command, 'dbus-monitor');
    spawned[0]?.child.emit(
      'error',
      Object.assign(new Error('spawn dbus-monitor ENOENT'), { code: 'ENOENT' }),
    );
    assert.equal(spawned[1]?.command, 'gdbus');

    const gdbus = spawned[1]!.child;
    gdbus.out.write('/org/gnome/ScreenSaver: org.gnome.ScreenSaver.ActiveChanged (true,)\n');
    await settle();
    assert.equal(isLinuxScreenLocked(), true);
    // Split across chunks, and said twice: one change.
    gdbus.out.write('/org/gnome/ScreenSaver: org.gnome.Screen');
    gdbus.out.write(
      'Saver.ActiveChanged (true,)\n/org/gnome/ScreenSaver: org.gnome.ScreenSaver.ActiveChanged (false,)\n',
    );
    await settle();
    assert.deepEqual(changes, [true, false]);
    assert.equal(isLinuxScreenLocked(), false);

    stopLinuxScreenLockMonitor();
    assert.equal(gdbus.killed, true);
  });

  it('never stays locked when the monitor dies', async () => {
    const changes: boolean[] = [];
    let child: FakeChild | null = null;
    startLinuxScreenLockMonitor((locked) => changes.push(locked), {
      spawn: () => {
        child = fakeChild();
        return child;
      },
    });
    const running = child as unknown as FakeChild;
    running.out.write('/org/gnome/ScreenSaver: org.gnome.ScreenSaver.ActiveChanged (true,)\n');
    await settle();
    running.emit('exit', 1);
    assert.deepEqual(changes, [true, false]);
    assert.equal(isLinuxScreenLocked(), false);
  });

  it('with no tool at all, nothing is ever locked', () => {
    const changes: boolean[] = [];
    startLinuxScreenLockMonitor((locked) => changes.push(locked), {
      spawn: () => {
        throw new Error('ENOENT');
      },
    });
    assert.equal(isLinuxScreenLocked(), false);
    assert.deepEqual(changes, []);
  });
});

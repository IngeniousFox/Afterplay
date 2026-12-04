import assert from 'node:assert/strict';
import { before, describe, it, mock } from 'node:test';

mock.module('electron', { namedExports: { app: {} } });

type Module = typeof import('../linuxDisplay');
let displaySwitchToAdd: Module['displaySwitchToAdd'];
let restartWaitsForSecondStart: Module['restartWaitsForSecondStart'];

before(async () => {
  ({ displaySwitchToAdd, restartWaitsForSecondStart } = await import('../linuxDisplay'));
});

const facts = (
  over: Partial<Parameters<Module['displaySwitchToAdd']>[0]> = {},
): Parameters<Module['displaySwitchToAdd']>[0] => ({
  platform: 'linux',
  // What Electron fills in by itself on a Wayland desktop.
  current: 'wayland',
  env: { XDG_SESSION_TYPE: 'wayland' },
  isE2E: false,
  ...over,
});

describe('which display backend a Linux start asks for', () => {
  it('X11 on a Wayland desktop, when it came up on Wayland', () => {
    assert.equal(displaySwitchToAdd(facts()), '--ozone-platform=x11');
    assert.equal(
      displaySwitchToAdd(facts({ env: { WAYLAND_DISPLAY: 'wayland-0' } })),
      '--ozone-platform=x11',
    );
  });

  it('nothing when it already is on X11, or on an X11 desktop', () => {
    assert.equal(displaySwitchToAdd(facts({ current: 'x11' })), null);
    assert.equal(
      displaySwitchToAdd(facts({ current: '', env: { XDG_SESSION_TYPE: 'x11' } })),
      null,
    );
  });

  it('nothing on Windows, and nothing while a test drives the process', () => {
    assert.equal(displaySwitchToAdd(facts({ platform: 'win32' })), null);
    assert.equal(displaySwitchToAdd(facts({ isE2E: true })), null);
  });

  it('never a second time: the start it asked for stays as it came up', () => {
    const env = { XDG_SESSION_TYPE: 'wayland', AFTERPLAY_DISPLAY_RESTARTED: '1' };
    assert.equal(displaySwitchToAdd(facts({ env })), null);
  });

  it('what the person asked for: native Wayland, or the desktop’s own', () => {
    const wayland = { XDG_SESSION_TYPE: 'wayland', AFTERPLAY_OZONE: 'wayland' };
    assert.equal(displaySwitchToAdd(facts({ env: wayland })), null);
    assert.equal(
      displaySwitchToAdd(facts({ current: 'x11', env: wayland })),
      '--ozone-platform=wayland',
    );
    assert.equal(
      displaySwitchToAdd(facts({ env: { XDG_SESSION_TYPE: 'wayland', AFTERPLAY_OZONE: 'auto' } })),
      null,
    );
  });
});

describe('how the first start leaves when it asks for a second one', () => {
  it('waits for the second start under electron-vite dev, so Vite stays up', () => {
    assert.equal(
      restartWaitsForSecondStart({ ELECTRON_RENDERER_URL: 'http://localhost:5173/' }),
      true,
    );
  });

  it('leaves at once anywhere else', () => {
    assert.equal(restartWaitsForSecondStart({}), false);
    assert.equal(restartWaitsForSecondStart({ ELECTRON_RENDERER_URL: '  ' }), false);
  });
});

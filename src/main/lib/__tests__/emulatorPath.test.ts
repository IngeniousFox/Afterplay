import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  openQueryDb,
  seedGame,
  seedInstall,
  type QueryFixture,
} from '../../db/v2/queries/common/__tests__/fixtures';
import { createEmulator } from '../../db/v2/queries/sessions';
import { emulatorPathProblem } from '../emulatorPath';

// EMU-H1 / AJU-H2 / EMU-H3: which emulator paths are refused, and why.
// Invented paths; the disk is a fake.

let fx: QueryFixture;
beforeEach(() => {
  fx = openQueryDb();
});
afterEach(() => fx.close());

const everything = (): boolean => true;

describe('emulatorPathProblem', () => {
  it('refuses a path with no file, saying what to do', () => {
    const problem = emulatorPathProblem(fx.ctx, 'C:\\NoExiste\\Falso.exe', () => false);
    assert.match(problem ?? '', /no file at this path.*Browse/);
  });

  it('refuses an .exe already linked to a game, saying why', () => {
    const gameId = seedGame(fx.ctx, { title: 'Tidewatch' });
    seedInstall(fx.ctx, { gameId, executablePath: 'C:\\Juegos\\Tidewatch\\Tidewatch.exe' });
    const problem = emulatorPathProblem(fx.ctx, 'C:\\Juegos\\Tidewatch\\Tidewatch.exe', everything);
    assert.match(problem ?? '', /already linked to the game "Tidewatch".*count twice/);
  });

  it('refuses an .exe already registered as another emulator', () => {
    createEmulator(fx.ctx, { name: 'EmuFalso', executablePath: 'C:\\Emu\\EmuFalso.exe' });
    assert.match(
      emulatorPathProblem(fx.ctx, 'c:/emu/emufalso.exe', everything) ?? '',
      /already registered as the emulator "EmuFalso"/,
    );
  });

  it('says .exe on Windows and executable on Linux', () => {
    assert.equal(
      emulatorPathProblem(fx.ctx, 'C:\\NoExiste\\Falso.exe', () => false, 'win32'),
      "There's no file at this path on this PC, so Afterplay could never see it running. Check the path, or pick the emulator's .exe with Browse.",
    );
    assert.equal(
      emulatorPathProblem(fx.ctx, '/home/me/emu/falso', () => false, 'linux'),
      "There's no file at this path on this PC, so Afterplay could never see it running. Check the path, or pick the emulator's executable with Browse.",
    );
    createEmulator(fx.ctx, { name: 'EmuFalso', executablePath: '/home/me/emu/EmuFalso' });
    assert.equal(
      emulatorPathProblem(fx.ctx, '/home/me/emu/EmuFalso', everything, 'linux'),
      'This executable is already registered as the emulator "EmuFalso".',
    );
  });

  it('accepts a free .exe that exists', () => {
    assert.equal(emulatorPathProblem(fx.ctx, 'C:\\Emu\\RetroArch.exe', everything), null);
  });
});

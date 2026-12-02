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

  it('accepts a free .exe that exists', () => {
    assert.equal(emulatorPathProblem(fx.ctx, 'C:\\Emu\\RetroArch.exe', everything), null);
  });
});

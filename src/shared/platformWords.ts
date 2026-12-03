// THE FEW WORDS THAT CHANGE WITH THE OPERATING SYSTEM.
//
// Pure, so every wording can be tested on any machine. `platform` is Node's
// name for the OS (`process.platform` in the main process; the renderer gets
// the same value from the preload as `window.api.platform`). Windows is the
// reference: anything that is not Linux keeps the Windows wording exactly.

export const isLinuxPlatform = (platform: string): boolean => platform === 'linux';

/**
 * What a program file is called in a sentence: «the emulator’s .exe» on
 * Windows, «the emulator’s executable» on Linux, where a native program
 * usually has no extension at all.
 */
export const programFileWord = (platform: string): string =>
  isLinuxPlatform(platform) ? 'executable' : '.exe';

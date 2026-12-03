import { isLinuxPlatform, programFileWord } from '../../../shared/platformWords';

// THE OS AS THE RENDERER SEES IT, AND THE WORDS OF THE INTERFACE THAT DEPEND ON IT.
//
// The preload hands over `process.platform` as `window.api.platform`. Outside
// Electron (unit tests) there is no bridge, and Windows is assumed: it is the
// reference, so its wording is what shows when nothing says otherwise. Every
// wording takes the platform as a parameter so both versions can be tested
// on any machine.

export const appPlatform = (): string => globalThis.window?.api?.platform ?? 'win32';

export { programFileWord };

/** The switch that opens Afterplay when the person signs in to their session. */
export const startAtLoginLabel = (platform: string): string =>
  isLinuxPlatform(platform) ? 'Start when you log in' : 'Start with Windows';

/** Example path in the Executable path field. */
export const executablePlaceholder = (platform: string): string =>
  isLinuxPlatform(platform) ? '/home/…/Games/…/game' : 'C:\\Games\\…\\game.exe';

/** Example path in the Install folder field. */
export const installFolderPlaceholder = (platform: string): string =>
  isLinuxPlatform(platform) ? '/home/…/Games/…' : 'C:\\Games\\…';

/** The tooltip of a saves folder that opens in the system's file manager. */
export const openInFileManagerLabel = (platform: string): string =>
  isLinuxPlatform(platform) ? 'Open in the file manager' : 'Open in Explorer';

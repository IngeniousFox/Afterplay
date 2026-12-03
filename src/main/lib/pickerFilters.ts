// THE FILE TYPES OFFERED WHEN PICKING A GAME'S OR AN EMULATOR'S PROGRAM.
//
// Pure (no Electron) so both platforms can be tested on either.
//
// - Windows: .exe first, "All files" as the way out. Unchanged.
// - Linux: a game may be a Windows program run through Proton or Wine (.exe)
//   or a native one, which usually has no extension at all (or .x86_64, .sh,
//   .AppImage…). A file dialog can only filter by extension, and on GTK the
//   first filter is the one selected, so "All files" goes first: a native
//   program would be invisible behind an .exe filter. The .exe filter stays
//   as the second choice for Proton games.

export interface PickerFilter {
  readonly name: string;
  readonly extensions: string[];
}

export const executablePickerFilters = (platform: string): PickerFilter[] =>
  platform === 'linux'
    ? [
        { name: 'All files', extensions: ['*'] },
        { name: 'Windows programs', extensions: ['exe'] },
      ]
    : [
        { name: 'Executables', extensions: ['exe'] },
        { name: 'All files', extensions: ['*'] },
      ];

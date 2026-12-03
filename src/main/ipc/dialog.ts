import { existsSync, statSync } from 'node:fs';
import { BrowserWindow, dialog, shell } from 'electron';
import { getConfigValue, setConfigValue } from '../config/store';
import {
  pickerStartFolder,
  rememberedFolder,
  windowsGameFallbacks,
  type PickerKind,
} from '../lib/pickerStart';
import { handle } from './contractHandlers';
import { getDirectorySize } from '../lib/directorySize';
import { checkExecutablePath } from '../lib/executableShortcut';
import { executablePickerFilters } from '../lib/pickerFilters';

// Los tres handlers de abajo abren un diálogo nativo de "elegir archivo/
// carpeta" con el mismo patrón (resolver la ventana dueña del evento,
// mostrar el diálogo sobre ella si existe, y tratar cancelar/sin selección
// como "nada") — esto es justo esa parte común, cada handler solo aporta sus
// propias options y qué hacer con la ruta elegida.
const showPicker = async (
  event: Electron.IpcMainInvokeEvent,
  options: Electron.OpenDialogOptions,
): Promise<string | null> => {
  const window = BrowserWindow.fromWebContents(event.sender);
  const result = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options);
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
};

// REC-H9: dónde abre el selector (lib/pickerStart.ts) y qué se recuerda.
const startFolder = (kind: PickerKind, hint: string | null): string | undefined =>
  pickerStartFolder({
    hint,
    last: getConfigValue('lastPickerFolders')[kind] ?? null,
    scanFolders: getConfigValue('scanFolders'),
    fallbacks: process.platform === 'win32' ? windowsGameFallbacks(process.env) : [],
    exists: (path) => existsSync(path),
    isFile: (path) => {
      try {
        return statSync(path).isFile();
      } catch {
        return false;
      }
    },
  });

const remember = (kind: PickerKind, picked: string): void => {
  setConfigValue('lastPickerFolders', {
    ...getConfigValue('lastPickerFolders'),
    [kind]: rememberedFolder(picked),
  });
};

export const registerDialogHandlers = (): void => {
  // Bloque 2F — botón "Browse" del campo Executable path. Filtro solo en
  // Windows: en dev el propio Electron.exe también tiene extensión .exe, así
  // que restringir el filtro no cuesta nada y evita que el usuario pique un
  // .dll o un acceso directo por error. On Linux "All files" comes first so a
  // native program (no extension) can be picked (lib/pickerFilters.ts).
  handle('dialog:pickExecutable', async (event, hint) => {
    const path = await showPicker(event, {
      properties: ['openFile'],
      defaultPath: startFolder('executable', hint ?? null),
      filters: executablePickerFilters(process.platform),
    });
    if (path !== null) remember('executable', path);
    return path;
  });

  // Campo "Install directory" (Add/Edit game) — al elegir la carpeta se
  // calcula su tamaño en el sitio, para no tener que recorrerla de nuevo
  // cada vez que se abre el detalle del juego.
  handle('dialog:pickDirectory', async (event, hint) => {
    const path = await showPicker(event, {
      properties: ['openDirectory'],
      defaultPath: startFolder('directory', hint ?? null),
    });
    if (path === null) return null;
    remember('directory', path);

    const sizeBytes = await getDirectorySize(path);
    return { path, sizeBytes };
  });

  // Botón "Back up now" de Ajustes — a diferencia de pickDirectory, no hace
  // falta el tamaño de la carpeta elegida, así que no vale la pena pagar el
  // recorrido de getDirectorySize por algo que se va a ignorar.
  handle('dialog:pickFolder', (event) => showPicker(event, { properties: ['openDirectory'] }));

  // "Add a single file" de la sección Saves. Existe por los emuladores que
  // guardan TODO en un único fichero: la memory card de PCSX2 (Mcd001.ps2)
  // o los .mcd de DuckStation viven en una carpeta compartida con las de
  // otros juegos, así que señalar la carpeta respaldaría partidas ajenas.
  // Sin filtro de extensiones a propósito: cada emulador usa la suya
  // (.ps2, .mcd, .mcr, .srm, .sav…) y una lista cerrada solo serviría para
  // dejar fuera el emulador que no se me haya ocurrido.
  handle('dialog:pickFile', (event) => showPicker(event, { properties: ['openFile'] }));

  // Campo de ejecutable (Add/Edit game, emuladores), escrito o elegido: un
  // acceso directo de Windows se cambia por su destino o no se acepta (ALT-24).
  handle('dialog:checkExecutable', (_event, path: string) =>
    checkExecutablePath(path, {
      platform: process.platform,
      readShortcutLink: (link) => shell.readShortcutLink(link),
      exists: (target) => existsSync(target),
    }),
  );
};

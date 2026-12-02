import { invoke } from '../ipc';
import type { DirectoryPickResult, ExecutableCheck } from '../../shared/types';

export const dialogApi = {
  // null si el usuario cancela el picker. `startIn`: la carpeta o el .exe del
  // juego, si se sabe; si no, el main abre en la última carpeta usada o en una
  // de juegos (REC-H9).
  pickExecutable: (startIn?: string | null): Promise<string | null> =>
    invoke('dialog:pickExecutable', startIn ?? null),
  pickDirectory: (startIn?: string | null): Promise<DirectoryPickResult | null> =>
    invoke('dialog:pickDirectory', startIn ?? null),
  pickFolder: (): Promise<string | null> => invoke('dialog:pickFolder'),
  // Un archivo suelto, para las memory cards de emulador (ver ipc/dialog.ts).
  pickFile: (): Promise<string | null> => invoke('dialog:pickFile'),
  // Un acceso directo (.lnk) en vez de un .exe: su destino, o por qué no vale.
  checkExecutable: (path: string): Promise<ExecutableCheck> =>
    invoke('dialog:checkExecutable', path),
};

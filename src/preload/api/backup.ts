import type { LaunchExecutableResult } from '../../shared/types';
import { invoke } from '../ipc';

export const backupApi = {
  // Devuelve la ruta del fichero creado, o lanza si falla (carpeta sin
  // permisos, disco lleno...) — el renderer lo captura como error de mutation.
  createManual: (directory: string): Promise<string> => invoke('backup:createManual', directory),
  // Abre en el explorador la carpeta de las copias automáticas (DAT-H1).
  openFolder: (): Promise<LaunchExecutableResult> => invoke('backup:openFolder'),
};

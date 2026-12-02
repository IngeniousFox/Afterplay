import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { vacuumInto } from './backupCore';

// Botón "Back up now" de Ajustes — copia a demanda en la carpeta que elija
// el usuario, sin el límite de 5 ni la regla de "una al día" de
// dailyBackup.ts (a propósito: el usuario la pidió explícitamente como vía
// de escape aparte). A diferencia de la diaria (que corre en el arranque,
// antes de que exista ninguna concurrencia real), esta puede dispararse en
// cualquier momento de una sesión ya en marcha. La base 2.0 es una sola
// conexión síncrona, así que no hace falta ningún candado propio aquí encima;
// su único llamador es ipc/backup.ts.
//
// The name uses the automatic copies' stamp (AJU-H10): local time, to the
// minute, «2026-12-01_09-27» — what the person reads on their own clock, not
// UTC with milliseconds. Two copies in the same minute get «-2», «-3»…
//
// It keeps "manual" in the name on purpose: the person picks the folder and
// may pick the automatic one (userData/backups). There, dailyBackup recognises
// its own copies by the exact «Afterplay2-<stamp>.db» pattern; a manual copy
// named exactly like one would be counted in its interval and rotated away.

const pad = (n: number): string => String(n).padStart(2, '0');

/** «Afterplay2-manual-2026-12-01_09-27.db», or «…_09-27-2.db» if that one exists. */
export const manualBackupFileName = (now: Date, exists: (fileName: string) => boolean): string => {
  const stamp =
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_` +
    `${pad(now.getHours())}-${pad(now.getMinutes())}`;
  const base = `Afterplay2-manual-${stamp}`;
  let name = `${base}.db`;
  for (let index = 2; exists(name); index++) name = `${base}-${index}.db`;
  return name;
};

export const createManualBackup = async (directory: string): Promise<string> => {
  const fileName = manualBackupFileName(new Date(), (name) => existsSync(join(directory, name)));
  const filePath = join(directory, fileName);
  await vacuumInto(filePath);
  return filePath;
};

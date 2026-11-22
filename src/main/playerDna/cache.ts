import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app } from 'electron';
import {
  parsePlayerDnaCache,
  serializePlayerDnaCache,
  type PlayerDnaCacheEntry,
} from './cacheFormat';

// LA CACHÉ DEL PERFIL: un JSON en userData, no una tabla.
//
// Las memories y las curiosidades guardan en la base (y sincronizan). El ADN
// no lo necesita: es UN documento por instalación, se regenera solo a mano y
// meterlo en la base v2 obligaría a una migración de Drizzle. Un fichero al
// lado de config.json basta (mismo sitio, mismo patrón de escritura atómica
// con un temporal + rename). Perderlo cuesta un clic y unos céntimos.
//
// El fichero se valida al leerlo: uno roto o de otra versión se ignora y la
// sección vuelve a "nunca generado".

const FILE_NAME = 'player-dna.json';

const cachePath = (): string => join(app.getPath('userData'), FILE_NAME);

export const readPlayerDnaCache = (): PlayerDnaCacheEntry | null => {
  const path = cachePath();
  if (!existsSync(path)) return null;
  try {
    return parsePlayerDnaCache(readFileSync(path, 'utf-8'));
  } catch {
    return null;
  }
};

export const writePlayerDnaCache = (entry: PlayerDnaCacheEntry): void => {
  const path = cachePath();
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  writeFileSync(temporary, serializePlayerDnaCache(entry), 'utf-8');
  renameSync(temporary, path);
};

import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app } from 'electron';
import { writeFileAtomicSync } from '../lib/atomicWrite';
import {
  EMPTY_UPCOMING_CACHE,
  parseUpcomingCache,
  serializeUpcomingCache,
  type UpcomingCache,
} from './cacheFormat';

// LA CACHÉ DEL CALENDARIO: un JSON en userData, no una tabla (como
// player-dna.json). Es información pública que cada PC puede volver a pedir,
// así que es local a este PC y no viaja con el sync. Escritura atómica
// (temporal + rename); un fichero roto se lee como vacío y la siguiente pasada
// lo rehace. El formato, y cómo sembrarlo en un e2e, en cacheFormat.ts.

const FILE_NAME = 'upcoming.json';

const cachePath = (): string => join(app.getPath('userData'), FILE_NAME);

export const readUpcomingCache = (): UpcomingCache => {
  const path = cachePath();
  if (!existsSync(path)) return EMPTY_UPCOMING_CACHE;
  try {
    return parseUpcomingCache(readFileSync(path, 'utf-8'));
  } catch {
    return EMPTY_UPCOMING_CACHE;
  }
};

export const writeUpcomingCache = (cache: UpcomingCache): void => {
  const path = cachePath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileAtomicSync(path, serializeUpcomingCache(cache));
};

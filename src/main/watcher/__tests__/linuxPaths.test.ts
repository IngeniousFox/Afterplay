import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { findIgnoringCase, makeDiskPath, type ListFolder } from '../linuxPaths';

// A path as it is on a Linux disk, found from one in another case (the
// library kept paths in lower case; Wine accepts any case). A made-up disk.

const disk: Record<string, string[]> = {
  '/': ['home', 'usr'],
  '/home': ['jugador'],
  '/home/jugador': ['Juegos', 'juegos'],
  '/home/jugador/Juegos': ['Nativo Falso'],
  '/home/jugador/Juegos/Nativo Falso': ['Game.x86_64', 'start.sh'],
  // Another folder that differs only in case, and leads nowhere.
  '/home/jugador/juegos': ['Otro'],
};
const reads: string[] = [];
const list: ListFolder = (folder) => {
  reads.push(folder);
  return disk[folder] ?? null;
};

describe('findIgnoringCase', () => {
  it('finds the file whatever the case, trying every spelling', () => {
    assert.equal(
      findIgnoringCase('/home/jugador/juegos/nativo falso/game.x86_64', list),
      '/home/jugador/Juegos/Nativo Falso/Game.x86_64',
    );
  });

  it('prefers the exact name and answers null when nothing matches', () => {
    assert.equal(
      findIgnoringCase('/home/jugador/Juegos/Nativo Falso/start.sh', list),
      '/home/jugador/Juegos/Nativo Falso/start.sh',
    );
    assert.equal(findIgnoringCase('/home/jugador/juegos/nada', list), null);
    assert.equal(findIgnoringCase('relative/path', list), null);
  });
});

describe('makeDiskPath', () => {
  it('keeps a path that exists, finds one that does not, and remembers for a minute', () => {
    let now = 0;
    const existing = new Set(['/home/jugador/Juegos/Nativo Falso/start.sh']);
    const diskPath = makeDiskPath({ exists: (path) => existing.has(path), list, now: () => now });

    assert.equal(
      diskPath('/home/jugador/Juegos/Nativo Falso/start.sh'),
      '/home/jugador/Juegos/Nativo Falso/start.sh',
    );
    reads.length = 0;
    const lower = '/home/jugador/juegos/nativo falso/game.x86_64';
    assert.equal(diskPath(lower), '/home/jugador/Juegos/Nativo Falso/Game.x86_64');
    const firstReads = reads.length;
    assert.ok(firstReads > 0);
    diskPath(lower);
    assert.equal(reads.length, firstReads, 'remembered');
    now = 61_000;
    diskPath(lower);
    assert.ok(reads.length > firstReads, 'looked again after a minute');
    // Nothing on disk: the path as given.
    assert.equal(diskPath('/nada/aqui'), '/nada/aqui');
  });
});

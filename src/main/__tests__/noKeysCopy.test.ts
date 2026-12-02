import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';

// SCK-H1: without IGDB keys no game can be added, so no screen may promise
// that the rest of the app already works without them. Whether a game can be
// added by hand without keys is the owner's call; until then the words say
// what is true. This walks every source file of the desktop and the phone app.

const ROOT = process.cwd();
const FALSE_PROMISES = [
  // «Everything else works as usual» about the save engine is true and stays.
  /everything else already works/i,
  /works without any of them/i,
  /the app works without (any )?keys/i,
];

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
  });

describe('no-keys wording (SCK-H1)', () => {
  it('no screen says the app already works while adding a game needs the keys', () => {
    const offenders: string[] = [];
    for (const dir of ['src/renderer/src', 'web/src', 'src/shared']) {
      for (const file of sourceFiles(join(ROOT, dir))) {
        const text = readFileSync(file, 'utf8');
        for (const pattern of FALSE_PROMISES) {
          if (pattern.test(text)) offenders.push(`${relative(ROOT, file)}: ${pattern}`);
        }
      }
    }
    assert.deepEqual(offenders, []);
  });
});

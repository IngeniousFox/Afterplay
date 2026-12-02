import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';

// SCK-H1, as decided on 2026-12-02: without the IGDB keys a game CAN be added
// by hand (its title and the details the form asks, without a cover or
// catalog data); what the keys bring is searching the catalog, covers and
// catalog details. So no screen may say that no game can be added without
// them (that was the truth before the decision, and it is false now), nor
// the older promise that the whole app works without any key. This walks
// every source file of the desktop and the phone app.

const ROOT = process.cwd();
const FALSE_STATEMENTS = [
  // Before the decision: adding at all needed the keys. Not true any more.
  /no game can be added/i,
  /none can be added/i,
  /adding (a game|games) needs/i,
  /needed to add games/i,
  /adding games at all/i,
  // The older promise SCK-H1 removed: search, covers and data need the keys.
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

describe('no-keys wording (SCK-H1, by hand since 2026-12-02)', () => {
  it('no screen says a game cannot be added without the keys, nor that nothing needs them', () => {
    const offenders: string[] = [];
    for (const dir of ['src/renderer/src', 'web/src', 'src/shared']) {
      for (const file of sourceFiles(join(ROOT, dir))) {
        const text = readFileSync(file, 'utf8');
        for (const pattern of FALSE_STATEMENTS) {
          if (pattern.test(text)) offenders.push(`${relative(ROOT, file)}: ${pattern}`);
        }
      }
    }
    assert.deepEqual(offenders, []);
  });

  it('the places that speak of the keys say that adding by hand works', () => {
    const say = (file: string): string => readFileSync(join(ROOT, file), 'utf8');
    for (const file of [
      'src/renderer/src/components/home/HomeNotices.tsx',
      'src/renderer/src/components/layout/SettingsContent.tsx',
      'src/renderer/src/components/library/LibraryOnboarding.tsx',
      'src/renderer/src/lib/addByHand.ts',
      'src/renderer/src/lib/paletteEmpty.ts',
    ]) {
      assert.match(say(file), /by hand/, file);
    }
  });
});

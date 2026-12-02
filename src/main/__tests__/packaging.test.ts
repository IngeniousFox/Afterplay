import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { QUIT_ARG, QUIT_FOR_UPDATE_ARG } from '../lifecycle/quitRequest';

const read = (path: string): string => readFileSync(join(process.cwd(), path), 'utf8');

// Template leftovers that electron-builder copies into the exe's details and
// the «Installed apps» entry (INS-H1).
const PLACEHOLDERS = /example\.com|electron-vite\.org|electronjs\.org|An Electron application/i;

describe('installer metadata and hooks', () => {
  it('INS-H1: publisher, description and links are Afterplay’s own', () => {
    const pkg = JSON.parse(read('package.json')) as {
      author: string;
      description: string;
      homepage: string;
    };
    assert.equal(pkg.author, 'Afterplay');
    assert.match(pkg.homepage, /^https:\/\/github\.com\/IngeniousFox\/Afterplay$/);
    assert.doesNotMatch(pkg.description, PLACEHOLDERS);
    for (const file of ['package.json', 'electron-builder.yml', 'build/installer.nsh']) {
      assert.doesNotMatch(read(file), PLACEHOLDERS, file);
    }
  });

  it('INS-H3: the installer asks the app to quit with the arguments the app reads', () => {
    const nsh = read('build/installer.nsh');
    assert.ok(nsh.includes('!macro customCheckAppRunning'));
    assert.ok(nsh.includes(`--afterplay-quit-for-update'`));
    assert.ok(nsh.includes(`--afterplay-quit'`));
    assert.equal(QUIT_ARG, '--afterplay-quit');
    assert.equal(QUIT_FOR_UPDATE_ARG, '--afterplay-quit-for-update');
    // The fallback prompt must come to the front.
    for (const prompt of nsh.match(/MessageBox [^\n]*/g) ?? []) {
      assert.match(prompt, /MB_TOPMOST\|MB_SETFOREGROUND/, prompt);
    }
  });

  it('INS-H4: uninstalling removes the Run entry and the updater cache, keeps data unless asked', () => {
    const nsh = read('build/installer.nsh');
    const appId = /^appId: (\S+)$/m.exec(read('electron-builder.yml'))?.[1];
    assert.equal(appId, 'com.afterplay.app');
    assert.ok(
      nsh.includes(
        'DeleteRegValue HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Run" "${APP_ID}"',
      ),
    );
    assert.ok(nsh.includes('RMDir /r "$LOCALAPPDATA\\afterplay-updater"'));
    // The data folder goes only on an explicit Yes, and No is the default.
    assert.match(nsh, /MB_YESNOCANCEL\|MB_ICONQUESTION\|MB_DEFBUTTON2/);
    assert.match(nsh, /\$\{if\} \$afterplayDeleteData == "1"\s+RMDir \/r "\$APPDATA\\Afterplay"/);
    // The folder the question names is the one the app uses.
    assert.ok(read('src/main/bootstrap/preReady.ts').includes("app.setName('Afterplay')"));
  });
});

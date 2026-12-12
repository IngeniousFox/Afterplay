import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, gameIdOf, goTo, launchAfterplay, test } from './fixtures';
import type { GameId } from '../src/shared/entityIds';

// HOW LINUX STARTS A WINDOWS GAME, CHOSEN IN EDIT GAME.
//
// The whole way, in the real app: the Proton, the launch options and the
// Windows folder are chosen in the editor, and Play starts the game with them.
// The home folder is a throwaway one with two pretend Protons that only write
// down how they were called, so no game and no Steam of the PC is touched.
const TITLE = 'Lantern Hollow';

test.skip(process.platform !== 'linux', 'Proton is only used on Linux');

test('the Proton, options and Windows folder chosen are the ones Play uses', async ({}, info) => {
  const home = mkdtempSync(join(tmpdir(), 'afterplay-linux-home-'));
  const steam = join(home, '.local', 'share', 'Steam');
  const report = join(home, 'started.json');
  for (const name of ['Proton-Alpha', 'Proton-Beta']) {
    const folder = join(steam, 'compatibilitytools.d', name);
    mkdirSync(folder, { recursive: true });
    writeFileSync(
      join(folder, 'proton'),
      [
        'import json, os, sys',
        `json.dump({"proton": ${JSON.stringify(name)}, "args": sys.argv[1:],`,
        '  "data": os.environ.get("STEAM_COMPAT_DATA_PATH"), "mark": os.environ.get("MARK"),',
        '  "wrapped": os.environ.get("WRAPPED")},',
        `  open(${JSON.stringify(`${report}.part`)}, "w"))`,
        `os.rename(${JSON.stringify(`${report}.part`)}, ${JSON.stringify(report)})`,
      ].join('\n'),
    );
  }
  const exe = join(home, 'Games', 'Lantern.exe');
  mkdirSync(join(home, 'Games'));
  writeFileSync(exe, 'MZ');
  const wrapper = join(home, 'wrapper.sh');
  writeFileSync(wrapper, '#!/bin/sh\nWRAPPED=yes exec "$@"\n');
  chmodSync(wrapper, 0o755);
  // The "Windows" of a shortcut in Steam, with a save in it.
  const compat = join(steam, 'steamapps', 'compatdata', '4250000001');
  const saves = join(
    compat,
    'pfx',
    'drive_c',
    'users',
    'steamuser',
    'AppData',
    'LocalLow',
    'Lantern',
  );
  mkdirSync(saves, { recursive: true });
  writeFileSync(join(saves, 'slot1.sav'), 'progress');

  const realHome = process.env.HOME;
  process.env.HOME = home;
  const launched = await launchAfterplay({
    games: [{ title: TITLE, steamAppId: null, releaseYear: 2024 }],
  });
  process.env.HOME = realHome;
  const { app, window, sandbox } = launched;
  try {
    const id = gameIdOf(sandbox, TITLE) as GameId;
    await window.evaluate(
      ([gameId, path]) =>
        globalThis.window.api.games.update(gameId as GameId, { executablePath: path }),
      [id, exe] as const,
    );
    await goTo(window, `/games/${id}`);

    const openEditor = async (): Promise<void> => {
      await window.getByRole('button', { name: 'Edit', exact: true }).first().click();
      await expect(window.getByLabel('Run with')).toBeVisible();
    };
    await openEditor();
    const runWith = window.getByLabel('Run with');
    await expect(runWith.locator('option').first()).toHaveText('Automatic (Proton-Beta)');
    await runWith.selectOption({ label: 'Proton-Alpha' });

    // Options that cannot be read are said, and not saved.
    const options = window.getByLabel(/^Launch options/);
    await options.fill('-name "Ana');
    await expect(window.getByText('A quote is opened and never closed.')).toBeVisible();
    await expect(window.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    await options.fill(`MARK=1 ${wrapper} %command% -windowed`);
    await window.getByLabel(/^Windows folder/).scrollIntoViewIfNeeded();
    // The sections fade in: the picture waits for them.
    await window.evaluate(() =>
      Promise.allSettled(
        document
          .getAnimations()
          .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
          .map((animation) => animation.finished),
      ),
    );
    await window.screenshot({ path: info.outputPath('editor.png') });
    await window.getByRole('button', { name: 'Save changes' }).click();
    await expect(runWith).toBeHidden();

    // A save picked inside another Windows takes the game to it.
    const added = await window.evaluate(
      ([gameId, folder]) => globalThis.window.api.saves.addFolder(gameId as GameId, folder),
      [id, saves] as const,
    );
    expect(added).toEqual({ movedToPrefix: join(compat, 'pfx') });
    const again = await window.evaluate(
      ([gameId, folder]) => globalThis.window.api.saves.addFolder(gameId as GameId, folder),
      [id, saves] as const,
    );
    expect(again).toEqual({ movedToPrefix: null });

    const result = await window.evaluate(
      (gameId) => globalThis.window.api.games.launchExecutable(gameId as GameId),
      id,
    );
    expect(result).toEqual({ ok: true });
    await expect.poll(() => existsSync(report)).toBe(true);
    expect(JSON.parse(readFileSync(report, 'utf-8'))).toEqual({
      proton: 'Proton-Alpha',
      args: ['run', exe, '-windowed'],
      data: compat,
      mark: '1',
      wrapped: 'yes',
    });

    // The editor opens with what is stored, the folder included.
    await window.reload();
    await openEditor();
    await expect(window.getByLabel(/^Windows folder/)).toHaveValue(join(compat, 'pfx'));
    await expect(window.getByLabel(/^Launch options/)).toHaveValue(
      `MARK=1 ${wrapper} %command% -windowed`,
    );
  } finally {
    await app.close();
    sandbox.cleanup();
    rmSync(home, { recursive: true, force: true });
  }
});

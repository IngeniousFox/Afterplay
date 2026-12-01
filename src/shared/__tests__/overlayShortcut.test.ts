import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { humanizeShortcut, overlayShortcutProblem } from '../overlayShortcut';

// El atajo global del overlay (AJU-H1): un modificador de verdad o una tecla
// de función; Shift solo es escribir.

describe('overlayShortcutProblem', () => {
  it('accepts Ctrl, Alt or Win combinations, with or without Shift', () => {
    for (const ok of [
      'CommandOrControl+Shift+Space',
      'CommandOrControl+O',
      'Alt+1',
      'Alt+Shift+A',
      'Super+G',
      'CommandOrControl+Alt+F',
    ]) {
      assert.equal(overlayShortcutProblem(ok), null, ok);
    }
  });

  it('accepts a function key, alone or with modifiers', () => {
    for (const ok of ['F9', 'Shift+F12', 'CommandOrControl+F1', 'F24']) {
      assert.equal(overlayShortcutProblem(ok), null, ok);
    }
  });

  it('refuses Shift with a typing key, and says why', () => {
    for (const bad of ['Shift+A', 'Shift+1', 'Shift+Space']) {
      assert.match(overlayShortcutProblem(bad) ?? '', /Shift alone is typing/, bad);
    }
  });

  it('refuses a typing key on its own', () => {
    for (const bad of ['A', 'Space', '7']) {
      assert.match(overlayShortcutProblem(bad) ?? '', /on its own/, bad);
    }
  });

  it('refuses keys and modifiers it does not know, and repeated modifiers', () => {
    for (const bad of [
      '',
      'CommandOrControl+',
      'Hyper+A',
      'CommandOrControl+Enter',
      'Alt+Alt+A',
      'F25',
    ]) {
      assert.notEqual(overlayShortcutProblem(bad), null, bad);
    }
  });
});

describe('humanizeShortcut', () => {
  it('reads like the keyboard', () => {
    assert.equal(humanizeShortcut('CommandOrControl+Shift+Space'), 'Ctrl + Shift + Space');
    assert.equal(humanizeShortcut('Super+G'), 'Win + G');
  });
});

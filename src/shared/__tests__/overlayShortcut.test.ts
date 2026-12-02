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
      'Super+Alt+G',
      'CommandOrControl+Alt+F',
      'CommandOrControl+F1',
      'Alt+F9',
    ]) {
      assert.equal(overlayShortcutProblem(ok), null, ok);
    }
  });

  // AJU-H1 / AJU-H8: Ctrl, Alt or Win is required; Shift is not enough.
  it('refuses Shift with any key, function keys included, and says why', () => {
    for (const bad of ['Shift+A', 'Shift+1', 'Shift+Space', 'Shift+F12']) {
      assert.match(overlayShortcutProblem(bad) ?? '', /Shift alone is typing/, bad);
    }
  });

  it('refuses a key on its own, function keys included', () => {
    for (const bad of ['A', 'Space', '7', 'F9', 'F24']) {
      assert.match(overlayShortcutProblem(bad) ?? '', /on its own/, bad);
    }
  });

  it('refuses Windows shortcuts, saying what they do', () => {
    assert.match(overlayShortcutProblem('Alt+F4') ?? '', /Windows shortcut \(it closes the window/);
    assert.match(overlayShortcutProblem('Alt+Space') ?? '', /window menu/);
    assert.match(overlayShortcutProblem('Super+L') ?? '', /locks the PC.*Add Ctrl or Alt/);
    assert.match(overlayShortcutProblem('Super+G') ?? '', /Game Bar/);
    assert.match(overlayShortcutProblem('Super+Shift+S') ?? '', /Win with a single key/);
  });

  // AJU-H7: every refusal says what is needed.
  it('every refusal ends with what to do', () => {
    for (const bad of ['A', 'Shift+A', 'Alt+F4', 'Super+L', 'CommandOrControl+ArrowUp']) {
      assert.match(overlayShortcutProblem(bad) ?? '', /(Ctrl, Alt or Win|Ctrl or Alt)/, bad);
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

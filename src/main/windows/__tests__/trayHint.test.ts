// QUÉ BLINDA (REC-H11): la X que deja Afterplay en la bandeja lo dice la
// primera vez (y cómo salir), y no vuelve a decirlo.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { maybeShowTrayHint, TRAY_HINT } from '../trayHint';

describe('maybeShowTrayHint', () => {
  it('la primera vez avisa y lo apunta; la segunda, no', () => {
    let shown = false;
    const said: string[] = [];
    const deps = {
      shown: () => shown,
      markShown: () => {
        shown = true;
      },
      notify: (title: string, body: string) => {
        said.push(`${title} | ${body}`);
        return true;
      },
    };
    assert.equal(maybeShowTrayHint(deps), true);
    assert.equal(maybeShowTrayHint(deps), false);
    assert.equal(said.length, 1);
    assert.match(said[0]!, /still running/);
    assert.match(TRAY_HINT.body, /Quit/);
  });

  it('si Windows no puede enseñarlo, no lo da por dado', () => {
    let shown = false;
    const deps = {
      shown: () => shown,
      markShown: () => {
        shown = true;
      },
      notify: () => false,
    };
    assert.equal(maybeShowTrayHint(deps), false);
    assert.equal(shown, false);
  });
});

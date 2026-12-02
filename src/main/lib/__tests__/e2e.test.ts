import assert from 'node:assert/strict';
import { before, describe, it, mock } from 'node:test';

// RES-H11: la app instalada no puede obedecer la palanca de los e2e.
//   npx tsx --test --experimental-test-module-mocks src/main/lib/__tests__/e2e.test.ts

mock.module('electron', {
  namedExports: { app: { isPackaged: false, setPath: (): void => undefined } },
});

let e2eUserDataFrom: typeof import('../e2e').e2eUserDataFrom;

before(async () => {
  ({ e2eUserDataFrom } = await import('../e2e'));
});

describe('AFTERPLAY_E2E_USER_DATA solo vale sin empaquetar', () => {
  it('la app instalada la ignora aunque esté puesta', () => {
    assert.equal(e2eUserDataFrom({ AFTERPLAY_E2E_USER_DATA: 'C:\\tmp\\x' }, true), '');
  });

  it('el arranque de los e2e (electron out/main, sin empaquetar) la respeta', () => {
    assert.equal(e2eUserDataFrom({ AFTERPLAY_E2E_USER_DATA: ' C:\\tmp\\x ' }, false), 'C:\\tmp\\x');
  });

  it('sin la variable no hay modo e2e', () => {
    assert.equal(e2eUserDataFrom({}, false), '');
    assert.equal(e2eUserDataFrom({ AFTERPLAY_E2E_USER_DATA: '  ' }, false), '');
  });
});

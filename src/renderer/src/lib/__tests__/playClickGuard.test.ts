import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PLAY_SETTLE_MS, createPlayClickGuard } from '../playClickGuard';

// H-007: el segundo clic de un doble clic en Play no puede convertirse en un
// Stop (ni en un segundo lanzamiento). El reloj es de mentira.

describe('createPlayClickGuard', () => {
  it('no ignora nada antes del primer Play', () => {
    assert.equal(createPlayClickGuard(() => 0).ignores(), false);
  });

  it('ignora los clics mientras el Play esta en curso', async () => {
    const guard = createPlayClickGuard(() => 0);
    let during: boolean | null = null;
    await guard.run(async () => {
      during = guard.ignores();
    });
    assert.equal(during, true);
  });

  it('ignora el segundo clic que llega justo despues, y deja de hacerlo pasado el segundo', async () => {
    let clock = 10_000;
    const guard = createPlayClickGuard(() => clock);
    await guard.run(async () => {});

    clock += 200;
    assert.equal(guard.ignores(), true, 'el segundo clic del doble clic');
    clock += PLAY_SETTLE_MS;
    assert.equal(guard.ignores(), false, 'Stop vuelve a funcionar');
  });

  it('un Play que falla tambien cuenta, y no deja el guardia trabado', async () => {
    let clock = 0;
    const guard = createPlayClickGuard(() => clock);
    await assert.rejects(
      guard.run(async () => {
        throw new Error('no arranca');
      }),
    );
    assert.equal(guard.ignores(), true);
    clock += PLAY_SETTLE_MS;
    assert.equal(guard.ignores(), false);
  });
});

// QUÉ BLINDA (V19-6): tres Play en dos segundos —tres espacios de una frase
// tecleada en el modo TV— lanzaban tres procesos del juego, porque el watcher
// aún no había visto el primero. El main recuerda lo que acaba de lanzar.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createRecentLaunches, LAUNCH_SETTLE_MS } from '../recentLaunches';

describe('recentLaunches', () => {
  it('a game launched a moment ago is not launched again until the watcher can see it', () => {
    let clock = 1000;
    const launches = createRecentLaunches(() => clock);
    assert.equal(launches.justLaunched('g1'), false);
    launches.remember('g1');
    for (const later of [400, 1200, 2000]) {
      clock = 1000 + later;
      assert.equal(launches.justLaunched('g1'), true, `+${later} ms`);
    }
    assert.equal(launches.justLaunched('g2'), false, 'another game is free');
    clock = 1000 + LAUNCH_SETTLE_MS;
    assert.equal(launches.justLaunched('g1'), false, 'after the window, Play launches again');
  });

  it('a clock going backwards does not lock the game', () => {
    let clock = 5000;
    const launches = createRecentLaunches(() => clock);
    launches.remember('g1');
    clock = 1000;
    assert.equal(launches.justLaunched('g1'), false);
  });
});

import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  asOtherDevice,
  at,
  hours,
  openQueryDb,
  seedGame,
  seedPlaythrough,
  seedSession,
  seedStateEvent,
  type QueryFixture,
} from '../../common/__tests__/fixtures';
import { reopenSessionClosedAtQuit } from '../reopen';

// The hand-off after a Quit (watcher/sessionHandoff.ts): the row the Quit
// closed is reopened only if nothing has happened to it since.

let fx: QueryFixture;
let playthroughId: string;
const quitAt = at(hours(2));
const closedAtQuit = (overrides: Record<string, unknown> = {}): string =>
  seedSession(fx.ctx, {
    playthroughId,
    startedAt: at(0),
    endedAt: quitAt,
    closedBy: 'owner',
    startedBy: 'watcher',
    ...overrides,
  });

beforeEach(() => {
  fx = openQueryDb();
  const gameId = seedGame(fx.ctx, { title: 'Celeste' });
  playthroughId = seedPlaythrough(fx.ctx, { gameId });
});
afterEach(() => fx.close());

describe('reopenSessionClosedAtQuit', () => {
  it('reopens the same row as an ordinary update: open again with a fresh sign of life', () => {
    const id = closedAtQuit();
    const now = at(hours(3));
    const reopened = reopenSessionClosedAtQuit(fx.ctx, id, { closedAt: quitAt, at: now });
    assert.ok(reopened);
    assert.equal(reopened.id, id);
    assert.equal(reopened.endedAt, null);
    assert.equal(reopened.durationSec, null);
    assert.equal(reopened.closedBy, null);
    assert.equal(reopened.lastHeartbeatAt?.getTime(), now.getTime());
  });

  it('never resurrects a Stop, a row whose end changed, or another device’s session', () => {
    const stopped = closedAtQuit({ closedBy: 'user' });
    assert.equal(
      reopenSessionClosedAtQuit(fx.ctx, stopped, { closedAt: quitAt, at: at(hours(3)) }),
      null,
    );
    const edited = closedAtQuit({ endedAt: at(hours(1)) });
    assert.equal(
      reopenSessionClosedAtQuit(fx.ctx, edited, { closedAt: quitAt, at: at(hours(3)) }),
      null,
    );
    const foreign = asOtherDevice(fx.ctx).seedSession({
      playthroughId,
      startedAt: at(0),
      endedAt: quitAt,
      closedBy: 'owner',
    });
    assert.equal(
      reopenSessionClosedAtQuit(fx.ctx, foreign, { closedAt: quitAt, at: at(hours(3)) }),
      null,
    );
  });

  it('leaves it closed when something happened to the game after the quit', () => {
    const id = closedAtQuit();
    seedStateEvent(fx.ctx, { playthroughId, type: 'completed', occurredAt: at(hours(2.5)) });
    assert.equal(
      reopenSessionClosedAtQuit(fx.ctx, id, { closedAt: quitAt, at: at(hours(3)) }),
      null,
    );
  });

  it('leaves it closed when a later session of the game exists', () => {
    const id = closedAtQuit();
    seedSession(fx.ctx, { playthroughId, startedAt: at(hours(2.5)), endedAt: null });
    assert.equal(
      reopenSessionClosedAtQuit(fx.ctx, id, { closedAt: quitAt, at: at(hours(3)) }),
      null,
    );
  });
});

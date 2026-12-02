import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileHandoffStore, isSameRun, judgeGap } from '../sessionHandoff';

const HOUR = 3_600_000;
const CAP = 12 * HOUR;

describe('sessionHandoff', () => {
  it('bridges a short gap with the game still running', () => {
    assert.deepEqual(judgeGap({ fromMs: 0, nowMs: HOUR, capMs: CAP }), {
      kind: 'bridge',
      gapMs: HOUR,
    });
  });

  it('never bridges past the cap, a reboot or a sleep (which offers the wake as the new start)', () => {
    assert.equal(judgeGap({ fromMs: 0, nowMs: 13 * HOUR, capMs: CAP }).kind, 'split');
    assert.deepEqual(judgeGap({ fromMs: 0, nowMs: HOUR, capMs: CAP, bootMs: 10 }), {
      kind: 'split',
      reason: 'rebooted',
      resumeAtMs: null,
    });
    assert.deepEqual(judgeGap({ fromMs: 0, nowMs: 3 * HOUR, capMs: CAP, wakeMs: 2 * HOUR }), {
      kind: 'split',
      reason: 'slept',
      resumeAtMs: 2 * HOUR,
    });
    // A wake before the quit says nothing about the gap.
    assert.equal(
      judgeGap({ fromMs: HOUR, nowMs: 2 * HOUR, capMs: CAP, wakeMs: 10 }).kind,
      'bridge',
    );
  });

  it('trusts the time since boot when the wall clock moved', () => {
    const verdict = judgeGap({
      fromMs: 0,
      nowMs: 3 * HOUR,
      capMs: CAP,
      uptimeFromMs: 1_000,
      uptimeNowMs: 1_000 + HOUR,
    });
    assert.deepEqual(verdict, { kind: 'bridge', gapMs: HOUR });
    // Uptime going backwards is another boot.
    assert.equal(
      judgeGap({ fromMs: 0, nowMs: HOUR, capMs: CAP, uptimeFromMs: 5_000, uptimeNowMs: 10 }).kind,
      'split',
    );
  });

  it('a run is the same only with the same pid AND creation time', () => {
    const entry = { pid: 7, processCreatedAtMs: 100 };
    assert.equal(isSameRun(entry, { pid: 7, processCreatedAtMs: 100 }), true);
    assert.equal(isSameRun(entry, { pid: 7, processCreatedAtMs: 200 }), false);
    assert.equal(isSameRun(entry, { pid: 8, processCreatedAtMs: 100 }), false);
    assert.equal(isSameRun(entry, { pid: 7, processCreatedAtMs: null }), false);
  });

  it('the file store survives a missing or broken file and round-trips', () => {
    const dir = mkdtempSync(join(tmpdir(), 'afterplay-watcher-test-'));
    try {
      const path = join(dir, 'watcher-handoff.json');
      const store = fileHandoffStore(path);
      assert.deepEqual(store.load(), []);
      writeFileSync(path, '{not json');
      assert.deepEqual(store.load(), []);
      const entry = { sessionId: 's1', key: 'game:g', pid: 4, processCreatedAtMs: 9, quitAtMs: 10 };
      store.save([entry]);
      assert.deepEqual(store.load(), [entry]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

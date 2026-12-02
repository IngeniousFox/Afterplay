import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { pendingForDevice, TRAY_ROWS, trayRows } from '../pendingTrayModel';

const THIS_PC = 'this-pc';
const OTHER_PC = 'other-pc';
const eleven = Array.from({ length: 11 }, (_, index) => ({
  id: `p${index}`,
  deviceId: THIS_PC as string | null,
}));

describe('pendingForDevice (P2-H3)', () => {
  it('«this PC» keeps the pending sessions this PC recorded', () => {
    assert.equal(pendingForDevice(eleven, THIS_PC, THIS_PC).length, 11);
  });

  it('another PC keeps only its own, and no filter keeps all', () => {
    const mixed = [...eleven, { id: 'elsewhere', deviceId: OTHER_PC }];
    assert.deepEqual(
      pendingForDevice(mixed, OTHER_PC, THIS_PC).map((row) => row.id),
      ['elsewhere'],
    );
    assert.equal(pendingForDevice(mixed, null, THIS_PC).length, 12);
  });

  it('one with no PC (the 1.x reading) stays with this PC', () => {
    const legacy: { id: string; deviceId?: string | null }[] = [{ id: 'old' }];
    assert.equal(pendingForDevice(legacy, THIS_PC, THIS_PC).length, 1);
    assert.equal(pendingForDevice(legacy, OTHER_PC, THIS_PC).length, 0);
  });
});

describe('trayRows (P2-H11)', () => {
  it('eleven pending show a few rows and say how many wait behind «Show all»', () => {
    const { shown, hidden } = trayRows(eleven, false);
    assert.equal(shown.length, TRAY_ROWS);
    assert.equal(hidden, 11 - TRAY_ROWS);
  });

  it('«Show all» shows every row', () => {
    assert.deepEqual(trayRows(eleven, true), { shown: eleven, hidden: 0 });
  });

  it('a short tray (or one row over the cap) shows everything, with no button', () => {
    assert.equal(trayRows(eleven.slice(0, 2), false).hidden, 0);
    assert.equal(trayRows(eleven.slice(0, TRAY_ROWS + 1), false).hidden, 0);
  });
});

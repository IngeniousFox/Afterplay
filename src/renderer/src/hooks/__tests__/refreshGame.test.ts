import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GameFullRefreshResult } from '../../../../shared/types';
import { describeRefresh, refreshReachedNobody } from '../useRefreshGame';

// BIB-H29: sin red, «Refresh everything» decía «<título> refreshed — Updated
// ratings…» (el detalle salía de la caché de cinco minutos). Ahora el detalle
// se pide siempre al catálogo y, si no contesta nadie, se dice.

const result = (partial: Partial<GameFullRefreshResult>): GameFullRefreshResult => ({
  igdb: 'updated',
  hltb: 'updated',
  steam: 'had-it',
  steamSpy: 'updated',
  achievements: 'nothing',
  ...partial,
});

describe('refreshReachedNobody', () => {
  it('IGDB y HowLongToBeat sin contestar: no hay red', () => {
    assert.equal(refreshReachedNobody(result({ igdb: 'failed', hltb: 'failed' })), true);
  });

  it('con alguno que contestó es un refresco a medias, que se cuenta', () => {
    assert.equal(refreshReachedNobody(result({ igdb: 'failed', hltb: 'updated' })), false);
    assert.equal(refreshReachedNobody(result({ igdb: 'updated', hltb: 'failed' })), false);
    assert.equal(
      describeRefresh(result({ igdb: 'failed', hltb: 'updated', steamSpy: 'no-data' })),
      'Updated how long to beat.',
    );
  });
});

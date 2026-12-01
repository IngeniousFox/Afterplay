// QUE BLINDA: las tres distancias de Home. Que Escape vuelve una parada (de
// las torres a las baldas, de las baldas a esta noche, y de esta noche a
// ninguna); hacia dónde va la cámara en cada cambio; y que de la navegación
// solo se acepta una distancia que existe.
//
// QUE ES REAL Y QUE ES DOBLE: todo real (funciones puras).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  distanceFromNavigationState,
  distanceRank,
  finishedTotal,
  HOME_DISTANCES,
  nearerDistance,
  zoomWay,
} from '../homeDistance';

describe('homeDistance', () => {
  it('goes from near to far: tonight, the shelves, the towers', () => {
    assert.deepEqual(HOME_DISTANCES, ['tonight', 'shelves', 'towers']);
    assert.deepEqual(HOME_DISTANCES.map(distanceRank), [0, 1, 2]);
  });

  it('Escape comes one stop nearer, and tonight is the nearest', () => {
    assert.equal(nearerDistance('towers'), 'shelves');
    assert.equal(nearerDistance('shelves'), 'tonight');
    assert.equal(nearerDistance('tonight'), null);
  });

  it('stepping to a farther stop zooms back, to a nearer one zooms in', () => {
    assert.equal(zoomWay('tonight', 'shelves'), 'back');
    assert.equal(zoomWay('tonight', 'towers'), 'back');
    assert.equal(zoomWay('shelves', 'towers'), 'back');
    assert.equal(zoomWay('towers', 'shelves'), 'in');
    assert.equal(zoomWay('towers', 'tonight'), 'in');
    assert.equal(zoomWay('shelves', 'shelves'), null);
  });

  it('counts every finished playthrough of every year for "all N"', () => {
    assert.equal(
      finishedTotal([
        { year: 2022, finished: 2, hours: 26.5 },
        { year: 2023, finished: 0, hours: 0 },
        { year: 2024, finished: 3, hours: 31 },
      ]),
      5,
    );
    assert.equal(finishedTotal([]), 0);
  });

  it('only takes a distance that exists from the navigation state', () => {
    assert.equal(distanceFromNavigationState({ distance: 'towers' }), 'towers');
    assert.equal(distanceFromNavigationState({ distance: 'tonight' }), 'tonight');
    assert.equal(distanceFromNavigationState({ distance: 'attic' }), null);
    assert.equal(distanceFromNavigationState({ lens: 'shortest' }), null);
    assert.equal(distanceFromNavigationState(null), null);
    assert.equal(distanceFromNavigationState('shelves'), null);
  });
});

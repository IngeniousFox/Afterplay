// QUE BLINDA (TV-H3, TV-H15): las cifras de un mes que enseñan el «{Mes} so
// far» de Home de TV y la página del mes del Journey de TV salen de los mismos
// hechos (`JourneyMonth`): las horas llevan lo escrito a mano y se dice cuánto,
// los juegos son juegos distintos con tiempo (no playthroughs) y el mes en
// curso cambia a las 06:00 del día 1, no a medianoche.
//
// QUE ES REAL Y QUE ES DOBLE: todo real (funciones puras, hechos a mano).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  currentMonthFigures,
  findMonthFigures,
  handLoggedNote,
  monthFigures,
} from '../monthFigures';
import type { JourneyMonthGame } from '../journeyMonths';

const game = (gameId: string, hours: number): JourneyMonthGame => ({
  gameId,
  title: gameId,
  hours,
  weight: hours,
});

// Diciembre de 2026 como en la prueba: 15h 35m medidos y 3 h de Celeste a mano.
const december = {
  year: 2026,
  month: 11,
  hours: 15 + 35 / 60 + 3,
  measuredHours: 15 + 35 / 60,
  sessions: 31,
  games: [
    game('marsh', 2 + 20 / 60),
    game('celeste', 5),
    game('twin', 8 + 15 / 60),
    // Solo un cambio de estado ese mes: carátula, pero no «juego jugado».
    game('lantern', 0),
  ],
};
const november = {
  year: 2026,
  month: 10,
  hours: 4,
  measuredHours: 4,
  sessions: 3,
  games: [game('twin', 4)],
};

describe('monthFigures', () => {
  it('counts distinct games with time, and the hours logged by hand apart', () => {
    const figures = monthFigures(december);
    assert.equal(figures.games, 3);
    assert.equal(figures.sessions, 31);
    assert.ok(Math.abs(figures.hours - (18 + 35 / 60)) < 1e-9);
    assert.ok(Math.abs(figures.handLoggedHours - 3) < 1e-9);
    assert.equal(handLoggedNote(figures), 'incl. 3h logged by hand');
  });

  it('says nothing about hand-logged time when everything was measured', () => {
    const figures = monthFigures(november);
    assert.equal(figures.handLoggedHours, 0);
    assert.equal(handLoggedNote(figures), null);
  });

  it('treats float noise between hours and measured hours as nothing', () => {
    const figures = monthFigures({ ...november, hours: 4 + 1e-12 });
    assert.equal(handLoggedNote(figures), null);
  });
});

describe('findMonthFigures / currentMonthFigures', () => {
  const months = [december, november];

  it('finds a month by year and month', () => {
    assert.equal(findMonthFigures(months, 2026, 10)?.sessions, 3);
    assert.equal(findMonthFigures(months, 2025, 10), null);
  });

  it('keeps December until 06:00 on the 1st of January, then lets it go', () => {
    assert.equal(currentMonthFigures(months, new Date(2027, 0, 1, 5, 59, 59))?.month, 11);
    assert.equal(currentMonthFigures(months, new Date(2027, 0, 1, 6, 0, 0)), null);
  });

  it('starts December at 06:00 on the 1st, not at midnight', () => {
    assert.equal(currentMonthFigures(months, new Date(2026, 11, 1, 5, 0))?.month, 10);
    assert.equal(currentMonthFigures(months, new Date(2026, 11, 1, 6, 0))?.month, 11);
  });
});

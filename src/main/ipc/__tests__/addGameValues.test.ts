import assert from 'node:assert/strict';
import { before, describe, it, mock } from 'node:test';
import { createInput, planInput } from '../../db/v2/queries/games/__tests__/helpers';

// LOS NÚMEROS DEL ALTA, EN EL BORDE DEL MAIN (ALT-20, ALT-21).
//
// El formulario ya no deja guardar un gasto o unas horas negativas, ni un id de
// SteamGridDB que no sea un entero positivo; esto es la red del main para
// cualquier otro camino: el esquema del contrato los rechaza antes de que el
// manejador (y la base) los vea.
//
// REAL: parseIpcArgs y los esquemas del contrato. DOBLADO: electron, que
// contractHandlers importa y aquí no hace falta.

mock.module('electron', {
  namedExports: { ipcMain: { handle: (): void => {}, on: (): void => {} } },
});

let helpers: typeof import('../contractHandlers');
before(async () => {
  helpers = await import('../contractHandlers');
});

const rejects = (channel: Parameters<typeof helpers.parseIpcArgs>[0], ...args: unknown[]): void =>
  assert.throws(
    () => helpers.parseIpcArgs(channel, args),
    (error: unknown) => error instanceof helpers.IpcValidationError,
  );

const accepts = (channel: Parameters<typeof helpers.parseIpcArgs>[0], ...args: unknown[]): void =>
  assert.doesNotThrow(() => helpers.parseIpcArgs(channel, args));

describe('games:createWithDetails and games:promote', () => {
  it('reject negative hours and a negative spend', () => {
    rejects('games:createWithDetails', createInput({ hoursPlayed: -10 }));
    rejects('games:createWithDetails', createInput({ moneySpent: -5 }));
    rejects('games:promote', { ...createInput({ moneySpent: -5 }), gameId: 'g1' });
  });

  it('reject a SteamGridDB id that is not a positive whole number', () => {
    for (const steamGridDbId of [-3, 0, 2.5]) {
      rejects('games:createWithDetails', createInput({ steamGridDbId }));
    }
  });

  it('accept zero, decimals of an hour, and no values at all', () => {
    accepts('games:createWithDetails', createInput());
    accepts(
      'games:createWithDetails',
      createInput({ hoursPlayed: 12.5, moneySpent: 0, steamGridDbId: 5219 }),
    );
  });
});

describe('games:createPlanned and games:update', () => {
  it('reject the SteamGridDB ids of ALT-20', () => {
    rejects('games:createPlanned', planInput({ steamGridDbId: -3 }));
    rejects('games:createPlanned', planInput({ steamGridDbId: 2.5 }));
    accepts('games:createPlanned', planInput({ steamGridDbId: 5219 }));
    rejects('games:update', 'g1', { steamGridDbId: 2.5 });
    accepts('games:update', 'g1', { steamGridDbId: null });
  });
});

describe('iterations:create and iterations:update', () => {
  it('reject negative hours played outside the app', () => {
    const base = { gameId: 'g1', playedPlatform: 'PC', origin: 'Purchased' };
    rejects('iterations:create', { ...base, manualTotalPlayed: -1 });
    accepts('iterations:create', { ...base, manualTotalPlayed: 3.5 });
    rejects('iterations:update', 'p1', { manualTotalPlayed: -1 });
    accepts('iterations:update', 'p1', { manualTotalPlayed: null });
  });
});

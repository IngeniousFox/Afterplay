import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PROPOSAL_THRESHOLD, proposalScore, splitProposal } from '../folderTitle';

// ESC-H4: el escaneo solo propone un resultado del catálogo que se parezca de
// verdad a la carpeta; si no, «No match found» con los resultados como
// «Did you mean…».

const folder = (
  folderName: string,
  overrides: Partial<{ sizeBytes: number; executablePath: string | null }> = {},
): { folderName: string; sizeBytes: number; executablePath: string | null } => ({
  folderName,
  sizeBytes: 40_000_000_000,
  executablePath: `D:\\Games\\${folderName}\\game.exe`,
  ...overrides,
});
const results = (...titles: string[]): { title: string }[] => titles.map((title) => ({ title }));

describe('proposalScore', () => {
  it('un nombre de carpeta con edición, repack o camelCase sigue siendo el juego', () => {
    for (const [name, title] of [
      ['Horizon Forbidden West Complete Edition', 'Horizon Forbidden West'],
      ['The Witcher 3 Wild Hunt GOTY', 'The Witcher 3: Wild Hunt'],
      ['ForzaHorizon5', 'Forza Horizon 5'],
      ['Hollow Knight [FitGirl Repack]', 'Hollow Knight'],
      ['Sekiro', 'Sekiro: Shadows Die Twice'],
      ['Hitman 3', 'Hitman III'],
    ]) {
      assert.ok(proposalScore(name, title) >= PROPOSAL_THRESHOLD, `${name} → ${title}`);
    }
  });

  it('las secuelas de una misma saga no se confunden', () => {
    for (const [name, title] of [
      ['Dark Souls III', 'Dark Souls II'],
      ['Portal 2', 'Portal'],
      ['Portal', 'Portal 2'],
      ['Forza Horizon 5', 'Forza Horizon 4'],
      ['Final Fantasy VII', 'Final Fantasy VIII'],
    ]) {
      assert.ok(proposalScore(name, title) < PROPOSAL_THRESHOLD, `${name} ↛ ${title}`);
    }
  });

  it('lo que no se parece no se propone', () => {
    assert.ok(proposalScore('Tools', 'Toolbox Party Simulator') < PROPOSAL_THRESHOLD);
    assert.ok(proposalScore('Steamworks Shared', 'Steam Prison') < PROPOSAL_THRESHOLD);
    assert.ok(proposalScore('Horizon Zero Dawn', 'Horizon Forbidden West') < PROPOSAL_THRESHOLD);
  });
});

describe('splitProposal', () => {
  it('propone el que más se parece, aunque el catálogo no lo diera primero', () => {
    const split = splitProposal(
      folder('Horizon Forbidden West'),
      results('Horizon Zero Dawn', 'Horizon Forbidden West', 'Horizon Chase'),
    );
    assert.deepEqual(
      split.matches.map((match) => match.title),
      ['Horizon Forbidden West', 'Horizon Zero Dawn', 'Horizon Chase'],
    );
    assert.deepEqual(split.suggestions, []);
  });

  it('sin parecido suficiente: nada propuesto, todo como sugerencia', () => {
    const split = splitProposal(folder('Dark Souls III'), results('Dark Souls II', 'Dark Souls'));
    assert.deepEqual(split.matches, []);
    assert.deepEqual(
      split.suggestions.map((match) => match.title),
      ['Dark Souls II', 'Dark Souls'],
    );
  });

  it('una carpeta vacía y sin .exe no se propone ni sugiere', () => {
    const split = splitProposal(
      folder('Hollow Knight', { sizeBytes: 0, executablePath: null }),
      results('Hollow Knight'),
    );
    assert.deepEqual(split, { matches: [], suggestions: [] });
  });

  it('con .exe o con tamaño, sí', () => {
    assert.equal(
      splitProposal(folder('Hollow Knight', { executablePath: null }), results('Hollow Knight'))
        .matches.length,
      1,
    );
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { initialsOf } from '../initials';

describe('initialsOf (the cover placeholder of Library and Home)', () => {
  it('the first two words that start with a Latin letter or a digit', () => {
    assert.equal(initialsOf('Gale Fall 64'), 'GF');
    assert.equal(initialsOf('the long night'), 'TL');
  });

  it('a title with none of those still gets a mark, never an empty plate', () => {
    assert.equal(initialsOf('夜明けの街'), '夜');
    assert.equal(initialsOf('¡Hola!'), 'H');
  });
});

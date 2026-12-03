import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { executablePickerFilters } from '../pickerFilters';

// The file types of the executable picker, per platform (Linux port).
//   npx tsx --test src/main/lib/__tests__/pickerFilters.test.ts

describe('executablePickerFilters', () => {
  it('Windows: .exe first, then all files, as before', () => {
    assert.deepEqual(executablePickerFilters('win32'), [
      { name: 'Executables', extensions: ['exe'] },
      { name: 'All files', extensions: ['*'] },
    ]);
  });

  it('Linux: all files first, so a native program without extension can be picked', () => {
    const filters = executablePickerFilters('linux');
    assert.deepEqual(filters[0], { name: 'All files', extensions: ['*'] });
    assert.ok(filters.some((filter) => filter.extensions.includes('exe')));
  });
});

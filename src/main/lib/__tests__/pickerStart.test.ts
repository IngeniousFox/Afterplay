// QUÉ BLINDA (REC-H9): «Browse» abre en la carpeta del juego si se sabe, si no
// en la última usada para esa clase de fichero y, si no, en una de juegos; nunca
// en una que no existe. Puro.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { pickerStartFolder, rememberedFolder, windowsGameFallbacks } from '../pickerStart';

const disk = new Set([
  'D:\\Games\\Hollow Knight',
  'D:\\Games\\Hollow Knight\\hollow_knight.exe',
  'D:\\Games',
  'E:\\Juegos',
  'C:\\Program Files (x86)\\Steam\\steamapps\\common',
]);
const base = {
  hint: null,
  last: null,
  scanFolders: [] as string[],
  fallbacks: ['C:\\Program Files (x86)\\Steam\\steamapps\\common'],
  exists: (path: string) => disk.has(path),
  isFile: (path: string) => path.endsWith('.exe'),
};

describe('pickerStartFolder', () => {
  it('la carpeta del juego primero (o la del .exe)', () => {
    assert.equal(
      pickerStartFolder({ ...base, hint: 'D:\\Games\\Hollow Knight', last: 'E:\\Juegos' }),
      'D:\\Games\\Hollow Knight',
    );
    assert.equal(
      pickerStartFolder({ ...base, hint: 'D:\\Games\\Hollow Knight\\hollow_knight.exe' }),
      'D:\\Games\\Hollow Knight',
    );
  });

  it('si no, la última usada; si no, Game folders; si no, una de juegos', () => {
    assert.equal(pickerStartFolder({ ...base, last: 'E:\\Juegos' }), 'E:\\Juegos');
    assert.equal(pickerStartFolder({ ...base, scanFolders: ['D:\\Games'] }), 'D:\\Games');
    assert.equal(pickerStartFolder(base), 'C:\\Program Files (x86)\\Steam\\steamapps\\common');
  });

  it('nunca una que ya no existe', () => {
    assert.equal(
      pickerStartFolder({
        ...base,
        hint: 'Z:\\Gone',
        last: 'Z:\\Also gone',
        fallbacks: [],
      }),
      undefined,
    );
  });

  it('se recuerda la carpeta que contenía lo elegido', () => {
    assert.match(rememberedFolder('D:\\Games\\Hollow Knight\\hollow_knight.exe'), /Hollow Knight$/);
    assert.ok(windowsGameFallbacks({}).some((path) => path.includes('steamapps')));
  });
});

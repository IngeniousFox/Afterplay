import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  clearImageSrcCache,
  reportBrokenImage,
  resetImageSrcState,
  resolveImageSrc,
} from '../useImageSrc';

// Un fichero de la caché de imágenes que desaparece (la limpieza de Ajustes, o
// cualquier otra cosa) no puede dejar la imagen rota para siempre (AJU-H5):
// la resolución se olvida y la siguiente vuelve a preguntar al main, que la
// baja de nuevo; con otra marca, para que el <img> la pida otra vez.

const LOCAL = 'afterplay-image://local/C%3A%5Ccovers%5Cabc.png';
let calls = 0;
let answer = LOCAL;

beforeEach(() => {
  resetImageSrcState();
  calls = 0;
  answer = LOCAL;
  (globalThis as unknown as { window: unknown }).window = {
    api: {
      images: {
        getSrc: async () => {
          calls += 1;
          return answer;
        },
      },
    },
  };
});

describe('image source recovery', () => {
  it('asks the main process once while the file is there', async () => {
    assert.equal(await resolveImageSrc('https://img.test/a.png', 'covers'), LOCAL);
    assert.equal(await resolveImageSrc('https://img.test/a.png', 'covers'), LOCAL);
    assert.equal(calls, 1);
  });

  it('asks again with a new mark after the local file goes missing', async () => {
    await resolveImageSrc('https://img.test/a.png', 'covers');
    assert.equal(reportBrokenImage(LOCAL), true);
    const again = await resolveImageSrc('https://img.test/a.png', 'covers');
    assert.equal(calls, 2);
    assert.equal(again, `${LOCAL}?r=1`);
    // La marca no cuenta como otra ruta: romperse otra vez es la segunda ronda.
    assert.equal(reportBrokenImage(again as string), true);
    assert.equal(await resolveImageSrc('https://img.test/a.png', 'covers'), `${LOCAL}?r=2`);
  });

  it('stops after two rounds instead of looping on a file that cannot come back', async () => {
    await resolveImageSrc('https://img.test/a.png', 'covers');
    assert.equal(reportBrokenImage(LOCAL), true);
    assert.equal(reportBrokenImage(LOCAL), true);
    assert.equal(reportBrokenImage(LOCAL), false);
  });

  it('forgets every type that pointed at the missing file', async () => {
    await resolveImageSrc('https://img.test/a.png', 'covers');
    await resolveImageSrc('https://img.test/a.png', 'heroes');
    reportBrokenImage(LOCAL);
    await resolveImageSrc('https://img.test/a.png', 'heroes');
    assert.equal(calls, 3);
  });

  it('ignores remote sources, which are never painted', async () => {
    assert.equal(reportBrokenImage('https://img.test/a.png'), false);
    answer = 'https://img.test/a.png';
    assert.equal(await resolveImageSrc('https://img.test/a.png', 'covers'), null);
  });

  it('asks again for everything after the cache is cleared from Settings', async () => {
    await resolveImageSrc('https://img.test/a.png', 'covers');
    clearImageSrcCache();
    await resolveImageSrc('https://img.test/a.png', 'covers');
    assert.equal(calls, 2);
  });
});

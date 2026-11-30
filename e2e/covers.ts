import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ElectronApplication, Page } from '@playwright/test';
import { gameIdOf, type Sandbox } from './sandbox';

// CARÁTULAS DE MENTIRA PARA LOS E2E: imágenes generadas aquí (degradados y
// bandas de un tono por juego, sin arte ni texto de nadie), al tamaño de una
// carátula de verdad (600 × 900, JPEG), y servidas por el mismo camino que
// las reales: el fichero va a la caché de imágenes del sandbox
// (`covers/<sha256 de la URL>.jpg`, como main/images/cache.ts) y el juego
// recibe esa URL, que nunca se descarga (dominio .invalid). Así el renderer
// pasa por `useImageSrc` → `afterplay-image:` igual que con una biblioteca real.
//
// El JPEG lo codifica el propio Electron (nativeImage), en el proceso main de
// la app ya arrancada: sin dependencias nuevas.

export const COVER_W = 600;
export const COVER_H = 900;
/** Cuántas imágenes distintas se generan; los juegos las reparten. */
const VARIANTS = 24;

const coverJpegs = (app: ElectronApplication): Promise<string[]> =>
  app.evaluate(
    ({ nativeImage }, { count, width, height }) => {
      const out: string[] = [];
      for (let n = 0; n < count; n++) {
        const pixels = Buffer.alloc(width * height * 4);
        const hue = (n * 47) % 360;
        // Un tono por variante (aproximado en RGB), degradado y bandas diagonales.
        const base = [
          128 + 100 * Math.cos((hue * Math.PI) / 180),
          128 + 100 * Math.cos(((hue - 120) * Math.PI) / 180),
          128 + 100 * Math.cos(((hue + 120) * Math.PI) / 180),
        ];
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const shade = 1 - (0.75 * (x + y)) / (width + height);
            const band = ((x + 2 * y + n * 13) >> 5) % 3 === 0 ? 1.25 : 1;
            const ring = Math.hypot(x - width * 0.6, y - height * 0.4) % 70 < 3 ? 1.4 : 1;
            const i = (y * width + x) * 4;
            // BGRA
            pixels[i] = Math.min(255, (base[2] as number) * shade * band * ring);
            pixels[i + 1] = Math.min(255, (base[1] as number) * shade * band * ring);
            pixels[i + 2] = Math.min(255, (base[0] as number) * shade * band * ring);
            pixels[i + 3] = 255;
          }
        }
        out.push(
          nativeImage.createFromBitmap(pixels, { width, height }).toJPEG(86).toString('base64'),
        );
      }
      return out;
    },
    { count: VARIANTS, width: COVER_W, height: COVER_H },
  );

export const coverUrlOf = (title: string): string =>
  `https://images.example.invalid/e2e/covers/${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`;

/**
 * Da carátula a estos juegos: escribe los ficheros en la caché de imágenes
 * del sandbox y pone la URL a cada juego. La app tiene que estar abierta.
 */
export const giveCovers = async (
  app: ElectronApplication,
  window: Page,
  sandbox: Sandbox,
  titles: readonly string[],
): Promise<void> => {
  const jpegs = (await coverJpegs(app)).map((base64) => Buffer.from(base64, 'base64'));
  const dir = join(sandbox.userDataDir, 'covers');
  mkdirSync(dir, { recursive: true });
  for (const [index, title] of titles.entries()) {
    const url = coverUrlOf(title);
    const file = `${createHash('sha256').update(url).digest('hex')}.jpg`;
    writeFileSync(join(dir, file), jpegs[index % jpegs.length] as Buffer);
    await window.evaluate(
      ({ id, coverUrl }) => globalThis.api.games.update(id as never, { coverUrl }),
      {
        id: gameIdOf(sandbox, title),
        coverUrl: url,
      },
    );
  }
};

/**
 * Portadas de mentira para juegos que NO están en la biblioteca (el catálogo
 * de e2e de Talk): solo los ficheros en la caché de imágenes, por su URL.
 */
export const giveCatalogCovers = async (
  app: ElectronApplication,
  sandbox: Sandbox,
  urls: readonly string[],
): Promise<void> => {
  const jpegs = (await coverJpegs(app)).map((base64) => Buffer.from(base64, 'base64'));
  const dir = join(sandbox.userDataDir, 'covers');
  mkdirSync(dir, { recursive: true });
  for (const [index, url] of urls.entries()) {
    const file = `${createHash('sha256').update(url).digest('hex')}.jpg`;
    writeFileSync(join(dir, file), jpegs[(index + 7) % jpegs.length] as Buffer);
  }
};

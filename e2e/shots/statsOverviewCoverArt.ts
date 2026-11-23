import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';

// PORTADAS SINTÉTICAS PARA LAS CAPTURAS DE OVERVIEW. Los datos sembrados no
// traen carátulas; para juzgar las piezas con portadas, cada juego recibe un
// SVG inventado (degradado, anillos y su título corto) que se deja en la caché
// de imágenes del sandbox con el nombre que el main espera para su URL (sha256
// de la URL). La URL es de un dominio .invalid: nunca se descarga nada.

const PALETTE: [string, string][] = [
  ['#1d2a3a', '#0b0f16'],
  ['#3a1a1a', '#120708'],
  ['#1f3a22', '#0a140c'],
  ['#2a2f3a', '#090b10'],
  ['#2d3a1d', '#0e140a'],
  ['#1d3a35', '#0a1412'],
  ['#3a2f1d', '#14100a'],
  ['#1d243a', '#0a0c14'],
  ['#3a1d33', '#140a12'],
];

const svgCover = (label: string, colors: [string, string]): string =>
  [
    '<svg xmlns="http://www.w3.org/2000/svg" width="264" height="374" viewBox="0 0 264 374">',
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1]}"/></linearGradient></defs>`,
    '<rect width="264" height="374" fill="url(#g)"/>',
    ...Array.from(
      { length: 8 },
      (_, ring) =>
        `<circle cx="164" cy="157" r="${18 + ring * 19}" fill="none" stroke="rgba(255,255,255,.13)" stroke-width="2"/>`,
    ),
    '<path d="M48 374 L127 0 L140 0 L61 374 Z" fill="rgba(255,240,220,.5)"/>',
    `<text x="20" y="340" font-family="Impact, 'Arial Narrow', sans-serif" font-size="40" fill="rgba(255,240,220,.94)">${label}</text>`,
    '</svg>',
  ].join('');

/** Da una portada inventada a cada juego de la biblioteca y recarga la ventana. */
export const seedStatsCovers = async (page: Page, userDataDir: string): Promise<void> => {
  const games = (await page.evaluate(() => globalThis.api.games.getAll())) as {
    id: string;
    title: string;
  }[];
  const dir = join(userDataDir, 'covers');
  mkdirSync(dir, { recursive: true });
  for (const [index, game] of games.entries()) {
    const slug = game.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const url = `https://images.example.invalid/shots/covers/${slug}.svg`;
    const words = game.title.split(' ');
    const label = `${words[0].slice(0, 7).toUpperCase()} ${words.at(-1) ?? ''}`.trim();
    writeFileSync(
      join(dir, `${createHash('sha256').update(url).digest('hex')}.svg`),
      svgCover(label, PALETTE[index % PALETTE.length]),
    );
    await page.evaluate(
      ({ id, coverUrl }) => globalThis.api.games.update(id as never, { coverUrl }),
      { id: game.id, coverUrl: url },
    );
  }
  await page.reload();
  await page.waitForLoadState('domcontentloaded');
  await page.getByRole('link', { name: 'Home', exact: true }).waitFor({ state: 'visible' });
};

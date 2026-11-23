import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import type { Sandbox } from '../sandbox';

// PORTADAS SINTÉTICAS PARA LAS CAPTURAS DE STATS. Sin red: cada juego de la
// biblioteca desechable recibe un SVG pintado (degradado y su título) en la
// caché local de portadas del sandbox, con una URL inventada cuyo hash es el
// nombre del fichero. Así las tarjetas con portadas se pueden juzgar con
// carátulas de verdad en lugar del icono genérico.

const PALETTE: readonly [string, string][] = [
  ['#3b1f5c', '#c2410c'],
  ['#0f3d3e', '#38bdf8'],
  ['#4a1d1d', '#f59e0b'],
  ['#1e293b', '#a3e635'],
  ['#3f1d38', '#f472b6'],
  ['#1c2e4a', '#fbbf24'],
  ['#2d1b0e', '#fb923c'],
  ['#102a43', '#5eead4'],
];

const escape = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const svgCover = (title: string, colors: [string, string]): string => {
  const words = title.split(' ');
  const lines = [words.slice(0, 2).join(' '), words.slice(2).join(' ')].filter(Boolean);
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="264" height="374" viewBox="0 0 264 374">',
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1]}"/></linearGradient></defs>`,
    '<rect width="264" height="374" fill="url(#g)"/>',
    ...Array.from(
      { length: 7 },
      (_, ring) =>
        `<circle cx="170" cy="150" r="${20 + ring * 22}" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="2"/>`,
    ),
    ...lines.map(
      (line, index) =>
        `<text x="18" y="${300 + index * 34}" font-family="Impact, 'Arial Narrow', sans-serif" font-size="30" fill="rgba(255,240,220,.95)">${escape(line)}</text>`,
    ),
    '</svg>',
  ].join('');
};

/** Pinta una portada para cada juego del sandbox y recarga la ventana. */
export const seedStatsCovers = async (sandbox: Sandbox, window: Page): Promise<void> => {
  const dir = join(sandbox.userDataDir, 'covers');
  mkdirSync(dir, { recursive: true });
  const patches: { id: string; coverUrl: string }[] = [];
  let index = 0;
  for (const [title, id] of sandbox.gameIds) {
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const url = `https://images.example.invalid/stats-shots/covers/${slug}.svg`;
    writeFileSync(
      join(dir, `${createHash('sha256').update(url).digest('hex')}.svg`),
      svgCover(title, PALETTE[index % PALETTE.length]),
    );
    patches.push({ id, coverUrl: url });
    index++;
  }
  for (const patch of patches)
    await window.evaluate(
      ({ id, coverUrl }) =>
        Promise.resolve(globalThis.api.games.update(id as never, { coverUrl })).catch(() => null),
      patch,
    );
  await window.reload();
  await window.getByRole('link', { name: 'Home', exact: true }).waitFor({ state: 'visible' });
};

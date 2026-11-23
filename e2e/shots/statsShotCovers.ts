import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// PORTADAS SINTÉTICAS para las capturas de Stats: un SVG con dos tonos y el
// nombre del juego, guardado directamente en la caché de imágenes de la
// biblioteca desechable (`<userData>/covers/<sha256(url)>.svg`), así que la
// app lo pinta sin tocar la red. La URL apunta a un dominio `.invalid`.

const PALETTES: [string, string][] = [
  ['#2c4a3a', '#0c1610'],
  ['#4a2a2c', '#160b0c'],
  ['#28394f', '#0a0f17'],
  ['#4a3d22', '#17120a'],
  ['#3d2a4a', '#120b17'],
  ['#1f4448', '#081415'],
  ['#4a3326', '#170e0a'],
  ['#33402a', '#0e140a'],
];

const escapeXml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const coverSvg = (title: string, index: number): string => {
  const [from, to] = PALETTES[index % PALETTES.length];
  const words = title.toUpperCase().split(/\s+/).slice(0, 3);
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="264" height="374" viewBox="0 0 264 374">',
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>`,
    '<rect width="264" height="374" fill="url(#g)"/>',
    ...Array.from(
      { length: 7 },
      (_, ring) =>
        `<circle cx="${150 + (index % 3) * 20}" cy="${140 + (index % 4) * 18}" r="${20 + ring * 22}" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="2"/>`,
    ),
    `<path d="M${40 + (index % 5) * 12} 374 L${120 + (index % 5) * 12} 0 L${134 + (index % 5) * 12} 0 L${54 + (index % 5) * 12} 374 Z" fill="rgba(255,240,220,.4)"/>`,
    ...words.map(
      (word, line) =>
        `<text x="20" y="${300 + line * 30 - (words.length - 1) * 30}" font-family="Impact, 'Arial Narrow', sans-serif" font-size="30" fill="rgba(255,240,220,.94)">${escapeXml(word)}</text>`,
    ),
    '</svg>',
  ].join('');
};

/** Escribe la portada en la caché y devuelve la URL que hay que guardar en el juego. */
export const seedShotCover = (userDataDir: string, title: string, index: number): string => {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const url = `https://images.example.invalid/shots/covers/${slug}.svg`;
  const dir = join(userDataDir, 'covers');
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, `${createHash('sha256').update(url).digest('hex')}.svg`),
    coverSvg(title, index),
  );
  return url;
};

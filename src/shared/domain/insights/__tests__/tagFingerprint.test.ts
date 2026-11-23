// QUÉ BLINDA: B1 pesa cada etiqueta por votos / máximo del juego y por horas,
// la compara con la biblioteca (lift) para que lo omnipresente no gane, exige
// varios juegos por etiqueta, cae a los géneros sin etiquetas de Steam y saca
// aparte lo comprado sin jugar. B8 repite la cuenta por año de inicio (sin
// `unknown`) y dice qué entra y sale del top.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { at, ev, libGame, pt, times } from './fixtures';
import {
  B1_MIN_GAMES,
  describeTagFingerprint,
  describeTasteOverTime,
  startYearOf,
  tagFingerprint,
  tagWeights,
  tasteOverTime,
} from '../tagFingerprint';
import type { InsightPlaythrough, InsightTag } from '../types';

const tags = (...names: [string, number][]): InsightTag[] =>
  names.map(([name, votes]) => ({ name, votes }));

describe('tagWeights', () => {
  it('votos / máximo del juego; sin etiquetas, los géneros pesan 1', () => {
    const w = tagWeights(tags(['Roguelite', 200], ['Pixel Graphics', 100]), ['Action']);
    assert.deepEqual(
      [...w],
      [
        ['Roguelite', 1],
        ['Pixel Graphics', 0.5],
      ],
    );
    assert.deepEqual(
      [...tagWeights([], ['RPG', 'Indie'])],
      [
        ['RPG', 1],
        ['Indie', 1],
      ],
    );
  });
});

describe('B1 tagFingerprint', () => {
  // Biblioteca: 20 juegos con Singleplayer; 4 con Roguelite; 10 con Open World.
  const library = [
    ...times(4, (i) =>
      libGame(`rogue${i}`, { steamTags: tags(['Roguelite', 100], ['Singleplayer', 100]) }),
    ),
    ...times(10, (i) =>
      libGame(`open${i}`, {
        steamTags: tags(['Open World', 100], ['Singleplayer', 100]),
        purchased: true,
      }),
    ),
    ...times(6, (i) => libGame(`misc${i}`, { steamTags: tags(['Singleplayer', 100]) })),
  ];
  const played: InsightPlaythrough[] = [
    ...times(4, (i) =>
      pt({
        gameId: `rogue${i}`,
        hours: 50,
        steamTags: tags(['Roguelite', 100], ['Singleplayer', 100]),
      }),
    ),
    ...times(6, (i) =>
      pt({ gameId: `misc${i}`, hours: 10, steamTags: tags(['Singleplayer', 100]) }),
    ),
    pt({ gameId: 'open0', hours: 1, steamTags: tags(['Open World', 100], ['Singleplayer', 100]) }),
  ];

  it('el lift saca lo que juegas más de lo que tu biblioteca haría esperar', () => {
    const f = tagFingerprint(played, library);
    assert.ok(f.sample.enough);
    assert.equal(f.top!.tag, 'Roguelite');
    assert.ok(f.top!.lift > 2);
    const single = f.played.find((t) => t.tag === 'Singleplayer')!;
    assert.ok(single.lift < f.top!.lift);
    assert.match(
      describeTagFingerprint(f),
      /^What defines you is Roguelite: it weighs \d\.\d× more/,
    );
  });

  it('una etiqueta en menos de 3 juegos jugados no sale', () => {
    const f = tagFingerprint(played, library);
    assert.equal(
      f.played.find((t) => t.tag === 'Open World'),
      undefined,
    );
  });

  it('lo comprado y sin jugar (menos de 2 h) va aparte', () => {
    const f = tagFingerprint(played, library);
    assert.equal(f.unplayedGames, 10);
    assert.equal(f.unplayed[0]!.tag, 'Open World');
  });

  it('sin juegos suficientes, una línea', () => {
    const f = tagFingerprint(played.slice(0, 3), library);
    assert.equal(
      describeTagFingerprint(f),
      `${B1_MIN_GAMES - 3} more played games with tags to see this.`,
    );
  });
});

describe('B8 tasteOverTime', () => {
  const year = (
    y: number,
    tag: string,
    precision: 'day' | 'year' | 'unknown' = 'day',
  ): InsightPlaythrough[] =>
    times(5, (i) =>
      pt({
        gameId: `${tag}${y}${i}`,
        hours: 10,
        steamTags: tags([tag, 100], ['Common', 100]),
        events: [ev('started', at(y, 3, 1), precision)],
      }),
    );
  const all = [...year(2023, 'RPG'), ...year(2024, 'Roguelite')];
  const library = all.map((p) => libGame(p.gameId, { steamTags: p.steamTags }));

  it('el año de inicio admite precisión year, pero no unknown', () => {
    assert.equal(startYearOf(year(2015, 'X', 'year')[0]!), 2015);
    assert.equal(startYearOf(year(2015, 'X', 'unknown')[0]!), null);
  });

  it('calcula el top de cada año y lo que entra y sale', () => {
    const t = tasteOverTime(all, library);
    assert.ok(t.sample.enough);
    assert.deepEqual(
      t.years.map((y) => [y.year, y.top[0]]),
      [
        [2023, 'RPG'],
        [2024, 'Roguelite'],
      ],
    );
    assert.deepEqual(t.years[1]!.entered, ['Roguelite']);
    assert.deepEqual(t.years[1]!.left, ['RPG']);
    assert.equal(describeTasteOverTime(t), 'Roguelite is new in 2024 and already your number one.');
  });

  it('un año con menos de 5 partidas no cuenta, y con un solo año no hay frase', () => {
    const t = tasteOverTime(
      [...year(2023, 'RPG'), ...year(2024, 'Roguelite').slice(0, 2)],
      library,
    );
    assert.equal(t.years[1]!.enough, false);
    assert.equal(t.sample.enough, false);
    assert.equal(describeTasteOverTime(t), '1 more year with five started games to see this.');
  });
});

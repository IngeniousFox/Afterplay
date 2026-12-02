// QUÉ BLINDA: la ciudad de Home. Las capas en el cambio de año y la luz de cada
// una; una partida por edificio (un juego terminado dos veces son dos);
// emulado y dorado; el orden y el `z` (el más bajo delante); que el `layout`
// sea idéntico entre dos llamadas y que nadie se mueva al añadir un libro al
// final de otra capa; un edificio más alto que el cielo; las obras con y sin
// plano y pasadas de él; las torres sin tejado; el zoom (1 = lo de siempre, 2
// duplica altos y ventanas; los anchos solo con ventana más ancha); que
// ninguna capa lleve base (todo pisa el agua); y fases de luna conocidas.
//
// QUÉ ES REAL Y QUÉ ES DOBLE: todo es real; las funciones son puras. Datos
// sintéticos.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { BookcaseBook } from '../bookcase';
import {
  buildCity,
  CITY_BACKDROP_ROW,
  CITY_DESIGN_SKY,
  CITY_BACKDROP_Z,
  CITY_MAX_ROWS,
  CITY_MAX_ZOOM,
  CITY_MIN_PITCH,
  CITY_ROWS,
  CITY_WINDOW_COLORS,
  cityConcreteBand,
  cityZoom,
  layoutCity,
  type PlacedBuilding,
  moonLitPath,
  moonPhase,
  type CityInput,
} from '../city';
import { SHELF_PX_PER_HOUR, type ShelfCartridge, type ShelfHand } from '../shelf';

const YEAR = 2026;

const book = (key: string, year: number, patch: Partial<BookcaseBook> = {}): BookcaseBook => ({
  key,
  gameId: `g-${key}`,
  title: `Title ${key}`,
  coverUrl: null,
  day: new Date(year, 5, 1).getTime(),
  precision: 'day',
  year,
  future: false,
  hours: 10,
  hltb: 10,
  emulated: false,
  nth: 1,
  achievements: null,
  ...patch,
});

const hand = (id: string, patch: Partial<ShelfHand> = {}): ShelfHand => ({
  id,
  title: id,
  coverUrl: null,
  heroUrl: null,
  hours: 2,
  hltb: 4,
  progress: 0.5,
  toCredits: 2,
  lastEvening: null,
  evenings: 0,
  measuredSessions: 0,
  daysSinceLast: null,
  heldDays: null,
  cold: false,
  canLaunch: true,
  live: null,
  notes: [],
  lastSessionId: null,
  ...patch,
});

const cartridge = (id: string, hours: number): ShelfCartridge => ({
  id,
  title: id,
  coverUrl: null,
  heroUrl: null,
  hours,
  lastSessionAt: 0,
  daysSinceLast: 1,
  light: 'lit',
  stretch: null,
  canLaunch: true,
  live: null,
});

const input = (patch: Partial<CityInput>): CityInput => ({
  books: [],
  hands: [],
  ratio: 1,
  plugged: [],
  year: YEAR,
  leadId: null,
  ...patch,
});

const OPTIONS = { width: 1200, sky: 300, start: 0.3 };

describe('buildCity', () => {
  it('las capas cambian con el año: tres años cerca, cuatro en medio, el resto lejos', () => {
    const years = [2026, 2025, 2024, 2023, 2020, 2019, 2010];
    const city = buildCity(input({ books: years.map((year) => book(`b${year}`, year)) }));
    assert.deepEqual(
      city.buildings.map((building) => [building.year, building.layer, building.lit]),
      [
        [2026, 'near', 0.52],
        [2025, 'near', 0.42],
        [2024, 'near', 0.34],
        [2023, 'mid', 0.24],
        [2020, 'mid', 0.24],
        [2019, 'far', 0.13],
        [2010, 'far', 0.13],
      ],
    );
    // Al cambiar de año, el mismo libro se aleja.
    const next = buildCity(input({ books: [book('b2024', 2024)], year: 2027 }));
    assert.equal(next.buildings[0]?.layer, 'mid');
  });

  it('un juego terminado dos veces son dos edificios', () => {
    const city = buildCity(
      input({
        books: [
          book('first', 2024, { gameId: 'same' }),
          book('second', 2026, { gameId: 'same', nth: 2 }),
        ],
      }),
    );
    assert.deepEqual(
      city.buildings.map((building) => [building.key, building.gameId]),
      [
        ['first', 'same'],
        ['second', 'same'],
      ],
    );
  });

  it('emulado (menos luz) y dorado (todos los logros)', () => {
    const city = buildCity(
      input({
        books: [
          book('emu', 2026, { emulated: true }),
          book('gold', 2026, { achievements: { unlocked: 12, total: 12, all: true } }),
          book('almost', 2026, { achievements: { unlocked: 11, total: 12, all: false } }),
        ],
      }),
    );
    const [emu, gold, almost] = city.buildings;
    assert.equal(emu?.emulated, true);
    assert.ok(Math.abs((emu?.lit ?? 0) - 0.52 * 0.6) < 1e-9);
    assert.equal(emu?.gold, false);
    assert.equal(gold?.gold, true);
    assert.equal(almost?.gold, false);
  });

  it('las obras: horas construidas, plano a tu ritmo o null, el de delante y el que está en vivo', () => {
    const city = buildCity(
      input({
        hands: [
          hand('lead', { hours: 3, hltb: 10, live: { since: 0, remote: false, deviceName: null } }),
          hand('untimed', { hours: 5, hltb: null }),
        ],
        ratio: 1.2,
        leadId: 'lead',
        plugged: [cartridge('endless', 300)],
      }),
    );
    assert.deepEqual(city.sites, [
      { id: 'lead', title: 'lead', coverUrl: null, hours: 3, plan: 12, lead: true, live: true },
      {
        id: 'untimed',
        title: 'untimed',
        coverUrl: null,
        hours: 5,
        plan: null,
        lead: false,
        live: false,
      },
    ]);
    assert.deepEqual(city.endless, [
      { id: 'endless', title: 'endless', coverUrl: null, hours: 300 },
    ]);
  });
});

describe('layoutCity', () => {
  const books = [
    book('old-a', 2012, { hours: 30 }),
    book('old-b', 2015, { hours: 8 }),
    book('mid-a', 2021, { hours: 20 }),
    book('mid-b', 2022, { hours: 5 }),
    book('near-a', 2025, { hours: 40 }),
    book('near-b', 2026, { hours: 12 }),
    book('near-c', 2026, { hours: 25 }),
  ];

  it('es idéntico entre dos llamadas', () => {
    const city = buildCity(input({ books, hands: [hand('h')], plugged: [cartridge('e', 50)] }));
    assert.deepEqual(layoutCity(city, OPTIONS), layoutCity(city, OPTIONS));
  });

  it('en orden cronológico, dentro de su tramo, con su ancho y alto por capa', () => {
    const layout = layoutCity(buildCity(input({ books })), OPTIONS);
    assert.deepEqual(
      layout.buildings.map((item) => item.building.key),
      books.map((item) => item.key),
    );
    const span = 0.9 - OPTIONS.start;
    const ranges = {
      far: [OPTIONS.start, OPTIONS.start + span * 0.44],
      mid: [OPTIONS.start + span * 0.31, OPTIONS.start + span * 0.67],
      near: [OPTIONS.start + span * 0.52, 0.9],
    } as const;
    const widths = { far: [7, 11], mid: [10, 15], near: [13, 19] } as const;
    const scales = { far: 0.58, mid: 0.78, near: 1 } as const;
    for (const item of layout.buildings) {
      const layer = item.building.layer;
      const [from, to] = ranges[layer];
      const pitch = ((to - from) * OPTIONS.width) / 2;
      // ±30 % del paso alrededor de su sitio.
      assert.ok(item.left >= from * OPTIONS.width - pitch * 0.3 - 0.1, item.building.key);
      assert.ok(item.left <= to * OPTIONS.width + 0.1, item.building.key);
      assert.ok(item.width >= widths[layer][0] && item.width <= widths[layer][1]);
      assert.equal(
        item.height,
        Math.max(2, Math.round(item.building.hours * SHELF_PX_PER_HOUR * scales[layer])),
      );
      // Todas las capas pisan el agua: ninguna pieza lleva base.
      assert.equal('base' in item, false, item.building.key);
    }
    // Los de cada capa, de izquierda a derecha en el orden en que se terminaron.
    for (const layer of ['far', 'mid', 'near'] as const) {
      const lefts = layout.buildings
        .filter((item) => item.building.layer === layer)
        .map((item) => item.left);
      assert.deepEqual(
        lefts,
        [...lefts].sort((a, b) => a - b),
      );
    }
  });

  it('dentro de una capa, el más bajo delante; y cada capa delante de la de detrás', () => {
    const layout = layoutCity(buildCity(input({ books })), OPTIONS);
    const near = layout.buildings.filter((item) => item.building.layer === 'near');
    const byZ = [...near].sort((a, b) => a.z - b.z).map((item) => item.building.key);
    assert.deepEqual(byZ, ['near-a', 'near-c', 'near-b']);
    assert.deepEqual(near.map((item) => item.z).sort(), [3000, 3001, 3002]);
    const maxFar = Math.max(
      ...layout.buildings.filter((item) => item.building.layer === 'far').map((item) => item.z),
    );
    const minMid = Math.min(
      ...layout.buildings.filter((item) => item.building.layer === 'mid').map((item) => item.z),
    );
    assert.ok(maxFar < minMid);
  });

  it('nadie se mueve al añadir un libro al final de otra capa', () => {
    const before = layoutCity(buildCity(input({ books })), OPTIONS);
    const after = layoutCity(
      buildCity(input({ books: [...books, book('newest', 2026, { hours: 7 })] })),
      OPTIONS,
    );
    for (const item of before.buildings.filter((entry) => entry.building.layer !== 'near')) {
      const same = after.buildings.find((entry) => entry.building.key === item.building.key);
      assert.deepEqual(same, item, item.building.key);
    }
    // Y su azar (ancho y ventanas) sale de su clave, no de su posición.
    for (const item of before.buildings) {
      const same = after.buildings.find((entry) => entry.building.key === item.building.key);
      assert.equal(same?.width, item.width);
    }
  });

  it('las ventanas: dentro del edificio, con los tres colores; un emulado enciende menos', () => {
    const many = Array.from({ length: 30 }, (_, index) => book(`n${index}`, 2026, { hours: 60 }));
    const layout = layoutCity(buildCity(input({ books: many })), { ...OPTIONS, sky: 600 });
    const colors = new Set<string>();
    let lit = 0;
    let cells = 0;
    for (const item of layout.buildings) {
      assert.equal(item.windows.width, 2);
      assert.equal(item.windows.height, 3);
      for (const cell of item.windows.cells) {
        colors.add(cell.color);
        assert.ok(cell.x >= 0 && cell.x + item.windows.width <= item.width, 'x');
        assert.ok(cell.y >= 0 && cell.y + item.windows.height <= item.height, 'y');
      }
      lit += item.windows.cells.length;
      cells += Math.floor((item.width - 1.5) / 4) * Math.floor((item.height - 2) / 5);
    }
    assert.deepEqual([...colors].sort(), Object.values(CITY_WINDOW_COLORS).sort());
    // Cerca de la proporción del año actual (0,52).
    assert.ok(Math.abs(lit / cells - 0.52) < 0.05, `${lit / cells}`);
  });

  it('un edificio más alto que el cielo solo enciende los pisos que se ven', () => {
    const sky = 120;
    const layout = layoutCity(buildCity(input({ books: [book('tall', 2026, { hours: 200 })] })), {
      ...OPTIONS,
      sky,
    });
    const tall = layout.buildings[0];
    assert.equal(tall?.height, 480);
    const ys = tall?.windows.cells.map((cell) => cell.y) ?? [];
    assert.ok(ys.length > 0);
    assert.ok(Math.min(...ys) >= 480 - sky + 2);
    assert.ok(Math.max(...ys) <= 480);
  });

  it('las obras: al final, con el plano si lo hay, y la grúa sobre lo más alto', () => {
    const city = buildCity(
      input({
        hands: [
          hand('short', { hours: 2, hltb: 5 }),
          hand('none', { hours: 3, hltb: null }),
          hand('over', { hours: 9, hltb: 5 }),
        ],
        ratio: 1,
        leadId: 'short',
      }),
    );
    const { sites } = layoutCity(city, OPTIONS);
    assert.deepEqual(
      sites.map((item) => [item.site.id, item.height, item.planHeight, item.top, item.width]),
      [
        ['short', 5, 12, 12, 17],
        ['none', 7, null, 7, 17],
        ['over', 22, 12, 22, 17],
      ],
    );
    const step = Math.min(27, (0.075 * OPTIONS.width) / 3);
    assert.deepEqual(
      sites.map((item) => item.left),
      [0, 1, 2].map((index) => Math.round((0.915 * OPTIONS.width + index * step) * 10) / 10),
    );
  });

  it('zoom 1 es la ciudad de siempre; zoom 2 duplica altos y ventanas', () => {
    const city = buildCity(
      input({ books, hands: [hand('h', { hltb: 6 })], plugged: [cartridge('e', 50)] }),
    );
    const plain = layoutCity(city, OPTIONS);
    assert.deepEqual(layoutCity(city, { ...OPTIONS, zoom: 1 }), plain);
    // Por debajo de 1 no encoge.
    assert.deepEqual(layoutCity(city, { ...OPTIONS, zoom: 0.5 }), plain);

    // Una ventana el doble de ancha que la de referencia: los anchos también doblan.
    const wide = { ...OPTIONS, width: 1576 * 2 };
    const one = layoutCity(city, wide);
    const two = layoutCity(city, { ...wide, sky: OPTIONS.sky * 2, zoom: 2 });
    one.buildings.forEach((item, index) => {
      const big = two.buildings[index];
      assert.equal(big?.left, item.left, item.building.key);
      assert.equal(big?.height, item.height * 2, item.building.key);
      assert.equal(big?.width, item.width * 2, item.building.key);
      // Las ventanas, al décimo de píxel.
      assert.ok(Math.abs((big?.windows.width ?? 0) - item.windows.width * 2) <= 0.11);
      assert.ok(Math.abs((big?.windows.height ?? 0) - item.windows.height * 2) <= 0.11);
    });
    assert.equal(two.sites[0]?.height, (one.sites[0]?.height ?? 0) * 2);
    assert.equal(two.sites[0]?.planHeight, (one.sites[0]?.planHeight ?? 0) * 2);
    assert.equal(two.endless[0]?.height, (one.endless[0]?.height ?? 0) * 2);
  });

  it('con zoom en una ventana no más ancha, los edificios no engordan (no se pisan más)', () => {
    const city = buildCity(input({ books }));
    const one = layoutCity(city, OPTIONS);
    const two = layoutCity(city, { ...OPTIONS, zoom: 2 });
    one.buildings.forEach((item, index) => {
      assert.equal(two.buildings[index]?.width, item.width, item.building.key);
      assert.equal(two.buildings[index]?.height, item.height * 2, item.building.key);
    });
  });

  it('cityZoom: 1 con el cielo de diseño, en proporción por encima y con tope', () => {
    assert.equal(cityZoom(120), 1);
    assert.equal(cityZoom(CITY_DESIGN_SKY), 1);
    assert.equal(cityZoom(CITY_DESIGN_SKY * 1.5), 1.5);
    assert.equal(cityZoom(CITY_DESIGN_SKY * 10), CITY_MAX_ZOOM);
  });

  it('las torres sin tejado: anchas si se salen del cielo, detrás del barrio si pasan de 200 px', () => {
    const city = buildCity(input({ plugged: [cartridge('low', 40), cartridge('high', 300)] }));
    const { endless } = layoutCity(city, { ...OPTIONS, sky: 400 });
    assert.deepEqual(
      endless.map((item) => [item.endless.id, item.height, item.width, item.z, item.mast]),
      [
        ['low', 96, 17, 3900, true],
        ['high', 720, 24, 2999, false],
      ],
    );
  });
});

describe('layoutCity con muchas partidas (filas de profundidad)', () => {
  // Una biblioteca sintética: tantas partidas por año (del actual hacia atrás),
  // con horas de verdad (muchas de 1 a 15, unas cuantas de 40 a 90).
  const library = (perYear: readonly number[]): BookcaseBook[] =>
    perYear
      .map((count, ago) =>
        Array.from({ length: count }, (_, nth) => {
          const index = perYear.slice(0, ago).reduce((sum, n) => sum + n, 0) + nth;
          const roll = (index * 7919) % 100;
          const hours = roll < 8 ? 40 + ((index * 37) % 51) : 1 + ((index * 29) % 145) / 10;
          return book(`k${index}`, YEAR - ago, {
            hours,
            day: new Date(YEAR - ago, nth % 12, 1 + (nth % 27)).getTime(),
          });
        }),
      )
      .reverse()
      .flat()
      .sort((a, b) => a.day - b.day);
  /** Repartos a trompicones, del año actual hacia atrás. */
  const spread = (total: number): number[] => {
    const shape = [3, 18, 12, 9, 14, 6, 1, 0, 8, 11, 5, 7, 4, 2];
    const sum = shape.reduce((a, b) => a + b, 0);
    const counts = shape.map((part) => Math.floor((part * total) / sum));
    counts[1] = (counts[1] as number) + total - counts.reduce((a, b) => a + b, 0);
    return counts;
  };
  const WIDE = { width: 1976, sky: 300, start: 0.12, zoom: 1.4 };
  const span = (0.9 - WIDE.start) * WIDE.width;
  const layoutOf = (total: number): ReturnType<typeof layoutCity> =>
    layoutCity(buildCity(input({ books: library(spread(total)) })), WIDE);
  const byRow = (layout: ReturnType<typeof layoutCity>): PlacedBuilding[][] => {
    const rows: PlacedBuilding[][] = Array.from({ length: layout.rows }, () => []);
    for (const item of layout.buildings) rows[item.row]?.push(item);
    return rows;
  };

  it('cada fila queda encima del lienzo de fondo y debajo de la de delante (z), también las de z negativo', () => {
    for (const total of [10, 500, 1500]) {
      const layout = layoutOf(total);
      const rows = byRow(layout);
      // Con muchas, hay filas con `z` negativo: las que hay que poder señalar.
      if (total >= 500) assert.ok(layout.buildings.some((item) => item.z < 0));
      for (const item of [...layout.buildings, ...layout.sites, ...layout.endless]) {
        assert.ok(item.z > CITY_BACKDROP_Z, `z ${item.z} above the backdrop canvas`);
      }
      for (let row = 1; row < rows.length; row++) {
        const front = Math.min(...(rows[row - 1] ?? []).map((item) => item.z));
        const back = Math.max(...(rows[row] ?? []).map((item) => item.z));
        assert.ok(back < front, `row ${row} sits behind row ${row - 1}`);
      }
    }
  });

  it('con pocas, las tres capas de siempre: delante, en medio y lejos', () => {
    const layout = layoutOf(10);
    assert.equal(layout.rows, 3);
    assert.equal(layout.thin, 1);
    const rowOf = { near: 0, mid: 1, far: 2 } as const;
    for (const item of layout.buildings) assert.equal(item.row, rowOf[item.building.layer]);
  });

  it('cada fila es un tramo de tiempo contiguo, lo más reciente delante, y pisa el agua', () => {
    for (const total of [140, 500, 1500]) {
      const layout = layoutOf(total);
      assert.equal(layout.buildings.length, total);
      const rows = byRow(layout);
      rows.forEach((items, row) => {
        assert.ok(items.length > 0, `${total}: fila ${row} vacía`);
        const next = rows[row + 1];
        if (!next) return;
        // Todo lo de una fila es más nuevo (o del mismo día) que lo de la de detrás.
        const oldest = Math.min(...items.map((item) => item.building.day));
        const newestBehind = Math.max(...next.map((item) => item.building.day));
        assert.ok(oldest >= newestBehind, `${total}: filas ${row} y ${row + 1}`);
      });
      // Más pequeña, más oscura y por detrás hacia el fondo; la de delante, a la
      // escala de la balda × zoom.
      for (const item of layout.buildings) {
        const rule = CITY_ROWS[item.row] as (typeof CITY_ROWS)[number];
        assert.equal(
          item.height,
          Math.round(
            Math.max(2, Math.round(item.building.hours * SHELF_PX_PER_HOUR * rule.scale)) *
              WIDE.zoom *
              10,
          ) / 10,
        );
        assert.equal(item.veil, rule.veil);
        assert.equal('base' in item, false);
      }
      for (let row = 1; row < CITY_ROWS.length; row++) {
        const front = CITY_ROWS[row - 1] as (typeof CITY_ROWS)[number];
        const back = CITY_ROWS[row] as (typeof CITY_ROWS)[number];
        assert.ok(back.scale < front.scale && back.scale >= 0.4);
        assert.ok(back.veil > front.veil && back.lit < front.lit);
      }
      const maxZ = rows.map((items) => Math.max(...items.map((item) => item.z)));
      const minZ = rows.map((items) => Math.min(...items.map((item) => item.z)));
      for (let row = 1; row < rows.length; row++) {
        assert.ok((maxZ[row] as number) < (minZ[row - 1] as number));
      }
    }
  });

  it('más partidas, más filas, con tope; el paso mínimo se respeta salvo en la última', () => {
    const counts = [140, 500, 1500].map((total) => {
      const layout = layoutOf(total);
      const rows = byRow(layout);
      rows.forEach((items, row) => {
        if (row === rows.length - 1 && layout.rows === CITY_MAX_ROWS) return;
        const mean = items.reduce((sum, item) => sum + item.width, 0) / items.length;
        // Con el ancho medio de verdad (que sale del azar), un 8 % de holgura.
        assert.ok(
          items.length * CITY_MIN_PITCH * mean <= span * 1.08,
          `${total}: fila ${row}, ${items.length} de ${mean.toFixed(1)} px`,
        );
      });
      for (const item of layout.buildings) {
        assert.ok(item.left >= 0 && item.left + item.width <= WIDE.width, item.building.key);
      }
      return layout.rows;
    });
    assert.ok((counts[0] as number) >= 3 && (counts[0] as number) <= 4, `${counts}`);
    assert.ok((counts[1] as number) > (counts[0] as number), `${counts}`);
    assert.equal(counts[2], CITY_MAX_ROWS);
    // Con 1500, los edificios adelgazan (hasta ≈ 6 px delante) antes de saturar.
    const crowd = layoutOf(1500);
    assert.ok(crowd.thin < 1);
    const front = crowd.buildings.filter((item) => item.row === 0);
    assert.ok(Math.min(...front.map((item) => item.width)) >= 5.9);
  });

  it('es determinista y añadir una partida no recoloca las filas viejas', () => {
    const books = library(spread(500));
    const city = buildCity(input({ books }));
    assert.deepEqual(layoutCity(city, WIDE), layoutCity(city, WIDE));
    const before = layoutCity(city, WIDE);
    const after = layoutCity(
      buildCity(
        input({
          books: [
            ...books,
            book('fresh', YEAR, { hours: 6, day: new Date(YEAR, 11, 30).getTime() }),
          ],
        }),
      ),
      WIDE,
    );
    // Las filas de detrás de la de la partida nueva no se mueven nada.
    const fresh = after.buildings.find((item) => item.building.key === 'fresh');
    let moved = 0;
    for (const item of before.buildings) {
      if (item.row <= (fresh?.row ?? 0)) continue;
      const same = after.buildings.find((entry) => entry.building.key === item.building.key);
      if (JSON.stringify(same) !== JSON.stringify(item)) moved++;
    }
    assert.equal(moved, 0);
  });

  it('el hormigón de lo emulado: proporcional al alto, al menos 2 px, nunca más de un cuarto', () => {
    assert.equal(cityConcreteBand(300), 24);
    assert.equal(cityConcreteBand(100), 8);
    assert.equal(cityConcreteBand(10), 2);
    assert.equal(cityConcreteBand(5), 1);
  });

  it('las filas de fondo van al lienzo; con pocas partidas, ninguna', () => {
    const layout = layoutOf(500);
    for (const item of layout.buildings) {
      assert.equal(item.backdrop, item.row >= CITY_BACKDROP_ROW);
    }
    assert.ok(layout.buildings.some((item) => item.backdrop));
    assert.ok(layoutOf(10).buildings.every((item) => !item.backdrop));
  });
});

describe('moonPhase', () => {
  const near = (value: number, target: number): boolean => {
    const distance = Math.abs(value - target);
    return Math.min(distance, 1 - distance) < 0.04;
  };

  it('la luna nueva de referencia es la fase 0', () => {
    const moon = moonPhase(Date.UTC(2000, 0, 6, 18, 14));
    assert.ok(near(moon.phase, 0));
    assert.ok(moon.lit < 0.01);
  });

  it('fases conocidas de 2024 y de antes de la referencia', () => {
    // Luna llena: 25 de enero de 2024, 17:54 UTC.
    const full = moonPhase(Date.UTC(2024, 0, 25, 17, 54));
    assert.ok(near(full.phase, 0.5), `${full.phase}`);
    assert.ok(full.lit > 0.98);
    // Cuarto creciente: 18 de enero de 2024; menguante: 4 de enero de 2024.
    const first = moonPhase(Date.UTC(2024, 0, 18, 3, 53));
    assert.ok(near(first.phase, 0.25), `${first.phase}`);
    assert.equal(first.waxing, true);
    const last = moonPhase(Date.UTC(2024, 0, 4, 3, 30));
    assert.ok(near(last.phase, 0.75), `${last.phase}`);
    assert.equal(last.waxing, false);
    // Luna nueva: 11 de enero de 2024; y una de 1999, antes de la referencia.
    assert.ok(near(moonPhase(Date.UTC(2024, 0, 11, 11, 57)).phase, 0));
    assert.ok(near(moonPhase(Date.UTC(1999, 11, 22, 17, 31)).phase, 0.5));
  });

  it('el trazado de la parte iluminada', () => {
    const half = moonLitPath(moonPhase(Date.UTC(2024, 0, 18, 3, 53)));
    assert.match(half, /^M17 3A14 14 0 0 1 17 31A\d+\.\d\d 14 0 0 [01] 17 3Z$/);
    const waning = moonLitPath(moonPhase(Date.UTC(2024, 0, 4, 3, 30)));
    assert.match(waning, /^M17 3A14 14 0 0 0 17 31/);
  });
});

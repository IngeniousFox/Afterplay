// QUÉ BLINDA: la ciudad de Home. Las capas en el cambio de año y la luz de cada
// una; una partida por edificio (un juego terminado dos veces son dos);
// emulado y dorado; el orden y el `z` (el más bajo delante); que el `layout`
// sea idéntico entre dos llamadas y que nadie se mueva al añadir un libro al
// final de otra capa; un edificio más alto que el cielo; las obras con y sin
// plano y pasadas de él; las torres sin tejado; el zoom (1 = lo de siempre, 2
// duplica altos, bases y ventanas; los anchos solo con ventana más ancha) y la
// orilla bajo las capas elevadas; y fases de luna conocidas.
//
// QUÉ ES REAL Y QUÉ ES DOBLE: todo es real; las funciones son puras. Datos
// sintéticos.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { BookcaseBook } from '../bookcase';
import {
  buildCity,
  CITY_DESIGN_SKY,
  CITY_MAX_ZOOM,
  CITY_WINDOW_COLORS,
  cityZoom,
  layoutCity,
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

  it('en orden cronológico, dentro de su tramo, con su ancho, alto y base por capa', () => {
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
    const bases = { far: 26, mid: 12, near: 0 } as const;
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
      assert.equal(item.base, bases[layer]);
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

  it('una orilla bajo cada capa elevada, de su base al agua y detrás de sus edificios', () => {
    const layout = layoutCity(buildCity(input({ books })), OPTIONS);
    assert.deepEqual(
      layout.shores.map((shore) => [shore.layer, shore.height, shore.z]),
      [
        ['far', 26, 999],
        ['mid', 12, 1999],
      ],
    );
    for (const shore of layout.shores) {
      for (const item of layout.buildings.filter((entry) => entry.building.layer === shore.layer)) {
        assert.equal(item.base, shore.height, item.building.key);
        assert.ok(item.left >= shore.left, item.building.key);
        assert.ok(item.left + item.width <= shore.left + shore.width, item.building.key);
      }
    }
    // Sin edificios en una capa, sin orilla; la de delante se apoya en el agua.
    const near = layoutCity(buildCity(input({ books: [book('n', 2026)] })), OPTIONS);
    assert.deepEqual(near.shores, []);
  });

  it('zoom 1 es la ciudad de siempre; zoom 2 duplica altos, bases y ventanas', () => {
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
      assert.equal(big?.base, item.base * 2, item.building.key);
      // Las ventanas, al décimo de píxel.
      assert.ok(Math.abs((big?.windows.width ?? 0) - item.windows.width * 2) <= 0.11);
      assert.ok(Math.abs((big?.windows.height ?? 0) - item.windows.height * 2) <= 0.11);
    });
    assert.deepEqual(
      two.shores.map((shore) => shore.height),
      one.shores.map((shore) => shore.height * 2),
    );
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

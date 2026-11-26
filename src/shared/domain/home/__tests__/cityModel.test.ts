// QUÉ BLINDA: la ciudad guardada (cityModel.ts). Que lo guardado vuelve igual
// y en la misma firma; que una entrada rota, a medias, de otra versión o con
// un campo de otro tipo no existe (null, sin lanzar); que dos ciudades iguales
// son iguales aunque sean objetos distintos y que cualquier cambio que se vea
// (horas, carátula, título, una obra en vivo) las hace distintas; qué piezas
// son nuevas desde lo guardado (y null sin nada guardado); y qué miniaturas
// guardadas sobran (carátula que ya no está, carátula cambiada, otro tamaño).
//
// QUÉ ES REAL Y QUÉ ES DOBLE: todo es real; las funciones son puras. Datos
// sintéticos.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { City, CityBuilding } from '../city';
import {
  CITY_MODEL_VERSION,
  cityCoverUrls,
  citySignature,
  cityThumbKey,
  freshCityPieces,
  parseCityModel,
  sameCity,
  serializeCityModel,
  staleCityThumbs,
} from '../cityModel';

const building = (key: string, patch: Partial<CityBuilding> = {}): CityBuilding => ({
  key,
  gameId: `game-${key}`,
  title: `Synthetic ${key}`,
  coverUrl: `https://images.example.invalid/${key}.jpg`,
  hours: 12.5,
  day: new Date(2024, 4, 6).getTime(),
  precision: 'day',
  year: 2024,
  emulated: false,
  gold: false,
  layer: 'near',
  lit: 0.34,
  ...patch,
});

const city = (): City => ({
  year: 2026,
  buildings: [building('a'), building('b', { emulated: true, coverUrl: null }), building('c')],
  sites: [
    {
      id: 'site-1',
      title: 'Lantern Synthetic',
      coverUrl: 'https://images.example.invalid/s1.jpg',
      hours: 3,
      plan: 9.6,
      lead: true,
      live: false,
    },
  ],
  endless: [
    {
      id: 'tower-1',
      title: 'Orbit Synthetic',
      coverUrl: null,
      hours: 41.2,
    },
  ],
});

describe('serializeCityModel / parseCityModel', () => {
  it('reads back what it wrote, with the same signature', () => {
    const text = serializeCityModel(city(), 412);
    const model = parseCityModel(text);
    assert.ok(model);
    assert.equal(model.version, CITY_MODEL_VERSION);
    assert.equal(model.startPx, 412);
    assert.deepEqual(model.city, city());
    assert.equal(citySignature(model.city), citySignature(city()));
    assert.equal(parseCityModel(serializeCityModel(city(), null))?.startPx, null);
  });

  it('ignores nothing, broken text and other versions', () => {
    assert.equal(parseCityModel(null), null);
    assert.equal(parseCityModel(''), null);
    assert.equal(parseCityModel('{"version":1,'), null);
    assert.equal(parseCityModel('[]'), null);
    const other = JSON.parse(serializeCityModel(city(), 10)) as { version: number };
    other.version = CITY_MODEL_VERSION + 1;
    assert.equal(parseCityModel(JSON.stringify(other)), null);
    other.version = CITY_MODEL_VERSION - 1;
    assert.equal(parseCityModel(JSON.stringify(other)), null);
  });

  it('ignores an entry with any piece out of shape', () => {
    type Raw = { startPx: unknown; city: Record<string, unknown> };
    const broken = (mutate: (raw: Raw) => unknown): ReturnType<typeof parseCityModel> => {
      const raw = JSON.parse(serializeCityModel(city(), 10)) as {
        startPx: unknown;
        city: Record<string, unknown>;
      };
      mutate(raw);
      return parseCityModel(JSON.stringify(raw));
    };
    const first = (raw: { city: Record<string, unknown> }, list: string): Record<string, unknown> =>
      (raw.city[list] as Record<string, unknown>[])[0] as Record<string, unknown>;
    assert.equal(
      broken((raw) => (raw.startPx = -3)),
      null,
    );
    assert.equal(
      broken((raw) => (raw.startPx = '12')),
      null,
    );
    assert.equal(
      broken((raw) => delete raw.city.sites),
      null,
    );
    assert.equal(
      broken((raw) => (raw.city.year = 'now')),
      null,
    );
    assert.equal(
      broken((raw) => (first(raw, 'buildings').hours = '12')),
      null,
    );
    assert.equal(
      broken((raw) => (first(raw, 'buildings').hours = null)),
      null,
    );
    assert.equal(
      broken((raw) => (first(raw, 'buildings').layer = 'beyond')),
      null,
    );
    assert.equal(
      broken((raw) => (first(raw, 'buildings').precision = 'week')),
      null,
    );
    assert.equal(
      broken((raw) => delete first(raw, 'buildings').title),
      null,
    );
    assert.equal(
      broken((raw) => (first(raw, 'buildings').coverUrl = 7)),
      null,
    );
    assert.equal(
      broken((raw) => (first(raw, 'sites').plan = 'soon')),
      null,
    );
    assert.equal(
      broken((raw) => (first(raw, 'sites').live = 1)),
      null,
    );
    assert.equal(
      broken((raw) => (first(raw, 'endless').id = 3)),
      null,
    );
    assert.equal(
      broken((raw) => (raw.city.buildings = {})),
      null,
    );
  });
});

describe('sameCity', () => {
  it('two equal cities are the same, even as different objects', () => {
    assert.equal(sameCity(city(), city()), true);
    const parsed = parseCityModel(serializeCityModel(city(), null));
    assert.ok(parsed);
    assert.equal(sameCity(parsed.city, city()), true);
  });

  it('any change that shows makes them different', () => {
    const changes: ((next: City) => void)[] = [
      (next) => ((next.buildings[0] as CityBuilding).hours = 13),
      (next) =>
        ((next.buildings[1] as CityBuilding).coverUrl = 'https://images.example.invalid/n.jpg'),
      (next) => ((next.buildings[2] as CityBuilding).title = 'Renamed'),
      (next) => ((next.buildings[0] as CityBuilding).gold = true),
      (next) => next.buildings.pop(),
      (next) => next.buildings.reverse(),
      (next) => ((next.sites[0] as City['sites'][number]).live = true),
      (next) => ((next.sites[0] as City['sites'][number]).plan = null),
      (next) => ((next.endless[0] as City['endless'][number]).hours = 42),
      (next) => (next.year = 2027),
    ];
    for (const change of changes) {
      const next = city();
      change(next);
      assert.equal(sameCity(city(), next), false, String(change));
    }
  });
});

describe('freshCityPieces', () => {
  it('without anything saved, nothing is singled out', () => {
    assert.equal(freshCityPieces(null, city()), null);
  });

  it('only the pieces that were not saved are fresh', () => {
    const next = city();
    next.buildings.push(building('d'));
    next.sites.push({ ...(next.sites[0] as City['sites'][number]), id: 'site-2', lead: false });
    (next.buildings[0] as CityBuilding).hours = 30;
    assert.deepEqual([...(freshCityPieces(city(), next) ?? [])], ['d', 'site:site-2']);
    assert.deepEqual([...(freshCityPieces(city(), city()) ?? [])], []);
  });
});

describe('the saved thumbnails', () => {
  it('lists each cover once', () => {
    const next = city();
    next.buildings.push(building('e', { coverUrl: 'https://images.example.invalid/a.jpg' }));
    assert.deepEqual(cityCoverUrls(next), [
      'https://images.example.invalid/s1.jpg',
      'https://images.example.invalid/a.jpg',
      'https://images.example.invalid/c.jpg',
    ]);
  });

  it('keeps the covers still in the city at this size, and drops the rest', () => {
    const urls = cityCoverUrls(city());
    const stored = [
      ...urls.map((url) => cityThumbKey(url, 32, 45)),
      cityThumbKey('https://images.example.invalid/gone.jpg', 32, 45),
      cityThumbKey('https://images.example.invalid/a.jpg', 80, 113),
    ];
    assert.deepEqual(staleCityThumbs(stored, urls, 32, 45), [
      cityThumbKey('https://images.example.invalid/gone.jpg', 32, 45),
      cityThumbKey('https://images.example.invalid/a.jpg', 80, 113),
    ]);
    // Una carátula cambiada es otra URL: la miniatura vieja sobra.
    const changed = city();
    (changed.buildings[0] as CityBuilding).coverUrl = 'https://images.example.invalid/a2.jpg';
    assert.deepEqual(staleCityThumbs(stored.slice(0, 3), cityCoverUrls(changed), 32, 45), [
      cityThumbKey('https://images.example.invalid/a.jpg', 32, 45),
    ]);
  });
});

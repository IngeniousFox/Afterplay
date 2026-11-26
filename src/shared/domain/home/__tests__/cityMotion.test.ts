// QUÉ BLINDA: cómo se mueve la ciudad entera. La llegada: las siluetas
// cubren cada pieza (con medio píxel de margen, recortadas al cielo), la ola
// empieza en la obra de delante (o donde empieza la ciudad), sus dos mitades
// no se solapan, cubren la ventana entera y se retiran a la misma velocidad;
// el final de la subida. El reacomodo tras cambiar de tamaño: nada si no
// cambia, y la escala que lleva lo nuevo a donde estaba lo retenido.
//
// QUÉ ES REAL Y QUÉ ES DOBLE: todo es real; las funciones son puras. Datos
// sintéticos.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildCity, CITY_END, layoutCity, type City } from '../city';
import {
  CITY_ARRIVAL_WAVE_MS,
  CITY_RISE_MS,
  cityArrivalOrigin,
  cityArrivalRects,
  cityArrivalWave,
  cityGlide,
  cityRiseEndMs,
} from '../cityMotion';
import type { BookcaseBook } from '../bookcase';
import type { ShelfHand } from '../shelf';

const book = (key: string, hours: number, year = 2026): BookcaseBook =>
  ({
    key,
    gameId: `g-${key}`,
    title: `Title ${key}`,
    coverUrl: null,
    hours,
    hltb: null,
    day: Date.UTC(year, 3, 1),
    precision: 'day',
    year,
    emulated: false,
    achievements: null,
  }) as unknown as BookcaseBook;

const hand = (id: string): ShelfHand =>
  ({
    id,
    title: `Hand ${id}`,
    coverUrl: null,
    heroUrl: null,
    hours: 4,
    hltb: 10,
    live: null,
  }) as unknown as ShelfHand;

const cityOf = (leadId: string | null): City =>
  buildCity({
    books: [book('old', 9, 2016), book('a', 12), book('b', 200), book('c', 3)],
    hands: [hand('h1'), hand('h2')],
    ratio: 1,
    plugged: [],
    year: 2026,
    leadId,
  });

describe('the arrival', () => {
  it('covers every piece, a half pixel wider, clipped to the sky', () => {
    const sky = 214;
    const layout = layoutCity(cityOf('h1'), { width: 1600, sky, start: 0.2 });
    const rects = cityArrivalRects(layout, sky);
    assert.equal(rects.length, layout.buildings.length + layout.sites.length);
    const front = layout.buildings.find((item) => item.row === 0 && item.height < sky);
    assert.ok(front);
    assert.deepEqual(
      rects.find((rect) => rect.x === front.left - 0.5),
      {
        x: front.left - 0.5,
        y: sky - front.height - 0.5,
        width: front.width + 1,
        height: front.height + 0.5,
        alpha: 1,
      },
    );
    // Las filas de atrás, menos oscuras (ya se ven apagadas), y pintadas antes.
    const back = layout.buildings.find((item) => item.row > 0);
    assert.ok(back);
    const backRect = rects.find((rect) => rect.x === back.left - 0.5);
    assert.ok(backRect && backRect.alpha < 1 && backRect.alpha > 0);
    assert.ok(rects.indexOf(backRect) < rects.findIndex((rect) => rect.x === front.left - 0.5));
    // El de 200 horas pasa del cielo: se recorta arriba.
    for (const rect of rects) {
      assert.ok(rect.y >= 0);
      assert.ok(rect.y + rect.height <= sky + 0.5);
    }
  });

  it('starts at the lead site, or where the city starts without one', () => {
    const layout = layoutCity(cityOf('h2'), { width: 1600, sky: 214, start: 0.2 });
    const lead = layout.sites.find((placed) => placed.site.lead);
    assert.ok(lead);
    assert.equal(cityArrivalOrigin(layout, 320), lead.left + lead.width / 2);
    const none = layoutCity(cityOf(null), { width: 1600, sky: 214, start: 0.2 });
    assert.equal(cityArrivalOrigin(none, 320), 320);
  });

  it('splits the veil at the origin, without overlap, both halves at one speed', () => {
    const wave = cityArrivalWave(1600, 1480.4);
    assert.equal(wave.left.left, 0);
    assert.equal(wave.left.width, 1480);
    assert.equal(wave.right.left, 1480);
    assert.equal(wave.left.width + wave.right.width, 1600);
    assert.equal(wave.left.travel, -1480);
    assert.equal(wave.right.travel, 120);
    assert.equal(wave.left.duration, CITY_ARRIVAL_WAVE_MS);
    assert.ok(
      Math.abs(wave.left.travel / wave.left.duration + wave.right.travel / wave.right.duration) <
        0.05,
    );
    // Fuera de la ventana, se lleva al borde.
    const out = cityArrivalWave(1000, 1200);
    assert.equal(out.right.width, 0);
    assert.ok(out.right.duration >= 1);
  });

  it('knows when the rise ends', () => {
    assert.equal(cityRiseEndMs(0, 6), CITY_RISE_MS);
    assert.equal(cityRiseEndMs(71, 6), 420 + CITY_RISE_MS);
  });
});

describe('settling after a resize', () => {
  it('does nothing when nothing changes', () => {
    assert.equal(
      cityGlide({ width: 1600, startPx: 300, zoom: 1 }, { width: 1600, startPx: 300, zoom: 1 }),
      null,
    );
  });

  it('maps the new city onto the held one, from where the city starts', () => {
    const glide = cityGlide(
      { width: 1600, startPx: 300, zoom: 1 },
      { width: 2000, startPx: 340, zoom: 1.25 },
    );
    assert.ok(glide);
    assert.equal(glide.originX, 340);
    const span = (width: number, start: number): number => CITY_END * width - start;
    assert.ok(Math.abs(glide.scaleX - span(1600, 300) / span(2000, 340)) < 0.001);
    assert.equal(glide.scaleY, 0.8);
  });
});

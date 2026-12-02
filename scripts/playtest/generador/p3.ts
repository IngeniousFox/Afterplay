import { Azar } from './azar';
import { Constructor } from './biblioteca';
import { DIA_MS, HORA_MS, L, aLas, diaDe, local, masDias, masMs, textoDia } from './fechas';
import type { Guion } from './motor';
import { tituloLargo, nota } from './textos';

// P3 · LÍMITES: las tablas A y B de docs/prueba-a-fondo/README.md §6.4, fila a
// fila, en el mismo orden que scripts/playtest/p3-oracle/p3oracle.py (que es
// quien calcula sus cifras esperadas). Todas las fechas de la tabla son
// absolutas; solo la sesión abierta de G29 va a «hoy a las 10:00» (en el plan,
// el 2026-12-10, que es el día al que se pone la máquina para comprobar).
//
// `volumen` añade el anexo de volumen (P3V): cientos de juegos y miles de
// sesiones con títulos y notas en el tope, en varias escrituras. No toca las
// filas de la tabla, pero cambia todas las cifras agregadas: con él, las de la
// tabla C solo valen por juego (C.4), y las agregadas las da `comprobar.ts`.

export const TITULO_G05 =
  'The Extraordinarily Long and Winding Chronicle of the Lighthouse Keeper Who Mapped Every Tide, Storm, Gull and Shipwreck Along the Coast Forever xxxx';

/** Los juegos de la tabla A que pueden tener dos playthroughs activos a la vez. */
export const P3_CONCURRENTES_PERMITIDOS = ['Two Fronts'];

export interface OpcionesP3 {
  readonly hoy: Date;
  readonly semilla: string;
  readonly volumen: boolean;
}

export function personaP3(guion: Guion, op: OpcionesP3): void {
  const c = new Constructor(guion);
  const d = (texto: string): Date => L(texto);

  // Equipo D2 («OTRO-PC») y emuladores. Los emuladores se dan de alta antes de
  // sus juegos.
  c.emulador('E1', 'EmuFalso A', d('2025-07-01 12:00'), 'C:\\Emuladores\\EmuFalsoA\\emufalsoa.exe');
  c.emulador('E2', 'EmuFalso B', d('2025-07-01 12:05'), 'C:\\Emuladores\\EmuFalsoB\\emufalsob.exe');

  // G01 · 900 sesiones de 8000 s, una al día.
  c.juego('G01', 'Lanternfall', { anadido: d('2024-01-01') });
  c.pt('G01', 'G01-P1');
  c.ev('G01-P1', 'started', d('2024-01-01 10:00:00'));
  for (let i = 0; i < 900; i++) {
    const dia = local(2024, 1, 1 + i);
    c.ses('G01-P1', aLas(dia, 10), aLas(dia, 12, 13, 20));
  }
  c.ev('G01-P1', 'completed', d('2026-06-18 12:13:20'));
  c.gasto('G01', 40, d('2024-01-01'));

  // G02 · un carácter, una sesión de 0 s.
  c.juego('G02', 'Q', { anadido: d('2025-03-03 20:00') });
  c.pt('G02', 'G02-P1');
  c.ev('G02-P1', 'started', d('2025-03-03 20:00:00'));
  c.ses('G02-P1', d('2025-03-03 20:00:00'), d('2025-03-03 20:00:00'));

  // G03 · dígitos, 1/59/60 s, abandonado y retomado.
  c.juego('G03', '20482048', { anadido: d('2025-03-04 20:00') });
  c.pt('G03', 'G03-P1');
  c.ev('G03-P1', 'started', d('2025-03-04 20:00:00'));
  c.ses('G03-P1', d('2025-03-04 20:00:00'), d('2025-03-04 20:00:01'));
  c.ses('G03-P1', d('2025-03-05 20:00:00'), d('2025-03-05 20:00:59'));
  c.ses('G03-P1', d('2025-03-06 20:00:00'), d('2025-03-06 20:01:00'));
  c.ev('G03-P1', 'dropped', d('2025-03-10'), 'day');
  c.pt('G03', 'G03-P2', { creado: d('2025-09-01 18:00') });
  c.ev('G03-P2', 'started', d('2025-09-01 18:00:00'));
  c.ses('G03-P2', d('2025-09-01 18:00:00'), d('2025-09-01 19:30:00'));

  // G04 · 40 h cruzando dos medianoches.
  c.juego('G04', 'Marathon of Ash', { anadido: d('2025-11-14 18:00') });
  c.pt('G04', 'G04-P1');
  c.ev('G04-P1', 'started', d('2025-11-14 18:00:00'));
  c.ses('G04-P1', d('2025-11-14 18:00:00'), d('2025-11-16 10:00:00'));
  c.ev('G04-P1', 'completed', d('2025-11-16 10:00:00'));

  // G05 · 150 caracteres, cruza la medianoche.
  c.juego('G05', TITULO_G05, { anadido: d('2024-05-10 23:30') });
  c.pt('G05', 'G05-P1');
  c.ev('G05-P1', 'started', d('2024-05-10 23:30:00'));
  c.ses('G05-P1', d('2024-05-10 23:30:00'), d('2024-05-11 01:30:00'));

  // G06 · emoji, fin de mes, acabado dos veces, gasto en USD.
  c.juego('G06', 'Pixel Garden \u{1F331}\u{1F3AE}', { anadido: d('2024-08-31') });
  c.pt('G06', 'G06-P1');
  c.ev('G06-P1', 'started', d('2024-08-31 22:00:00'));
  c.ses('G06-P1', d('2024-08-31 22:00:00'), d('2024-09-01 02:00:00'));
  c.ev('G06-P1', 'completed', d('2024-09-01 02:00:00'));
  c.pt('G06', 'G06-P2', { creado: d('2025-12-20 21:00') });
  c.ev('G06-P2', 'started', d('2025-12-20 21:00:00'));
  c.ses('G06-P2', d('2025-12-20 21:00:00'), d('2025-12-20 23:00:00'));
  c.ev('G06-P2', 'completed', d('2025-12-20 23:00:00'));
  c.gasto('G06', 15, d('2024-08-31'), { moneda: 'USD' });

  // G07 · comillas y barras, fin de año, On Hold.
  c.juego('G07', '"Quote" / Back\\slash', { anadido: d('2025-12-31 22:00') });
  c.pt('G07', 'G07-P1');
  c.ev('G07-P1', 'started', d('2025-12-31 22:00:00'));
  c.ses('G07-P1', d('2025-12-31 22:00:00'), d('2026-01-01 04:00:00'));
  c.ev('G07-P1', 'on_hold', d('2026-01-05'), 'day');

  // G08 · árabe, salto de primavera (las 02:00 no existen).
  c.juego('G08', 'حكاية الرمال', { anadido: d('2026-03-29 01:30') });
  c.pt('G08', 'G08-P1');
  c.ev('G08-P1', 'started', d('2026-03-29 01:30:00'));
  c.ses('G08-P1', d('2026-03-29 01:30:00'), d('2026-03-29 03:30:00'));

  // G09 y G10 · título repetido; G09 en el cambio de otoño (las 02:00 dos veces).
  c.juego('G09', 'Twin Harbor', { anadido: d('2026-10-25 01:30') });
  c.pt('G09', 'G09-P1');
  c.ev('G09-P1', 'started', d('2026-10-25 01:30:00'));
  c.ses('G09-P1', d('2026-10-25 01:30:00'), d('2026-10-25 03:30:00'));
  c.juego('G10', 'Twin Harbor', { anadido: d('2026-10-25 12:00') });
  c.pt('G10', 'G10-P1');

  // G11 y G12 · solapadas (juegos distintos a la vez).
  c.juego('G11', '  Spaced Out  ', { anadido: d('2026-04-10 20:00') });
  c.pt('G11', 'G11-P1');
  c.ev('G11-P1', 'started', d('2026-04-10 20:00:00'));
  c.ses('G11-P1', d('2026-04-10 20:00:00'), d('2026-04-10 22:00:00'));
  c.juego('G12', 'Ironwake', { anadido: d('2026-04-10 21:00') });
  c.pt('G12', 'G12-P1');
  c.ev('G12-P1', 'started', d('2026-04-10 21:00:00'));
  c.ses('G12-P1', d('2026-04-10 21:00:00'), d('2026-04-10 23:00:00'));

  // G13 · dos sesiones pegadas con 1 s de hueco.
  c.juego('G13', 'Doubletap', { anadido: d('2026-05-02 18:00') });
  c.pt('G13', 'G13-P1');
  c.ev('G13-P1', 'started', d('2026-05-02 18:00:00'));
  c.ses('G13-P1', d('2026-05-02 18:00:00'), d('2026-05-02 19:00:00'));
  c.ses('G13-P1', d('2026-05-02 19:00:01'), d('2026-05-02 20:00:00'));

  // G14 · acabado sin sesiones, precisión de mes, 35 h a mano. Se dio de alta
  // después, al volver de jugarlo en otro sitio.
  c.juego('G14', 'Elsewhere Saga', { anadido: d('2024-06-15 12:00') });
  c.pt('G14', 'G14-P1', { manual: 35 });
  c.ev('G14-P1', 'started', d('2024-02-01'), 'month');
  c.ev('G14-P1', 'completed', d('2024-06-01'), 'month');

  // G15 · precisión de año, 12 h; dos eventos en el mismo instante (gana el posterior).
  c.juego('G15', 'Year Only', { anadido: d('2025-02-01 12:00') });
  c.pt('G15', 'G15-P1', { manual: 12 });
  c.ev('G15-P1', 'started', d('2025-01-01'), 'year');
  c.ev('G15-P1', 'completed', d('2025-01-01'), 'year');

  // G16 · gratis con muchas horas.
  c.juego('G16', 'Free Orbit', { anadido: d('2024-03-01') });
  c.pt('G16', 'G16-P1', { manual: 150 });
  c.ev('G16-P1', 'started', d('2024-03-01 20:00:00'));
  c.ses('G16-P1', d('2024-03-01 20:00:00'), d('2024-03-01 23:00:00'));
  c.gasto('G16', 0, d('2024-03-01'));

  // G17 · caro con 0 h.
  c.juego('G17', 'Gilded Shelf', { anadido: d('2025-06-01') });
  c.pt('G17', 'G17-P1');
  c.gasto('G17', 249.99, d('2025-06-01'));

  // G18 · céntimos.
  c.juego('G18', 'Cent Store', { anadido: d('2026-02-02') });
  c.pt('G18', 'G18-P1');
  c.ev('G18-P1', 'started', d('2026-02-02 20:00:00'));
  c.ses('G18-P1', d('2026-02-02 20:00:00'), d('2026-02-02 20:30:00'));
  c.gasto('G18', 0.01, d('2026-02-02'));

  // G19 · gasto enorme y uno negativo.
  c.juego('G19', 'Whale Tower', { anadido: d('2026-03-01') });
  c.pt('G19', 'G19-P1');
  c.ev('G19-P1', 'started', d('2026-03-01 20:00:00'));
  c.ses('G19-P1', d('2026-03-01 20:00:00'), d('2026-03-01 21:00:00'));
  c.gasto('G19', 999999.99, d('2026-03-01'));
  c.gasto('G19', -59.99, d('2026-03-02'), { tipo: 'ingame_spend' });

  // G20 · endless, 300 h a mano (sin año), Resting.
  c.juego('G20', 'Neverending Fields', { anadido: d('2024-01-15 20:00'), endless: true });
  c.pt('G20', 'G20-P1', { manual: 300 });
  c.ev('G20-P1', 'started', d('2024-01-15 20:00:00'));
  c.ses('G20-P1', d('2026-06-30 20:00:00'), d('2026-06-30 22:00:00'));
  c.ev('G20-P1', 'resting', d('2026-07-01'), 'day');

  // G21 · horas a mano negativas, Dropped.
  c.juego('G21', 'Negative Hours', { anadido: d('2026-01-20 12:00') });
  c.pt('G21', 'G21-P1', { manual: -10 });
  c.ev('G21-P1', 'started', d('2026-01-10'), 'day');
  c.ev('G21-P1', 'dropped', d('2026-01-20'), 'day');

  // G22 · 20 h a mano sin ninguna fecha, sin estado.
  c.juego('G22', 'Undated Legacy', { anadido: d('2024-01-01 12:00') });
  c.pt('G22', 'G22-P1', { manual: 20 });

  // G23 · «Beaten» con fecha futura (2030), escrito al terminar la sesión.
  c.juego('G23', 'Future Ending', { anadido: d('2026-09-01 20:00') });
  c.pt('G23', 'G23-P1');
  c.ev('G23-P1', 'started', d('2026-09-01 20:00:00'));
  c.ses('G23-P1', d('2026-09-01 20:00:00'), d('2026-09-01 21:00:00'));
  c.ev('G23-P1', 'completed', d('2030-01-01'), 'day', { escrito: d('2026-09-01 21:05') });

  // G24 · dos playthroughs activos; el segundo se crea después con un started
  // anterior (por eso va escrito a mano y no con addStateEvent, que aparcaría el otro).
  c.juego('G24', 'Two Fronts', { anadido: d('2026-08-01') });
  c.pt('G24', 'G24-P1');
  c.ev('G24-P1', 'started', d('2026-08-01'), 'day');
  c.ses('G24-P1', d('2026-08-02 20:00:00'), d('2026-08-02 21:00:00'));
  c.pt('G24', 'G24-P2', { creado: d('2026-08-03 12:00') });
  c.ev('G24-P2', 'started', d('2026-07-01'), 'day');

  // G25 · se borra (con deleteGame, que arrastra lo suyo): no cuenta en nada.
  c.juego('G25', 'Ghost Entry', { anadido: d('2025-05-05') });
  c.pt('G25', 'G25-P1');
  c.ev('G25-P1', 'started', d('2025-05-05 20:00:00'));
  c.ses('G25-P1', d('2025-05-05 20:00:00'), d('2025-05-05 22:00:00'));
  c.gasto('G25', 50, d('2025-05-05'));
  c.borraJuego('G25', d('2025-06-01 12:00'));

  // G26 · tres playthroughs con el 2 borrado: etiquetas 1 y 3.
  c.juego('G26', 'Lost Second', { anadido: d('2024-10-01 20:00') });
  c.pt('G26', 'G26-P1');
  c.ev('G26-P1', 'started', d('2024-10-01 20:00:00'));
  c.ses('G26-P1', d('2024-10-01 20:00:00'), d('2024-10-01 21:00:00'));
  c.ev('G26-P1', 'completed', d('2024-10-05'), 'day');
  c.pt('G26', 'G26-P2', { creado: d('2025-01-10 12:00') });
  c.borraPt('G26-P2', d('2025-02-10 12:00'));
  c.pt('G26', 'G26-P3', { creado: d('2025-10-01 20:00') });
  c.ev('G26-P3', 'started', d('2025-10-01 20:00:00'));
  c.ses('G26-P3', d('2025-10-01 20:00:00'), d('2025-10-01 21:00:00'));

  // G27 y G28 · emulados, con su sesión asignada (playthrough y emulador).
  c.juego('G27', 'Cartridge Kid', { anadido: d('2025-07-07 19:00'), emulado: true });
  c.pt('G27', 'G27-P1', { plataforma: 'Emulated' });
  c.ev('G27-P1', 'started', d('2025-07-07 19:00:00'));
  c.ses('G27-P1', d('2025-07-07 19:00:00'), d('2025-07-07 20:30:00'), { emulador: 'E1' });
  c.juego('G28', 'Disc Runner', { anadido: d('2025-07-08 19:00'), emulado: true });
  c.pt('G28', 'G28-P1', { plataforma: 'Emulated' });
  c.ev('G28-P1', 'started', d('2025-07-08 19:00:00'));
  c.ses('G28-P1', d('2025-07-08 19:00:00'), d('2025-07-08 20:00:00'), { emulador: 'E2' });
  // La de E1 sin asignar.
  c.ses(null, d('2025-07-09 19:00:00'), d('2025-07-09 19:45:00'), { emulador: 'E1' });

  // G29 · sesiones en D2; la segunda, abierta desde hoy a las 10:00.
  c.juego('G29', 'Elsewhere Live', { anadido: d('2026-11-20 20:00') });
  c.pt('G29', 'G29-P1');
  c.ev('G29-P1', 'started', d('2026-11-20 20:00:00'));
  c.ses('G29-P1', d('2026-11-20 20:00:00'), d('2026-11-20 21:00:00'), { equipo: 'D2' });
  c.ses('G29-P1', aLas(op.hoy, 10), null, { equipo: 'D2' });

  // G36 · «Beaten» del papeleo del alta (precisión unknown = addedAt) y 8 h.
  const altaG36 = d('2025-02-14 12:00');
  c.juego('G36', 'Paperwork Beaten', { anadido: altaG36 });
  c.pt('G36', 'G36-P1', { manual: 8 });
  c.ev('G36-P1', 'completed', altaG36, 'unknown');

  // El Plan (tabla B.2): addedAt a las 12:00 del día en que se planeó.
  const plan = (clave: string, titulo: string, cuando: string, nota?: string): void =>
    c.juego(clave, titulo, {
      anadido: d(`${cuando} 12:00`),
      plan: { plannedAt: d(`${cuando} 12:00`), nota: nota ?? null },
    });
  plan('P30', 'Someday Spire', '2025-02-01');
  plan('P31', 'Pinned Peak', '2025-05-01', 'para el verano');
  c.fija('P31', d('2025-05-02 12:00'));
  c.juego('P32', 'Unreleased Utopia', {
    anadido: d('2026-06-01 12:00'),
    plan: { plannedAt: d('2026-06-01 12:00') },
    metadatos: { releaseDate: d('2027-03-17'), releaseDatePrecision: 'day' },
  });
  plan('P33', 'Bought Not Played', '2025-11-11');
  c.gasto('P33', 19.99, d('2025-11-11'));
  // P34 · Plan → biblioteca → Plan, con las consultas de la app.
  plan('P34', 'Round Tripper', '2024-04-01', 'ida y vuelta');
  c.promociona('P34', 'P34-P1', d('2024-06-01 12:00'));
  c.devuelveAlPlan('P34', d('2024-07-01 12:00'));
  plan('P35', 'Long Wait', '2024-01-02');

  if (op.volumen) anexoVolumen(c, op);
}

// ── P3V: el anexo de volumen ───────────────────────────────────────────────
//
// 300 juegos (V001…V300) con títulos en ocho escrituras, 40 de ellos en el
// tope de 300 caracteres, y unas 4000 sesiones con notas largas, del
// 2023-01-01 hasta antes de ayer. Ninguno toca las filas de la tabla.

const ESCRITURAS = [
  ['Ember', 'Quiet', 'Harbor', 'Atlas', 'Lantern', 'Hollow', 'Glass', 'Orchard'],
  ['Ñandú', 'Cañón', 'Señal', 'Mañana', 'Pequeño', 'Año'],
  ['Straße', 'Æther', 'Fjørd', 'Œuvre', 'Łąka', 'Žár'],
  ['夜明け', '灯台', '物語', '星の庭', '迷宮', '風'],
  ['Сказка', 'Северный', 'Огонь', 'Тропа'],
  ['حكاية', 'الرمال', 'نجمة', 'البحر'],
  ['Ἀστήρ', 'Νύχτα', 'Θάλασσα', 'Δρόμος'],
  ['🌙', '🗺️', '🐉', '🎲', '⚓'],
] as const;

function anexoVolumen(c: Constructor, op: OpcionesP3): void {
  const azar = new Azar(`${op.semilla}/p3v`);
  const desde = local(2023, 1, 1);
  const hasta = masDias(op.hoy, -2);
  const dias = Math.floor((hasta.getTime() - desde.getTime()) / DIA_MS);
  const libre = new Map<string, Date>();
  // Días de la tabla con sesiones por la tarde-noche larga (G04, 40 h).
  const OCUPADOS = new Set(['2025-11-14', '2025-11-15', '2025-11-16']);
  for (let i = 1; i <= 300; i++) {
    const clave = `V${String(i).padStart(3, '0')}`;
    const escritura = ESCRITURAS[i % ESCRITURAS.length];
    const base = `${azar.elige(escritura)} ${azar.elige(escritura)} ${clave}`;
    const titulo = i <= 40 ? tituloLargo(base, 300, azar) : base;
    const alta = masMs(desde, azar.entero(0, dias - 30) * DIA_MS + 12 * HORA_MS);
    c.juego(clave, titulo, {
      anadido: alta,
      notas: i % 3 === 0 ? nota(azar, 1200) : null,
    });
    c.pt(clave, `${clave}-P1`);
    const sesiones = i <= 10 ? 0 : azar.entero(4, 22);
    if (sesiones === 0) continue;
    c.ev(`${clave}-P1`, 'started', aLas(alta, 20));
    let dia = alta;
    let ultimoFin: Date | null = null;
    for (let s = 0; s < sesiones; s++) {
      dia = masDias(dia, azar.entero(1, 6));
      // Un hueco libre ese día entre las 12:30 y las 16:00, después de lo ya
      // puesto: el anexo no se solapa consigo mismo ni con las filas de la
      // tabla (que van por la mañana, de 10:00 a 12:13, o a partir de las 18:00).
      let inicio = libre.get(textoDia(dia)) ?? aLas(dia, 12, 30 + azar.entero(0, 20));
      while (inicio.getTime() > aLas(dia, 16, 0).getTime() || OCUPADOS.has(textoDia(dia))) {
        dia = masDias(diaDe(dia), 1);
        inicio = libre.get(textoDia(dia)) ?? aLas(dia, 12, 30 + azar.entero(0, 20));
      }
      if (dia.getTime() >= hasta.getTime()) break;
      const minutos = Math.min(110, Math.round(azar.logNormal(60, 0.6)) + 2);
      const fin = masMs(inicio, minutos * 60_000 + azar.entero(0, 59) * 1000);
      libre.set(textoDia(dia), masMs(fin, azar.entero(5, 25) * 60_000));
      c.ses(`${clave}-P1`, inicio, fin, {
        nota: azar.si(0.4) ? nota(azar, azar.si(0.2) ? 200 : 80) : null,
      });
      ultimoFin = fin;
    }
    if (i % 4 === 0 && ultimoFin) c.ev(`${clave}-P1`, 'completed', ultimoFin, 'datetime');
  }
}

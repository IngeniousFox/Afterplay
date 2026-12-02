import type { StateEventDatePrecision, StateEventType } from '../../../src/main/db/v2/schema';
import { Azar } from './azar';
import { Constructor, type Metadatos } from './biblioteca';
import {
  DIA_MS,
  MIN_MS,
  aLas,
  diaDe,
  local,
  masDias,
  masMs,
  textoDia,
  ultimoDomingo,
} from './fechas';
import type { Guion } from './motor';
import { nota, tituloInventado, tituloLargo, tituloRaro } from './textos';

// P2 · VETERANA (README §6.2 y §6.6.6): seis años de biblioteca generados con
// semilla. Todas las fechas salen de «hoy»: los seis años son el actual y los
// cinco anteriores, y lo reciente (ayer, hoy, hace N días, el Plan que sale
// mañana) se cuenta desde hoy.
//
// Con `sinRecientes` la actividad se corta antes de que ningún periodo cerrado
// caiga en la ventana de recaps automáticos (92 días, src/main/memories/detect.ts):
// antes del mes que contiene «hoy − 92 días» y, si ese mes es del año anterior
// (de enero a principios de abril), antes del 1 de enero de ese año, porque el
// recap del AÑO también se encola solo. Es la forma que pide el README §6.6.4
// («la última sesión, más de 92 días antes»), afinada al mes y al año que mira
// la app. Sin él (por defecto) se escriben también los
// estados recientes que piden los casos bloqueados (jugado hoy, acabado ayer a
// las 23:59, frío a 59/60/61 días…).

export interface OpcionesP2 {
  readonly hoy: Date;
  readonly semilla: string;
  readonly sinRecientes: boolean;
}

type Clase = 'grande' | 'mediano' | 'pequeno';
type Resultado = 'completed' | 'dropped' | 'on_hold' | 'playing' | 'resting';
type Equipo = 'PC' | 'OTRO' | 'BOLSILLO';

interface SesionP2 {
  inicio: Date;
  fin: Date;
  equipo: Equipo;
  nota?: string | null;
  clave?: string;
  mandoSec?: number | null;
}

interface EventoP2 {
  tipo: StateEventType;
  fecha: Date;
  precision: StateEventDatePrecision;
  nota?: string | null;
  escrito?: Date;
}

interface PtP2 {
  clave: string;
  creado: Date | null;
  manual: number | null;
  eventos: EventoP2[];
  sesiones: SesionP2[];
}

interface JuegoP2 {
  clave: string;
  titulo: string;
  anadido: Date;
  endless: boolean;
  emulador: 'E1' | 'E2' | null;
  notas: string | null;
  meta: Metadatos;
  pts: PtP2[];
  gastos: { importe: number; fecha: Date; moneda: string; tipo: 'purchase' | 'ingame_spend' }[];
  exe: string | null;
  soloEnOtro: string | null;
  steamAppId: number | null;
  plan: { plannedAt: Date; nota: string | null; fijado: Date | null } | null;
  logros: {
    total: number;
    desbloqueos: { indice: number; fecha: Date; sesion?: string }[];
    oculto?: number[];
    mismoNombre?: [number, number];
  } | null;
}

interface Hueco {
  inicio: Date;
  fin: Date;
  equipo: Equipo;
}

const GENEROS = [
  'Adventure',
  'Role-playing (RPG)',
  'Platform',
  'Puzzle',
  'Strategy',
  'Shooter',
  'Simulator',
  'Indie',
  'Racing',
  'Sport',
  'Fighting',
  'Tactical',
  'Arcade',
  'Music',
  'Card & Board Game',
  "Hack and slash/Beat 'em up",
  'Visual Novel',
  'Point-and-click',
] as const;

/** Un appid fuera de lo que usa Steam (los suyos no pasan de unos pocos millones). */
const APPID_INVENTADO = 4_000_000_000;

export const P2_EQUIPOS = { OTRO: 'OTRO-PC', BOLSILLO: 'BOLSILLO' } as const;

export function personaP2(guion: Guion, op: OpcionesP2): { resumen: string[] } {
  const azar = new Azar(`${op.semilla}/p2`);
  const hoy = diaDe(op.hoy);
  const anioHoy = hoy.getFullYear();
  const inicio = local(anioHoy - 5, 1, 1);
  // Último día (excluido) de la costumbre diaria.
  const finCostumbre = op.sinRecientes ? corteSinRecaps(hoy) : masDias(hoy, -1);
  const usados = new Set<string>();
  const juegos: JuegoP2[] = [];
  let numero = 0;

  const nuevoJuego = (titulo: string, anadido: Date, extra: Partial<JuegoP2> = {}): JuegoP2 => {
    numero++;
    const j: JuegoP2 = {
      clave: `J${String(numero).padStart(3, '0')}`,
      titulo,
      anadido,
      endless: false,
      emulador: null,
      notas: null,
      meta: {},
      pts: [],
      gastos: [],
      exe: null,
      soloEnOtro: null,
      steamAppId: null,
      plan: null,
      logros: null,
      ...extra,
    };
    juegos.push(j);
    return j;
  };
  const nuevoPt = (j: JuegoP2, creado: Date | null, manual: number | null = null): PtP2 => {
    const pt: PtP2 = {
      clave: `${j.clave}-P${j.pts.length + 1}`,
      creado,
      manual,
      eventos: [],
      sesiones: [],
    };
    j.pts.push(pt);
    return pt;
  };
  const metaPara = (primerAnio: number): Metadatos => {
    const r = azar.real();
    const edad =
      r < 0.3
        ? 0
        : r < 0.7
          ? azar.entero(1, 5)
          : r < 0.93
            ? azar.entero(6, 10)
            : azar.entero(11, 25);
    const conHltb = azar.si(0.75);
    const main = conHltb ? Math.round(azar.logNormal(14, 0.9) * 10) / 10 : null;
    return {
      genres: azar.baraja(GENEROS).slice(0, azar.entero(1, 3)),
      releaseYear: azar.si(0.08) ? null : primerAnio - edad,
      hltbMain: main,
      hltbMainExtras: main === null ? null : Math.round(main * 1.6 * 10) / 10,
      hltbCompletionist: main === null ? null : Math.round(main * 2.8 * 10) / 10,
    };
  };

  // Títulos fijos de los juegos con un papel (el LEEME los nombra).
  const FIJOS = [
    'Lantern Hollow',
    'Vesper Ferry',
    'Old Cobalt Vigil',
    'Slate Chronicle',
    'Evergreen Orbit',
    'Last Light Before Midnight',
    'Elsewhere Only',
    'Pocket Drift',
    'Twin Cartridge',
    'Perfect Pewter',
    'Twin Willow',
    'Undated Fifty-Nine',
    'Beaten Without Start',
  ];
  for (const t of FIJOS) usados.add(t);

  // ── Días reservados: los que llevan sesiones escritas a mano ──────────────
  // El año de los bordes: el pasado completo (con `sinRecientes`, el anterior al corte).
  const Y = op.sinRecientes ? finCostumbre.getFullYear() - 1 : anioHoy - 1;
  const reservados = new Set<string>();
  const bordes: { inicio: Date; fin: Date; que: string }[] = [];
  const borde = (inicio: Date, fin: Date, que: string): void => {
    // Solo en el pasado, y con `sinRecientes` antes del corte.
    const limite = op.sinRecientes ? corteSinRecaps(hoy) : masDias(hoy, -1);
    if (fin.getTime() >= limite.getTime()) return;
    bordes.push({ inicio, fin, que });
    reservados.add(textoDia(inicio));
    reservados.add(textoDia(masDias(diaDe(inicio), -1)));
  };
  borde(local(Y, 2, 10, 2, 10), local(Y, 2, 10, 3, 40), 'madrugada');
  borde(local(Y, 2, 14, 23, 10), local(Y, 2, 15, 1, 25), 'cruza la medianoche');
  borde(local(Y, 2, 20, 4, 0), local(Y, 2, 20, 9, 0), 'cruza las 06:00');
  const lunes = local(Y, 3, 2);
  while (lunes.getDay() !== 1) lunes.setDate(lunes.getDate() + 1);
  borde(aLas(lunes, 2), aLas(lunes, 3), 'lunes a las 02:00 (día de juego del domingo)');
  borde(local(Y, 4, 30, 22, 30), local(Y, 5, 1, 1, 30), 'cruza el fin de mes');
  const primavera = ultimoDomingo(Y, 3);
  borde(aLas(primavera, 1, 30), aLas(primavera, 3, 30), 'salto de primavera (1 h real)');
  const otono = ultimoDomingo(Y, 10);
  borde(
    aLas(otono, 1, 30),
    masMs(aLas(otono, 1, 30), 3 * 3600_000),
    'cambio de otoño (3 h reales)',
  );
  borde(local(Y, 7, 18, 9, 0), local(Y, 7, 18, 18, 0), 'sesión de 9 h');
  borde(local(Y - 1, 12, 31, 22, 0), local(Y, 1, 1, 3, 0), 'cruza el fin de año');
  // Lo reciente: ayer se reserva (la sesión de 21:00 a 23:59).
  if (!op.sinRecientes) reservados.add(textoDia(masDias(hoy, -1)));

  // ── La costumbre: huecos de juego día a día ───────────────────────────────
  const pausas: [number, number][] = [];
  const atracones: [number, number][] = [];
  for (let anio = anioHoy - 5; anio <= anioHoy; anio++) {
    const n = azar.entero(1, 2);
    for (let i = 0; i < n; i++) {
      const a = local(anio, azar.entero(1, 11), azar.entero(1, 28));
      pausas.push([a.getTime(), masDias(a, azar.entero(21, 56)).getTime()]);
    }
    for (let i = 0; i < 2; i++) {
      const a = local(anio, azar.entero(1, 12), azar.entero(1, 25));
      atracones.push([a.getTime(), masDias(a, azar.entero(5, 10)).getTime()]);
    }
  }
  const dentro = (t: number, rangos: [number, number][]): boolean =>
    rangos.some(([a, b]) => t >= a && t < b);

  const otroDesde = masDias(inicio, 500).getTime();
  const otroHasta = masDias(inicio, 1300).getTime();
  const bolsilloDesde = masDias(finCostumbre, -540).getTime();

  const huecos: Hueco[] = [];
  for (let dia = new Date(inicio); dia.getTime() < finCostumbre.getTime(); dia = masDias(dia, 1)) {
    const t = dia.getTime();
    if (reservados.has(textoDia(dia)) || dentro(t, pausas)) continue;
    const atracon = dentro(t, atracones);
    const finde = dia.getDay() === 0 || dia.getDay() === 6;
    if (!atracon && !azar.si(finde ? 0.9 : 0.85)) continue;
    const manana = masDias(dia, 1);
    const tope = reservados.has(textoDia(manana)) ? aLas(manana, 0) : aLas(manana, 6);
    let n = atracon ? azar.entero(3, 6) : finde ? azar.entero(2, 6) : azar.entero(2, 5);
    let h = atracon
      ? aLas(dia, 10, azar.entero(0, 59))
      : finde
        ? aLas(dia, azar.entero(9, 11), azar.entero(0, 59))
        : aLas(dia, azar.entero(16, 19), azar.entero(0, 59));
    if (!atracon && !finde && azar.si(0.08)) {
      // Noche larga: empieza tarde y cruza la medianoche.
      h = aLas(dia, 22, azar.entero(0, 50));
      n = 1;
    }
    for (let k = 0; k < n; k++) {
      const minutos = atracon ? azar.logNormal(110, 0.5) : azar.logNormal(70, 0.8);
      const seg = Math.round(Math.min(540, Math.max(2, minutos)) * 60) + azar.entero(0, 59);
      let fin = masMs(h, seg * 1000);
      if (fin.getTime() > tope.getTime()) fin = tope;
      if (fin.getTime() - h.getTime() < 2 * MIN_MS) break;
      const enOtro = t >= otroDesde && t < otroHasta && azar.si(0.18);
      const enBolsillo = t >= bolsilloDesde && azar.si(0.08);
      huecos.push({ inicio: h, fin, equipo: enOtro ? 'OTRO' : enBolsillo ? 'BOLSILLO' : 'PC' });
      h = masMs(fin, azar.entero(5, 45) * MIN_MS);
      if (h.getTime() >= aLas(manana, 1).getTime()) break;
    }
  }
  const totalSeg = huecos.reduce((s, x) => s + (x.fin.getTime() - x.inicio.getTime()) / 1000, 0);

  // ── Los juegos que pasan por la rotación ──────────────────────────────────
  interface EnCola {
    juego: JuegoP2;
    desde: number;
    presupuesto: number; // segundos
    resultado: Resultado;
    clase: Clase;
    repeticiones: number;
  }
  const cola: EnCola[] = [];
  const crudo: { clase: Clase; horas: number }[] = [];
  for (let i = 0; i < 10; i++) crudo.push({ clase: 'grande', horas: azar.entre(150, 700) });
  for (let i = 0; i < 60; i++) crudo.push({ clase: 'mediano', horas: azar.entre(20, 150) });
  for (let i = 0; i < 245; i++) crudo.push({ clase: 'pequeno', horas: azar.entre(0.4, 9.5) });
  const escala = (totalSeg * 0.93) / 3600 / crudo.reduce((s, x) => s + x.horas, 0);
  const finCola = masDias(finCostumbre, -20).getTime();
  let emulados = 0;
  for (const [i, x] of crudo.entries()) {
    const endless = (x.clase === 'grande' && i < 3) || (x.clase !== 'grande' && azar.si(0.075));
    const emulador =
      !endless && x.clase !== 'grande' && emulados < 30 && azar.si(0.11)
        ? emulados++ % 2 === 0
          ? 'E1'
          : 'E2'
        : null;
    const desde = inicio.getTime() + azar.real() * (finCola - inicio.getTime());
    const titulo =
      i % 23 === 7
        ? tituloRaro(azar, usados)
        : i === 40 || i === 41
          ? tituloLargo(`${tituloInventado(azar, usados)} `, 300, azar)
          : tituloInventado(azar, usados);
    const anadido = new Date(Math.max(inicio.getTime(), desde - azar.entero(0, 120) * DIA_MS));
    const j = nuevoJuego(titulo, aLas(diaDe(anadido), 12, azar.entero(0, 59)), {
      endless,
      emulador,
      meta: metaPara(new Date(desde).getFullYear()),
    });
    const r = azar.real();
    const resultado: Resultado = endless
      ? r < 0.65
        ? 'resting'
        : r < 0.8
          ? 'playing'
          : 'dropped'
      : r < 0.47
        ? 'completed'
        : r < 0.67
          ? 'dropped'
          : r < 0.78
            ? 'on_hold'
            : 'playing';
    cola.push({
      juego: j,
      desde,
      presupuesto: x.horas * escala * 3600,
      resultado,
      clase: x.clase,
      repeticiones: 0,
    });
  }
  // Edades de salida a propósito: jugado antes de salir (STA-59), salido justo
  // cinco años antes de jugarlo (STA-58) y los años 1999 y 2000 (BIB-28).
  const anioDe = (e: EnCola): number => new Date(e.desde).getFullYear();
  cola[75].juego.meta = { ...cola[75].juego.meta, releaseYear: anioDe(cola[75]) + 1 };
  cola[76].juego.meta = { ...cola[76].juego.meta, releaseYear: anioDe(cola[76]) - 5 };
  cola[77].juego.meta = { ...cola[77].juego.meta, releaseYear: 1999 };
  cola[78].juego.meta = { ...cola[78].juego.meta, releaseYear: 2000 };
  // Twin Cartridge: emulado, acabado dos veces, logros perfectos.
  const twin = nuevoJuego('Twin Cartridge', local(anioHoy - 4, 3, 3, 12), {
    emulador: 'E1',
    meta: { genres: ['Platform'], releaseYear: 1998, hltbMain: 6 },
  });
  cola.push({
    juego: twin,
    desde: local(anioHoy - 4, 3, 4).getTime(),
    presupuesto: 9 * 3600,
    resultado: 'completed',
    clase: 'mediano',
    repeticiones: -1, // fuerza la repetición
  });
  // Lantern Hollow: el juego del banco, con su .exe vinculado en este PC.
  const lantern = nuevoJuego('Lantern Hollow', local(anioHoy - 2, 5, 1, 12), {
    exe: 'C:\\Juegos\\Lantern Hollow\\LanternHollow.exe',
    meta: { genres: ['Adventure', 'Indie'], releaseYear: anioHoy - 3, hltbMain: 12 },
  });
  cola.push({
    juego: lantern,
    desde: local(anioHoy - 2, 5, 2).getTime(),
    presupuesto: 14 * 3600,
    resultado: 'playing',
    clase: 'mediano',
    repeticiones: 0,
  });
  // Elsewhere Only: instalado solo en OTRO-PC.
  const soloOtro = nuevoJuego('Elsewhere Only', masDias(new Date(otroDesde), 30), {
    soloEnOtro: 'D:\\Juegos\\Elsewhere Only\\ElsewhereOnly.exe',
    meta: { genres: ['Strategy'], releaseYear: anioHoy - 6, hltbMain: 30 },
  });
  cola.sort((a, b) => a.desde - b.desde);

  // ── La rotación ───────────────────────────────────────────────────────────
  interface Activo extends EnCola {
    pt: PtP2;
    restante: number;
    peso: number;
  }
  const activos: Activo[] = [];
  const pendientes = [...cola];
  const CAPACIDAD = 5;
  let repeticiones = 0;
  const salida = (a: Activo, fin: Date): void => {
    activos.splice(activos.indexOf(a), 1);
    // El día siguiente, salvo que caiga en el corte de la actividad: entonces, el mismo día.
    const siguiente = masDias(diaDe(fin), 1);
    const dia = siguiente.getTime() < finCostumbre.getTime() ? siguiente : diaDe(fin);
    const notaFinal = azar.si(0.1) ? nota(azar, azar.entero(40, 180)) : null;
    if (a.resultado === 'completed') {
      a.pt.eventos.push(
        azar.si(0.7)
          ? { tipo: 'completed', fecha: fin, precision: 'datetime', nota: notaFinal }
          : { tipo: 'completed', fecha: dia, precision: 'day', nota: notaFinal },
      );
      const repite =
        a.repeticiones < 0 || (repeticiones < 15 && a.clase !== 'grande' && azar.si(0.12));
      if (repite && a.juego.pts.length < 3) {
        repeticiones++;
        const siguiente: EnCola = {
          juego: a.juego,
          desde: masDias(fin, azar.entero(30, 400)).getTime(),
          presupuesto: Math.max(1800, a.presupuesto * 0.45),
          // La repetición forzada (Twin Cartridge) se acaba seguro: «acabado dos veces».
          resultado: a.repeticiones < 0 || azar.si(0.7) ? 'completed' : 'dropped',
          clase: a.clase,
          repeticiones: a.repeticiones < 0 ? 0 : a.repeticiones + 1,
        };
        if (siguiente.desde < finCola) {
          const pos = pendientes.findIndex((p) => p.desde > siguiente.desde);
          pendientes.splice(pos < 0 ? pendientes.length : pos, 0, siguiente);
        }
      }
    } else if (a.resultado === 'dropped') {
      a.pt.eventos.push({ tipo: 'dropped', fecha: dia, precision: 'day', nota: notaFinal });
    } else if (a.resultado === 'on_hold') {
      a.pt.eventos.push({ tipo: 'on_hold', fecha: dia, precision: 'day', nota: notaFinal });
    } else if (a.resultado === 'resting') {
      a.pt.eventos.push({ tipo: 'resting', fecha: dia, precision: 'day', nota: notaFinal });
    }
    // 'playing': se deja de jugar sin decir nada.
  };

  const pesoDe = (clase: Clase): number =>
    clase === 'grande' ? 1.6 : clase === 'mediano' ? 1.3 : 1;
  for (const hueco of huecos) {
    const t = hueco.inicio.getTime();
    // Si no queda nada en marcha, se adelanta el siguiente: no se pierde la tarde.
    while (
      activos.length < CAPACIDAD &&
      pendientes.length > 0 &&
      (pendientes[0].desde <= t || activos.length === 0)
    ) {
      const e = pendientes.shift() as EnCola;
      const pt = nuevoPt(e.juego, e.juego.pts.length === 0 ? null : hueco.inicio);
      activos.push({ ...e, pt, restante: e.presupuesto, peso: pesoDe(e.clase) });
    }
    if (activos.length === 0) continue;
    const candidatos =
      hueco.equipo === 'PC' ? activos : activos.filter((a) => a.juego.emulador === null);
    if (candidatos.length === 0) continue;
    const a = azar.eligePeso(candidatos, (x) => x.peso);
    let seg = (hueco.fin.getTime() - hueco.inicio.getTime()) / 1000;
    if (a.restante - seg < 120) seg = Math.max(120, a.restante);
    seg = Math.min(seg, (hueco.fin.getTime() - hueco.inicio.getTime()) / 1000);
    const fin = masMs(hueco.inicio, Math.round(seg) * 1000);
    if (a.pt.sesiones.length === 0) {
      a.pt.eventos.push({ tipo: 'started', fecha: hueco.inicio, precision: 'datetime' });
    }
    a.pt.sesiones.push({
      inicio: hueco.inicio,
      fin,
      equipo: hueco.equipo,
      nota: azar.si(0.06) ? nota(azar, azar.entero(20, 120)) : null,
      // Algunas con mando medido (esquema 2): ni todas null ni todas medidas.
      mandoSec:
        t > masDias(finCostumbre, -400).getTime() && azar.si(0.5)
          ? Math.round(seg * azar.real())
          : undefined,
    });
    a.restante -= seg;
    if (a.restante <= 0) salida(a, fin);
  }

  // ── Juegos con un papel ───────────────────────────────────────────────────
  // Vesper Ferry: los bordes de reloj, en el año pasado completo.
  const vesper = nuevoJuego('Vesper Ferry', local(Y, 1, 20, 12), {
    meta: { genres: ['Adventure'], releaseYear: Y - 1, hltbMain: 40 },
    notas: 'Las sesiones de este juego están puestas a propósito en los bordes del reloj.',
  });
  const vesperPt = nuevoPt(vesper, null);
  vesperPt.eventos.push({ tipo: 'started', fecha: bordes[0].inicio, precision: 'datetime' });
  for (const b of [...bordes].sort((x, y) => x.inicio.getTime() - y.inicio.getTime())) {
    vesperPt.sesiones.push({ inicio: b.inicio, fin: b.fin, equipo: 'PC', nota: b.que });
  }

  // Old Cobalt Vigil: un solo día de juego, siete años atrás, y el año
  // siguiente vacío. Beaten ese mismo día.
  const viejo = nuevoJuego('Old Cobalt Vigil', local(anioHoy - 7, 8, 15, 11), {
    meta: { genres: ['Arcade'], releaseYear: anioHoy - 12, hltbMain: 3 },
  });
  const viejoPt = nuevoPt(viejo, null);
  viejoPt.eventos.push({
    tipo: 'started',
    fecha: local(anioHoy - 7, 8, 15, 18),
    precision: 'datetime',
  });
  viejoPt.sesiones.push({
    inicio: local(anioHoy - 7, 8, 15, 18),
    fin: local(anioHoy - 7, 8, 15, 21, 12),
    equipo: 'PC',
  });
  viejoPt.eventos.push({
    tipo: 'completed',
    fecha: local(anioHoy - 7, 8, 15, 21, 12),
    precision: 'datetime',
    nota: 'Lo acabé de una sentada.',
  });
  viejo.gastos.push({
    importe: 4.99,
    fecha: local(anioHoy - 7, 8, 15),
    moneda: 'EUR',
    tipo: 'purchase',
  });

  // Pocket Drift: el juego de la portátil, con sesiones que se SOLAPAN con
  // las de este PC (dos equipos a la vez) durante unas semanas.
  const pocket = nuevoJuego('Pocket Drift', new Date(bolsilloDesde), {
    meta: { genres: ['Racing', 'Arcade'], releaseYear: anioHoy - 1, hltbMain: 8 },
  });
  const pocketPt = nuevoPt(pocket, null);
  const paraSolapar = huecos.filter(
    (h) =>
      h.equipo === 'PC' &&
      h.inicio.getTime() >= bolsilloDesde &&
      h.fin.getTime() - h.inicio.getTime() > 40 * MIN_MS,
  );
  const solapes = paraSolapar.slice(
    Math.floor(paraSolapar.length / 3),
    Math.floor(paraSolapar.length / 3) + 18,
  );
  for (const h of solapes) {
    pocketPt.sesiones.push({
      inicio: masMs(h.inicio, 10 * MIN_MS),
      fin: masMs(h.fin, -10 * MIN_MS),
      equipo: 'BOLSILLO',
      nota: null,
    });
  }
  if (pocketPt.sesiones.length > 0) {
    pocketPt.eventos.push({
      tipo: 'started',
      fecha: pocketPt.sesiones[0].inicio,
      precision: 'datetime',
    });
  }
  if (solapes.length > 0) pocket.anadido = masDias(diaDe(solapes[0].inicio), -1);

  // Elsewhere Only: jugado en OTRO-PC (sesiones de allí) e instalado solo allí.
  const otroPt = nuevoPt(soloOtro, null);
  for (let k = 0; k < 6; k++) {
    const dia = masDias(diaDe(soloOtro.anadido), 2 + k * 9);
    otroPt.sesiones.push({ inicio: aLas(dia, 6, 30), fin: aLas(dia, 7, 40), equipo: 'OTRO' });
  }
  otroPt.eventos.push({ tipo: 'started', fecha: otroPt.sesiones[0].inicio, precision: 'datetime' });

  // Horas a mano: 20 con fechas (día, mes y año) y 20 sin ninguna.
  for (let i = 0; i < 20; i++) {
    const titulo =
      i === 0
        ? 'Slate Chronicle'
        : i === 1
          ? 'Beaten Without Start'
          : tituloInventado(azar, usados);
    const precision: StateEventDatePrecision = (['day', 'month', 'year'] as const)[i % 3];
    const anio = i === 0 ? 2015 : azar.entero(anioHoy - 9, finCostumbre.getFullYear() - 1);
    const desde =
      i === 0
        ? local(2015, 1, 1)
        : precision === 'year'
          ? local(anio, 1, 1)
          : precision === 'month'
            ? local(anio, azar.entero(1, 10), 1)
            : local(anio, azar.entero(1, 10), azar.entero(1, 28));
    const hasta =
      precision === 'year'
        ? local(anio, 1, 1)
        : precision === 'month'
          ? local(anio, desde.getMonth() + 2, 1)
          : masDias(desde, azar.entero(10, 60));
    const anadido = aLas(masDias(hasta, azar.entero(1, 90)), 12);
    const j = nuevoJuego(
      titulo,
      new Date(Math.min(anadido.getTime(), masDias(hoy, -100).getTime())),
      {
        meta: metaPara(anio),
      },
    );
    const pt = nuevoPt(j, null, Math.round(azar.entre(5, 80) * 10) / 10);
    if (i !== 1) pt.eventos.push({ tipo: 'started', fecha: desde, precision });
    pt.eventos.push({
      tipo: i % 4 === 3 ? 'dropped' : 'completed',
      fecha: hasta,
      precision,
      nota: i === 0 ? 'Jugado en la consola de un amigo, mucho antes de Afterplay.' : null,
    });
  }
  for (let i = 0; i < 20; i++) {
    const titulo = i === 0 ? 'Undated Fifty-Nine' : tituloInventado(azar, usados);
    const j = nuevoJuego(titulo, aLas(masDias(inicio, azar.entero(0, 1800)), 12), {
      meta: metaPara(anioHoy - azar.entero(2, 12)),
    });
    nuevoPt(j, null, i === 0 ? 59 / 60 : Math.round(azar.entre(2, 60) * 10) / 10);
  }

  // Sin tocar: en la biblioteca y sin nada jugado (hasta 420 juegos), dos con el mismo título.
  // Los de «lo reciente» (Evergreen Orbit, Last Light y nueve Frost Relay) se cuentan ya.
  const recientes = op.sinRecientes ? 0 : 11;
  const lleno = 420 - juegos.length - recientes;
  for (let i = 0; i < lleno; i++) {
    const titulo = i < 2 ? 'Twin Willow' : tituloInventado(azar, usados);
    const j = nuevoJuego(titulo, aLas(masDias(inicio, azar.entero(0, 2000)), 12, 30), {
      meta: metaPara(anioHoy - azar.entero(0, 8)),
      notas: azar.si(0.1) ? nota(azar, azar.si(0.2) ? 1500 : 120) : null,
    });
    if (j.anadido.getTime() > finCostumbre.getTime())
      j.anadido = aLas(masDias(finCostumbre, -3), 12);
    nuevoPt(j, null);
  }

  // ── Lo reciente (hoy, ayer, hace N días) ──────────────────────────────────
  if (!op.sinRecientes) {
    // Evergreen Orbit: endless, en Resting, jugado HOY por la mañana.
    const ever = nuevoJuego('Evergreen Orbit', local(anioHoy - 3, 6, 1, 12), {
      endless: true,
      meta: { genres: ['Simulator'], releaseYear: anioHoy - 4 },
    });
    const everPt = nuevoPt(ever, null);
    everPt.eventos.push({
      tipo: 'started',
      fecha: local(anioHoy - 3, 6, 1, 20),
      precision: 'datetime',
    });
    everPt.sesiones.push({
      inicio: local(anioHoy - 3, 6, 1, 20),
      fin: local(anioHoy - 3, 6, 1, 23),
      equipo: 'PC',
    });
    everPt.eventos.push({ tipo: 'resting', fecha: masDias(hoy, -20), precision: 'day' });
    everPt.sesiones.push({
      inicio: aLas(hoy, 6, 20),
      fin: aLas(hoy, 7, 0),
      equipo: 'PC',
      nota: 'Una vuelta rápida antes de trabajar.',
    });

    // Last Light Before Midnight: acabado ayer a las 23:59.
    const ayer = masDias(hoy, -1);
    const last = nuevoJuego('Last Light Before Midnight', masDias(hoy, -12), {
      meta: { genres: ['Adventure'], releaseYear: anioHoy, hltbMain: 7 },
    });
    const lastPt = nuevoPt(last, null);
    // Hace 12 días: ningún Frost Relay tiene sesión ese día (son −9, −10, −11, −15…).
    lastPt.eventos.push({
      tipo: 'started',
      fecha: aLas(masDias(hoy, -12), 6, 30),
      precision: 'datetime',
    });
    lastPt.sesiones.push({
      inicio: aLas(masDias(hoy, -12), 6, 30),
      fin: aLas(masDias(hoy, -12), 8, 15),
      equipo: 'PC',
    });
    lastPt.sesiones.push({
      inicio: aLas(ayer, 21),
      fin: aLas(ayer, 23, 59),
      equipo: 'PC',
      nota: 'El final, sin pausa.',
    });
    lastPt.eventos.push({
      tipo: 'completed',
      fecha: aLas(ayer, 23, 59),
      precision: 'datetime',
      nota: 'Qué final.',
    });
    last.gastos.push({ importe: 24.99, fecha: masDias(hoy, -12), moneda: 'EUR', tipo: 'purchase' });

    // Jugando, con la última sesión hace exactamente N días (06:30, sin chocar con la costumbre).
    for (const n of [2, 3, 4, 8, 59, 60, 61, 89, 90]) {
      const j = nuevoJuego(`Frost Relay (${n})`, masDias(hoy, -n - 30), {
        meta: { genres: ['Puzzle'], releaseYear: anioHoy - 1, hltbMain: 10 },
      });
      const pt = nuevoPt(j, null);
      const primera = masDias(hoy, -n - 7);
      pt.eventos.push({ tipo: 'started', fecha: aLas(primera, 6, 30), precision: 'datetime' });
      pt.sesiones.push({ inicio: aLas(primera, 6, 30), fin: aLas(primera, 7, 30), equipo: 'PC' });
      pt.sesiones.push({
        inicio: aLas(masDias(hoy, -n), 6, 30),
        fin: aLas(masDias(hoy, -n), 7, 30),
        equipo: 'PC',
      });
    }
  }

  // Sesiones de emulador SIN ASIGNAR (pendientes): 9 viejas y, con lo reciente, 2 de esta semana.
  const sinAsignar: { emulador: 'E1' | 'E2'; inicio: Date; fin: Date }[] = [];
  // A las 07:40, cuando no juega nada más en este PC (la costumbre empieza a las 09:00 como pronto).
  for (let k = 0; k < 9; k++) {
    let dia = masDias(inicio, 200 + k * 190);
    while (reservados.has(textoDia(dia))) dia = masDias(dia, 1);
    if (dia.getTime() >= masDias(finCostumbre, -1).getTime()) break;
    sinAsignar.push({
      emulador: k % 2 ? 'E2' : 'E1',
      inicio: aLas(dia, 7, 40),
      fin: aLas(dia, 8, 25),
    });
  }
  if (!op.sinRecientes) {
    sinAsignar.push({
      emulador: 'E1',
      inicio: aLas(masDias(hoy, -2), 7, 40),
      fin: aLas(masDias(hoy, -2), 8, 10),
    });
    sinAsignar.push({
      emulador: 'E2',
      inicio: aLas(masDias(hoy, -5), 7, 40),
      fin: aLas(masDias(hoy, -5), 8, 25),
    });
  }

  // ── Gasto ─────────────────────────────────────────────────────────────────
  let usd = 0;
  for (const j of juegos) {
    if (j.plan || j.gastos.length > 0 || !azar.si(0.6)) continue;
    const enDolares = usd < 3 && azar.si(0.02);
    if (enDolares) usd++;
    const moneda = enDolares ? 'USD' : 'EUR';
    j.gastos.push({
      importe: azar.entero(4, 69) + 0.99,
      fecha: diaDe(j.anadido),
      moneda,
      tipo: 'purchase',
    });
  }
  const conSesiones = juegos.filter((j) => j.pts.some((p) => p.sesiones.length > 0));
  for (let k = 0; k < 30; k++) {
    const j = azar.elige(conSesiones);
    const ses = azar.elige(j.pts.flatMap((p) => p.sesiones));
    j.gastos.push({
      importe: azar.entero(1, 19) + 0.99,
      fecha: diaDe(ses.inicio),
      moneda: 'EUR',
      tipo: 'ingame_spend',
    });
  }
  while (usd < 3) {
    const j = azar.elige(conSesiones);
    j.gastos.push({ importe: 19.99, fecha: diaDe(j.anadido), moneda: 'USD', tipo: 'purchase' });
    usd++;
  }

  // ── Notas de sesión: un juego con notas en 5 sesiones, una de 200 caracteres
  // con emoji y japonés, y una muy larga ───────────────────────────────────
  const notable = conSesiones.find((j) => j.pts[0].sesiones.length >= 8 && j !== vesper);
  if (notable) {
    const ses = notable.pts[0].sesiones;
    for (let k = 0; k < 5; k++) ses[k].nota = nota(azar, 60 + k * 20);
    ses[5].nota = tituloLargo(
      'セーブ前で終了 🌙 次はボス戦 🐉 — Dejé el barco atracado.',
      200,
      azar,
    );
    ses[6].nota = nota(azar, 1200);
  }

  // ── Logros (inventados, sin servicio): seis juegos ────────────────────────
  const conLogros = (
    j: JuegoP2,
    total: number,
    cuantos: number,
    extra: Partial<NonNullable<JuegoP2['logros']>> = {},
  ): void => {
    const todas = j.pts.flatMap((p) => p.sesiones).filter((s) => s.equipo === 'PC');
    if (todas.length === 0) return;
    j.steamAppId = APPID_INVENTADO + juegos.indexOf(j);
    const desbloqueos: { indice: number; fecha: Date; sesion?: string }[] = [];
    for (let i = 0; i < cuantos; i++) {
      const s = todas[Math.min(todas.length - 1, Math.floor((i / cuantos) * todas.length))];
      const fecha = masMs(s.inicio, Math.floor((s.fin.getTime() - s.inicio.getTime()) * 0.8));
      let sesion: string | undefined;
      if (i >= cuantos - 2) {
        s.clave = s.clave ?? `${j.clave}-S${i}`;
        sesion = s.clave;
      }
      desbloqueos.push({ indice: i, fecha, sesion });
    }
    j.logros = { total, desbloqueos, ...extra };
  };
  const porHoras = [...conSesiones]
    .filter((j) => !j.emulador && j !== pocket && j !== vesper && j.pts.length === 1)
    .sort((a, b) => horasDe(b) - horasDe(a));
  if (porHoras[0]) conLogros(porHoras[0], 60, 41);
  const perfecto = porHoras.find(
    (j) =>
      horasDe(j) > 15 && horasDe(j) < 120 && j.pts[0].eventos.some((e) => e.tipo === 'completed'),
  );
  if (perfecto) {
    perfecto.titulo = 'Perfect Pewter';
    conLogros(perfecto, 50, 50);
  }
  const conOcultos = porHoras.find((j) => j !== perfecto && j !== porHoras[0] && horasDe(j) > 10);
  if (conOcultos) conLogros(conOcultos, 14, 9, { oculto: [12, 13], mismoNombre: [3, 4] });
  conLogros(twin, 20, 20);
  for (const j of porHoras.slice(5, 7)) conLogros(j, 25, 11);

  // ── El Plan: 60 juegos ────────────────────────────────────────────────────
  const salidas: { dias: number | null; precision: 'day' | 'month' | 'year'; nombre?: string }[] = [
    { dias: -2400, precision: 'year' },
    { dias: -400, precision: 'day' },
    { dias: -59, precision: 'day' },
    { dias: -10, precision: 'day' },
    { dias: 0, precision: 'day' },
    { dias: 1, precision: 'day' },
    { dias: 6, precision: 'day' },
    { dias: 20, precision: 'day' },
    { dias: 34, precision: 'day' },
    { dias: 59, precision: 'day' },
    { dias: 60, precision: 'day' },
    { dias: 61, precision: 'day' },
    { dias: 90, precision: 'day' },
    { dias: 91, precision: 'day' },
    { dias: 150, precision: 'month' },
    { dias: 400, precision: 'year' },
  ];
  const marzo = ultimoDomingo(anioHoy + (hoy.getMonth() >= 2 ? 1 : 0), 3);
  for (let i = 0; i < 60; i++) {
    const s =
      salidas[i] ??
      (i === 16
        ? {
            dias: Math.round((marzo.getTime() - hoy.getTime()) / DIA_MS),
            precision: 'day' as const,
          }
        : { dias: null, precision: 'day' as const });
    let fechaSalida: Date | null = null;
    if (s.dias !== null) {
      const f = masDias(hoy, s.dias);
      fechaSalida =
        s.precision === 'year'
          ? local(f.getFullYear(), 1, 1)
          : s.precision === 'month'
            ? local(f.getFullYear(), f.getMonth() + 1, 1)
            : f;
    }
    const espera = i < 15 ? azar.entero(731, 1900) : azar.entero(5, 700);
    const plannedAt = aLas(
      masDias(hoy, -espera - (op.sinRecientes ? 93 : 0)),
      12,
      azar.entero(0, 59),
    );
    const titulo =
      i === 30
        ? tituloLargo('Unreleased Orchard Chronicle ', 300, azar)
        : i === 31
          ? tituloRaro(azar, usados)
          : tituloInventado(azar, usados);
    const j = nuevoJuego(titulo, plannedAt, {
      endless: i === 33,
      meta: {
        genres: azar.baraja(GENEROS).slice(0, 2),
        releaseYear: fechaSalida ? fechaSalida.getFullYear() : null,
        releaseDate: fechaSalida,
        releaseDatePrecision: fechaSalida ? s.precision : null,
        // Fijado y ya salido, sin HLTB (HOM-44); una losa muy fina (HLTB de 0,4 h).
        hltbMain:
          i === 3
            ? null
            : i === 5
              ? 0.4
              : azar.si(0.6)
                ? Math.round(azar.logNormal(15, 0.8) * 10) / 10
                : null,
      },
      notas: i % 9 === 0 ? nota(azar, 150) : null,
    });
    j.plan = {
      plannedAt,
      nota: i % 7 === 0 ? nota(azar, 60) : null,
      // 8 en Up next; los dos primeros, con la misma marca (PLN-63).
      fijado: [2, 3, 4, 5, 20, 21, 40, 41].includes(i)
        ? i === 21
          ? null
          : masDias(plannedAt, 3)
        : null,
    };
    if (i === 21) j.plan.fijado = juegos[juegos.length - 2].plan?.fijado ?? masDias(plannedAt, 3);
    if (i >= 44 && i < 54)
      j.gastos.push({
        importe: azar.entero(9, 59) + 0.99,
        fecha: diaDe(plannedAt),
        moneda: 'EUR',
        tipo: 'purchase',
      });
  }

  // Los que la rotación no llegó a coger: el playthrough vacío del alta.
  for (const j of juegos) if (!j.plan && j.pts.length === 0) nuevoPt(j, null);

  // ── Escritura ─────────────────────────────────────────────────────────────
  const c = new Constructor(guion);
  c.emulador('E1', 'EmuFalso A', masDias(inicio, -1), 'C:\\Emuladores\\EmuFalsoA\\emufalsoa.exe');
  c.emulador('E2', 'EmuFalso B', masDias(inicio, -1), 'C:\\Emuladores\\EmuFalsoB\\emufalsob.exe');
  const RESPONDIDAS = ['steam_appid', 'igdb_ratings', 'steam_store'] as const;
  for (const j of juegos) {
    const primera = Math.min(
      j.anadido.getTime(),
      ...j.pts.flatMap((p) => [
        ...p.sesiones.map((s) => s.inicio.getTime()),
        ...p.eventos.filter((e) => e.precision === 'datetime').map((e) => e.fecha.getTime()),
      ]),
    );
    const anadido = new Date(primera);
    c.juego(j.clave, j.titulo, {
      anadido,
      endless: j.endless,
      emulado: j.emulador !== null,
      notas: j.notas,
      metadatos: j.meta,
      plan: j.plan ? { plannedAt: j.plan.plannedAt, nota: j.plan.nota } : undefined,
      steamAppId: j.steamAppId,
      respondidas: j.steamAppId
        ? [...RESPONDIDAS, 'steam_achievements', 'steam_unlocks']
        : RESPONDIDAS,
      exe: j.exe,
    });
    if (j.plan?.fijado) c.fija(j.clave, j.plan.fijado);
    if (j.soloEnOtro) c.instalaEn(j.clave, 'OTRO', j.soloEnOtro, anadido);
    for (const pt of j.pts) {
      c.pt(j.clave, pt.clave, {
        creado: pt.creado ?? undefined,
        manual: pt.manual,
        plataforma: j.emulador ? 'Emulated' : 'PC',
        origen: j.emulador ? 'Emulated' : 'Purchased',
      });
      // Eventos y sesiones en orden de su fecha (el motor ordena por escritura).
      for (const e of pt.eventos)
        c.ev(pt.clave, e.tipo, e.fecha, e.precision, { nota: e.nota ?? null });
      for (const s of pt.sesiones) {
        c.ses(pt.clave, s.inicio, s.fin, {
          equipo: s.equipo === 'PC' ? undefined : s.equipo,
          emulador: j.emulador && s.equipo === 'PC' ? j.emulador : undefined,
          nota: s.nota ?? null,
          clave: s.clave,
          ...(s.mandoSec !== undefined ? { mandoSec: s.mandoSec } : {}),
        });
      }
    }
    for (const g of j.gastos)
      c.gasto(j.clave, g.importe, g.fecha, { moneda: g.moneda, tipo: g.tipo });
    if (j.logros) {
      c.logros(j.clave, j.logros.total, anadido, j.logros.desbloqueos, {
        ocultoConDescripcion: j.logros.oculto,
        mismoNombre: j.logros.mismoNombre,
      });
    }
  }
  for (const s of sinAsignar) c.ses(null, s.inicio, s.fin, { emulador: s.emulador });

  const biblioteca = juegos.filter((j) => !j.plan).length;
  const sesiones = juegos.reduce((n, j) => n + j.pts.reduce((m, p) => m + p.sesiones.length, 0), 0);
  return {
    resumen: [
      `costumbre: ${huecos.length} huecos (${Math.round(totalSeg / 3600)} h) del ${textoDia(inicio)} al ${textoDia(masDias(finCostumbre, -1))}`,
      `juegos: ${biblioteca} en la biblioteca y ${juegos.length - biblioteca} en el Plan; repetidos: ${repeticiones}; emulados: ${emulados + 1}`,
      `sesiones asignadas: ${sesiones}; sin asignar: ${sinAsignar.length}; bordes de reloj: ${bordes.length}`,
    ],
  };
}

/**
 * El primer día SIN actividad con `--sin-recientes`: ningún mes ni año cerrado
 * con actividad acaba dentro de los 92 días anteriores a hoy a las 12:00.
 */
export function corteSinRecaps(hoy: Date): Date {
  const ventana = new Date(aLas(hoy, 12).getTime() - 92 * DIA_MS);
  return ventana.getFullYear() < hoy.getFullYear()
    ? local(ventana.getFullYear(), 1, 1)
    : local(ventana.getFullYear(), ventana.getMonth() + 1, 1);
}

const horasDe = (j: { pts: { sesiones: { inicio: Date; fin: Date }[] }[] }): number =>
  j.pts.reduce(
    (h, p) =>
      h + p.sesiones.reduce((s, x) => s + (x.fin.getTime() - x.inicio.getTime()) / 3600_000, 0),
    0,
  );

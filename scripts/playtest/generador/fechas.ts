// Fechas en HORA LOCAL de la zona del proceso (README §6.6.5, invariante 9).
//
// El generador fija `process.env.TZ` (por defecto Europe/Madrid) antes de
// construir ninguna fecha, y todas se construyen con el constructor local de
// Date: una fecha con precisión de día, mes o año queda en la medianoche local
// de su primer día, como hace la interfaz. Nada de UTC: movería el día o el año.

export const MIN_MS = 60_000;
export const HORA_MS = 60 * MIN_MS;
export const DIA_MS = 24 * HORA_MS;

/** Fija la zona del proceso. Hay que llamarla antes de crear fechas. */
export function fijaZona(zona: string): void {
  process.env.TZ = zona;
  // Node relee TZ al cambiarla; esto lo comprueba en vez de suponerlo.
  const enero = new Date(2026, 0, 15, 12).getTimezoneOffset();
  const julio = new Date(2026, 6, 15, 12).getTimezoneOffset();
  if (zona === 'Europe/Madrid' && (enero !== -60 || julio !== -120)) {
    throw new Error(`No se pudo fijar la zona ${zona} (desfases ${enero} / ${julio})`);
  }
}

/** Instante local. Mes de 1 a 12. */
export const local = (y: number, mes: number, d: number, h = 0, mi = 0, s = 0): Date =>
  new Date(y, mes - 1, d, h, mi, s);

/** 'YYYY-MM-DD' o 'YYYY-MM-DD HH:MM[:SS]' en hora local. */
export function L(texto: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(texto);
  if (!m) throw new Error(`fecha mal escrita: ${texto}`);
  const [, y, mo, d, h = '0', mi = '0', s = '0'] = m;
  const fecha = local(+y, +mo, +d, +h, +mi, +s);
  // Una hora que no existe (el salto de primavera) la corrige Date en silencio:
  // aquí se rechaza, que en el generador sería un error de quien la escribió.
  if (fecha.getHours() !== +h || fecha.getMinutes() !== +mi || fecha.getDate() !== +d) {
    throw new Error(`hora inexistente en la zona del proceso: ${texto}`);
  }
  return fecha;
}

/** Medianoche local del día de `fecha`. */
export const diaDe = (fecha: Date): Date =>
  new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());

/** El mismo reloj de pared `n` días después (cambios de hora incluidos). */
export const masDias = (fecha: Date, n: number): Date =>
  new Date(
    fecha.getFullYear(),
    fecha.getMonth(),
    fecha.getDate() + n,
    fecha.getHours(),
    fecha.getMinutes(),
    fecha.getSeconds(),
  );

/** Un día local (medianoche) más una hora de pared. */
export const aLas = (dia: Date, h: number, mi = 0, s = 0): Date =>
  new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), h, mi, s);

export const masMs = (fecha: Date, ms: number): Date => new Date(fecha.getTime() + ms);

/** Último domingo de un mes (1-12), a medianoche local. */
export function ultimoDomingo(y: number, mes: number): Date {
  const d = new Date(y, mes, 0);
  while (d.getDay() !== 0) d.setDate(d.getDate() - 1);
  return d;
}

const dos = (n: number): string => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' local. */
export const textoDia = (f: Date): string =>
  `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`;

/** 'YYYY-MM-DD HH:MM:SS ±HH:MM' local, para leer. */
export function textoLocal(f: Date): string {
  const off = -f.getTimezoneOffset();
  const signo = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  return `${textoDia(f)} ${dos(f.getHours())}:${dos(f.getMinutes())}:${dos(f.getSeconds())} ${signo}${dos(Math.floor(a / 60))}:${dos(a % 60)}`;
}

/** Hoy (o el día dado) a medianoche local. */
export function hoyDe(texto: string | null): Date {
  return texto === null ? diaDe(new Date()) : L(texto);
}

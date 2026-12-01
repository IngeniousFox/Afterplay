// LOS CAMPOS DE NÚMERO DEL ALTA Y DE EDIT GAME, comprobados antes de guardar
// (ALT-20, ALT-21, ALT-31). Puros: dicen qué está mal, en inglés, para pintarlo
// junto al campo; quien los usa apaga el guardado mientras haya alguno.
//
// Un <input type="number"> marca «-5» o «1e3» como inválidos para el navegador,
// pero su `value` sigue llegando tal cual y nada impedía guardarlo: «-5» se
// guardaba como un gasto negativo y «1e3» como 1000. Aquí solo vale lo que una
// persona escribe como cifra: dígitos con, como mucho, un separador decimal.
//
// El separador decimal puede ser punto o COMA (decisión K): «12,5» son 12.5
// horas, no un campo vacío. Por eso los campos de número son de texto con
// `inputMode="decimal"` (ui/number-input): un type="number" de Chromium tira
// la coma antes de que llegue aquí. No hay separador de miles: «1,000» es 1.

// «12», «12.5», «.5», «12.». Sin signo, sin exponente, sin separador de miles.
const PLAIN_DECIMAL = /^(\d+\.?\d*|\.\d+)$/;

/** Lo escrito con la coma decimal pasada a punto: «12,5» → «12.5». Solo una coma y sin punto. */
export const normalizeDecimal = (raw: string): string => {
  const text = raw.trim();
  return /^[^.,]*,[^.,]*$/.test(text) ? text.replace(',', '.') : text;
};

/**
 * EL parser de todos los campos de número (horas, gasto, precios): el valor
 * de lo escrito, con punto o coma decimal, o null si está vacío o no es una
 * cifra. Quien lo usa ya ha dicho el problema con hoursProblem/moneyProblem.
 */
export const parseDecimal = (raw: string): number | null => {
  const text = normalizeDecimal(raw);
  if (text === '') return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
};

const describeDecimal = (
  raw: string,
  { negative, plain }: { negative: string; plain: string },
): string | null => {
  const text = normalizeDecimal(raw);
  if (text === '') return null;
  if (text.startsWith('-') && PLAIN_DECIMAL.test(text.slice(1))) return negative;
  if (!PLAIN_DECIMAL.test(text) || !Number.isFinite(Number(text))) return plain;
  return null;
};

/** El problema de unas horas escritas a mano, o null si valen (vacío incluido). */
export const hoursProblem = (raw: string): string | null =>
  describeDecimal(raw, {
    negative: 'Hours can’t be negative.',
    plain: 'Enter hours as a plain number, like 42 or 12.5.',
  });

/** El problema de un importe en euros, o null si vale (vacío incluido). Hasta dos decimales. */
export const moneyProblem = (raw: string): string | null => {
  const problem = describeDecimal(raw, {
    negative: 'The amount can’t be negative.',
    plain: 'Enter the amount as a plain number, like 19.99.',
  });
  if (problem !== null) return problem;
  const decimals = normalizeDecimal(raw).split('.')[1] ?? '';
  return decimals.length > 2 ? 'Use at most two decimals, like 19.99.' : null;
};

// El Steam App ID escrito a mano (BIB-H32): vacío vale (quitarlo / detectarlo
// solo), y si no, un entero de 1 a 2^32-1 sin ceros delante: «012» no es el
// 12, es una errata, y antes se decía pero el botón guardaba igual (nada).
export type SteamAppIdInput = { ok: true; value: number | null } | { ok: false; problem: string };

export const parseSteamAppId = (raw: string): SteamAppIdInput => {
  const text = raw.trim();
  if (text === '') return { ok: true, value: null };
  const value = Number(text);
  if (!/^[1-9]\d*$/.test(text) || !Number.isSafeInteger(value) || value > 0xffffffff) {
    return { ok: false, problem: 'Enter a valid numeric App ID.' };
  }
  return { ok: true, value };
};

// El id de un juego en SteamGridDB es un entero positivo (steamgriddb.com/game/5219).
// Se guarda en una columna entera: un 2.5 llegaba hasta la base y reventaba allí
// con un error interno, y un -3 se guardaba (ALT-20).
export type SteamGridDbIdInput =
  { ok: true; value: number | null } | { ok: false; problem: string };

export const parseSteamGridDbId = (raw: string): SteamGridDbIdInput => {
  const text = raw.trim();
  if (text === '') return { ok: true, value: null };
  const value = Number(text);
  if (!/^\d+$/.test(text) || value < 1 || !Number.isSafeInteger(value)) {
    return { ok: false, problem: 'Enter the ID as a whole number above 0, like 5219.' };
  }
  return { ok: true, value };
};

/** El id ya comprobado, o null si no hay (o no vale: el guardado no llega a pedirlo). */
export const steamGridDbIdValue = (raw: string): number | null => {
  const parsed = parseSteamGridDbId(raw);
  return parsed.ok ? parsed.value : null;
};

/**
 * Cómo se enseña en el campo un id ya guardado. Uno que no vale (un -3 que
 * dejó guardado una compilación anterior, ALT-20) se trata como vacío: si no,
 * bloqueaba «Save changes» del diálogo de carátula sin salida a la vista
 * (PLN-H13). Guardar con el campo vacío lo borra de la base.
 */
export const steamGridDbIdText = (id: number | null): string =>
  id === null || !Number.isSafeInteger(id) || id < 1 ? '' : String(id);

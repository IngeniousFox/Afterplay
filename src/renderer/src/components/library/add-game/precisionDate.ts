import type { StateEventDatePrecision } from '../../../../../shared/types';

// Tipos + helpers puros de PrecisionDateValue, separados de
// DateWithPrecisionPicker.tsx (que solo puede exportar el componente en sí
// — el linter de react-refresh se queja si un archivo de componente también
// exporta funciones/constantes de valor).
//
// Distinto de shared/types.ts DatePrecision (mismo shape, mismo nombre,
// declaración propia a propósito): este es el precision elegible A MANO en
// el picker (nadie teclea "datetime"), el de shared/types.ts es el que
// puede llevar la fecha guardada en la DB (eventos que la app crea sola en
// vivo sí llevan hora). Coinciden en shape hoy porque ninguno de los dos
// picker in-app ofrece 'datetime', pero son conceptos distintos que no
// deben fundirse en un solo alias importado.
export type DatePrecision = 'year' | 'month' | 'day';

// isoDate va SIEMPRE completo (YYYY-MM-DD) — la parte que no pinta según la
// precisión (mes/día cuando precision es 'year', día cuando es 'month')
// simplemente se rellena a 01 y no se muestra ni se usa aguas abajo: el
// timestamp guardado en sessions/stateEvents es siempre completo, precision
// solo dice cuánto de ese timestamp es de fiar (mismo modelo que ya usan
// esas tablas — no es un formato nuevo, es lo mismo con otro envoltorio).
export type PrecisionDateValue = { precision: DatePrecision; isoDate: string };

/**
 * The value with another precision, keeping only what that precision says:
 * Year is stored on 1 January of that year and Month on the 1st of that
 * month (decision of 2026-12-02). Before, switching Day → Year kept the day
 * picked earlier, so a «2026» finish was stored on some July day and the
 * Journey put its hours in July. Day keeps the date as it is.
 */
export const withPrecision = (
  value: PrecisionDateValue,
  precision: DatePrecision,
): PrecisionDateValue => {
  const [year, month] = value.isoDate.split('-');
  if (precision === 'year') return { precision, isoDate: `${year}-01-01` };
  if (precision === 'month') return { precision, isoDate: `${year}-${month}-01` };
  return { precision, isoDate: value.isoDate };
};

export const toIsoDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

// isoDate va siempre en hora local a propósito (sin sufijo Z) — parsear como
// fecha+hora local evita el clásico desfase de un día que da
// `new Date('YYYY-MM-DD')` (eso lo interpreta como UTC medianoche y lo
// muestra un día antes en husos horarios negativos).
export const parseIsoDate = (isoDate: string): Date => new Date(`${isoDate}T00:00:00`);

// Compartido por cualquier picker de este tipo que quiera arrancar en HOY en
// vez de vacío (AddSpendPopover, y el de "cuándo lo compraste" en Add Game)
// — una función y no una constante calculada una vez, para que cada llamada
// recoja el día real en el momento en que se abre el formulario, no el que
// era cuando arrancó la app.
export const todayValue = (): PrecisionDateValue => ({
  precision: 'day',
  isoDate: toIsoDate(new Date()),
});

// Sin esto, react-day-picker arranca el desplegable de año en "hace 100
// años" por defecto (documentado, y comprobado en vivo: con hoy en 2026
// abría en 1926). El tope de arriba es HOY, no hoy+1: lo que se registra
// aquí (sesiones, gastos, cambios de estado) ya pasó, nunca es una fecha
// futura — mismo criterio en los tres pickers (día/mes/año, ver
// MonthGrid/YearGrid/YearDropdown).
//
// FUNCIONES y no constantes de módulo, por el mismo motivo que todayValue()
// justo aquí arriba: `new Date()` a nivel de módulo se congela al IMPORTAR,
// o sea al arrancar la app. Y Afterplay se queda abierta días (watcher, modo
// idle, modo TV): dejándola abierta el 31-ago, al registrar una partida el
// 1-sep de madrugada el día de HOY salía deshabilitado en el calendario y
// septiembre gris en la rejilla de meses, sin más salida que reiniciar; y
// cruzando el 1 de enero el año nuevo directamente no existía ni en la
// rejilla de años ni en el desplegable. Cada llamada mira el reloj real.
// El primer y el último día que puede querer decir una fecha con precisión,
// como texto YYYY-MM-DD (se comparan como texto: mismo orden que las fechas).
// "2023" va del 1 de enero al 31 de diciembre; "marzo de 2023", del 1 al 31
// (un 31 que no exista da igual: solo sirve de tope para comparar). La parte
// que la precisión no pinta se ignora, aunque el isoDate la lleve (filas
// guardadas antes del 2026-12-02, cuando cambiar de Day a Year conservaba el
// día de antes; ver withPrecision).
const earliestDay = (value: PrecisionDateValue): string => {
  const [year, month] = value.isoDate.split('-');
  if (value.precision === 'year') return `${year}-01-01`;
  if (value.precision === 'month') return `${year}-${month}-01`;
  return value.isoDate;
};
const latestDay = (value: PrecisionDateValue): string => {
  const [year, month] = value.isoDate.split('-');
  if (value.precision === 'year') return `${year}-12-31`;
  if (value.precision === 'month') return `${year}-${month}-31`;
  return value.isoDate;
};

// «Finished» antes que «Started» (ALT-15) solo cuando NO PUEDE ser de otra
// manera: el último día que puede querer decir el fin cae antes del primero
// que puede querer decir el inicio. "Started 2023" con "Finished March 2023"
// vale (marzo cae dentro de 2023); el mismo día, también.
export const finishedBeforeStarted = (
  started: PrecisionDateValue | null,
  finished: PrecisionDateValue | null,
): boolean => started !== null && finished !== null && latestDay(finished) < earliestDay(started);

export const today = (): Date => new Date();
export const currentYear = (): number => new Date().getFullYear();

// OJO con el React Compiler (electron.vite.config.ts): una llamada sin
// argumentos que cambien, como `today()` en el cuerpo de un componente, la
// guarda en su caché la PRIMERA vez que se pinta y la reutiliza en cada pintado
// siguiente. «Calcular en cada render» no basta: el calendario de un diálogo
// abierto al cruzar la medianoche seguía con el día de antes y el de hoy salía
// deshabilitado (ALT-25). El «hoy» de los selectores se lee al ABRIR el
// selector, en el manejador del evento (DateWithPrecisionPicker), y baja como
// dato a las rejillas.

// El primer año que se puede elegir en los tres selectores (día, mes y año) y
// en el desplegable de año (ALT-28: el de mes y el de año bajaban sin límite).
// 1970: el que ya tenían el calendario de días y el desplegable, y el origen
// del tiempo Unix con el que la base guarda estas fechas (milisegundos desde
// 1970 en eventos de estado y gastos). Lo que se registra aquí es cuándo se
// jugó o se compró un juego: nada de eso es anterior.
export const EARLIEST_YEAR = 1970;

// El valor de picker (fecha+precisión) de una fecha con precisión real de la
// DB ('datetime' incluido) — 'datetime' (eventos creados en vivo, con hora)
// cae a 'day' porque el picker no maneja horas. Compartido por los sitios
// que derivan un PrecisionDateValue de un ancla/entrada ya guardada
// (edit-game/types.ts anchorPickerValue, detail/HistoryList.tsx
// entryPickerValue).
//
// Un evento sin fecha ('unknown') abre el picker VACÍO: la fecha de la fila es
// solo un ancla, y proponerla como si fuera la buena la acabaría guardando.
export const toPickerValue = (
  date: Date,
  precision: StateEventDatePrecision,
): PrecisionDateValue | null =>
  precision === 'unknown'
    ? null
    : { precision: precision === 'datetime' ? 'day' : precision, isoDate: toIsoDate(date) };

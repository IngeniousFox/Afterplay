import { moneyProblem, parseDecimal } from '../add-game/fieldChecks';

// El problema del importe de «Add spend» y del editor de un gasto del
// historial, o null si vale. Vacío solo es problema al intentar guardar
// (`submitted`): antes el botón no hacía nada y no decía nada (BIB-H17). Hasta
// dos decimales y más de 0, con la misma regla que el alta
// (fieldChecks.moneyProblem): «0.001» se guardaba y entraba en el total
// (BIB-H18). El campo es de texto (decisión K): «12,50» llega con su coma y se
// lee con parseDecimal, el parser de todos los campos de número.
export const spendAmountProblem = (raw: string, submitted: boolean): string | null => {
  if (raw.trim() === '') return submitted ? 'Enter the amount, like 19.99.' : null;
  const problem = moneyProblem(raw);
  if (problem !== null) return problem;
  return (parseDecimal(raw) ?? 0) > 0 ? null : 'The amount has to be more than 0.';
};

/** El importe ya comprobado con spendAmountProblem, o null si no vale. */
export const spendAmountValue = (raw: string): number | null =>
  spendAmountProblem(raw, true) === null ? parseDecimal(raw) : null;

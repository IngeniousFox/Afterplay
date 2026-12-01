import { moneyProblem } from '../add-game/fieldChecks';

// El problema del importe de «Add spend», o null si vale (AddSpendPopover).
// Vacío solo es problema al intentar guardar (`submitted`): antes el botón no
// hacía nada y no decía nada (BIB-H17). Hasta dos decimales y más de 0, con la
// misma regla que el alta (fieldChecks.moneyProblem): «0.001» se guardaba y
// entraba en el total (BIB-H18). El campo es numérico: con Windows en español,
// «12,50» ya llega aquí como «12.5».
export const spendAmountProblem = (raw: string, submitted: boolean): string | null => {
  if (raw.trim() === '') return submitted ? 'Enter the amount, like 19.99.' : null;
  const problem = moneyProblem(raw);
  if (problem !== null) return problem;
  return Number(raw) > 0 ? null : 'The amount has to be more than 0.';
};

import { useFormContext, useWatch } from 'react-hook-form';
import { FieldProblem } from '../add-game/FieldProblem';
import { hoursProblem } from '../add-game/fieldChecks';
import { HOURS_PROBLEM_ID } from './types';
import type { EditGameFormValues } from './types';

// Las horas del playthrough que se edita (o del contenedor de un endless), con
// la misma comprobación que el alta (ALT-21): «-10» o «1e3» se dicen debajo de
// la fila y Edit game no guarda (EditGameModal).
export const HoursPlayedProblem = (): React.JSX.Element | null => {
  const { control } = useFormContext<EditGameFormValues>();
  const hoursPlayed = useWatch({ control, name: 'hoursPlayed' });
  return <FieldProblem id={HOURS_PROBLEM_ID} problem={hoursProblem(hoursPlayed)} />;
};

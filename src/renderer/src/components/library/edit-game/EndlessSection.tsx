import { History } from 'lucide-react';
import { Controller, useFormContext } from 'react-hook-form';
import { STATUS_META } from '../../../lib/gameStatus';
import { Dropdown } from '../add-game/Dropdown';
import { HoursPlayedField } from '../add-game/HoursPlayedField';
import { fieldLabelClass } from '../add-game/styles';
import { BLUE } from '../../../lib/colors';
import { HoursPlayedProblem } from './HoursPlayedProblem';
import { StatusCorrectsNote } from './StatusCorrectsNote';
import { hoursProblem } from '../add-game/fieldChecks';
import { editStatusOptions, HOURS_PROBLEM_ID } from './types';
import type { EditGameFormValues, EditStatusKey } from './types';

// Contrapartida de IterationSection para juegos ENDLESS: sin playthroughs
// discretos que editar, pero sí lo que Add Game ya dejaba registrar para
// endless — horas jugadas fuera de la app (manualTotalPlayed del playthrough
// contenedor) y su estado (Playing/Resting/Dropped). Antes esto era solo un
// aviso de "Tracked by sessions" sin campos; lo jugado por fuera no se podía
// tocar una vez creado el juego.
//
// `hasStatus`: si el playthrough contenedor YA tiene estado. Sin él, el
// dropdown ofrece (y arranca en) "Unplayed" en vez de inventarse un Resting.
export const EndlessSection = ({
  hasStatus,
  storedHours,
}: {
  hasStatus: boolean;
  /** Las horas guardadas en el contenedor, para el aviso de un valor viejo (V14-2). */
  storedHours: number | null;
}): React.JSX.Element => {
  const { control } = useFormContext<EditGameFormValues>();

  return (
    <div className="flex flex-col gap-3.5 rounded-md border border-border bg-bone/[0.02] p-3.5">
      <div className="flex items-center gap-1.75" style={{ color: BLUE }}>
        <History size={13} />
        <span className="text-micro font-semibold">Endless tracking</span>
      </div>
      <div className="rounded-sm bg-bone/[0.02] px-3 py-2 text-[12px] text-muted-foreground">
        No playthroughs — sessions add up on their own. Log hours you played outside the app and
        correct its status here.
      </div>

      <div className="flex items-end gap-2.5">
        <Controller
          control={control}
          name="hoursPlayed"
          render={({ field }) => (
            <HoursPlayedField
              {...field}
              aria-invalid={hoursProblem(field.value) !== null || undefined}
              aria-describedby={hoursProblem(field.value) !== null ? HOURS_PROBLEM_ID : undefined}
            />
          )}
        />
        <div className="flex-1">
          <div className={fieldLabelClass}>Status</div>
          <Controller
            control={control}
            name="status"
            render={({ field }) => (
              <Dropdown<EditStatusKey>
                value={field.value}
                options={editStatusOptions(true, hasStatus)}
                onChange={field.onChange}
                renderOption={(option) => {
                  const meta = STATUS_META[option];
                  return (
                    <span className="flex items-center gap-2" style={{ color: meta.color }}>
                      <meta.Icon size={14} />
                      <span>{meta.label}</span>
                    </span>
                  );
                }}
              />
            )}
          />
        </div>
      </div>
      <HoursPlayedProblem storedHours={storedHours} />
      <StatusCorrectsNote />
    </div>
  );
};

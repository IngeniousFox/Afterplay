import { useId } from 'react';
import { STATUS_META } from '../../../lib/gameStatus';
import type { PastStatusKey } from '../../../lib/gameStatus';
import { DateWithPrecisionPicker } from './DateWithPrecisionPicker';
import { Dropdown } from './Dropdown';
import { FieldProblem } from './FieldProblem';
import { hoursProblem } from './fieldChecks';
import { HoursPlayedField } from './HoursPlayedField';
import { finishedBeforeStarted, parseIsoDate } from './precisionDate';
import type { PrecisionDateValue } from './precisionDate';
import { fieldLabelClass } from './styles';

type PlaythroughDatesHoursStatusProps = {
  started: PrecisionDateValue | null;
  onStartedChange: (value: PrecisionDateValue | null) => void;
  finished: PrecisionDateValue | null;
  onFinishedChange: (value: PrecisionDateValue | null) => void;
  hoursPlayed: string;
  onHoursPlayedChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  status: PastStatusKey;
  // Con «Playing», quien lo recibe borra también la fecha de fin, en el mismo
  // cambio (ver arriba).
  onStatusChange: (value: PastStatusKey) => void;
  statusOptions: PastStatusKey[];
  statusOpenDirection?: 'up' | 'down';
  // PlayedBeforePanel oculta SOLO la fila de fechas para un juego endless
  // (Hours+Status se sigue pidiendo igual) — Hours/Status no dependen de
  // esto, por eso es un prop aparte y no una condición interna del bloque.
  showDates?: boolean;
};

// Bloque Started/Finished + Hours + Status, compartido por PlayedBeforePanel
// (el primer playthrough de Add Game) y ManualPlaythroughsField (sus
// playthroughs extra) — mismo layout, mismos componentes, misma regla de
// "sigues jugándolo -> sin fecha de fin que anotar". Elegir "Playing" limpia
// `finished`, pero eso lo hace QUIEN guarda el estado, en el mismo cambio
// (withStatusChoice en handleSave.ts): antes este bloque llamaba a
// onStatusChange y luego a onFinishedChange(null), y en una tarjeta de
// playthrough extra los dos partían de la misma copia vieja de la tarjeta —
// el segundo pisaba al primero y «Playing» volvía al estado de antes.
// EditGameModal (IterationSection) NO usa este bloque: su modo "+ Add
// manual" enseña Finished siempre sin ocultarlo por estado y pinta el
// dropdown de estado con su propio renderOption — comportamiento propio,
// no una duplicación de este componente.
export const PlaythroughDatesHoursStatus = ({
  started,
  onStartedChange,
  finished,
  onFinishedChange,
  hoursPlayed,
  onHoursPlayedChange,
  status,
  onStatusChange,
  statusOptions,
  statusOpenDirection,
  showDates = true,
}: PlaythroughDatesHoursStatusProps): React.JSX.Element => {
  // Sigues jugándolo ahora mismo = todavía no lo has "dejado", no hay fecha
  // de fin que anotar (a diferencia de on_hold/dropped/beaten, que sí marcan
  // un punto donde se dejó de jugar).
  const isOngoing = status === 'playing';
  // Un fin antes del inicio se dice aquí mismo, junto a las fechas, y el alta
  // no se guarda hasta corregirlo (ALT-15; el bloqueo lo pone AddGameModal).
  const datesOutOfOrder = showDates && !isOngoing && finishedBeforeStarted(started, finished);
  // Unas horas que no son una cifra se dicen aquí, y el alta no se guarda
  // (ALT-21; el bloqueo lo pone AddGameModal).
  const hoursError = hoursProblem(hoursPlayed);
  const hoursErrorId = useId();
  const datesErrorId = useId();

  return (
    <>
      {showDates && (
        <div className="flex gap-2.5">
          <DateWithPrecisionPicker label="Started" value={started} onChange={onStartedChange} />
          {!isOngoing && (
            <DateWithPrecisionPicker
              label="Finished / left"
              value={finished}
              onChange={onFinishedChange}
              defaultMonth={started ? parseIsoDate(started.isoDate) : undefined}
              invalid={datesOutOfOrder}
              describedBy={datesErrorId}
            />
          )}
        </div>
      )}
      {datesOutOfOrder && (
        <p id={datesErrorId} role="alert" className="-mt-1 text-[12px] text-destructive">
          “Finished / left” can’t be before “Started”.
        </p>
      )}

      <div className="flex items-end gap-2.5">
        <HoursPlayedField
          value={hoursPlayed}
          onChange={onHoursPlayedChange}
          aria-invalid={hoursError !== null || undefined}
          aria-describedby={hoursError !== null ? hoursErrorId : undefined}
        />
        <div className="flex-1">
          <div className={fieldLabelClass}>Status</div>
          <Dropdown<PastStatusKey>
            value={status}
            options={statusOptions}
            onChange={onStatusChange}
            openDirection={statusOpenDirection}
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
        </div>
      </div>
      <FieldProblem id={hoursErrorId} problem={hoursError} />
    </>
  );
};

import { Plus } from 'lucide-react';
import { useId, useState } from 'react';
import type { SpendEvent } from '../../../../../shared/types';
import { useAddSpend } from '../../../hooks/spend';
import { accentGradientStyle, floatingPanelClass } from '../../../lib/styles';
import { DateWithPrecisionPicker } from '../add-game/DateWithPrecisionPicker';
import { FieldProblem } from '../add-game/FieldProblem';
import { MoneyAmountField } from '../add-game/MoneyAmountField';
import type { PrecisionDateValue } from '../add-game/precisionDate';
import { parseIsoDate, todayValue } from '../add-game/precisionDate';
import { SegmentedButtonGroup } from '../add-game/SegmentedButtonGroup';
import { fieldLabelClass, textInputClass, textInputFocusClass } from '../add-game/styles';
import { Popover, PopoverContent, PopoverTrigger } from '../../ui/popover';
import { spendAmountProblem, spendAmountValue } from './spendChecks';
import type { GameId } from '../../../../../shared/entityIds';

type AddSpendPopoverProps = {
  gameId: GameId;
  // La clase del botón que lo abre: la cabecera lo pinta a dos tamaños.
  triggerClassName: string;
  // Otro disparador (la cifra «Spent» del Overview); su nombre accesible sigue
  // siendo «Add spend».
  trigger?: React.ReactNode;
};

const TYPE_OPTIONS: { value: SpendEvent['type']; label: string }[] = [
  { value: 'purchase', label: 'Purchase' },
  { value: 'ingame_spend', label: 'In-game spend' },
];

// Botón "Añadir gasto" de la barra de acciones (SPEC 4.5) — popover con un
// formulario pequeño e independiente del playthrough: tipo, cantidad, fecha
// con precisión, nota libre. Crea un spendEvent suelto colgando del juego.
export const AddSpendPopover = ({
  gameId,
  triggerClassName,
  trigger,
}: AddSpendPopoverProps): React.JSX.Element => {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<SpendEvent['type']>('purchase');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState<PrecisionDateValue | null>(todayValue());
  const [note, setNote] = useState('');
  const addSpend = useAddSpend();
  // Lo que falta o está mal se dice junto a su campo (BIB-H17, BIB-H18). Un
  // formato que no vale se dice al escribirlo; un campo vacío, al pulsar «Add
  // spend» (antes el botón no hacía nada y no decía nada).
  const [attempted, setAttempted] = useState(false);
  const amountProblemId = useId();
  const dateProblemId = useId();
  const amountProblem = spendAmountProblem(amount, attempted);
  const dateProblem = attempted && !date ? 'Pick the date of the spend.' : null;

  const reset = (): void => {
    setType('purchase');
    setAmount('');
    setDate(todayValue());
    setNote('');
    setAttempted(false);
    addSpend.reset();
  };

  const handleSubmit = async (): Promise<void> => {
    setAttempted(true);
    // Con punto o coma decimal (decisión K): el campo es de texto y un
    // Number(«12,50») daba NaN.
    const parsedAmount = spendAmountValue(amount);
    if (!date || parsedAmount === null) return;

    await addSpend.mutateAsync({
      gameId,
      type,
      amount: parsedAmount,
      occurredAt: parseIsoDate(date.isoDate),
      datePrecision: date.precision,
      note: note.trim() || null,
    });

    reset();
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
        // El «hoy» se lee al ABRIR, en el manejador (como los selectores de
        // fecha, precisionDate.ts): el popover vive montado mientras la ficha
        // está abierta y el día de su primer pintado se quedaba viejo al
        // cruzar la medianoche.
        else setDate(todayValue());
      }}
    >
      <PopoverTrigger className={triggerClassName}>
        {trigger ?? (
          <>
            <Plus size={16} />
            Add spend
          </>
        )}
      </PopoverTrigger>
      <PopoverContent className={`w-80 ${floatingPanelClass} p-4`}>
        <div className="flex flex-col gap-3.5">
          <div>
            <div className={fieldLabelClass}>Type</div>
            <SegmentedButtonGroup value={type} options={TYPE_OPTIONS} onChange={setType} />
          </div>

          <div className="flex flex-col gap-2">
            <MoneyAmountField
              label="Amount (€)"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              aria-invalid={amountProblem !== null || undefined}
              aria-describedby={amountProblem !== null ? amountProblemId : undefined}
            />
            <FieldProblem id={amountProblemId} problem={amountProblem} />
          </div>

          <div className="flex flex-col gap-2">
            <DateWithPrecisionPicker label="Date" value={date} onChange={setDate} />
            <FieldProblem id={dateProblemId} problem={dateProblem} />
          </div>

          <div>
            <div className={fieldLabelClass}>Note · optional</div>
            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="e.g. Winter sale, season pass…"
              aria-label="Note"
              className={`${textInputClass} ${textInputFocusClass}`}
            />
          </div>

          {addSpend.isError && (
            <div className="text-[12px] text-destructive">
              Couldn&apos;t add the spend — {addSpend.error.message}
            </div>
          )}

          <button
            type="button"
            onClick={handleSubmit}
            disabled={addSpend.isPending}
            className="rounded-sm px-4 py-2.25 text-[13px] font-semibold transition-[background-color,filter,transform,scale] duration-150 enabled:hover:brightness-110 enabled:active:scale-[.97] motion-reduce:enabled:active:scale-100 outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor disabled:cursor-not-allowed disabled:opacity-60"
            style={accentGradientStyle}
          >
            {addSpend.isPending ? 'Adding…' : 'Add spend'}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
};

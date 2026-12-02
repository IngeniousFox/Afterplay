import { Check } from 'lucide-react';
import { useRef, useState } from 'react';
import type { GameDetail } from '../../../../../shared/types';
import { useCreateIteration } from '../../../hooks/iterations';
import { useAddStateEvent } from '../../../hooks/stateEvents';
import { useDayNow } from '../../../hooks/useDayNow';
import { celebrate } from '../../fx/sparks';
import { pressClass } from '../../fx/press';
import { cn } from '@/lib/utils';
import { daysBetween, humanizeSpan } from '../../../lib/dateMath';
import {
  ENDLESS_STATUS_OPTIONS,
  getGameStatusMeta,
  NORMAL_STATUS_OPTIONS,
  STATE_TO_STATUS_KEY,
  STATUS_META,
} from '../../../lib/gameStatus';
import type { PastStatusKey } from '../../../lib/gameStatus';
import { SectionLabel } from './SectionLabel';
import { alreadyStatusTip } from './statusScope';
import { applyStatusChange } from '../../../lib/statusChange';
import { offerStatusUndo } from '../../../lib/statusUndo';
import { accentGradientStyle } from '../../../lib/styles';
import { StatusIcon } from '../../StatusIcon';
import { Dropdown } from '../add-game/Dropdown';
import { Tip } from '../../ui/tip';
import { focusRingInset, primaryButtonClass, secondaryButtonClass } from '../../shell/controls';

type StatusCardProps = {
  game: GameDetail;
  // El formulario solo (sin título ni marco), el que abre el control de estado
  // de la cabecera y del panel. `onSaved` avisa tras guardar y `onCancel` al
  // cancelar (con el botón o con Esc).
  bare?: boolean;
  onSaved?: () => void;
  onCancel?: () => void;
};

const STATUS_ITEM_LABEL: Record<PastStatusKey, string> = {
  playing: 'Mark as Playing',
  beaten: 'Mark as Beaten',
  dropped: 'Drop',
  on_hold: 'Put on Hold',
  resting: 'Rest',
};

// SPEC 10.7 — columna Status: estado actual + dropdown para elegir el
// siguiente + nota libre + "Save status". Cada guardado añade un stateEvent
// nuevo (append-only, SPEC 4.5) — nunca sobrescribe el anterior. Rediseño:
// el estado actual manda visualmente (banner con el color del propio estado
// y desde cuándo lo llevas) y el formulario de cambio queda por debajo.
export const StatusCard = ({
  game,
  bare = false,
  onSaved,
  onCancel,
}: StatusCardProps): React.JSX.Element => {
  const options = game.endless ? ENDLESS_STATUS_OPTIONS : NORMAL_STATUS_OPTIONS;
  const currentKey = game.currentState ? STATE_TO_STATUS_KEY[game.currentState] : null;
  // Nada destructivo elegido de antemano (BIB-H24): un juego sin estado (o con
  // uno que este control no ofrece) abre SIN elección, y guardar espera a que
  // se elija una. Antes se elegía la primera opción, «Mark as Beaten», y un
  // «Save status» sin tocar nada daba por terminado un juego sin jugar.
  const initial: PastStatusKey | null =
    currentKey && (options as string[]).includes(currentKey) ? (currentKey as PastStatusKey) : null;
  const [pending, setPending] = useState<PastStatusKey | null>(initial);
  const [note, setNote] = useState('');
  const saveButtonRef = useRef<HTMLButtonElement>(null);
  const addIteration = useCreateIteration();
  const addStateEvent = useAddStateEvent();
  const status = getGameStatusMeta(game.currentState);
  const isSaving = addIteration.isPending || addStateEvent.isPending;
  // Sin esto, un fallo en cualquiera de las dos mutaciones dejaba el botón
  // volviendo a "Save status" como si nada — idéntico a no haber pulsado
  // nada — y el cambio de estado (con su nota) se perdía en silencio. Es el
  // control principal de la pantalla más visitada de la app.
  const saveError = addIteration.error ?? addStateEvent.error ?? null;
  // «for 3 days»: cuenta días de calendario y cambia a medianoche (REL-H1).
  const today = new Date(useDayNow('calendar'));

  // Desde cuándo el juego está en este estado — el evento real más reciente
  // ('plan_to_play' no cuenta: es intención, no estado de juego, mismo
  // criterio que el resto de la app). Un juego sin eventos es Unplayed y no
  // tiene "desde cuándo".
  const since = game.stateHistory
    .filter((event) => event.type !== 'plan_to_play')
    .reduce<Date | null>(
      (latest, event) =>
        latest === null || event.occurredAt.getTime() > latest.getTime()
          ? event.occurredAt
          : latest,
      null,
    );

  // SPEC 4.5 — guardar el mismo estado que ya está activo, sin nota, no
  // cambia nada de verdad: sería un evento duplicado en el log solo por
  // volver a pulsar Save (el bug reportado: "Playing" varias veces
  // seguidas). Con una nota SÍ tiene sentido (progreso: "Playing — cap. 5").
  const isNoOp = pending === currentKey && !note.trim();
  // Sin elección todavía: no hay nada que guardar.
  const nothingPicked = pending === null;

  const handleSave = async (): Promise<void> => {
    if (isNoOp || pending === null) return;

    try {
      // El flujo entero (qué playthrough, el `started` de uno nuevo) vive en
      // lib/statusChange.ts: Home cambia el estado exactamente igual.
      const created = await applyStatusChange(game, pending, note.trim() || null, {
        addIteration,
        addStateEvent,
      });
      // REC-H5: un estado puesto sin querer se deshace desde el aviso, como en
      // Home y en el aviso de cierre de sesión.
      offerStatusUndo({
        title: game.title,
        nowLabel: STATUS_META[pending].label,
        wasLabel: status.label,
        created,
      });
    } catch (error) {
      console.error('[status] fallo guardando el cambio de estado:', error);
      return;
    }
    setNote('');

    // Solo al COMPLETAR, y solo después de que el guardado haya ido bien: si
    // saltara antes se estaría celebrando algo que puede fallar. Que se
    // dispare también al re-marcar un juego ya completado (para añadirle una
    // nota) es a propósito — sigue siendo un juego terminado.
    // Chispas de fósforo (fx/sparks) saliendo del propio botón; con reduced
    // motion, un destello de luz que se funde.
    if (pending === 'beaten') celebrate('beaten', { origin: saveButtonRef.current });
    onSaved?.();
  };

  const sinceText = since ? `for ${humanizeSpan(daysBetween(since, today))}` : 'Never played yet';
  const resetTo = (): void => {
    setPending(initial);
    setNote('');
    addIteration.reset();
    addStateEvent.reset();
  };

  // El formulario de la cabecera y del panel del Overview: una lista de
  // estados para elegir, la nota opcional, Save y Cancel. Esc cancela.
  if (bare) {
    return (
      <div
        data-status-form
        className="flex flex-col gap-2.5"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            resetTo();
            onCancel?.();
          }
        }}
      >
        <p className="text-small text-dust">
          Now{' '}
          <b className="font-semibold" style={{ color: status.color }}>
            {status.label}
          </b>
          , {sinceText.toLowerCase()}
        </p>
        <div role="radiogroup" aria-label="New status" className="flex flex-col gap-px">
          {options.map((option) => {
            const meta = STATUS_META[option];
            const picked = pending === option;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={picked}
                onClick={() => setPending(option)}
                className={cn(
                  'flex h-9 items-center gap-2.5 rounded-sm px-2.5 text-left text-body text-bone transition-colors duration-150',
                  'hover:bg-bone/[0.06]',
                  picked && 'bg-bone/[0.08] font-semibold',
                  focusRingInset,
                )}
              >
                <StatusIcon meta={meta} size={14} />
                <span className="min-w-0 flex-1">{STATUS_ITEM_LABEL[option]}</span>
                {option === currentKey && <span className="text-micro text-dust">now</span>}
                {picked && <Check aria-hidden size={14} className="flex-none text-phosphor" />}
              </button>
            );
          })}
        </div>
        <input
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Add a note (e.g. Chapter 3)…"
          aria-label="Status note"
          className="h-9 w-full rounded-sm border border-edge bg-inset px-3 text-[13px] text-foreground outline-hidden transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground focus:border-phosphor focus:shadow-focus-field"
        />
        {/* La pista va en su propia línea, encima de los botones: al lado
            quedaba en una columna estrecha y se partía en tres líneas. */}
        {nothingPicked && (
          <p data-status-hint className="-mb-1 text-small text-dust">
            Pick the new status to save it.
          </p>
        )}
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              resetTo();
              onCancel?.();
            }}
            className={cn(secondaryButtonClass, 'h-9 px-3.5 text-body')}
          >
            Cancel
          </button>
          <Tip label={isNoOp && pending !== null ? alreadyStatusTip(pending) : undefined}>
            <span className={cn('inline-flex', isNoOp && 'cursor-not-allowed')}>
              <button
                ref={saveButtonRef}
                type="button"
                onClick={handleSave}
                disabled={isSaving || isNoOp || nothingPicked}
                className={cn(
                  primaryButtonClass,
                  'h-9 px-4 text-body disabled:pointer-events-none disabled:opacity-60',
                  pressClass,
                )}
              >
                <Check size={15} />
                {isSaving ? 'Saving…' : 'Save status'}
              </button>
            </span>
          </Tip>
        </div>
        {saveError && (
          <div className="text-micro text-destructive">
            Couldn&apos;t save — {saveError.message}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <SectionLabel className="mb-3.25">Status</SectionLabel>
      {/* Sin overflow-hidden en la card: recortaba el panel del dropdown de
          "change status" cuando se despliega hacia abajo saliéndose de ella.
          El redondeo del degradado se consigue redondeando el propio banner
          (rounded-t), no la card entera. */}
      <div className={bare ? '' : 'rounded-md border border-border bg-card'}>
        {/* Banner del estado actual: el color del propio estado como
            degradado de fondo, para que la respuesta a "¿cómo va este
            juego?" se lea antes de leer nada. rounded-t-[7px] = 8px (rounded-md) de la
            card menos el borde de 1px, para que el degradado no asome por las
            esquinas. */}
        <div
          className="flex items-center gap-3.5 rounded-t-[7px] px-4.5 py-4"
          style={{
            background: `linear-gradient(135deg, ${status.color}1f, ${status.color}08 60%, transparent)`,
            borderBottom: `1px solid ${status.color}1f`,
          }}
        >
          <div
            className="flex h-12 w-12 flex-none items-center justify-center rounded-md"
            style={{ background: `${status.color}24`, border: `1px solid ${status.color}3d` }}
          >
            <StatusIcon meta={status} size={22} />
          </div>
          <div className="min-w-0">
            <div className="text-[19px] font-extrabold" style={{ color: status.color }}>
              {status.label}
            </div>
            <div className="mt-0.25 text-[12px] text-muted-foreground">
              {since ? `for ${humanizeSpan(daysBetween(since, today))}` : 'Never played yet'}
            </div>
          </div>
        </div>

        <div className="px-4.5 py-4">
          <div className="mb-2 text-micro font-semibold text-muted-foreground">Change status</div>
          <Dropdown
            value={pending}
            placeholder="Choose the new status"
            options={options}
            onChange={setPending}
            renderOption={(option) => {
              const meta = STATUS_META[option];
              return (
                <span className="flex items-center gap-1.5">
                  <StatusIcon meta={meta} size={13} />
                  {STATUS_ITEM_LABEL[option]}
                </span>
              );
            }}
          />

          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Add a note (e.g. Chapter 3)…"
            aria-label="Status note"
            className="mt-2.5 w-full rounded-sm border border-edge bg-inset px-3.25 py-2.5 text-[13px] text-foreground outline-hidden transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground focus:border-phosphor focus:shadow-focus-field"
          />

          {/* Deshabilitado, el botón no recibe el ratón: el porqué va en el
              tooltip de un span que lo envuelve y sí lo recibe. */}
          <Tip label={isNoOp && pending !== null ? alreadyStatusTip(pending) : undefined}>
            <span className={cn('mt-2.5 block', isNoOp && 'cursor-not-allowed')}>
              <button
                ref={saveButtonRef}
                type="button"
                onClick={handleSave}
                disabled={isSaving || isNoOp || nothingPicked}
                className={cn(
                  'flex w-full items-center justify-center gap-2 rounded-sm py-2.75 text-[13.5px] font-bold disabled:pointer-events-none disabled:opacity-60',
                  pressClass,
                )}
                style={accentGradientStyle}
              >
                <Check size={16} />
                <span>{isSaving ? 'Saving…' : 'Save status'}</span>
              </button>
            </span>
          </Tip>

          {saveError && (
            <div className="mt-2 text-micro text-destructive">
              Couldn&apos;t save — {saveError.message}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

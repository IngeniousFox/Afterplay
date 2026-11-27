import { Check } from 'lucide-react';
import { useRef, useState } from 'react';
import type { GameDetail } from '../../../../../shared/types';
import { useCreateIteration } from '../../../hooks/iterations';
import { useAddStateEvent } from '../../../hooks/stateEvents';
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
import { applyStatusChange } from '../../../lib/statusChange';
import { accentGradientStyle } from '../../../lib/styles';
import { StatusIcon } from '../../StatusIcon';
import { Dropdown } from '../add-game/Dropdown';
import { Tip } from '../../ui/tip';
import { primaryButtonClass, secondaryButtonClass, textLinkClass } from '../../shell/controls';

type StatusCardProps = {
  game: GameDetail;
  // Dentro del bloque «Playthrough» del Overview: sin título ni marco propio
  // (el bloque ya es la tarjeta). `onSaved` avisa tras guardar.
  bare?: boolean;
  onSaved?: () => void;
};

const STATUS_ITEM_LABEL: Record<PastStatusKey, string> = {
  playing: 'Mark as Playing',
  beaten: 'Mark as Completed',
  dropped: 'Drop',
  on_hold: 'Put on Hold',
  resting: 'Rest',
};

// SPEC 10.7 — columna Status: estado actual + dropdown para elegir el
// siguiente + nota libre + "Save status". Cada guardado añade un stateEvent
// nuevo (append-only, SPEC 4.5) — nunca sobrescribe el anterior. Rediseño:
// el estado actual manda visualmente (banner con el color del propio estado
// y desde cuándo lo llevas) y el formulario de cambio queda por debajo.
export const StatusCard = ({ game, bare = false, onSaved }: StatusCardProps): React.JSX.Element => {
  const options = game.endless ? ENDLESS_STATUS_OPTIONS : NORMAL_STATUS_OPTIONS;
  const currentKey = game.currentState ? STATE_TO_STATUS_KEY[game.currentState] : null;
  const initial: PastStatusKey =
    currentKey && (options as string[]).includes(currentKey)
      ? (currentKey as PastStatusKey)
      : options[0];
  const [pending, setPending] = useState<PastStatusKey>(initial);
  const [note, setNote] = useState('');
  // Anotar el estado de ahora sin cambiarlo («Playing: chapter 5»).
  const [noteOpen, setNoteOpen] = useState(false);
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

  const handleSave = async (): Promise<void> => {
    if (isNoOp) return;

    try {
      // El flujo entero (qué playthrough, el `started` de uno nuevo) vive en
      // lib/statusChange.ts: Home cambia el estado exactamente igual.
      await applyStatusChange(game, pending, note.trim() || null, { addIteration, addStateEvent });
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
    setNoteOpen(false);
    onSaved?.();
  };

  const sinceText = since
    ? `for ${humanizeSpan(daysBetween(since, new Date()))}`
    : 'Never played yet';
  const resetTo = (): void => {
    setPending(initial);
    setNote('');
    setNoteOpen(false);
    addIteration.reset();
    addStateEvent.reset();
  };

  // En el bloque «Playthrough» del Overview: compacto y a la vista. Una fila
  // con el estado y, al lado, el desplegable; la nota y Save solo aparecen
  // cuando se elige otro estado (o se pide anotar el mismo), y se van al
  // guardar o al cancelar. Esc cancela.
  if (bare) {
    const open = pending !== currentKey || noteOpen;
    return (
      <div data-status-form className="px-4.5 pt-1 pb-3.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex min-w-0 items-center gap-2">
            <StatusIcon meta={status} size={16} />
            <span className="text-[16px] font-extrabold" style={{ color: status.color }}>
              {status.label}
            </span>
            <span className="text-small text-dust">{sinceText}</span>
          </span>
          <div className="ml-auto w-full max-w-[230px] min-w-[180px]">
            <Dropdown
              value={pending}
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
          </div>
        </div>
        {open ? (
          <div
            className="mt-2.5 flex flex-wrap items-center gap-2"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                resetTo();
              }
            }}
          >
            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Add a note (e.g. Chapter 3)…"
              aria-label="Status note"
              className="h-9 min-w-[180px] flex-1 rounded-sm border border-edge bg-inset px-3 text-[13px] text-foreground outline-hidden transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground focus:border-phosphor focus:shadow-focus-field"
            />
            <Tip
              label={
                isNoOp
                  ? 'Already ' +
                    STATUS_ITEM_LABEL[pending].toLowerCase() +
                    ' — add a note to log it again'
                  : undefined
              }
            >
              <span className={cn('inline-flex', isNoOp && 'cursor-not-allowed')}>
                <button
                  ref={saveButtonRef}
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving || isNoOp}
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
            <button
              type="button"
              onClick={resetTo}
              className={cn(secondaryButtonClass, 'h-9 px-3.5 text-body')}
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setNoteOpen(true)}
            className={cn(textLinkClass, 'mt-1 inline-flex min-h-9 items-center')}
          >
            Add a note to this status
          </button>
        )}
        {saveError && (
          <div className="mt-2 text-micro text-destructive">
            Couldn&apos;t save — {saveError.message}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      {!bare && <SectionLabel className="mb-3.25">Status</SectionLabel>}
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
              {since ? `for ${humanizeSpan(daysBetween(since, new Date()))}` : 'Never played yet'}
            </div>
          </div>
        </div>

        <div className="px-4.5 py-4">
          <div className="mb-2 text-micro font-semibold text-muted-foreground">Change status</div>
          <Dropdown
            value={pending}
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
          <Tip
            label={
              isNoOp
                ? 'Already ' +
                  STATUS_ITEM_LABEL[pending].toLowerCase() +
                  ' — add a note to log it again'
                : undefined
            }
          >
            <span className={cn('mt-2.5 block', isNoOp && 'cursor-not-allowed')}>
              <button
                ref={saveButtonRef}
                type="button"
                onClick={handleSave}
                disabled={isSaving || isNoOp}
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

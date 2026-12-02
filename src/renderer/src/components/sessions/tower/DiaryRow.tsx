import {
  Flame,
  Gamepad2,
  NotebookPen,
  PencilLine,
  Timer,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { TimeFormat } from '../../../../../shared/dateTypes';
import type { AchievementId, SessionId } from '../../../../../shared/entityIds';
import { useHeldSessionDeletes } from '../../../lib/heldSessionDeletes';
import { mostlyOnController } from '../../../../../shared/domain/insights/controllerShare';
import type { Moment } from '../../../../../shared/memory/moments';
import type { Session } from '../../../../../shared/types';
import { useSessionDevice } from '../../../hooks/sessionDevice';
import { useLiveTimer } from '../../../hooks/useLiveTimer';
import { useNow } from '../../../hooks/useNow';
import { formatElapsed } from '../../../lib/format';
import { celebrate } from '../../fx/sparks';
import { focusRing, iconButtonClass } from '../../shell/controls';
import { Tip, TipBody } from '../../ui/tip';
import { SessionAchievements, type SessionAchievementEntry } from '../SessionAchievements';
import { SessionNote } from '../SessionNote';
import { LightCover } from './LightCover';
import { momentBadge } from './towerKit';
import type { TowerLight } from './towerModel';
import { clockOf, clockSpan, remoteOpenWords, shortDuration } from './towerWords';

// UNA FILA DEL DIARIO (pestaña Sessions) y de la tabla de sesiones de un juego:
// lo que pasó y, a la derecha y SIEMPRE a la vista, sus dos acciones como
// botones de icono (la nota y la papelera), apagados en reposo y encendidos al
// pasar o al enfocar, cada uno con su tooltip y 36 px de diana. Nada se
// alcanza solo pasando el ratón ni eligiendo antes otra cosa.

// Lo que tarda la fila en llegar a la vista al aterrizar desde el aviso de
// cierre antes de medir de dónde salen las chispas.
const RECORD_SPARKS_DELAY_MS = 500;

// UN RÉCORD NUEVO (como en el historial de siempre): la llama «Longest» es la
// señal; las chispas salen de ella solo cuando el récord es noticia (la sesión
// acaba de cerrarse con la ficha abierta, o se aterriza en ella desde el aviso).
const useRecordSparks = (
  isRecord: boolean,
  landing: boolean,
  isLive: boolean,
): React.RefObject<HTMLSpanElement | null> => {
  const markRef = useRef<HTMLSpanElement>(null);
  const wasLive = useRef(isLive);
  const fired = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const justClosed = wasLive.current && !isLive;
    wasLive.current = isLive;
    if (!isRecord || fired.current || !(justClosed || landing)) return;
    fired.current = true;
    timer.current = setTimeout(
      () => celebrate('record', { origin: markRef.current }),
      landing ? RECORD_SPARKS_DELAY_MS : 0,
    );
  }, [isRecord, landing, isLive]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return markRef;
};

const LiveTime = ({ since }: { since: number }): React.JSX.Element => {
  const seconds = useLiveTimer(new Date(since));
  return <>{formatElapsed(seconds)}</>;
};

/** Los dos botones de la derecha: la nota y la papelera. */
export const RowActions = ({
  hasNote,
  live,
  onNote,
  onDelete,
}: {
  hasNote: boolean;
  live: boolean;
  onNote: (() => void) | null;
  onDelete: (() => void) | null;
}): React.JSX.Element => (
  <span className="flex flex-none items-start gap-0.5" data-row-actions>
    <Tip label={hasNote ? 'Edit note' : 'Add a note'}>
      <button
        type="button"
        onClick={onNote ?? undefined}
        disabled={!onNote}
        aria-label={hasNote ? 'Edit note' : 'Add a note'}
        className={cn(
          iconButtonClass,
          'size-9 text-dust/70 group-hover/row:text-dust hover:text-phosphor focus-visible:text-phosphor',
        )}
      >
        <NotebookPen aria-hidden size={16} />
      </button>
    </Tip>
    <Tip label={live ? 'A session in progress cannot be deleted' : 'Delete session'}>
      {/* En marcha no se puede borrar, y la razón no puede vivir solo en un
          tooltip de un botón deshabilitado, que no recibe el ratón ni el foco
          (SES-H9): el botón queda enfocable con aria-disabled, su tooltip lo
          dice, y la fila lo dice con texto (`marks`). */}
      <button
        type="button"
        onClick={live ? undefined : (onDelete ?? undefined)}
        disabled={!live && !onDelete}
        aria-disabled={live || undefined}
        aria-label={live ? 'Delete session, not while it is in progress' : 'Delete session'}
        className={cn(
          iconButtonClass,
          live
            ? 'size-9 cursor-not-allowed text-dust/35'
            : 'size-9 text-dust/70 group-hover/row:text-dust hover:bg-live/10 hover:text-live focus-visible:text-live',
        )}
      >
        <Trash2 aria-hidden size={16} />
      </button>
    </Tip>
  </span>
);

const markClass = 'inline-flex items-center gap-1';

/** Lo que una fila necesita de una sesión (la de la ficha o la del diario). */
export type LineSession = Pick<
  Session,
  | 'id'
  | 'note'
  | 'deviceId'
  | 'startedAt'
  | 'endedAt'
  | 'lastHeartbeatAt'
  | 'isManual'
  | 'closedBy'
  | 'controllerSec'
  | 'durationSec'
>;

export type DiaryRowProps = {
  light: TowerLight;
  /** El detalle (nota, dispositivo, cierre…); mientras llega, solo lo de la luz. */
  session: LineSession | null;
  timeFormat: TimeFormat;
  /** En el diario se ve el juego; en la tabla de un juego, el día. */
  showGame: boolean;
  title: string;
  coverUrl: string | null;
  color: string;
  /** La etiqueta del día en la tabla de un juego («Wed 19»); en el diario, nada. */
  dayLabel?: string;
  moments: readonly Moment[];
  achievements: SessionAchievementEntry[];
  /** La más larga del juego (la llama «Longest»), y si se llega a ella desde el aviso. */
  isRecord?: boolean;
  landing?: boolean;
  highlighted?: boolean;
  onOpenGame?: () => void;
  onOpenAchievement?: (achievementId: AchievementId) => void;
  onDelete?: () => void;
  /** Al pasar por la fila, su piso se marca en el edificio. */
  onHover?: (hovering: boolean) => void;
};

/**
 * Una sesión con todo lo suyo y sus acciones a la derecha. Una cuyo borrado
 * está retenido (el aviso con «Undo», REC-H5) no se pinta.
 */
export const DiaryRow = (props: DiaryRowProps): React.JSX.Element | null => {
  const held = useHeldSessionDeletes();
  if (held.has(props.light.id as SessionId)) return null;
  return <DiaryRowBody {...props} />;
};

const DiaryRowBody = ({
  light,
  session,
  timeFormat,
  showGame,
  title,
  coverUrl,
  color,
  dayLabel,
  moments,
  achievements,
  isRecord = false,
  landing = false,
  highlighted = false,
  onOpenGame,
  onOpenAchievement,
  onDelete,
  onHover,
}: DiaryRowProps): React.JSX.Element => {
  const [editing, setEditing] = useState(false);
  const device = useSessionDevice(
    session ?? {
      deviceId: light.deviceId,
      startedAt: new Date(light.start),
      endedAt: light.live ? null : new Date(light.end),
      lastHeartbeatAt: null,
      isManual: light.manual,
    },
  );
  const recordRef = useRecordSparks(isRecord, landing, light.live);
  const timed = light.precision === 'datetime';
  // La de otro dispositivo no corre con el reloj de este PC (P3-H2): su luz
  // acaba en su última señal; sin señal se dice hasta cuándo se la vio.
  const remoteOpen = light.live && (device.remote || light.remote);
  const now = useNow(remoteOpen, 60_000);
  const when = !timed
    ? 'No time recorded'
    : light.live
      ? remoteOpen
        ? remoteOpenWords(device.deviceName, light.start, light.end, now, timeFormat)
        : `Playing now, since ${clockOf(light.start, timeFormat)}`
      : clockSpan(light.start, light.end, timeFormat);
  const note = session?.note ?? null;

  const marks: React.ReactNode[] = [];
  if (device.deviceTag && !device.remote) marks.push(<span key="device">{device.deviceTag}</span>);
  if (isRecord && !light.live) {
    marks.push(
      <span key="record" ref={recordRef} className={markClass}>
        <Flame aria-hidden size={13} className="flex-none text-live" />
        Longest
      </span>,
    );
  }
  if (light.manual) {
    marks.push(
      <span key="manual" className={markClass}>
        <PencilLine aria-hidden size={12} className="flex-none" />
        Added by hand
      </span>,
    );
  }
  if (session && mostlyOnController(session)) {
    marks.push(
      <Tip key="pad" label="Mostly on controller">
        <span className={cn('afterplay-session-controller', markClass)}>
          <Gamepad2 aria-hidden size={13} className="flex-none" />
          Controller
        </span>
      </Tip>,
    );
  }
  if (session?.closedBy === 'janitor') {
    marks.push(
      <Tip
        key="janitor"
        label={
          <TipBody
            title="Afterplay closed it after losing the signal"
            detail="The end time is the last one it saw."
          />
        }
      >
        <span className={markClass}>
          <Timer aria-hidden size={12} className="flex-none" />
          Closed automatically
        </span>
      </Tip>,
    );
  }
  if (light.live && session) {
    marks.push(
      <span key="undeletable" data-live-undeletable>
        Can be deleted once it ends
      </span>,
    );
  }
  if (device.noSignal) {
    marks.push(
      <span key="signal" className={markClass}>
        <TriangleAlert aria-hidden size={12} className="flex-none" />
        {device.noSignal}
      </span>,
    );
  }

  return (
    <div
      data-session={light.id}
      data-live={light.live || undefined}
      onPointerEnter={onHover ? () => onHover(true) : undefined}
      onPointerLeave={onHover ? () => onHover(false) : undefined}
      className={cn(
        'group/row grid items-start gap-x-3 gap-y-1 rounded-sm py-1.5 pr-1 pl-2 transition-colors duration-150 hover:bg-bone/3',
        showGame
          ? 'grid-cols-[40px_minmax(0,1fr)_auto_auto]'
          : 'grid-cols-[minmax(4.5rem,auto)_minmax(0,1fr)_auto_auto]',
        light.live && !device.remote && 'bg-live/6',
        highlighted && 'bg-phosphor/6',
      )}
    >
      {showGame ? (
        <LightCover url={coverUrl} title={title} color={color} />
      ) : (
        <span className="pt-0.5 text-[14px] leading-5 font-semibold whitespace-nowrap text-bone">
          {dayLabel}
        </span>
      )}
      <div className="min-w-0">
        {showGame ? (
          <>
            {onOpenGame ? (
              <button
                type="button"
                onClick={onOpenGame}
                className={cn(
                  'rounded-xs text-left text-[15px] leading-5 font-semibold text-bone hover:text-phosphor-hi hover:underline hover:underline-offset-2',
                  focusRing,
                )}
              >
                {/* P2-H8: dos renglones con «…»; entero en su ficha. */}
                <span className="line-clamp-2 wrap-break-word">{title}</span>
              </button>
            ) : (
              <b className="line-clamp-2 text-[15px] leading-5 font-semibold wrap-break-word text-bone">
                {title}
              </b>
            )}
            <span className="block text-[13.5px] text-dust tabular-nums">{when}</span>
          </>
        ) : (
          <span className="block pt-0.5 text-[14px] leading-5 text-bone tabular-nums">{when}</span>
        )}
        {marks.length > 0 && (
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-dust">
            {marks}
          </span>
        )}
        {moments.length > 0 && (
          <span className="mt-1 flex flex-wrap items-center gap-1.5">
            {moments.map((moment) => {
              const { Icon, className, label } = momentBadge(moment);
              return (
                <span
                  key={`${moment.type}-${moment.sessionId}`}
                  className={cn(
                    'flex items-center gap-1 rounded-sm border px-1.5 py-px text-micro font-semibold',
                    className,
                  )}
                >
                  <Icon aria-hidden size={11} className="flex-none" />
                  {label}
                </span>
              );
            })}
          </span>
        )}
        {session && (
          <SessionNote
            sessionId={session.id}
            note={note}
            editing={editing}
            onEditingChange={setEditing}
            hideAdd
          />
        )}
        <SessionAchievements entries={achievements} onOpen={onOpenAchievement} />
      </div>
      <span
        className={cn(
          'pt-0.5 text-right font-display text-[22px] leading-none font-bold tracking-[0.3px] whitespace-nowrap tabular-nums',
          light.live && !remoteOpen ? 'text-phosphor' : 'text-bone',
        )}
      >
        {light.live && !remoteOpen ? (
          <LiveTime since={light.start} />
        ) : (
          shortDuration(light.seconds)
        )}
      </span>
      <RowActions
        hasNote={Boolean(note)}
        live={light.live}
        onNote={session ? () => setEditing(true) : null}
        onDelete={session && onDelete ? onDelete : null}
      />
    </div>
  );
};

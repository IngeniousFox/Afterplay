import { Joystick, Link2, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { cn } from '@/lib/utils';
import type { PendingSession } from '../../../../shared/types';
import { useLiveTimer } from '../../hooks/useLiveTimer';
import { formatElapsed, formatSessionStart } from '../../lib/format';
import { sessionEndClock } from '../../../../shared/sessionClock';
import { houseDuration } from './tower/towerWords';
import { buttonSize, focusRing, iconButtonClass, primaryButtonClass } from '../shell/controls';
import { Tip, TipBody } from '../ui/tip';
import type { PendingActions } from './PendingActions';
import { trayRows } from './pendingTrayModel';

// EMULADORES.md §6 — LA BANDEJA DE PENDIENTES, arriba de Sesiones: una fila por
// sesión de emulador sin asignar, con su Assign y su Delete a la vista (las
// acciones y sus diálogos, en PendingActions.tsx).

// Una fila de la bandeja: aparte para que el cronómetro de una en marcha solo
// repinte su fila.
const PendingRow = ({
  session,
  timeFormat,
  onAssign,
  onDiscard,
}: {
  session: PendingSession;
  timeFormat: '12h' | '24h';
  onAssign: () => void;
  onDiscard: () => void;
}): React.JSX.Element => {
  const isLive = session.endedAt === null;
  const elapsed = useLiveTimer(isLive ? session.startedAt : null);
  return (
    <li
      data-pending-row={session.id}
      className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-4 py-1.5 first:border-t-0"
    >
      <span className="flex size-7 flex-none items-center justify-center rounded-sm bg-[repeating-linear-gradient(135deg,rgb(205_214_224/0.35)_0_3px,rgb(143_154_166/0.2)_3px_6px)]">
        <Joystick aria-hidden size={14} className="text-bone" />
      </span>
      <span className="w-40 min-w-0 text-body font-semibold text-bone">{session.emulatorName}</span>
      <span className="flex min-w-48 flex-1 flex-wrap items-center gap-x-2 text-small text-bone tabular-nums">
        {isLive && (
          <span className="inline-flex items-center gap-1.5 font-semibold text-live">
            <span
              aria-hidden
              className="size-2 flex-none animate-led-live rounded-full bg-live motion-reduce:animate-none"
            />
            Live
          </span>
        )}
        <span>
          {formatSessionStart(
            { startedAt: session.startedAt, datePrecision: 'datetime' },
            timeFormat,
          )}
          {session.endedAt !== null &&
            ` to ${sessionEndClock(session.startedAt, session.endedAt, timeFormat)}`}
        </span>
        <span className="text-dust">
          {isLive
            ? `running for ${formatElapsed(elapsed)}`
            : houseDuration(session.durationSec ?? 0)}
        </span>
      </span>
      <div className="ml-auto flex flex-none items-center gap-2">
        {/* EMU-H4: why Delete is off, in text — a disabled button gets no
            hover, so the tooltip alone was never seen. */}
        {isLive && (
          <span data-pending-live-note className="text-small text-dust">
            Can be deleted once it ends
          </span>
        )}
        <button
          type="button"
          onClick={onAssign}
          className={cn(primaryButtonClass, buttonSize.md, 'h-9')}
        >
          <Link2 aria-hidden size={15} />
          Assign
        </button>
        <span className="size-9 flex-none">
          <Tip
            label={
              isLive ? (
                'A session in progress cannot be deleted'
              ) : (
                <TipBody
                  title="Delete"
                  detail="E.g. you only opened the emulator to configure it"
                />
              )
            }
            side="left"
          >
            <button
              type="button"
              onClick={onDiscard}
              disabled={isLive}
              aria-label="Delete pending session"
              className={cn(iconButtonClass, 'size-9 hover:bg-live/10 hover:text-live')}
            >
              <Trash2 aria-hidden size={15} />
            </button>
          </Tip>
        </span>
      </div>
    </li>
  );
};

/**
 * La bandeja de pendientes, arriba de Sesiones: una fila por sesión de
 * emulador sin asignar, con su Assign y su Delete a la vista. Sin pendientes
 * no existe.
 */
export const PendingTray = ({
  pending,
  actions,
  timeFormat,
}: {
  pending: readonly PendingSession[];
  actions: PendingActions;
  timeFormat: '12h' | '24h';
}): React.JSX.Element | null => {
  // P2-H11: unas pocas filas a la vista, la cuenta arriba y «Show all» abajo.
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  if (pending.length === 0) return null;
  const { shown, hidden } = trayRows(pending, expanded);
  const canFold = expanded && trayRows(pending, false).hidden > 0;
  return (
    <section
      aria-label="Pending sessions"
      className="overflow-hidden rounded-md border border-l-2 border-line border-l-phosphor bg-[rgb(12_16_18/0.78)] backdrop-blur-sm"
    >
      <header className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-line bg-phosphor/4 px-5 py-3">
        <h2 className="font-display text-title font-bold text-bone">Pending sessions</h2>
        <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-phosphor px-1.5 font-display text-[16px] leading-none font-bold text-ink tabular-nums">
          {pending.length}
        </span>
        <p className="text-small text-dust">
          Emulator time that isn&apos;t linked to a game yet. Assign it to the game you were
          playing.
        </p>
      </header>
      <ul id={listId}>
        {shown.map((session) => (
          <PendingRow
            key={session.id}
            session={session}
            timeFormat={timeFormat}
            onAssign={() => actions.assign(session)}
            onDiscard={() => actions.discard(session)}
          />
        ))}
      </ul>
      {(hidden > 0 || canFold) && (
        <div className="flex items-center gap-3 border-t border-line px-4 py-1">
          <button
            type="button"
            data-pending-more
            aria-expanded={expanded}
            aria-controls={listId}
            onClick={() => setExpanded((open) => !open)}
            className={cn(
              'min-h-9 cursor-pointer rounded-xs text-small font-semibold text-phosphor underline-offset-3 hover:underline',
              focusRing,
            )}
          >
            {expanded ? 'Show fewer' : `Show all ${pending.length}`}
          </button>
          {hidden > 0 && (
            <span className="text-small text-dust">
              {hidden} more {hidden === 1 ? 'is' : 'are'} waiting below these.
            </span>
          )}
        </div>
      )}
    </section>
  );
};

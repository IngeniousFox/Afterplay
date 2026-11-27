import { Gamepad2, PencilLine, Timer, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { TimeFormat } from '../../../../../shared/dateTypes';
import { mostlyOnController } from '../../../../../shared/domain/insights/controllerShare';
import type { Moment } from '../../../../../shared/memory/moments';
import type { PendingSession, Session } from '../../../../../shared/types';

import type { AchievementId } from '../../../../../shared/entityIds';
import { useSessionDevice } from '../../../hooks/sessionDevice';
import { useLiveTimer } from '../../../hooks/useLiveTimer';
import { focusRing } from '../../shell/controls';
import { Tip, TipBody } from '../../ui/tip';
import { SessionAchievements, type SessionAchievementEntry } from '../SessionAchievements';
import { SessionNote } from '../SessionNote';
import { LightCover } from './LightCover';
import { miniButtonClass, momentWords } from './towerKit';
import type { TowerLight } from './towerModel';
import { blipsSentence, clockOf, plural, shortDuration, timesPhrase } from './towerWords';

// UNA SESIÓN DEL DÍA ELEGIDO (al lado del edificio, y en la ficha de un juego):
// carátula con el halo de su luz, el juego, de qué hora a qué hora, lo que
// duró en la cifra grande, su nota (se escribe y se corrige aquí), sus logros,
// lo que tuvo de especial y sus acciones. En la ficha no se repite el juego.

/** Lo que una línea necesita de una sesión (la de la ficha o la del diario). */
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

const quietButtonClass = cn(
  'inline-flex h-9 flex-none cursor-pointer items-center rounded-sm px-2 text-[13px] text-dust transition-colors duration-150 hover:text-live',
  focusRing,
);

const LiveFigure = ({ since }: { since: Date }): React.JSX.Element => {
  const seconds = useLiveTimer(since);
  return <>{shortDuration(seconds)}</>;
};

type CommonProps = {
  light: TowerLight;
  timeFormat: TimeFormat;
  /** Sin juego (la ficha): la primera línea son las horas. */
  showGame: boolean;
  title: string;
  coverUrl: string | null;
  color: string;
};

const Duration = ({ light, live }: { light: TowerLight; live: Date | null }): React.JSX.Element => (
  <span
    className={cn(
      'pt-0.5 font-display text-[20px] leading-none font-bold tracking-[0.3px] whitespace-nowrap tabular-nums',
      live ? 'text-phosphor' : 'text-bone',
    )}
  >
    {live ? <LiveFigure since={live} /> : shortDuration(light.seconds)}
  </span>
);

/** Una sesión de un juego, con todo lo suyo. */
export const SessionLine = ({
  light,
  session,
  moments,
  achievements,
  timeFormat,
  showGame,
  title,
  coverUrl,
  color,
  highlighted = false,
  as: Item = 'li',
  onOpenGame,
  onOpenAchievement,
  onDelete,
}: CommonProps & {
  /** El detalle (nota, dispositivo…); mientras llega, solo lo de la luz. */
  session: LineSession | null;
  moments: readonly Moment[];
  achievements: SessionAchievementEntry[];
  highlighted?: boolean;
  /** 'div' cuando la envuelve otra pieza (el destello de la ficha). */
  as?: 'li' | 'div';
  onOpenGame?: () => void;
  onOpenAchievement?: (achievementId: AchievementId) => void;
  onDelete?: () => void;
}): React.JSX.Element => {
  const device = useSessionDevice(
    session ?? {
      deviceId: light.deviceId,
      startedAt: new Date(light.start),
      endedAt: light.live ? null : new Date(light.end),
      lastHeartbeatAt: null,
      isManual: light.manual,
    },
  );
  const timed = light.precision === 'datetime';
  const live = light.live ? new Date(light.start) : null;
  const when = !timed
    ? 'No time recorded, written down by hand'
    : light.live
      ? device.remote
        ? `Playing on ${device.deviceName}, since ${clockOf(light.start, timeFormat)}`
        : `Playing now, since ${clockOf(light.start, timeFormat)}`
      : `${clockOf(light.start, timeFormat)} to ${clockOf(light.end, timeFormat)}`;
  const note = session?.note ?? null;
  const headline = showGame ? title : when;

  return (
    <Item
      data-session={light.id}
      className={cn(
        'grid items-start gap-3',
        showGame ? 'grid-cols-[40px_minmax(0,1fr)_auto]' : 'grid-cols-[minmax(0,1fr)_auto]',
      )}
    >
      {showGame && <LightCover url={coverUrl} title={title} color={color} />}
      <div className="min-w-0">
        <b
          className={cn(
            'block text-[15px] leading-5 font-semibold',
            highlighted ? 'text-phosphor-hi' : 'text-bone',
          )}
        >
          {headline}
        </b>
        {showGame && <span className="block text-[13.5px] text-dust tabular-nums">{when}</span>}
        <SessionMarks
          light={light}
          session={session}
          deviceTag={device.deviceTag}
          noSignal={device.noSignal}
          remote={device.remote}
        />
        {moments.length > 0 && (
          <p className="mt-1 text-[13px] text-phosphor-hi">
            {moments.map(momentWords).join('. ')}.
          </p>
        )}
        {light.unlocks.length > 0 && achievements.length === 0 && (
          <p className="mt-1 text-[13px] text-[#ffe08a]">
            {plural(light.unlocks.length, 'achievement')}, {timesPhrase(light.unlocks, timeFormat)}
          </p>
        )}
        {note && session && <SessionNote sessionId={session.id} note={note} />}
        <SessionAchievements entries={achievements} onOpen={onOpenAchievement} />
        {(session || onOpenGame) && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {session && !note && <SessionNote sessionId={session.id} note={null} />}
            {onOpenGame && (
              <button type="button" onClick={onOpenGame} className={miniButtonClass}>
                Open game
              </button>
            )}
            {onDelete && !light.live && (
              <button type="button" onClick={onDelete} className={quietButtonClass}>
                Delete
              </button>
            )}
          </div>
        )}
      </div>
      <Duration light={light} live={live} />
    </Item>
  );
};

/** Las marcas pequeñas: el dispositivo, a mano, con mando, cerrada sola, sin señal. */
const SessionMarks = ({
  light,
  session,
  deviceTag,
  noSignal,
  remote,
}: {
  light: TowerLight;
  session: LineSession | null;
  deviceTag: string | null;
  noSignal: string | null;
  remote: boolean;
}): React.JSX.Element | null => {
  const marks: React.ReactNode[] = [];
  if (deviceTag && !remote) marks.push(<span key="device">On {deviceTag}</span>);
  if (light.manual) {
    marks.push(
      <span key="manual" className="inline-flex items-center gap-1">
        <PencilLine aria-hidden size={12} className="flex-none" />
        Added by hand
      </span>,
    );
  }
  if (session && mostlyOnController(session)) {
    marks.push(
      <Tip key="pad" label="Mostly on controller">
        <span className="afterplay-session-controller inline-flex items-center gap-1">
          <Gamepad2 aria-hidden size={13} className="flex-none" />
          On controller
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
        <span className="inline-flex items-center gap-1">
          <Timer aria-hidden size={12} className="flex-none" />
          Closed automatically
        </span>
      </Tip>,
    );
  }
  if (noSignal) {
    marks.push(
      <span key="signal" className="inline-flex items-center gap-1">
        <TriangleAlert aria-hidden size={12} className="flex-none" />
        {noSignal}
      </span>,
    );
  }
  if (marks.length === 0) return null;
  return (
    <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-dust">
      {marks}
    </span>
  );
};

/** Una sesión de emulador sin juego: lo que fue y sus dos salidas. */
export const PendingLine = ({
  light,
  session,
  timeFormat,
  onAssign,
  onDiscard,
}: {
  light: TowerLight;
  session: PendingSession;
  timeFormat: TimeFormat;
  onAssign: () => void;
  onDiscard: () => void;
}): React.JSX.Element => (
  <li
    data-session={light.id}
    data-pending
    className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-start gap-3"
  >
    <LightCover url={null} title={session.emulatorName} color="#cdd6e0" pending />
    <div className="min-w-0">
      <b className="block text-[15px] leading-5 font-semibold text-bone">{session.emulatorName}</b>
      <span className="block text-[13.5px] text-dust tabular-nums">
        {light.live
          ? `Playing now, since ${clockOf(light.start, timeFormat)}. Not linked to a game yet`
          : `${clockOf(light.start, timeFormat)} to ${clockOf(light.end, timeFormat)}. Not linked to a game yet`}
      </span>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={onAssign} className={miniButtonClass}>
          Assign to a game
        </button>
        {!light.live && (
          <button type="button" onClick={onDiscard} className={miniButtonClass}>
            Delete
          </button>
        )}
      </div>
    </div>
    <Duration light={light} live={light.live ? new Date(light.start) : null} />
  </li>
);

/** «And three starts of under two minutes, at 18:00 and 18:20.» */
export const BlipsLine = ({
  blips,
  timeFormat,
}: {
  blips: readonly TowerLight[];
  timeFormat: TimeFormat;
}): React.JSX.Element | null =>
  blips.length === 0 ? null : (
    <li className="text-[13.5px] text-dust">
      {blipsSentence(
        blips.map((blip) => blip.start),
        timeFormat,
      )}
    </li>
  );

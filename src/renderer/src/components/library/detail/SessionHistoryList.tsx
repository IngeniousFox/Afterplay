import { ArrowRight, Monitor, NotebookPen, Smartphone } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { IterationDetail, Session } from '../../../../../shared/types';
import type { GameId, SessionId } from '../../../../../shared/entityIds';
import { useGameAchievements } from '../../../hooks/achievements';
import { useDeviceContext } from '../../../hooks/devices';
import { useGames } from '../../../hooks/games';
import { useTimeFormat } from '../../../hooks/settings';
import { useStateEvents } from '../../../hooks/stateEvents';
import { useFlashLanding } from '../../../hooks/useFlashLanding';
import { useLiveTimer } from '../../../hooks/useLiveTimer';
import { useNow } from '../../../hooks/useNow';
import { useSessionDevice } from '../../../hooks/sessionDevice';
import {
  consumeSessionFlash,
  getPendingSessionFlash,
  subscribeSessionFlash,
} from '../../../hooks/useSessionClosedToast';
import { requestAchievementFlash } from '../../../lib/achievementFlash';
import {
  formatByPrecision,
  formatElapsed,
  formatHours,
  formatTime,
  pluralize,
} from '../../../lib/format';
import { DeleteSessionDialog } from '../../sessions/DeleteSessionDialog';
import type { SessionAchievementEntry } from '../../sessions/SessionAchievements';
import { BlipsLine, SessionLine } from '../../sessions/tower/SessionLine';
import { LightsSay, sideTitleClass } from '../../sessions/tower/SidePieces';
import {
  Cornice,
  FarFloors,
  FloorRow,
  HourScale,
  LightTipRoot,
} from '../../sessions/tower/TowerParts';
import {
  onTowerKeyDown,
  towerGridClass,
  towerVars,
  type LightTipPayload,
} from '../../sessions/tower/towerKit';
import { lightsFromSessions } from '../../sessions/tower/towerLights';
import {
  gameDays,
  isBlip,
  spellsOf,
  towerFacts,
  type Spell,
  type TowerLight,
} from '../../sessions/tower/towerModel';
import { cameBackRow, saysRows } from '../../sessions/tower/towerSays';
import { dayKeyOf, floorKeyOf, type DayKey } from '../../sessions/tower/towerTime';
import {
  clockOf,
  daySpan,
  floorLabelWithMonth,
  longDay,
  longDuration,
  plural,
  roundHours,
  scaleLabel,
  shortDuration,
} from '../../sessions/tower/towerWords';
import { useGameLight } from '../../sessions/tower/useGameLights';
import { focusRing, focusRingInset, textLinkClass } from '../../shell/controls';
import { Stagger } from '../../fx/Stagger';

// LAS SESIONES DE LA FICHA.
//
// En Overview, las tres más recientes en filas compactas con "See all"
// (`RecentSessions`). En la pestaña Sessions, «Its lights» (`SessionsTab`): los
// mismos pisos que el edificio de Sesiones, solo con las luces de este juego y
// solo sus días. Los días se agrupan en temporadas (tramos con no más de seis
// noches a oscuras en medio): la última se ve de cerca, las de antes de lejos,
// y entre temporadas se dice cuántas noches estuvo a oscuras. Al lado, lo que
// dicen sus luces y sus sesiones por día, con su nota, sus logros y sus
// acciones; elegir un piso resalta su día en la lista y al revés.

// "22m" y no "0h 22m": por debajo de la hora las horas no dicen nada.
const formatDuration = (seconds: number): string =>
  seconds < 3600 ? `${Math.round(seconds / 60)}m` : formatHours(seconds / 3600);

const sessionSeconds = (session: Session, liveSeconds: number): number =>
  session.endedAt === null ? liveSeconds : (session.durationSec ?? 0);

const dayLabel = (session: Session, timeFormat: '12h' | '24h'): string => {
  if (session.datePrecision !== 'datetime' && session.datePrecision !== 'day') {
    return formatByPrecision(session.startedAt, session.datePrecision, timeFormat);
  }
  return session.startedAt
    .toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
    .replace(',', '');
};

const timeRange = (session: Session, timeFormat: '12h' | '24h'): string | null => {
  if (session.datePrecision !== 'datetime') return null;
  const start = formatTime(session.startedAt, timeFormat);
  if (session.endedAt === null) return `since ${start}`;
  return `${start} to ${formatTime(session.endedAt, timeFormat)}`;
};

// ── Overview ────────────────────────────────────────────────────────────────

const RECENT_LIMIT = 3;

const RecentRow = ({ session }: { session: Session }): React.JSX.Element => {
  const isLive = session.endedAt === null;
  const liveSeconds = useLiveTimer(isLive ? session.startedAt : null);
  const device = useSessionDevice(session);
  const { data: timeFormat = '24h' } = useTimeFormat();
  const seconds = sessionSeconds(session, liveSeconds);
  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-line px-4 py-3 last:border-b-0',
        isLive && 'border-l-2 border-l-live bg-live/6',
      )}
    >
      <span className="w-24 flex-none text-body text-bone">{dayLabel(session, timeFormat)}</span>
      <span className="w-32 flex-none text-body text-bone tabular-nums">
        {timeRange(session, timeFormat) ?? ''}
      </span>
      <span
        className={cn(
          'w-22 flex-none font-display text-[24px] leading-none font-bold tabular-nums',
          isLive ? 'text-live' : 'text-bone',
        )}
      >
        {isLive ? formatElapsed(seconds) : formatDuration(seconds)}
      </span>
      <span className="min-w-0 flex-1 text-body text-bone [overflow-wrap:anywhere]">
        {isLive
          ? device.remote
            ? `Playing on ${device.deviceName}`
            : 'Playing now'
          : session.isManual
            ? 'Added by hand'
            : (device.deviceTag ?? 'Tracked')}
      </span>
    </li>
  );
};

export const RecentSessions = ({
  sessions,
  onSeeAll,
}: {
  sessions: Session[];
  onSeeAll: () => void;
}): React.JSX.Element | null => {
  if (sessions.length === 0) return null;
  return (
    <section>
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <h2 className="text-small font-semibold text-dust">Recent sessions</h2>
        <button type="button" onClick={onSeeAll} className={textLinkClass}>
          See all
        </button>
      </div>
      <Stagger as="ul" className="overflow-hidden rounded-md border border-line bg-panel">
        {sessions.slice(0, RECENT_LIMIT).map((session) => (
          <RecentRow key={session.id} session={session} />
        ))}
      </Stagger>
    </section>
  );
};

// ── Pestaña Sessions: «Its lights» ──────────────────────────────────────────

// Los logros del juego por la sesión en la que cayeron (el cruce ya viene
// hecho del main): con su instante, para las luces doradas, y con nombre e
// icono, para la lista.
const useGameUnlocks = (
  gameId: GameId,
): {
  times: { sessionId: string; at: Date }[];
  bySession: Map<SessionId, SessionAchievementEntry[]>;
} => {
  const { data } = useGameAchievements(gameId);
  return useMemo(() => {
    const times: { sessionId: string; at: Date }[] = [];
    const bySession = new Map<SessionId, SessionAchievementEntry[]>();
    for (const entry of data?.entries ?? []) {
      if (entry.sessionId === null || entry.unlockedAt === null) continue;
      times.push({ sessionId: entry.sessionId, at: entry.unlockedAt });
      const list = bySession.get(entry.sessionId) ?? [];
      list.push({
        achievementId: entry.id,
        displayName: entry.displayName,
        iconUrl: entry.iconUrl,
        globalPercent: entry.globalPercent,
      });
      bySession.set(entry.sessionId, list);
    }
    return { times, bySession };
  }, [data]);
};

// Tiempo por dispositivo (barras), solo con más de un dispositivo conocido:
// con un PC solo es una barra al 100 %.
const TimeByDevice = ({ sessions }: { sessions: Session[] }): React.JSX.Element | null => {
  const { hasSeveral, nameOf, devices } = useDeviceContext();
  if (!hasSeveral) return null;
  const totals = new Map<string, { label: string; seconds: number; phone: boolean }>();
  for (const session of sessions) {
    if (session.endedAt === null) continue;
    const key = session.isManual ? 'manual' : session.deviceId;
    const os = devices.find((device) => device.id === session.deviceId)?.os;
    const row = totals.get(key) ?? {
      label: session.isManual ? 'Added by hand' : nameOf(session.deviceId),
      seconds: 0,
      phone: !session.isManual && (os === 'web' || session.startedBy === 'timer'),
    };
    row.seconds += session.durationSec ?? 0;
    totals.set(key, row);
  }
  const rows = [...totals.entries()].sort((a, b) => b[1].seconds - a[1].seconds);
  if (rows.length === 0) return null;
  const max = Math.max(1, ...rows.map(([, row]) => row.seconds));
  const BAR = ['bg-phosphor', 'bg-tube', 'bg-st-resting', 'bg-st-beaten'];

  return (
    <section aria-label="Time by device">
      <h3 className={sideTitleClass}>Time by device</h3>
      <ul className="flex flex-col gap-3">
        {rows.map(([key, row], index) => (
          <li key={key}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="flex items-center gap-2 text-[14.5px] text-bone">
                {key !== 'manual' &&
                  (row.phone ? (
                    <Smartphone aria-hidden size={14} className="text-dust" />
                  ) : (
                    <Monitor aria-hidden size={14} className="text-dust" />
                  ))}
                {row.label}
              </span>
              <span className="font-display text-[20px] leading-none font-bold text-bone tabular-nums">
                {shortDuration(row.seconds)}
              </span>
            </div>
            {key !== 'manual' && (
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-inset">
                <div
                  className={cn('h-full rounded-full', BAR[index] ?? 'bg-dust')}
                  style={{ width: `${Math.max(2, (row.seconds / max) * 100)}%` }}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};

/** Una sesión de la lista que puede recibir el destello del aviso de cierre. */
const FlashLine = ({
  flash,
  children,
}: {
  flash: boolean;
  children: React.ReactNode;
}): React.JSX.Element => {
  const { rowRef, flashClass, onAnimationEnd } = useFlashLanding(flash, consumeSessionFlash);
  return (
    <li>
      <div
        ref={rowRef}
        onAnimationEnd={onAnimationEnd}
        className={cn('-mx-2 scroll-mt-48 rounded-md px-2 py-1', flashClass)}
      >
        {children}
      </div>
    </li>
  );
};

const darkNights = (nights: number): string => plural(nights, 'dark night');

export const SessionsTab = ({
  gameId,
  iterations,
  aside,
}: {
  gameId: GameId;
  iterations: IterationDetail[];
  // La columna derecha que pone la ficha (el History).
  aside?: React.ReactNode;
}): React.JSX.Element => {
  const navigate = useNavigate();
  const [pendingDelete, setPendingDelete] = useState<Session | null>(null);
  const { data: timeFormat = '24h' } = useTimeFormat();
  const { thisDeviceId } = useDeviceContext();
  // Qué sesión resaltar por haber llegado desde el aviso de cierre. Vive
  // fuera de React (el aviso puede llegar en cualquier pantalla). Quien lo
  // consume es la propia fila, en cuanto arranca el parpadeo.
  const flashSessionId = useSyncExternalStore(subscribeSessionFlash, getPendingSessionFlash);
  const unlocks = useGameUnlocks(gameId);
  const { data: library = [] } = useGames();
  const { data: stateEvents = [] } = useStateEvents();
  const coverUrl = library.find((game) => game.id === gameId)?.coverUrl ?? null;
  const title = library.find((game) => game.id === gameId)?.title ?? 'This game';
  const color = useGameLight(gameId, coverUrl);

  // El playthrough que se mira (con más de uno); null = todos.
  const [iterationId, setIterationId] = useState<string | null>(null);
  const shownIterations =
    iterationId === null ? iterations : iterations.filter((entry) => entry.id === iterationId);
  const allSessions = useMemo(
    () => iterations.flatMap((iteration) => iteration.sessions),
    [iterations],
  );
  const sessions = useMemo(
    () => shownIterations.flatMap((iteration) => iteration.sessions),
    [shownIterations],
  );
  const sessionsById = useMemo(
    () => new Map(sessions.map((session) => [session.id, session])),
    [sessions],
  );

  const live = sessions.some((session) => session.endedAt === null);
  const now = useNow(live, 30_000);
  const today = useMemo(() => {
    const at = new Date(now);
    return new Date(at.getFullYear(), at.getMonth(), at.getDate());
  }, [now]);

  const lights = useMemo<TowerLight[]>(
    () =>
      lightsFromSessions(
        sessions.map((session) => ({
          id: session.id,
          gameId,
          startedAt: session.startedAt,
          endedAt: session.endedAt,
          durationSec: session.durationSec,
          datePrecision: session.datePrecision,
          hasNote: Boolean(session.note?.trim()),
          isManual: session.isManual,
          deviceId: session.deviceId,
        })),
        unlocks.times,
        now,
        thisDeviceId,
      ),
    [sessions, gameId, unlocks.times, now, thisDeviceId],
  );
  const days = useMemo(() => gameDays(lights), [lights]);
  const spells = useMemo(() => spellsOf(days), [days]);
  const finishedOn = useMemo(() => {
    const keys = new Set<DayKey>();
    for (const event of stateEvents) {
      if (event.gameId !== gameId || event.type !== 'completed') continue;
      if (event.datePrecision === 'datetime') keys.add(floorKeyOf(event.occurredAt.getTime()));
      else if (event.datePrecision === 'day') keys.add(dayKeyOf(event.occurredAt));
    }
    return keys;
  }, [stateEvents, gameId]);

  // La temporada de cerca: la última, o la que se pidió mirar.
  const [nearPick, setNearPick] = useState<number | null>(null);
  const near = nearPick !== null && nearPick < spells.length ? nearPick : spells.length - 1;
  const multi = spells.length > 1;
  const [picked, setPicked] = useState<DayKey | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const towerRef = useRef<HTMLDivElement>(null);

  // La regla de horas se pega bajo la cabecera de la ficha (que también va
  // pegada arriba): se mide dónde acaba esa cabecera mientras se baja.
  const [scaleTop, setScaleTop] = useState(0);
  useEffect(() => {
    let scroller = towerRef.current?.parentElement ?? null;
    while (scroller && getComputedStyle(scroller).overflowY !== 'auto') {
      scroller = scroller.parentElement;
    }
    const header = scroller
      ? [...scroller.children].find((child) => getComputedStyle(child).position === 'sticky')
      : undefined;
    if (!scroller || !header) return;
    let frame = 0;
    const measure = (): void => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const bottom = header.getBoundingClientRect().bottom - scroller.getBoundingClientRect().top;
        setScaleTop(Math.max(0, Math.round(bottom)));
      });
    };
    measure();
    scroller.addEventListener('scroll', measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    return () => {
      cancelAnimationFrame(frame);
      scroller.removeEventListener('scroll', measure);
      observer.disconnect();
    };
  }, []);
  const [scrollTo, setScrollTo] = useState<{ key: DayKey; at: number } | null>(null);

  // La sesión del aviso de cierre: su día se elige y se ve de cerca.
  const flashKey = flashSessionId
    ? (days.find((day) => day.lights.some((light) => light.id === flashSessionId))?.key ?? null)
    : null;
  const flashSpell = flashKey
    ? spells.findIndex(
        (spell) =>
          (days[spell.from]?.key ?? '') <= flashKey && (days[spell.to]?.key ?? '') >= flashKey,
      )
    : -1;
  if (flashSpell >= 0 && flashSpell !== near) setNearPick(flashSpell);

  useEffect(() => {
    if (!scrollTo) return;
    const floor = towerRef.current?.querySelector<HTMLElement>(`[data-floor="${scrollTo.key}"]`);
    floor?.scrollIntoView({ block: 'center' });
    listRef.current
      ?.querySelector<HTMLElement>(`[data-game-day="${scrollTo.key}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [scrollTo]);

  const spellOfKey = (key: DayKey): number =>
    spells.findIndex(
      (spell) => (days[spell.from]?.key ?? '') <= key && (days[spell.to]?.key ?? '') >= key,
    );
  const pickFloor = (key: DayKey): void => {
    setPicked(key);
    listRef.current
      ?.querySelector<HTMLElement>(`[data-game-day="${key}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  };
  const go = (key: DayKey): void => {
    const index = spellOfKey(key);
    if (index >= 0) setNearPick(index);
    setPicked(key);
    setScrollTo({ key, at: Date.now() });
  };

  const tipOf = (light: TowerLight): LightTipPayload => {
    const parts = [
      light.live
        ? `Playing now, since ${clockOf(light.start, timeFormat)}`
        : `${clockOf(light.start, timeFormat)} to ${clockOf(light.end, timeFormat)}, ${longDuration(light.seconds)}`,
    ];
    if (light.unlocks.length > 0) parts.push(plural(light.unlocks.length, 'achievement'));
    if (light.note) parts.push('With a note');
    return { title: longDay(floorKeyOf(light.start), today), detail: parts.join('. ') };
  };

  // Lo que dicen sus luces: sobre todos sus días, más «Came back» con varias temporadas.
  const facts = useMemo(() => towerFacts(days, dayKeyOf(today)), [days, today]);
  // Las vueltas de verdad: una temporada cortada por el mes no es volver.
  const returns = spells.filter((spell) => !spell.continued);
  const lastReturn = returns.at(-1);
  const says = saysRows(facts, {
    today,
    timeFormat,
    titleOf: () => title,
    withGame: false,
    extra:
      returns.length > 1 && lastReturn
        ? [cameBackRow(returns.length - 1, days[lastReturn.from]?.key ?? '', today)]
        : [],
  });

  const yearOf = (spell: Spell): number => Number((days[spell.to]?.key ?? '0').slice(0, 4));
  const manyYears = new Set(spells.map(yearOf)).size > 1;
  // Bajo la cornisa de su año, una temporada no repite el año (salvo si viene del anterior).
  const spellTitle = (spell: Spell): string => {
    const text = daySpan(days[spell.from]?.key ?? '', days[spell.to]?.key ?? '', today);
    const tail = ` ${yearOf(spell)}`;
    const sameYear = (days[spell.from]?.key ?? '').startsWith(String(yearOf(spell)));
    return manyYears && sameYear && text.endsWith(tail) ? text.slice(0, -tail.length) : text;
  };
  const spellDetail = (spell: Spell): string =>
    `${plural(spell.litDays, 'day')}, ${roundHours(spell.seconds)}`;

  const floorsOf = (spell: Spell): React.JSX.Element[] =>
    days
      .slice(spell.from, spell.to + 1)
      .reverse()
      .map((day) => (
        <FloorRow
          key={day.key}
          dayKey={day.key}
          label={floorLabelWithMonth(day.key)}
          total={day.seconds > 0 ? shortDuration(day.seconds) : ''}
          lights={day.lights
            .filter((light) => light.precision === 'datetime')
            .map((light) => ({ light, color, on: true, tip: tipOf(light) }))}
          hand={
            day.lights.some((light) => light.precision !== 'datetime')
              ? {
                  title: 'No time recorded',
                  detail: `${longDuration(
                    day.lights
                      .filter((light) => light.precision !== 'datetime')
                      .reduce((sum, light) => sum + light.seconds, 0),
                  )} written down by hand`,
                }
              : null
          }
          finished={finishedOn.has(day.key) ? [{ title, color }] : []}
          selected={picked === day.key}
          dim={false}
          dark={day.seconds === 0}
          size="game"
          ariaLabel={`${longDay(day.key, today)}: ${day.seconds > 0 ? `${longDuration(day.seconds)} in ${plural(day.lights.length, 'session')}` : 'no lights'}`}
          onPick={pickFloor}
        />
      ));

  // La pila de temporadas, la más nueva arriba.
  const building: React.ReactNode[] = [];
  let year: number | null = null;
  for (let index = spells.length - 1; index >= 0; index--) {
    const spell = spells[index] as Spell;
    const newer = spells[index + 1];
    if (newer && !newer.continued) {
      building.push(
        <div key={`gap-${index}`} className={cn(towerGridClass, 'h-[30px] items-center')}>
          <span className="col-start-2 flex items-center gap-3 text-[12.5px] text-dust before:flex-1 before:border-t before:border-dashed before:border-bone/16 after:flex-1 after:border-t after:border-dashed after:border-bone/16">
            {darkNights(newer.darkBefore)}
          </span>
        </div>,
      );
    } else if (newer) {
      building.push(<div key={`cut-${index}`} className="h-3" />);
    }
    if (manyYears && yearOf(spell) !== year) {
      year = yearOf(spell);
      const inYear = spells.filter((entry) => yearOf(entry) === year);
      building.push(
        <Cornice
          key={`year-${year}`}
          title={String(year)}
          detail={`${roundHours(inYear.reduce((sum, entry) => sum + entry.seconds, 0))} across ${plural(
            inYear.reduce((sum, entry) => sum + entry.litDays, 0),
            'day',
          )}`}
        />,
      );
    }
    const header = (
      <span className={cn(towerGridClass, 'h-[30px] items-end')}>
        <span className="col-start-2 flex min-w-0 items-baseline justify-between gap-3 px-3 pb-1.5 text-[13.5px] leading-[18px] text-dust">
          <b className="font-semibold text-bone group-hover/far:text-phosphor-hi">
            {spellTitle(spell)}
          </b>
          <span className="tabular-nums">{spellDetail(spell)}</span>
        </span>
        {index !== near && (
          <span className="flex items-end pb-1.5 pl-3 text-[12.5px] whitespace-nowrap text-dust group-hover/far:text-phosphor-hi">
            Look closer
          </span>
        )}
      </span>
    );
    if (!multi) {
      building.push(<div key={`spell-${index}`}>{floorsOf(spell)}</div>);
    } else if (index === near) {
      building.push(
        <div key={`spell-${index}`} data-spell="near">
          {header}
          {floorsOf(spell)}
        </div>,
      );
    } else {
      building.push(
        <button
          key={`spell-${index}`}
          type="button"
          data-spell="far"
          onClick={() => setNearPick(index)}
          aria-label={`Look closer at ${spellTitle(spell)}`}
          className={cn('group/far block w-full cursor-pointer text-left', focusRing)}
        >
          {header}
          <span className={cn(towerGridClass, 'group-hover/far:brightness-125')}>
            <FarFloors
              className="col-start-2"
              floors={days
                .slice(spell.from, spell.to + 1)
                .reverse()
                .map((day) => ({
                  key: day.key,
                  lights: day.lights
                    .filter((light) => light.precision === 'datetime')
                    .map((light) => ({ start: light.start, end: light.end, color, on: true })),
                }))}
            />
          </span>
        </button>,
      );
    }
  }

  // Sus sesiones por día: las de la temporada de cerca (o todas, con una sola).
  const nearSpell = spells[near];
  const listDays = nearSpell
    ? days
        .slice(nearSpell.from, nearSpell.to + 1)
        .filter((day) => day.lights.length > 0)
        .reverse()
    : [];

  const playthroughs = iterations.length > 1;

  return (
    <div
      data-game-lights
      className="relative grid items-start gap-x-10 gap-y-8 min-[1100px]:grid-cols-[minmax(0,1fr)_clamp(330px,30%,500px)]"
      style={towerVars}
    >
      <LightTipRoot />
      <div className="min-w-0" ref={towerRef}>
        <div className="mb-1 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <h2 className="font-display text-[30px] leading-none font-bold tracking-[0.3px] text-bone">
            Its lights
          </h2>
          {playthroughs && (
            <div role="radiogroup" aria-label="Playthrough" className="flex flex-wrap gap-1.5">
              {[
                { id: null, label: 'All playthroughs' },
                ...iterations.map((entry) => ({ id: entry.id, label: entry.label })),
              ].map((option) => (
                <button
                  key={option.id ?? 'all'}
                  type="button"
                  role="radio"
                  aria-checked={iterationId === option.id}
                  onClick={() => {
                    setIterationId(option.id);
                    setNearPick(null);
                    setPicked(null);
                  }}
                  className={cn(
                    'h-9 cursor-pointer rounded-full border px-[13px] text-[13.5px] font-medium',
                    iterationId === option.id
                      ? 'border-phosphor/60 bg-phosphor/10 text-phosphor-hi'
                      : 'border-line-strong bg-[rgb(12_16_18/0.6)] text-bone hover:border-phosphor',
                    focusRing,
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}
        </div>
        {sessions.length === 0 ? (
          <div className="mt-4 flex items-center gap-3 rounded-md border border-dashed border-line-strong bg-[rgb(7_11_15/0.5)] px-5 py-6 text-body text-dust">
            <NotebookPen aria-hidden size={16} className="flex-none" />
            No sessions yet. Play it from here or let Afterplay notice it running, and its first
            light goes on.
          </div>
        ) : (
          <>
            <HourScale
              labelOf={(hour) => scaleLabel(hour, timeFormat)}
              className="mt-3"
              top={scaleTop}
            />
            <div onKeyDown={onTowerKeyDown}>{building}</div>
            {days.length === 0 && (
              <p className="mt-3 text-small text-dust">
                Its sessions were written down by hand, without a day, so they have no floor.
              </p>
            )}
          </>
        )}
        {allSessions.length > 0 && (
          <button
            type="button"
            onClick={() => navigate(`/sessions?game=${gameId}`)}
            className={cn(textLinkClass, 'mt-5 inline-flex min-h-9 items-center gap-1.5')}
          >
            See it in your building ({pluralize(allSessions.length, 'session')})
            <ArrowRight aria-hidden size={14} />
          </button>
        )}
      </div>

      <aside className="flex min-w-0 flex-col gap-[26px]" aria-label="What its lights say">
        <LightsSay title="What its lights say" rows={says} onGo={go} />
        {listDays.length > 0 && nearSpell && (
          <section aria-label="Its sessions" ref={listRef}>
            <h3 className={sideTitleClass}>
              {multi ? `Its sessions, ${spellTitle(nearSpell)}` : 'Every session'}
            </h3>
            <ol className="flex flex-col gap-[18px]">
              {listDays.map((day) => {
                const shown = [...day.lights].reverse().filter((light) => !isBlip(light));
                const blips = day.lights.filter(isBlip);
                const hit = picked === day.key;
                return (
                  <li key={day.key} data-game-day={day.key} className="scroll-mt-10">
                    <button
                      type="button"
                      onClick={() => go(day.key)}
                      className={cn(
                        'min-h-9 cursor-pointer rounded-xs text-left text-[14px] leading-tight font-semibold',
                        hit ? 'text-phosphor-hi' : 'text-[rgb(217_228_255/0.78)] hover:text-bone',
                        focusRingInset,
                      )}
                    >
                      {longDay(day.key, today)}
                    </button>
                    <ul className="flex flex-col gap-2">
                      {shown.map((light) => {
                        const session = sessionsById.get(light.id) ?? null;
                        return (
                          <FlashLine key={light.id} flash={light.id === flashSessionId}>
                            <SessionLine
                              as="div"
                              light={light}
                              session={session}
                              moments={[]}
                              achievements={unlocks.bySession.get(light.id) ?? []}
                              timeFormat={timeFormat}
                              showGame={false}
                              title={title}
                              coverUrl={coverUrl}
                              color={color}
                              highlighted={hit}
                              onOpenAchievement={requestAchievementFlash}
                              onDelete={session ? () => setPendingDelete(session) : undefined}
                            />
                          </FlashLine>
                        );
                      })}
                      <BlipsLine blips={blips} timeFormat={timeFormat} />
                    </ul>
                  </li>
                );
              })}
            </ol>
          </section>
        )}
        <TimeByDevice sessions={allSessions} />
        {aside}
      </aside>

      <DeleteSessionDialog
        session={
          pendingDelete
            ? {
                id: pendingDelete.id,
                label: `${formatByPrecision(pendingDelete.startedAt, pendingDelete.datePrecision, timeFormat)} · ${formatElapsed(pendingDelete.durationSec ?? 0)}`,
              }
            : null
        }
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
};

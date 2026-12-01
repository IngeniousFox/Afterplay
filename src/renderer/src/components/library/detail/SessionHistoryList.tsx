import { ArrowRight, Monitor, NotebookPen, Smartphone } from 'lucide-react';
import { playDayOf } from '../../../../../shared/playDay';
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
import { useNow } from '../../../hooks/useNow';
import {
  consumeSessionFlash,
  getPendingSessionFlash,
  subscribeSessionFlash,
} from '../../../hooks/useSessionClosedToast';
import { requestAchievementFlash } from '../../../lib/achievementFlash';
import { deriveMoments, momentsBySession } from '../../../../../shared/memory/moments';
import { formatByPrecision, formatMonthYear, pluralize } from '../../../lib/format';
import { playthroughName } from '../../../lib/playthroughName';
import { DeleteSessionDialog } from '../../sessions/DeleteSessionDialog';
import type { SessionAchievementEntry } from '../../sessions/SessionAchievements';
import { DiaryRow } from '../../sessions/tower/DiaryRow';
import { Scoreboard, type ScoreFigure } from '../../sessions/tower/Scoreboard';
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
  blipsSentence,
  clockOf,
  countFigure,
  daySpan,
  floorLabelWithMonth,
  longDay,
  longDuration,
  plural,
  hoursFigure,
  houseDuration,
  roundHours,
  scaleLabel,
  shortDay,
  shortDuration,
} from '../../sessions/tower/towerWords';
import { useGameLight } from '../../sessions/tower/useGameLights';
import { focusRing, focusRingInset, textLinkClass } from '../../shell/controls';

// LAS SESIONES DE LA FICHA.
//
// En la pestaña Sessions, «Its lights» (`SessionsTab`): los
// mismos pisos que el edificio de Sesiones, solo con las luces de este juego y
// solo sus días. Los días se agrupan en temporadas (tramos con no más de seis
// noches a oscuras en medio): la última se ve de cerca, las de antes de lejos,
// y entre temporadas se dice cuántas noches estuvo a oscuras. Al lado, lo que
// dicen sus luces y sus sesiones por día, con su nota, sus logros y sus
// acciones; elegir un piso resalta su día en la lista y al revés.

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

// Un día de la lista a la vista. Con dos columnas el panel de al lado va
// pegado y se desplaza solo: se mueve el panel, nunca la página (el piso sigue
// donde está). En una columna la lista va debajo: solo al elegir un piso se
// baja hasta ella, como siempre; al llegar desde el Overview, no.
const showInList = (
  list: HTMLElement | null,
  aside: HTMLElement | null,
  key: DayKey,
  fromFloor: boolean,
): void => {
  const item = list?.querySelector<HTMLElement>(`[data-game-day="${key}"]`);
  if (!item || !aside) return;
  if (getComputedStyle(aside).position === 'sticky') {
    const top = item.getBoundingClientRect().top - aside.getBoundingClientRect().top;
    const bottom = top + item.offsetHeight;
    if (top < 0 || bottom > aside.clientHeight) aside.scrollTo({ top: aside.scrollTop + top - 12 });
  } else if (fromFloor) {
    item.scrollIntoView({ block: 'nearest' });
  }
};

const darkNights = (nights: number): string => plural(nights, 'dark night');

export const SessionsTab = ({
  gameId,
  iterations,
  aside,
  landOn = null,
}: {
  gameId: GameId;
  iterations: IterationDetail[];
  // La columna derecha que pone la ficha (el History).
  aside?: React.ReactNode;
  // Llegar a un día desde el Overview (una frase o un piso): se elige, su
  // temporada se acerca si estaba lejos y el piso se pone a la vista.
  landOn?: { key: DayKey; at: number } | null;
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
  // «Hoy» es el piso de ahora (de 06:00 a 06:00, `shared/playDay`), como las luces.
  const today = useMemo(() => playDayOf(now), [now]);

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
  // El día de la fila bajo el puntero: su piso se marca en el edificio.
  const [hoverKey, setHoverKey] = useState<DayKey | null>(null);
  const shortDayOf = (key: DayKey): string => shortDay(key, today);
  const listRef = useRef<HTMLDivElement>(null);
  const towerRef = useRef<HTMLDivElement>(null);

  // La regla de horas se pega bajo la cabecera de la ficha (que también va
  // pegada arriba): se mide dónde acaba esa cabecera mientras se baja.
  const [scaleTop, setScaleTop] = useState(0);
  // El alto de la ventana de la ficha: el panel de al lado no pasa de lo que
  // queda bajo la cabecera.
  const [room, setRoom] = useState(0);
  const asideRef = useRef<HTMLElement>(null);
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
        setRoom(scroller.clientHeight);
      });
    };
    measure();
    scroller.addEventListener('scroll', measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    observer.observe(scroller);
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
  // Con otro playthrough elegido arriba, la sesión del aviso no está en la
  // lista: se vuelve a «All playthroughs» para que se vea y destelle.
  const flashIsOurs =
    flashSessionId !== null && allSessions.some((session) => session.id === flashSessionId);
  if (flashIsOurs && iterationId !== null && !sessionsById.has(flashSessionId)) {
    setIterationId(null);
  }
  // Y si es nuestra pero no tiene luz (una sesión de 0 s, BIB-H13), no hay
  // fila que la consuma: se da por vista. Si no, la petición seguía pendiente y
  // la ficha se abría en Sessions cada vez que volvías a ella (BIB-H15).
  const flashHasNoRow =
    flashIsOurs &&
    iterationId === null &&
    flashKey === null &&
    !lights.some(
      (light) =>
        light.id === flashSessionId && (light.precision === 'month' || light.precision === 'year'),
    );
  useEffect(() => {
    if (flashHasNoRow) consumeSessionFlash();
  }, [flashHasNoRow]);

  // El día que espera a ponerse a la vista en el panel: al llegar desde el
  // Overview la pestaña acaba de montarse y el panel aún no tiene su alto
  // (`room`), así que se espera a medirlo.
  const pendingInList = useRef<DayKey | null>(null);
  useEffect(() => {
    if (!scrollTo) return;
    const floor = towerRef.current?.querySelector<HTMLElement>(`[data-floor="${scrollTo.key}"]`);
    // La página solo se mueve hasta el piso; la lista se mueve dentro de su panel.
    floor?.scrollIntoView({ block: 'center' });
    pendingInList.current = scrollTo.key;
  }, [scrollTo]);
  useEffect(() => {
    if (pendingInList.current === null || room === 0) return;
    showInList(listRef.current, asideRef.current, pendingInList.current, false);
    pendingInList.current = null;
  }, [scrollTo, room]);

  const spellOfKey = (key: DayKey): number =>
    spells.findIndex(
      (spell) => (days[spell.from]?.key ?? '') <= key && (days[spell.to]?.key ?? '') >= key,
    );
  const pickFloor = (key: DayKey): void => {
    setPicked(key);
    showInList(listRef.current, asideRef.current, key, true);
  };
  const go = (key: DayKey): void => {
    const index = spellOfKey(key);
    if (index >= 0) setNearPick(index);
    setPicked(key);
    setScrollTo((previous) => ({ key, at: (previous?.at ?? 0) + 1 }));
  };

  // Los arranques cortos de cada día van plegados («And two starts of under two
  // minutes»); los días de esta lista están desplegados.
  const [openBlips, setOpenBlips] = useState<ReadonlySet<string>>(new Set());
  const unfoldBlips = (key: DayKey): void => {
    if (!days.some((day) => day.key === key && day.lights.some(isBlip))) return;
    setOpenBlips((previous) => (previous.has(key) ? previous : new Set(previous).add(key)));
  };

  const [seenLanding, setSeenLanding] = useState<number | null>(null);
  if (landOn && landOn.at !== seenLanding && days.length > 0) {
    setSeenLanding(landOn.at);
    const index = spellOfKey(landOn.key);
    if (index >= 0) setNearPick(index);
    setPicked(landOn.key);
    setScrollTo({ key: landOn.key, at: landOn.at });
    // Llegar a un día desde el Overview (la cifra «Last», un piso, el
    // calendario) es pedir verlo: si lo que tiene son arranques cortos, se
    // despliegan (BIB-H15; antes el día elegido salía plegado y vacío).
    unfoldBlips(landOn.key);
  }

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
          marked={hoverKey === day.key && picked !== day.key}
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
      <span className={cn(towerGridClass, 'min-h-[30px] items-end pt-1')}>
        <span className="col-start-2 flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 px-3 pb-1.5 text-[13.5px] leading-[18px] text-dust">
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
          onClick={() => {
            setNearPick(index);
            // La lista baja hasta esa temporada (dentro de su panel).
            const panel = asideRef.current;
            const target = panel?.querySelector<HTMLElement>(`[data-list-spell="${index}"]`);
            if (panel && target) {
              panel.scrollTo({
                top:
                  panel.scrollTop +
                  target.getBoundingClientRect().top -
                  panel.getBoundingClientRect().top -
                  8,
              });
            }
          }}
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

  // La lista entera, por temporada y dentro por día: cada sesión del
  // playthrough que se mira, con sus acciones a la vista.
  const coarseLights = lights
    .filter((light) => light.precision === 'month' || light.precision === 'year')
    .sort((a, b) => b.start - a.start);
  const closed = sessions.filter((session) => session.endedAt !== null);
  const maxSeconds = Math.max(0, ...closed.map((session) => session.durationSec ?? 0));
  const moments = useMemo(
    () =>
      momentsBySession(
        deriveMoments(
          allSessions.map((session) => ({
            id: session.id,
            gameId,
            startedAt: session.startedAt,
            endedAt: session.endedAt,
            durationSec: session.durationSec,
            isManual: session.isManual,
          })),
        ),
      ),
    [allSessions, gameId],
  );
  // La sesión del aviso de cierre puede ser un arranque corto, plegado en
  // «And ten starts of under two minutes»: sin desplegarlo no hay fila que
  // destelle ni que se vea (ARM-H18). Se despliega su día, y se queda abierto.
  const flashedBlipDay =
    flashKey !== null &&
    days
      .find((day) => day.key === flashKey)
      ?.lights.some((light) => light.id === flashSessionId && isBlip(light))
      ? flashKey
      : null;
  if (flashedBlipDay !== null && !openBlips.has(flashedBlipDay)) {
    setOpenBlips((previous) => new Set(previous).add(flashedBlipDay));
  }

  const rowOf = (light: TowerLight, dayLabel: string, hit: boolean): React.JSX.Element => {
    const session = sessionsById.get(light.id) ?? null;
    return (
      <FlashLine key={light.id} flash={light.id === flashSessionId}>
        <DiaryRow
          light={light}
          session={session}
          timeFormat={timeFormat}
          showGame={false}
          title={title}
          coverUrl={coverUrl}
          color={color}
          dayLabel={dayLabel}
          moments={moments.get(light.id) ?? []}
          achievements={unlocks.bySession.get(light.id) ?? []}
          isRecord={
            closed.length > 1 &&
            session !== null &&
            session.endedAt !== null &&
            (session.durationSec ?? 0) > 0 &&
            session.durationSec === maxSeconds
          }
          landing={light.id === flashSessionId}
          highlighted={hit}
          onOpenAchievement={requestAchievementFlash}
          onDelete={session ? () => setPendingDelete(session) : undefined}
          onHover={(on) => setHoverKey(on ? floorKeyOf(light.start) : null)}
        />
      </FlashLine>
    );
  };

  const shownHours = shownIterations.reduce((sum, iteration) => sum + iteration.hours, 0);
  const figures: ScoreFigure[] = [
    { label: 'Played', value: shownHours * 3600, format: hoursFigure, lead: true },
    { label: 'Sessions', value: sessions.length, format: countFigure },
    { label: 'Average sitting', value: facts.average, format: hoursFigure },
    {
      label: 'Longest sitting',
      value: facts.longest?.light.seconds ?? 0,
      format: hoursFigure,
      detail: facts.longest ? shortDayOf(facts.longest.key) : undefined,
    },
    { label: 'Days lit', value: facts.litDays, format: countFigure },
  ];

  const playthroughs = iterations.length > 1;

  return (
    <div
      data-game-lights
      className="relative flex flex-col gap-6"
      style={
        {
          ...towerVars,
          '--side-top': `${scaleTop + 14}px`,
          '--side-max': room > 0 ? `${Math.max(320, room - scaleTop - 28)}px` : 'none',
        } as React.CSSProperties
      }
    >
      <LightTipRoot />
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <Scoreboard figures={figures} label="This playthrough" />
        {playthroughs && (
          <div role="radiogroup" aria-label="Playthrough" className="flex flex-wrap gap-1.5">
            {[
              {
                id: null,
                label: 'All playthroughs',
                hours: iterations.reduce((sum, entry) => sum + entry.hours, 0),
              },
              // El mismo número que el panel del Overview (BIB-H30).
              ...iterations.map((entry, index) => ({
                id: entry.id,
                label: playthroughName(entry.label, index),
                hours: entry.hours,
              })),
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
                  'flex h-9 cursor-pointer items-baseline gap-2 rounded-full border px-[13px] text-[13.5px] leading-9 font-medium',
                  iterationId === option.id
                    ? 'border-phosphor/60 bg-phosphor/10 text-phosphor-hi'
                    : 'border-line-strong bg-[rgb(12_16_18/0.6)] text-bone hover:border-phosphor',
                  focusRing,
                )}
              >
                {option.label}
                <span className="text-dust tabular-nums">{hoursFigure(option.hours * 3600)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div
        className={cn(
          'grid items-start gap-x-8 gap-y-8',
          "grid-cols-[minmax(0,42fr)_minmax(0,58fr)] [grid-template-areas:'building_list'_'side_side']",
          'min-[1300px]:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]',
          "min-[1700px]:grid-cols-[minmax(0,34fr)_minmax(0,46fr)_minmax(320px,360px)] min-[1700px]:[grid-template-areas:'building_list_side']",
        )}
      >
        <div
          className="min-w-0 [grid-area:building] max-[1299px]:[--tower-lw:54px] max-[1299px]:[--tower-rw:64px]"
          ref={towerRef}
        >
          <h2 className="font-display text-[26px] leading-none font-bold tracking-[0.3px] text-bone">
            Its lights
          </h2>
          {sessions.length === 0 ? (
            <div className="mt-4 flex items-center gap-3 rounded-md border border-dashed border-line-strong bg-[rgb(7_11_15/0.5)] px-5 py-6 text-body text-dust">
              <NotebookPen aria-hidden size={16} className="flex-none" />
              No sessions yet. Play it from here or let Afterplay notice it running, and its first
              light goes on.
            </div>
          ) : (
            <>
              {/* La regla va pegada solo mientras haya pisos debajo: su caja acaba en el último. */}
              <div>
                <HourScale
                  labelOf={(hour) => scaleLabel(hour, timeFormat)}
                  className="mt-3"
                  top={scaleTop}
                />
                <div onKeyDown={onTowerKeyDown}>{building}</div>
              </div>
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

        {/* La lista: el panel va pegado bajo la cabecera de la ficha, no más alto
            que lo que queda de ventana, y se desplaza solo. */}
        <section
          ref={asideRef}
          aria-label="Its sessions"
          data-game-side
          className={cn(
            'min-w-0 [grid-area:list]',
            'sticky top-(--side-top) max-h-(--side-max) overflow-y-auto overscroll-contain pr-2',
            '[scrollbar-color:rgb(233_228_216/0.18)_transparent] [scrollbar-width:thin]',
          )}
        >
          <h2 className="mb-2 font-display text-[26px] leading-none font-bold tracking-[0.3px] text-bone">
            Its sessions
            <span className="ml-3 font-sans text-small font-normal tracking-normal text-dust">
              {plural(sessions.length, 'session')}
            </span>
          </h2>
          <div ref={listRef} className="flex flex-col gap-5 pb-4">
            {[...spells.keys()].reverse().map((index) => {
              const spell = spells[index] as Spell;
              const spellDays = days
                .slice(spell.from, spell.to + 1)
                .filter((day) => day.lights.length > 0)
                .reverse();
              return (
                <section
                  key={`list-${index}`}
                  data-list-spell={index}
                  aria-label={spellTitle(spell)}
                  className="scroll-mt-2"
                >
                  <header className="sticky top-0 z-2 flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line-strong bg-[rgb(10_14_18/0.94)] px-2 py-2 backdrop-blur-sm">
                    <button
                      type="button"
                      onClick={() => go(days[spell.from]?.key ?? '')}
                      className={cn(
                        'min-h-8 cursor-pointer rounded-xs text-left text-[14.5px] font-semibold text-bone hover:text-phosphor-hi',
                        focusRingInset,
                      )}
                    >
                      {spellTitle(spell)}
                    </button>
                    <span className="text-small text-dust tabular-nums">{spellDetail(spell)}</span>
                  </header>
                  <ul className="flex flex-col">
                    {spellDays.map((day) => {
                      const ordered = [...day.lights].reverse();
                      const shown = ordered.filter((light) => !isBlip(light));
                      const blips = ordered.filter(isBlip);
                      const hit = picked === day.key;
                      const label = shortDayOf(day.key);
                      const opened = openBlips.has(day.key);
                      return (
                        <li
                          key={day.key}
                          data-game-day={day.key}
                          className={cn(
                            'scroll-mt-12 border-b border-line last:border-b-0',
                            hit && 'bg-phosphor/4',
                          )}
                        >
                          <ul className="flex flex-col">
                            {shown.map((light, row) => rowOf(light, row === 0 ? label : '', hit))}
                            {blips.length > 0 && (
                              <li>
                                <button
                                  type="button"
                                  aria-expanded={opened}
                                  onClick={() =>
                                    setOpenBlips((previous) => {
                                      const next = new Set(previous);
                                      if (next.has(day.key)) next.delete(day.key);
                                      else next.add(day.key);
                                      return next;
                                    })
                                  }
                                  className={cn(
                                    'min-h-9 cursor-pointer rounded-xs py-1 pl-2 text-left text-[13.5px] text-dust hover:text-bone hover:underline',
                                    focusRingInset,
                                  )}
                                >
                                  {opened
                                    ? 'Hide the short starts'
                                    : `${shown.length === 0 ? `${label}. ` : ''}${blipsSentence(
                                        blips.map((light) => light.start),
                                        timeFormat,
                                      )}`}
                                </button>
                              </li>
                            )}
                            {opened &&
                              blips.map((light, row) =>
                                rowOf(light, shown.length === 0 && row === 0 ? label : '', hit),
                              )}
                          </ul>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
            {coarseLights.length > 0 && (
              <section aria-label="Written down by hand, without a day">
                <header className="border-b border-line-strong px-2 py-2 text-[14.5px] font-semibold text-bone">
                  Written down by hand, without a day
                </header>
                <ul className="flex flex-col">
                  {coarseLights.map((light) =>
                    rowOf(
                      light,
                      light.precision === 'month'
                        ? formatMonthYear(new Date(light.start))
                        : String(new Date(light.start).getFullYear()),
                      false,
                    ),
                  )}
                </ul>
              </section>
            )}
            {sessions.length === 0 && (
              <p className="px-2 py-4 text-body text-dust">No sessions in this playthrough yet.</p>
            )}
          </div>
        </section>

        <aside
          className="flex min-w-0 flex-col gap-[26px] [grid-area:side] max-[1699px]:grid max-[1699px]:grid-cols-2 max-[1699px]:items-start"
          aria-label="What its lights say"
        >
          <LightsSay title="What its lights say" rows={says} onGo={go} />
          <TimeByDevice sessions={allSessions} />
          {aside}
        </aside>
      </div>

      <DeleteSessionDialog
        session={
          pendingDelete
            ? {
                id: pendingDelete.id,
                label: `${formatByPrecision(pendingDelete.startedAt, pendingDelete.datePrecision, timeFormat)} · ${houseDuration(pendingDelete.durationSec ?? 0)}`,
              }
            : null
        }
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
};

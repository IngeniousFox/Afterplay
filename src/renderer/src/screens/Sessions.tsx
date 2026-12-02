import { formatDayMonth, formatDayMonthYear } from '../../../shared/format';
import { Plus, RefreshCw } from 'lucide-react';
import { prefersReducedMotion } from '../components/fx/motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useNavigationType } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { SessionId } from '../../../shared/entityIds';
import type { SessionUnlock, SessionWithGame } from '../../../shared/types';
import { DeleteSessionDialog } from '../components/sessions/DeleteSessionDialog';
import { DayChip, DevicePicker, GamePicker } from '../components/sessions/JournalFilterBar';
import {
  droppedFilterLine,
  PERIODS,
  periodRange,
  useJournalParams,
  type DroppedFilter,
} from '../components/sessions/journalFilters';
import { MonthStoryCard } from '../components/sessions/MonthStoryCard';
import { usePendingActions } from '../components/sessions/PendingActions';
import { PendingTray } from '../components/sessions/PendingTray';
import { pendingForDevice } from '../components/sessions/pendingTrayModel';
import { Diary } from '../components/sessions/tower/Diary';
import { DiaryTopFloor } from '../components/sessions/tower/DiaryTopFloor';
import { setDiaryTop } from '../components/sessions/tower/diaryTop';
import { PENDING_LIGHT } from '../components/sessions/tower/gameLight';
import { HowLongYouSit, MostPlayed, WhenYouPlay } from '../components/sessions/tower/NumbersRail';
import { RunningNow, Scoreboard, type ScoreFigure } from '../components/sessions/tower/Scoreboard';
import { LightsSay } from '../components/sessions/tower/SidePieces';
import {
  Cornice,
  FarFloors,
  FloorRow,
  HourScale,
  LightTipRoot,
  NightSky,
  Roof,
  Street,
  type FarFloor,
  type FloorLook,
} from '../components/sessions/tower/TowerParts';
import {
  onTowerKeyDown,
  towerGridClass,
  towerVars,
  type LightTipPayload,
} from '../components/sessions/tower/towerKit';
import {
  finishKeyOf,
  lightsFromManualHours,
  lightsFromPending,
  lightsFromSessions,
} from '../components/sessions/tower/towerLights';
import {
  buildTower,
  floorKeyOfLight,
  inPeriod,
  isNearMonth,
  legendGames,
  lightIsOn,
  openingFloor,
  scopedCoarse,
  scopedDays,
  towerFacts,
  usualWeek,
  type FinishMark,
  type Scope,
  type TowerFloor,
  type TowerLight,
  type TowerMonth,
} from '../components/sessions/tower/towerModel';
import { saysRows, signLines } from '../components/sessions/tower/towerSays';
import {
  addDaysTo,
  dateOfKey,
  dayKeyOf,
  floorKeyOf,
  floorsFilter,
  floorStartOf,
  monthKeyOf,
  type DayKey,
} from '../components/sessions/tower/towerTime';
import {
  clockOf,
  countFigure,
  daysFigure,
  fullDate,
  hoursFigure,
  houseDuration,
  floorLabel,
  longDay,
  longDuration,
  monthFigureLine,
  monthName,
  numberWord,
  playedDetail,
  lightWhen,
  plural,
  roundHours,
  scaleLabel,
  shortDuration,
} from '../components/sessions/tower/towerWords';
import { useGameLights } from '../components/sessions/tower/useGameLights';
import { useSessionLights } from '../components/sessions/tower/useSessionLights';
import {
  buttonSize,
  focusRing,
  primaryButtonClass,
  secondaryButtonClass,
  textLinkClass,
} from '../components/shell/controls';
import { useShell } from '../components/shell/shellContext';
import { SegmentedControl } from '../components/ui/segmented-control';
import { useSessionUnlocks } from '../hooks/achievements';
import { useDeviceContext } from '../hooks/devices';
import { useGames } from '../hooks/games';
import { useMemories } from '../hooks/memories';
import { usePendingSessions } from '../hooks/sessions';
import { useTimeFormat } from '../hooks/settings';
import { useStateEvents } from '../hooks/stateEvents';
import { useSessionStats } from '../hooks/stats';
import { playedIn } from '../../../shared/domain/statsTotals';
import { useNow } from '../hooks/useNow';
import { getStoredScroll, useScrollMemory } from '../hooks/useScrollMemory';
import { requestAchievementFlash } from '../lib/achievementFlash';

// LA PESTAÑA SESSIONS: TU EDIFICIO.
//
// Estás en la calle, de noche, mirando el edificio donde juegas. Un piso por
// día (de 06:00 a 06:00), una ventana por hora; una franja encendida es una
// sesión, del color de su juego. El edificio ES el dato: no hay gráficas al
// lado. En el tejado, el cartel con lo jugado; abajo, la calle y lo que se
// apuntó a mano antes de que la app midiera.
//
// · Los tres últimos meses se ven de cerca; los de antes, de lejos (pisos finos
//   en un lienzo), y se acercan al pulsar su cornisa.
// · Elegir un piso (clic, Intro, flechas) abre ese día al lado.
// · Al lado: lo que dicen las luces (cada frase lleva a su piso), una semana de
//   costumbre y qué juego es cada luz (elegir uno deja encendidas solo las suyas).
// · Los filtros siguen en la URL (journalFilters.ts): el juego es la leyenda, el
//   día es el piso elegido, el periodo recorta el cartel, las frases, la semana
//   y la leyenda, y el dispositivo, solo con más de uno.
// · Se mantiene lo de antes: la sesión en marcha (también la de otro PC), las
//   de emulador sin asignar con Assign y Delete, las notas, los logros, borrar,
//   la tarjeta del mes y los juegos terminados.

const NO_UNLOCK_TIMES: { sessionId: string; at: Date }[] = [];

const chipClass = cn(
  'h-9 flex-none cursor-pointer rounded-full border border-line-strong bg-[rgb(12_16_18/0.6)] px-[13px] text-[13.5px] font-medium text-bone transition-[border-color] duration-150 hover:border-phosphor',
  focusRing,
);

// La clave del scroll del edificio (hooks/useScrollMemory).
const SESSIONS_SCROLL_KEY = 'sessions';

export const Sessions = (): React.JSX.Element => {
  const navigate = useNavigate();
  const { openAddGame } = useShell();
  const { gameId, deviceId, period, day, invalidDay, update } = useJournalParams();
  const { data: timeFormat = '24h' } = useTimeFormat();
  const { devices, hasSeveral, thisDeviceId, nameOf } = useDeviceContext();

  const lightsFilter = useMemo(
    () => ({ gameId: null, deviceId, from: null, to: null }),
    [deviceId],
  );
  const lightsQuery = useSessionLights(lightsFilter);
  const { data: allPending = [], isSuccess: pendingLoaded } = usePendingSessions();
  // Las pendientes son del PC que las grabó (P2-H3): con «this PC» siguen ahí.
  const pending = useMemo(
    () => pendingForDevice(allPending, deviceId, thisDeviceId),
    [allPending, deviceId, thisDeviceId],
  );
  const { data: stateEvents = [], isSuccess: stateEventsLoaded } = useStateEvents();
  const gamesQuery = useGames();
  const { data: sessionStats } = useSessionStats();
  const library = useMemo(() => gamesQuery.data ?? [], [gamesQuery.data]);
  const { data: memories = [] } = useMemories();
  const unlocksQuery = useSessionUnlocks();
  const sessionUnlocks = unlocksQuery.data;

  // Los logros llegan por su propio aviso (no por el de sesiones): cuando
  // cambian, la fachada vuelve a pedir sus instantes.
  const { refetch: refetchLights } = lightsQuery;
  const unlocksSeen = useRef(unlocksQuery.dataUpdatedAt);
  useEffect(() => {
    if (unlocksQuery.dataUpdatedAt === unlocksSeen.current) return;
    unlocksSeen.current = unlocksQuery.dataUpdatedAt;
    void refetchLights();
  }, [unlocksQuery.dataUpdatedAt, refetchLights]);

  const data = lightsQuery.data;

  const hasLive =
    (data?.sessions.some((session) => session.endedAt === null) ?? false) ||
    pending.some((session) => session.endedAt === null);
  // EL RELOJ DE LA PANTALLA (SES-H18). Antes solo corría con una sesión en
  // marcha, así que sin ella la pantalla se quedaba en el día en que se abrió.
  // Ahora corre siempre: cada 30 s con algo en marcha (la luz crece), cada
  // minuto si no. Sin nada en marcha, lo que se calcula con la hora (`clock`)
  // es el principio del piso de hoy, que solo cambia a las 06:00: el edificio
  // no se recalcula cada minuto, pero el piso nuevo sale en cuanto toca.
  //
  // «Hoy» es el piso de ahora (la regla de las 06:00, towerTime.ts, SES-H16 y
  // SES-H17): a las 00:30 del lunes sigue siendo el domingo, así que la semana
  // (y la sesión que empezó el domingo a las 23:57) no cambian hasta las 06:00.
  const now = useNow(true, hasLive ? 30_000 : 60_000);
  const floorKey = floorKeyOf(now);
  const clock = hasLive ? now : floorStartOf(dateOfKey(floorKey)).getTime();
  const today = useMemo(() => dateOfKey(floorKey), [floorKey]);

  // Los juegos que salen en el edificio: título y carátula (de la fachada, y si
  // un terminado no tiene sesiones, de la biblioteca).
  const gameInfo = useMemo(() => {
    const map = new Map<string, { title: string; coverUrl: string | null }>();
    for (const game of library) map.set(game.id, { title: game.title, coverUrl: game.coverUrl });
    for (const game of data?.games ?? []) {
      map.set(game.id, { title: game.title, coverUrl: game.coverUrl });
    }
    return map;
  }, [library, data]);
  const lightSources = useMemo(
    () => [...gameInfo].map(([id, info]) => ({ id, coverUrl: info.coverUrl })),
    [gameInfo],
  );
  const lightOf = useGameLights(lightSources);
  const pendingById = useMemo(
    () => new Map(pending.map((session) => [session.id, session])),
    [pending],
  );
  const titleOf = (id: string): string => gameInfo.get(id)?.title ?? 'A game';
  const colorOf = (id: string): string => (id.startsWith('pending:') ? PENDING_LIGHT : lightOf(id));

  // Las horas apuntadas a mano en un playthrough (Edit), con la fecha que les
  // da el resto de la app (SES-H12): solo sin filtro de dispositivo, porque no
  // son de ningún PC.
  const manualHours = useMemo(
    () =>
      deviceId === null
        ? lightsFromManualHours(library, stateEvents)
        : { lights: [], undated: { seconds: 0, games: 0 } },
    [library, stateEvents, deviceId],
  );
  const lights = useMemo<TowerLight[]>(
    () => [
      ...lightsFromSessions(data?.sessions ?? [], data?.unlocks ?? [], clock, thisDeviceId),
      // Las pendientes del filtro: todas, o las del PC elegido (P2-H3).
      ...lightsFromPending(pending, clock),
      ...manualHours.lights,
    ],
    [data, pending, clock, thisDeviceId, manualHours],
  );
  const finished = useMemo<FinishMark[]>(
    () =>
      stateEvents.flatMap((event) => {
        const key = finishKeyOf(event);
        return key === null ? [] : [{ gameId: event.gameId, key }];
      }),
    [stateEvents],
  );
  const tower = useMemo(() => buildTower(lights, finished, clock), [lights, finished, clock]);

  // UN FILTRO QUE NO SE PUEDE APLICAR (SES-H6): un dispositivo o un juego que
  // no hay, un día imposible («2026-02-31») o, al llegar por un enlace, un día
  // sin ninguna sesión («2099-01-01»). Se quitan de la URL, la pantalla enseña
  // la vista sin ellos y una línea dice por qué (antes se quitaban, o se
  // aceptaban, en silencio). Se mira cuando ya ha llegado lo que hace falta
  // para comprobarlo (sin ello, todo parecería inventado). El día solo se mira
  // el que trae el enlace: un piso vacío elegido en el edificio vale.
  const [linkNotice, setLinkNotice] = useState<string | null>(null);
  // Los días elegidos aquí (`pick`) no se comprueban, y uno ya comprobado
  // tampoco (si luego se borra su única sesión, no es culpa del enlace). Todos
  // los elegidos, no solo el último: entre elegir uno y que la URL cambie, la
  // pantalla aún pinta el de antes, y comprobarlo entonces quitaba el nuevo.
  const [pickedHere, setPickedHere] = useState<ReadonlySet<DayKey>>(() => new Set());
  const [checkedDay, setCheckedDay] = useState<DayKey | null>(null);
  const dayKey = day ? dayKeyOf(day) : null;
  const everythingLoaded =
    gamesQuery.isSuccess && lightsQuery.isSuccess && stateEventsLoaded && pendingLoaded;
  const deviceGone =
    deviceId !== null && thisDeviceId !== null && !devices.some((d) => d.id === deviceId);
  const gameGone =
    gameId !== null &&
    gamesQuery.isSuccess &&
    lightsQuery.isSuccess &&
    !gamesQuery.data.some((game) => game.id === gameId) &&
    !(lightsQuery.data?.games ?? []).some((game) => game.id === gameId);
  let dayGone = invalidDay;
  if (
    !invalidDay &&
    dayKey !== null &&
    !pickedHere.has(dayKey) &&
    dayKey !== checkedDay &&
    everythingLoaded
  ) {
    const floor = tower.floors.get(dayKey);
    const lit =
      floor !== undefined && floor.lights.length + floor.hand.length + floor.finished.length > 0;
    if (lit) setCheckedDay(dayKey);
    else dayGone = true;
  }
  const dropped: DroppedFilter[] = [
    ...(dayGone ? (['day'] as const) : []),
    ...(gameGone ? (['game'] as const) : []),
    ...(deviceGone ? (['device'] as const) : []),
  ];
  const droppedLine = droppedFilterLine(dropped);
  // Se ajusta al pintar (no en un efecto): la línea se queda hasta que se
  // elige otra cosa, aunque el filtro ya se haya quitado de la URL.
  if (droppedLine !== null && droppedLine !== linkNotice) setLinkNotice(droppedLine);
  useEffect(() => {
    if (!dayGone && !gameGone && !deviceGone) return;
    update({
      ...(dayGone ? { day: null } : {}),
      ...(gameGone ? { game: null } : {}),
      ...(deviceGone ? { device: null } : {}),
    });
  }, [dayGone, gameGone, deviceGone, update]);

  // El alcance: el periodo (por pisos) y el juego elegido en la leyenda.
  const scope = useMemo<Scope>(() => {
    const range = periodRange(period, today);
    return {
      from: range.from ? dayKeyOf(range.from) : null,
      to: range.to ? dayKeyOf(range.to) : null,
      gameId,
    };
  }, [period, today, gameId]);
  const periodScope = useMemo<Scope>(() => ({ ...scope, gameId: null }), [scope]);
  const periodDays = useMemo(() => scopedDays(tower, periodScope), [tower, periodScope]);
  const scopeDays = useMemo(
    () => (gameId === null ? periodDays : scopedDays(tower, scope)),
    [tower, scope, periodDays, gameId],
  );
  // Lo de solo mes o año cuenta en el periodo en que cabe entero (SES-H16).
  const periodCoarse = useMemo(() => scopedCoarse(lights, periodScope), [lights, periodScope]);
  const scopeCoarse = useMemo(
    () => (gameId === null ? periodCoarse : scopedCoarse(lights, scope)),
    [lights, scope, periodCoarse, gameId],
  );
  const periodFacts = useMemo(
    () => towerFacts(periodDays, tower.today, periodCoarse),
    [periodDays, tower.today, periodCoarse],
  );
  const facts = useMemo(
    () => (gameId === null ? periodFacts : towerFacts(scopeDays, tower.today, scopeCoarse)),
    [periodFacts, scopeDays, tower.today, gameId, scopeCoarse],
  );
  const week = useMemo(() => usualWeek(scopeDays), [scopeDays]);
  const legend = useMemo(() => legendGames(periodDays, periodCoarse), [periodDays, periodCoarse]);
  const firstLit = scopeDays.find((entry) => entry.seconds > 0)?.key ?? null;
  const sign = signLines({
    period,
    from: scope.from,
    to: scope.to ? dayKeyOf(addDaysTo(dateOfKey(scope.to), -1)) : null,
    since: firstLit,
    gameTitle: gameId ? (gameInfo.get(gameId)?.title ?? null) : null,
    today,
  });

  // El piso elegido: el de la URL o, si no, el último con una sentada de verdad.
  const opening = useMemo(() => openingFloor(tower), [tower]);
  const picked: DayKey | null = day ? dayKeyOf(day) : opening;

  // El mes de lejos que se ha acercado (uno a la vez).
  // Un día enlazado de un mes lejano (desde Stats, por ejemplo) acerca su mes.
  const [pickedOpen, setOpened] = useState<string | null>(null);
  const pickedMonth = picked ? monthKeyOf(picked) : null;
  const opened =
    pickedOpen ??
    (day && pickedMonth && !isNearMonth(pickedMonth, tower.today, null) ? pickedMonth : null);
  const [scrollTo, setScrollTo] = useState<{ key: DayKey; at: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  // Volver a Sessions desde la ficha de un juego deja el edificio donde
  // estaba (ARM-H16), como Library. Se lee antes de montar: si había scroll
  // guardado y se vuelve con «atrás», no se salta al piso de la URL.
  const navigationType = useNavigationType();
  const [returning] = useState(
    () => navigationType === 'POP' && getStoredScroll(SESSIONS_SCROLL_KEY) > 0,
  );
  const scrollMemory = useScrollMemory<HTMLDivElement>(SESSIONS_SCROLL_KEY);
  const { attachRef: attachScrollMemory } = scrollMemory;
  const attachScroller = useCallback(
    (element: HTMLDivElement | null) => {
      scrollRef.current = element;
      attachScrollMemory(element);
    },
    [attachScrollMemory],
  );

  const scrollToFloor = (key: DayKey, smooth: boolean): void => {
    const scroller = scrollRef.current;
    const floor = scroller?.querySelector<HTMLElement>(`[data-floor="${key}"]`);
    if (!scroller || !floor) return;
    const top =
      floor.getBoundingClientRect().top -
      scroller.getBoundingClientRect().top +
      scroller.scrollTop -
      scroller.clientHeight * 0.4;
    scroller.scrollTo({ top, behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto' });
  };

  useEffect(() => {
    if (scrollTo) scrollToFloor(scrollTo.key, true);
  }, [scrollTo]);

  // Al llegar con un día en la URL, el edificio se abre en ese piso.
  const landed = useRef(false);
  const hasFloors = tower.months.length > 0;
  useEffect(() => {
    if (landed.current || !hasFloors) return;
    landed.current = true;
    if (day && !returning) scrollToFloor(dayKeyOf(day), false);
  }, [hasFloors, day, returning]);

  const pick = (key: DayKey): void => {
    setLinkNotice(null);
    setPickedHere((previous) => (previous.has(key) ? previous : new Set(previous).add(key)));
    update({ day: new Date(`${key}T00:00:00`) });
  };
  const go = (key: DayKey): void => {
    const month = monthKeyOf(key);
    if (!isNearMonth(month, tower.today, opened)) setOpened(month);
    pick(key);
    setScrollTo({ key, at: Date.now() });
  };
  const jumpTo = (id: string | null): void => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const target = id ? scroller.querySelector<HTMLElement>(`#${id}`) : null;
    const top = target
      ? target.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop -
        34
      : 0;
    scroller.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  // Las luces de cada sesión (los trofeos con nombre, para el día elegido).
  const unlocksBySession = useMemo(() => {
    const map = new Map<SessionId, SessionUnlock[]>();
    for (const unlock of sessionUnlocks ?? []) {
      const list = map.get(unlock.sessionId) ?? [];
      list.push(unlock);
      map.set(unlock.sessionId, list);
    }
    return map;
  }, [sessionUnlocks]);

  const recapByMonth = useMemo(
    () =>
      new Map(
        memories
          .filter((memory) => memory.scopeType === 'month')
          .map((memory) => [memory.scopeKey, memory]),
      ),
    [memories],
  );

  // Lo apuntado a mano sin fecha (ni de fin ni de principio del playthrough,
  // o de un juego sin final): la frase de la calle, «before it» (SES-H12). Lo
  // que tiene fecha ya está en su piso o al pie de su mes.
  const handWritten = deviceId === null ? manualHours.undated : null;

  const [pendingDelete, setPendingDelete] = useState<SessionWithGame | null>(null);
  const pendingActions = usePendingActions();

  // ── Una luz: su color, si está encendida y lo que dice al señalarla ──
  const tipOf = (light: TowerLight): LightTipPayload => {
    const waiting = light.pending ? pendingById.get(light.id) : undefined;
    const title = waiting
      ? `${waiting.emulatorName}, not linked to a game yet`
      : titleOf(light.gameId);
    // Una abierta en otro PC dice dónde y hasta cuándo cuenta (P3-H2).
    const parts = [lightWhen(light, nameOf(light.deviceId), now, timeFormat)];
    if (light.unlocks.length > 0) parts.push(plural(light.unlocks.length, 'achievement'));
    if (light.note) parts.push('With a note');
    return { title, detail: parts.join('. ') };
  };

  const floorRow = (floor: TowerFloor): React.JSX.Element => {
    // Lo jugado ese día en sesiones: las horas apuntadas a mano con esa fecha
    // dejan su marca rayada pero no encienden el piso ni suman en su cifra (P3-H3).
    const own = gameId
      ? [...floor.lights, ...floor.hand]
          .filter((light) => light.gameId === gameId && !light.written)
          .reduce((sum, light) => sum + light.seconds, 0)
      : floor.seconds;
    const looks: FloorLook[] = floor.lights.map((light) => ({
      light,
      color: colorOf(light.gameId),
      on: lightIsOn(light, floor.key, scope),
      tip: tipOf(light),
    }));
    const hand = floor.hand.filter((light) => gameId === null || light.gameId === gameId);
    const count = [...floor.lights, ...floor.hand].filter(
      (light) => !light.written && (gameId === null || light.gameId === gameId),
    ).length;
    return (
      <DiaryTopFloor
        key={floor.key}
        dayKey={floor.key}
        label={floorLabel(floor.key)}
        total={own > 0 ? shortDuration(own) : ''}
        lights={looks}
        hand={
          hand.length > 0
            ? {
                title: 'No time recorded',
                detail: `${longDuration(hand.reduce((sum, light) => sum + light.seconds, 0))} written down by hand, ${[...new Set(hand.map((light) => titleOf(light.gameId)))].join(', ')}`,
              }
            : null
        }
        finished={floor.finished
          .filter((mark) => gameId === null || mark.gameId === gameId)
          .map((mark) => ({ title: titleOf(mark.gameId), color: colorOf(mark.gameId) }))}
        selected={floor.key === picked}
        dim={!inPeriod(floor.key, scope)}
        dark={own === 0}
        size="tab"
        ariaLabel={`${longDay(floor.key, today)}: ${own > 0 ? `${longDuration(own)} in ${plural(count, 'session')}` : 'no lights'}`}
        onPick={pickFloor}
      />
    );
  };

  // Los pisos de lejos de cada mes, calculados una vez por edificio y alcance
  // (P2-H17): antes se rehacían en cada pintado de la pantalla (el día de arriba
  // del diario la repinta al bajarlo), y cada lienzo de lejos —uno por mes, más
  // de cien con años de historia— se volvía a pintar entero en cada paso.
  const farByMonth = useMemo(() => {
    const map = new Map<string, FarFloor[]>();
    for (const month of tower.months) {
      map.set(
        month.key,
        month.floors.map((floor) => ({
          key: floor.key,
          lights: floor.lights.map((light) => ({
            start: light.start,
            end: light.end,
            color: light.pending ? PENDING_LIGHT : lightOf(light.gameId),
            on: lightIsOn(light, floor.key, scope),
          })),
        })),
      );
    }
    return map;
  }, [tower, scope, lightOf]);
  const farFloors = (month: TowerMonth): FarFloor[] => farByMonth.get(month.key) ?? [];

  const monthTitle = (month: TowerMonth): string =>
    `${monthName(month.month)}${month.year === today.getFullYear() ? '' : ` ${month.year}`}`;
  // Con un juego elegido, la cornisa suma lo de ese juego, como sus pisos (SES-H3).
  // La cifra del mes es la de Stats (lo jugado en sesiones, P3-H3); lo apuntado
  // a mano con un día del mes y lo de emulador aún sin juego se dicen aparte.
  const monthDetail = (month: TowerMonth): string => {
    let seconds = month.seconds;
    let litDays = month.litDays;
    let hand = month.handSeconds;
    let waiting = month.pendingSeconds;
    if (gameId !== null) {
      seconds = 0;
      litDays = 0;
      hand = 0;
      waiting = 0;
      for (const floor of month.floors) {
        let own = 0;
        for (const light of [...floor.lights, ...floor.hand]) {
          if (light.gameId !== gameId) continue;
          if (light.written) hand += light.seconds;
          else own += light.seconds;
        }
        seconds += own;
        if (own > 0) litDays += 1;
      }
    }
    return monthFigureLine({ seconds, litDays, handSeconds: hand, pendingSeconds: waiting });
  };

  const monthBlock = (month: TowerMonth): React.JSX.Element => {
    const near = isNearMonth(month.key, tower.today, opened);
    const recap = deviceId === null ? recapByMonth.get(month.key) : undefined;
    const coarse = month.coarse.map((note) => (
      <p key={note.label} className={cn(towerGridClass, 'py-2 text-[13px] text-dust')}>
        <span className="col-start-2 px-1">
          Also in{' '}
          {note.label.endsWith(String(today.getFullYear())) ? note.label.slice(0, -5) : note.label}:{' '}
          {roundHours(note.seconds)} written down by hand, in{' '}
          {note.games === 1 ? 'one game' : `${numberWord(note.games)} games`}.
        </span>
      </p>
    ));
    if (!near) {
      return (
        <section key={month.key} aria-label={monthTitle(month)}>
          <button
            type="button"
            id={`month-${month.key}`}
            data-far-month={month.key}
            onClick={() => setOpened(month.key)}
            aria-label={`Look closer at ${monthTitle(month)}`}
            className={cn(
              'group/far block w-full scroll-mt-10 cursor-pointer text-left',
              focusRing,
            )}
          >
            <Cornice
              title={monthTitle(month)}
              detail={monthDetail(month)}
              aside={
                <span className="text-[12.5px] whitespace-nowrap text-dust group-hover/far:text-phosphor-hi">
                  Look closer
                </span>
              }
            />
            <span className={cn(towerGridClass, 'group-hover/far:brightness-125')}>
              <FarFloors floors={farFloors(month)} className="col-start-2" />
            </span>
          </button>
          {coarse}
        </section>
      );
    }
    return (
      <section key={month.key} aria-label={monthTitle(month)}>
        <Cornice id={`month-${month.key}`} title={monthTitle(month)} detail={monthDetail(month)} />
        {recap && (
          <div className={cn(towerGridClass, 'pt-1.5 pb-2')}>
            <div className="col-start-2">
              <MonthStoryCard
                recap={recap}
                onOpen={() => navigate(`/stats?view=journey&month=${month.key}`)}
              />
            </div>
          </div>
        )}
        {month.floors.map(floorRow)}
        {coarse}
      </section>
    );
  };

  // Los saltos: hoy, los meses de cerca y, con varios años, uno por año.
  const years = [...new Set(tower.months.map((month) => month.year))];
  const jumps: { label: string; target: string | null }[] = [{ label: 'Today', target: null }];
  for (const month of tower.months) {
    const near = isNearMonth(month.key, tower.today, null);
    if (near || years.length === 1)
      jumps.push({ label: monthTitle(month), target: `month-${month.key}` });
  }
  if (years.length > 1) {
    for (const year of years) {
      const newest = tower.months.find(
        (month) => month.year === year && !isNearMonth(month.key, tower.today, null),
      );
      if (newest) jumps.push({ label: String(year), target: `month-${newest.key}` });
    }
  }

  const onlyTitle = gameId ? titleOf(gameId) : null;
  const loading = lightsQuery.isLoading;
  const empty = !loading && !lightsQuery.isError && tower.months.length === 0;

  // El diario va al paso del edificio: elegir un piso lo baja hasta ese día;
  // el día de arriba del diario se marca en el edificio.
  // V19-M2-B: the day at the top of the diary lives in a store of its own
  // (`diaryTop.ts`): only the two floors whose mark changes repaint, not the
  // whole screen, as the diary scrolls.
  useEffect(() => () => setDiaryTop(null), []);
  const [diaryRequest, setDiaryRequest] = useState<{ key: DayKey; at: number } | null>(
    day ? { key: dayKeyOf(day), at: 0 } : null,
  );
  const pickFloor = (key: DayKey): void => {
    pick(key);
    setDiaryRequest({ key, at: Date.now() });
  };
  const goAndShow = (key: DayKey): void => {
    go(key);
    setDiaryRequest({ key, at: Date.now() });
  };
  // El diario cuenta con la misma regla que el marcador y el edificio
  // (SES-H16): los pisos de 06:00 a 06:00 del periodo (towerTime, floorsFilter).
  const diaryFilter = useMemo(
    () => ({ gameId, deviceId, ...floorsFilter(periodRange(period, today)) }),
    [gameId, deviceId, period, today],
  );
  const finishedOn = useMemo(() => {
    const map = new Map<DayKey, string[]>();
    for (const floor of tower.floors.values()) {
      const titles = floor.finished
        .filter((mark) => gameId === null || mark.gameId === gameId)
        .map((mark) => gameInfo.get(mark.gameId)?.title ?? 'A game');
      if (titles.length > 0) map.set(floor.key, titles);
    }
    return map;
  }, [tower, gameId, gameInfo]);

  // Las horas apuntadas a mano con fecha, por piso (el diario las dice en su
  // día, con el mismo total que el piso: SES-H12).
  const handOn = useMemo(() => {
    const map = new Map<DayKey, { seconds: number; titles: string[] }>();
    for (const floor of tower.floors.values()) {
      if (!inPeriod(floor.key, scope)) continue;
      const own = floor.hand.filter(
        (light) => light.written && (gameId === null || light.gameId === gameId),
      );
      if (own.length === 0) continue;
      map.set(floor.key, {
        seconds: own.reduce((sum, light) => sum + light.seconds, 0),
        titles: [...new Set(own.map((light) => gameInfo.get(light.gameId)?.title ?? 'A game'))],
      });
    }
    return map;
  }, [tower, scope, gameId, gameInfo]);

  // LO QUE QUEDA FUERA DEL PERIODO, DICHO (SES-H17, SES-H20). Una sesión es
  // del piso en que empezó, también la que sigue en marcha: una que empezó el
  // domingo y sigue el lunes pasadas las 06:00 es de la semana anterior. En
  // vez de desaparecer sin más, se dice dónde está y se ofrece ir. Igual con
  // un piso elegido fuera del periodo: el diario no puede bajar hasta él.
  const periodName =
    period === 'week' ? 'this week' : period === 'month' ? 'this month' : 'this year';
  const liveOutside = lights.filter(
    (light) =>
      light.live &&
      !light.pending &&
      (gameId === null || light.gameId === gameId) &&
      !inPeriod(floorKeyOfLight(light), scope),
  );
  const pickedOutside = day !== null && picked !== null && !inPeriod(picked, scope);
  const showAllTime = (key: DayKey): void => {
    update({ period: 'all' });
    goAndShow(key);
  };
  const outsideNotes =
    liveOutside.length > 0 || pickedOutside ? (
      <OutsidePeriodNotes
        live={liveOutside.map((light) => ({
          id: light.id,
          key: floorKeyOfLight(light),
          title: titleOf(light.gameId),
          state: light.remote ? `still open on ${nameOf(light.deviceId)}` : 'still running',
          since: clockOf(light.start, timeFormat),
        }))}
        picked={pickedOutside ? picked : null}
        periodName={periodName}
        today={today}
        onShow={showAllTime}
      />
    ) : null;

  const selectedGame = gameId ? (library.find((game) => game.id === gameId) ?? null) : null;
  // All time y el año, sin juego ni dispositivo: los juegos y las horas a mano
  // salen de la misma función que el Journey (shared/domain/statsTotals,
  // playedIn con fecha); semana y mes siguen con el edificio (towerFacts).
  const played =
    gameId === null && deviceId === null && (period === 'all' || period === 'year') && sessionStats
      ? playedIn(library, sessionStats, period === 'all' ? 'all' : today.getFullYear(), {
          dated: true,
        })
      : null;
  const figures: ScoreFigure[] = [
    {
      label: 'Played',
      value: facts.seconds,
      format: hoursFigure,
      lead: true,
      // Lo apuntado a mano y lo de emulador aún sin juego van dentro de
      // «Played»: se dicen, con las cifras del mismo edificio (P3-H3, P3-H4),
      // y así se explica la distancia con lo medido de Stats.
      detail: playedDetail(facts),
      explains: true,
    },
    { label: 'Sessions', value: facts.sessions, format: countFigure },
    ...(gameId === null
      ? [{ label: 'Games', value: played ? played.games : facts.games, format: countFigure }]
      : []),
    {
      label: 'Longest sitting',
      value: facts.longest?.light.seconds ?? 0,
      format: hoursFigure,
      detail: facts.longest && gameId === null ? titleOf(facts.longest.light.gameId) : undefined,
    },
    {
      label: 'Best run',
      value: facts.run?.days ?? 0,
      format: daysFigure,
      detail: facts.current ? <RunningNow days={facts.current.days} /> : undefined,
    },
    { label: 'Days lit', value: facts.litDays, format: countFigure },
  ];

  const bandCard =
    'max-[1699px]:rounded-md max-[1699px]:border max-[1699px]:border-line max-[1699px]:bg-[rgb(12_16_18/0.55)] max-[1699px]:p-4';
  const numbers = (
    <aside
      aria-label="Your numbers"
      data-numbers
      className={cn(
        'grid min-w-0 items-start gap-[26px]',
        'min-[700px]:grid-cols-2 min-[1400px]:grid-cols-4',
        'min-[1700px]:sticky min-[1700px]:top-3.5 min-[1700px]:max-h-[calc(100dvh-7.5rem)] min-[1700px]:grid-cols-1 min-[1700px]:overflow-y-auto min-[1700px]:pr-1.5 min-[1700px]:pb-5',
        '[scrollbar-color:rgb(233_228_216/0.14)_transparent] [scrollbar-width:thin]',
      )}
    >
      <div className={bandCard}>
        <MostPlayed
          games={legend}
          total={periodFacts.seconds}
          only={gameId}
          titleOf={titleOf}
          colorOf={colorOf}
          onOnly={(id) => update({ game: id })}
          onOpen={(id) => navigate(`/games/${id}`)}
        />
      </div>
      {facts.sessions > 0 && (
        <div className={bandCard}>
          <WhenYouPlay week={week} peakHour={facts.hour} timeFormat={timeFormat} />
        </div>
      )}
      {facts.sittings > 0 && (
        <div className={bandCard}>
          <HowLongYouSit facts={facts} />
        </div>
      )}
      <div className={bandCard}>
        <LightsSay
          title="What the lights say"
          rows={saysRows(facts, {
            today,
            timeFormat,
            titleOf,
            withGame: gameId === null,
          }).filter((row) => row.go !== null)}
          onGo={goAndShow}
        />
      </div>
    </aside>
  );

  return (
    <div
      ref={attachScroller}
      onScroll={scrollMemory.onScroll}
      data-sessions-building
      className="relative h-full overflow-x-hidden overflow-y-auto bg-cabinet [scrollbar-color:rgb(233_228_216/0.18)_transparent] [scrollbar-width:thin]"
      style={towerVars}
    >
      <div className="relative isolate min-h-full">
        <NightSky />
        <LightTipRoot />
        <div className="relative mx-auto max-w-[2200px] px-7 pt-[22px] pb-10">
          <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <h1 className="font-display text-[clamp(40px,4vw,60px)] leading-[0.95] font-extrabold tracking-[0.3px] text-bone">
              Sessions
            </h1>
            <div
              role="toolbar"
              aria-label="Session filters"
              className="flex flex-wrap items-center gap-2"
            >
              <SegmentedControl
                aria-label="Period"
                value={period}
                options={PERIODS}
                onChange={(next) => update({ period: next })}
                className="h-9 bg-[rgb(12_16_18/0.6)] [&>button]:h-full"
              />
              <GamePicker
                games={library}
                selected={selectedGame}
                onChange={(next) => update({ game: next })}
              />
              {(hasSeveral || deviceId !== null) && (
                <DevicePicker
                  devices={devices}
                  selected={deviceId}
                  onChange={(next) => update({ device: next })}
                />
              )}
              {day && (
                <DayChip
                  label={
                    day.getFullYear() === today.getFullYear()
                      ? formatDayMonth(day)
                      : formatDayMonthYear(day)
                  }
                  onClear={() => update({ day: null })}
                />
              )}
            </div>
          </header>
          {linkNotice && (
            <p
              role="status"
              data-link-notice
              className="mt-2.5 text-[14px] leading-5 font-semibold text-phosphor"
            >
              {linkNotice}
            </p>
          )}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <p className="max-w-[60ch] text-[15px] leading-6 text-[rgb(217_228_255/0.82)]">
              Your building, one floor per day. A light is on when you were playing.
            </p>
            {!empty && !loading && (
              <nav aria-label="Jump to" className="flex flex-wrap gap-1.5">
                {jumps.map((jump) => (
                  <button
                    key={jump.label}
                    type="button"
                    onClick={() => jumpTo(jump.target)}
                    className={chipClass}
                  >
                    {jump.label}
                  </button>
                ))}
              </nav>
            )}
          </div>

          {onlyTitle && (
            <p className="mt-2 flex flex-wrap items-center gap-x-2.5 text-[14px] text-phosphor-hi">
              Only {onlyTitle}&rsquo;s lights are on.
              <button
                type="button"
                onClick={() => update({ game: null })}
                className={cn(
                  'min-h-9 cursor-pointer rounded-xs text-[13.5px] text-dust underline underline-offset-3 hover:text-bone',
                  focusRing,
                )}
              >
                Show every game
              </button>
            </p>
          )}

          {pending.length > 0 && (
            <div className="mt-4">
              <PendingTray pending={pending} actions={pendingActions} timeFormat={timeFormat} />
            </div>
          )}

          {!empty && !loading && !lightsQuery.isError && (
            <Scoreboard
              figures={figures}
              label="This period"
              className="mt-5 border-b border-line pb-4"
            />
          )}

          {lightsQuery.isError ? (
            <div className="mt-10 flex flex-col items-start gap-3">
              <p className="text-body text-live">
                Something went wrong loading your sessions. Try again in a moment.
              </p>
              <button
                type="button"
                onClick={() => void lightsQuery.refetch()}
                className={cn(secondaryButtonClass, buttonSize.md)}
              >
                <RefreshCw aria-hidden size={14} />
                Try again
              </button>
            </div>
          ) : (
            // EL REPARTO (SES-H1). El edificio y el diario van en su propia
            // rejilla, y los números en otra fila (o, desde 1700 px, en otra
            // columna) de la de fuera. El diario va pegado arriba mientras se
            // baja por el edificio, y un elemento pegado no sale de su bloque
            // contenedor: antes ese bloque era la rejilla entera, así que por
            // debajo de 1700 px el diario seguía pegado encima de la banda de
            // números y la tapaba. Ahora su bloque acaba donde acaba el edificio.
            <div
              className={cn(
                'mt-3 grid items-start gap-x-8 gap-y-7',
                'min-[1700px]:grid-cols-[minmax(0,1fr)_minmax(340px,380px)]',
              )}
            >
              <div
                data-building-and-diary
                className={cn(
                  'grid min-w-0 items-start gap-x-8',
                  "grid-cols-[minmax(0,42fr)_minmax(0,58fr)] [grid-template-areas:'building_diary']",
                  'min-[1300px]:grid-cols-[minmax(0,46fr)_minmax(0,54fr)]',
                  'min-[1700px]:grid-cols-[minmax(0,48fr)_minmax(0,52fr)]',
                )}
              >
                <div
                  className="min-w-0 [grid-area:building] max-[1299px]:[--tower-lw:54px] max-[1299px]:[--tower-rw:70px]"
                  data-tower
                >
                  <Roof
                    big={loading ? '' : empty ? 'No lights yet' : sign.big}
                    small={loading ? 'Turning the lights on' : empty ? '' : sign.small}
                    unlit={loading || empty}
                  />
                  {/* La regla va pegada solo mientras haya pisos debajo: su caja acaba en el último. */}
                  <div>
                    <HourScale labelOf={(hour) => scaleLabel(hour, timeFormat)} />
                    {empty ? (
                      <EmptyFloors today={today} />
                    ) : (
                      <div onKeyDown={onTowerKeyDown}>{tower.months.map(monthBlock)}</div>
                    )}
                  </div>
                  {/* Mientras carga, la calle no dice nada: «The street is quiet»
                    es lo que se dice cuando de verdad no hay nada (SES-H4). */}
                  {!loading && (
                    <Street>
                      {tower.firstTimed ? (
                        <>
                          <b>{fullDate(tower.firstTimed)}: the first timed session.</b>{' '}
                          {handWritten && handWritten.seconds > 0
                            ? `Besides, ${roundHours(handWritten.seconds)} across ${plural(handWritten.games, 'game')} were written down by hand with no date.`
                            : 'Nothing was written down by hand without a date.'}
                        </>
                      ) : (
                        'The street is quiet. Nothing has been timed yet.'
                      )}{' '}
                      {/* Dónde se apuntan esas horas (SES-126): en la ficha de cada
                        juego, Edit. Con la fecha del playthrough, salen en su
                        piso o al pie de su mes; sin fecha, aquí. */}
                      Hours played outside Afterplay go on each game&apos;s page, under Edit: with a
                      finish date they show on that day&apos;s floor, hatched.
                    </Street>
                  )}
                </div>
                {empty ? (
                  <aside
                    aria-label="How it lights up"
                    className="flex max-w-[48ch] flex-col gap-3 text-[15px] leading-6 text-[rgb(217_228_255/0.82)] [grid-area:diary] pt-[150px]"
                  >
                    <h2 className="font-display text-[27px] leading-[1.05] font-bold tracking-[0.3px] text-bone">
                      How it lights up
                    </h2>
                    <p>
                      Every floor is a day, from six in the morning to six the next morning, and
                      every window is an hour.
                    </p>
                    <p>
                      When you play, the hours you played light up in the colour of the game. A gold
                      light is an achievement, a small white flag a note you left.
                    </p>
                    {/* Lo que hay de verdad: las luces son sesiones cronometradas. Las
                      horas de antes de Afterplay se apuntan en la página de cada
                      juego (Edit, o su Overview mientras no tiene sesiones) y
                      quedan como base escrita a mano, sin ventanas. */}
                    <p className="text-dust">
                      Play a game with Afterplay running and the first light goes on. Hours you
                      played before Afterplay go on the game&apos;s own page, under Edit: they are
                      kept as written down by hand, without windows.
                    </p>
                    {/* VAC-H5: el primer paso, en su sitio. */}
                    <div className="flex flex-wrap items-center gap-4">
                      <button
                        type="button"
                        data-sessions-add-game
                        onClick={() => openAddGame()}
                        className={cn(primaryButtonClass, buttonSize.md)}
                      >
                        <Plus aria-hidden size={15} />
                        Add game
                      </button>
                      <Link to="/games" className={cn(textLinkClass, 'text-[15px]')}>
                        Open your library
                      </Link>
                    </div>
                  </aside>
                ) : (
                  <>
                    <div className="sticky top-3.5 flex h-[calc(100dvh-7.5rem)] min-w-0 flex-col gap-2 [grid-area:diary]">
                      {outsideNotes}
                      <Diary
                        filter={diaryFilter}
                        now={clock}
                        today={today}
                        timeFormat={timeFormat}
                        thisDeviceId={thisDeviceId}
                        unlockTimes={data?.unlocks ?? NO_UNLOCK_TIMES}
                        unlocks={unlocksBySession}
                        finishedOn={finishedOn}
                        handOn={handOn}
                        picked={picked}
                        request={diaryRequest}
                        coverOf={(id) => gameInfo.get(id)?.coverUrl ?? null}
                        colorOf={colorOf}
                        onCurrent={setDiaryTop}
                        onHeading={(key) => go(key)}
                        onOpenGame={(id) => navigate(`/games/${id}`)}
                        onOpenAchievement={(id, achievementId) => {
                          requestAchievementFlash(achievementId);
                          navigate(`/games/${id}`);
                        }}
                        onDelete={setPendingDelete}
                      />
                    </div>
                  </>
                )}
              </div>
              {!empty && numbers}
            </div>
          )}
        </div>
      </div>

      {pendingActions.dialogs}
      <DeleteSessionDialog
        session={
          pendingDelete
            ? {
                id: pendingDelete.id,
                label: `${pendingDelete.gameTitle} — ${formatDayMonthYear(pendingDelete.startedAt)} · ${houseDuration(pendingDelete.durationSec ?? 0)}`,
              }
            : null
        }
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
};

/** Sin una sola sesión: unos pisos a oscuras hasta hoy, esperando la primera luz. */
const EmptyFloors = ({ today }: { today: Date }): React.JSX.Element => (
  <div data-empty-building>
    {Array.from({ length: 6 }, (_, index) => {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - index);
      const key = dayKeyOf(date);
      return (
        <FloorRow
          key={key}
          dayKey={key}
          label={floorLabel(key)}
          total=""
          lights={[]}
          hand={null}
          finished={[]}
          selected={false}
          dim={false}
          dark
          size="tab"
          ariaLabel={`${longDay(key, today)}: no lights`}
          onPick={() => {}}
        />
      );
    })}
  </div>
);

const noteClass =
  'flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-line bg-[rgb(12_16_18/0.6)] px-3 py-2 text-[13.5px] leading-5 text-[rgb(217_228_255/0.82)]';
const noteButtonClass = cn(
  'min-h-9 cursor-pointer rounded-xs text-dust underline underline-offset-3 hover:text-bone',
  focusRing,
);

/** Lo que el periodo deja fuera, dicho encima del diario (SES-H17, SES-H20). */
const OutsidePeriodNotes = ({
  live,
  picked,
  periodName,
  today,
  onShow,
}: {
  live: readonly { id: string; key: DayKey; title: string; state: string; since: string }[];
  picked: DayKey | null;
  periodName: string;
  today: Date;
  onShow: (key: DayKey) => void;
}): React.JSX.Element => (
  <div className="flex flex-col gap-1.5" data-outside-period>
    {live.map((entry) => (
      <p key={entry.id} className={noteClass} data-live-outside={entry.id}>
        <span className="min-w-0">
          <b className="font-semibold text-bone">{entry.title}</b> is {entry.state}, since{' '}
          {entry.since} on {longDay(entry.key, today)}. A session counts on the day it started, so
          it is not in {periodName}.
        </span>
        <button type="button" onClick={() => onShow(entry.key)} className={noteButtonClass}>
          Show that day
        </button>
      </p>
    ))}
    {picked && (
      <p className={noteClass} data-picked-outside={picked}>
        <span className="min-w-0">
          {longDay(picked, today)} is outside {periodName}, so the diary does not list it.
        </span>
        <button type="button" onClick={() => onShow(picked)} className={noteButtonClass}>
          Show it in All time
        </button>
      </p>
    )}
  </div>
);

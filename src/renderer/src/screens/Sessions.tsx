import { formatDayMonth, formatDayMonthYear } from '../../../shared/format';
import { Plus, RefreshCw } from 'lucide-react';
import { prefersReducedMotion } from '../components/fx/motion';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
import { usePendingActions } from '../components/sessions/PendingActions';
import { PendingTray } from '../components/sessions/PendingTray';
import { pendingForDevice } from '../components/sessions/pendingTrayModel';
import { calmLights } from '../components/sessions/tower/calmLight';
import { Diary } from '../components/sessions/tower/Diary';
import { DiaryTopFloor } from '../components/sessions/tower/DiaryTopFloor';
import {
  diaryAnchor,
  diaryTop,
  setDiaryTop,
  subscribeDiaryTop,
  useDiaryTopMonth,
} from '../components/sessions/tower/diaryTop';
import { PENDING_LIGHT } from '../components/sessions/tower/gameLight';
import { JumpMenu, type Jump } from '../components/sessions/tower/JumpMenu';
import { LegendRow, StatsLink } from '../components/sessions/tower/LegendRow';
import { RunningNow, Scoreboard, type ScoreFigure } from '../components/sessions/tower/Scoreboard';
import {
  Cornice,
  FarFloors,
  FloorRow,
  HourScale,
  LightTipRoot,
  NightSky,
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
import { saysRows, signLines, weekSentence } from '../components/sessions/tower/towerSays';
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
  hourOf,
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
import { requestAchievementFlash } from '../lib/achievementFlash';

// LA PESTAÑA SESSIONS: TU EDIFICIO DE NOCHE (rediseño 2.0, diciembre de 2026).
//
// Estás en la calle, de noche, mirando el edificio donde juegas. Un piso por
// día (de 06:00 a 06:00), una ventana por hora; una franja encendida es una
// sesión, del color de su juego.
//
// Dos zonas y un solo desplazamiento: a la izquierda el edificio, a la
// derecha el diario (los días con sus sesiones, notas y acciones a la vista).
// La pantalla entera se desplaza una vez: el diario corre con ella y el
// edificio, pegado arriba, sigue al día que se lee, que va recuadrado en su
// piso. Ningún panel tiene scroll propio.
//
// · Arriba, una banda: qué periodo se mira, las cifras y los filtros; debajo,
//   «Most played», que es la leyenda de colores y el filtro por juego (pulsar
//   uno deja encendidas solo sus ventanas), y una frase de cuándo y cuánto
//   juegas con el enlace a Stats (allí viven el mapa de calor, el histograma
//   y la lista larga que antes ocupaban la tercera columna).
// · Los colores salen de una paleta calmada (calmLight.ts): los cinco más
//   jugados, uno cada uno; el resto, el más cercano al de su carátula.
// · Los tres últimos meses se ven de cerca; los de antes, de lejos (pisos finos
//   en un lienzo), y se acercan al pulsar su cornisa o al llegar a ellos en el
//   diario. El mes es una cornisa de una línea con «Read its story ›» si tiene
//   historia; un juego terminado, un banderín al borde de su piso.
// · Los filtros siguen en la URL (journalFilters.ts): el juego es la leyenda, el
//   día es el piso elegido, el periodo recorta el cartel, la frase y la
//   leyenda, y el dispositivo, solo con más de uno.
// · Se mantiene lo de antes: la sesión en marcha (también la de otro PC), las
//   de emulador sin asignar con Assign y Delete, las notas, los logros, borrar,
//   la historia del mes y los juegos terminados.

const NO_UNLOCK_TIMES: { sessionId: string; at: Date }[] = [];

/** Dónde queda, en lo que se ve del edificio, un piso pedido. */
const BUILDING_FOCUS = 0.35;
/** Entre qué partes de lo que se ve del edificio puede estar el día que se lee sin moverlo. */
const FOLLOW_BAND = [0.15, 0.75] as const;
/** La regla de horas, pegada arriba del edificio. */
const HOUR_SCALE_PX = 30;
/** Lo mínimo que mide el edificio aunque la banda de arriba ocupe casi toda la pantalla. */
const MIN_BUILDING_PX = 160;
/** Cuánto deja de seguir al diario el edificio tras tocarlo, señalarlo o enseñar algo en él. */
const HOLD_MS = 1500;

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
  // EL RELOJ DE LA PANTALLA (SES-H18): corre siempre, cada 30 s con algo en
  // marcha (la luz crece), cada minuto si no. Sin nada en marcha, lo que se
  // calcula con la hora (`clock`) es el principio del piso de hoy, que solo
  // cambia a las 06:00. «Hoy» es el piso de ahora (la regla de las 06:00,
  // towerTime.ts, SES-H16 y SES-H17).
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
  const coverLightOf = useGameLights(lightSources);
  const pendingById = useMemo(
    () => new Map(pending.map((session) => [session.id, session])),
    [pending],
  );
  const titleOf = (id: string): string => gameInfo.get(id)?.title ?? 'A game';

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
  // la vista sin ellos y una línea dice por qué. Se mira cuando ya ha llegado
  // lo que hace falta para comprobarlo. El día solo se mira el que trae el
  // enlace: un piso vacío elegido en el edificio vale.
  const [linkNotice, setLinkNotice] = useState<string | null>(null);
  // Los días elegidos aquí (`pick`) no se comprueban, y uno ya comprobado
  // tampoco (si luego se borra su única sesión, no es culpa del enlace).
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

  // LOS COLORES (calmLight.ts): los cinco más jugados del periodo, uno cada
  // uno (la leyenda); los demás, el de la paleta más cercano a su carátula.
  const calmOf = useMemo(
    () =>
      calmLights(
        legend.map((game) => game.gameId),
        coverLightOf,
      ),
    [legend, coverLightOf],
  );
  const colorOf = useCallback(
    (id: string): string => (id.startsWith('pending:') ? PENDING_LIGHT : calmOf(id)),
    [calmOf],
  );

  // El piso elegido: el de la URL o, si no, el último con una sentada de verdad.
  const opening = useMemo(() => openingFloor(tower), [tower]);
  const picked: DayKey | null = day ? dayKeyOf(day) : opening;

  // LA PANTALLA QUE SE DESPLAZA (una sola) y el edificio que la sigue.
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const attachScroller = useCallback((element: HTMLDivElement | null) => {
    scrollRef.current = element;
    setScroller(element);
  }, []);
  // EL EDIFICIO, PEGADO ARRIBA. Es una caja con scroll de verdad (sin barra y
  // sin rueda: `overflow: hidden`, la rueda sigue a la pantalla), que solo
  // mueve este código o el navegador al enseñar algo de dentro (el foco, un
  // `scrollIntoView`). Dos reglas para que un piso que se enseña se quede
  // donde se enseñó (3 de diciembre: el clic y el ratón de las pruebas caían
  // en otro piso o bajo la regla):
  //
  // · Su alto es lo que se VE de él: al principio la banda de arriba lo empuja
  //   y, si midiera la pantalla entera, sus pisos de abajo quedarían fuera y
  //   enseñarlos movería la pantalla (y con ella el diario y el edificio).
  //   Crece al bajar hasta medir la pantalla, ya pegado arriba.
  // · Seguir al diario se para mientras la persona está en el edificio: el
  //   ratón encima o pulsando, el foco dentro, o justo después de que el
  //   navegador lo haya movido para enseñar algo. La rueda lo reanuda.
  const buildingRef = useRef<HTMLDivElement | null>(null);
  const [building, setBuilding] = useState<HTMLDivElement | null>(null);
  const attachBuilding = useCallback((element: HTMLDivElement | null) => {
    buildingRef.current = element;
    setBuilding(element);
  }, []);
  const hold = useRef({ until: 0, focus: false, wheel: 0 });
  const ownScrollUntil = useRef(0);
  const ownTop = useRef(0);
  // ¿Lo ha movido otro (el navegador, para enseñar un piso)? Se mira la
  // posición y no solo el aviso de scroll, que puede llegar después que el
  // del diario.
  const movedByOthers = useCallback((building: HTMLElement): boolean => {
    if (performance.now() <= ownScrollUntil.current) return false;
    return Math.abs(building.scrollTop - ownTop.current) > 1;
  }, []);
  // Un piso pedido a mano (un salto, un enlace) manda sobre el día que se lee
  // hasta que el diario llega a otro.
  const pendingFocus = useRef<string | null>(null);
  // Al acabar la pausa, el edificio alcanza al diario aunque este no se haya
  // vuelto a mover (3 de diciembre: si el diario cambiaba de día durante la
  // pausa, el edificio se quedaba en el de antes para siempre).
  const catchUp = useRef<() => void>(() => {});
  const resumeTimer = useRef(0);
  const resumeLater = useCallback((wait: number): void => {
    window.clearTimeout(resumeTimer.current);
    resumeTimer.current = window.setTimeout(() => catchUp.current(), Math.max(0, wait));
  }, []);
  useEffect(() => () => window.clearTimeout(resumeTimer.current), []);
  useEffect(() => {
    if (!scroller || !building) return undefined;
    let frame = 0;
    const fit = (): void => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const view = scroller.getBoundingClientRect();
        const top = Math.max(building.getBoundingClientRect().top, view.top);
        const ours =
          performance.now() > ownScrollUntil.current &&
          Math.abs(building.scrollTop - ownTop.current) <= 1;
        building.style.height = `${Math.max(MIN_BUILDING_PX, Math.round(view.bottom - top))}px`;
        // Si al cambiar de alto el navegador recorta la posición, sigue siendo nuestra.
        if (ours) ownTop.current = building.scrollTop;
      });
    };
    const holdFor = (): void => {
      hold.current.until = performance.now() + HOLD_MS;
    };
    const onPointer = (event: PointerEvent): void => {
      // Tras la rueda, el navegador manda movimientos falsos al cambiar lo
      // que queda bajo el puntero: esos no cuentan.
      if (event.type === 'pointermove' && performance.now() - hold.current.wheel < 300) return;
      holdFor();
    };
    const onFocusIn = (): void => {
      hold.current.focus = true;
    };
    const onFocusOut = (event: FocusEvent): void => {
      if (building.contains(event.relatedTarget as Node | null)) return;
      hold.current.focus = false;
      resumeLater(hold.current.until - performance.now() + 30);
    };
    // El puntero se va: la pausa acaba enseguida (no espera al plazo entero).
    const onLeave = (): void => {
      hold.current.until = Math.min(hold.current.until, performance.now() + 250);
      resumeLater(280);
    };
    const onOwnScroll = (): void => {
      if (movedByOthers(building)) {
        ownTop.current = building.scrollTop;
        holdFor();
      }
    };
    const onWheel = (): void => {
      hold.current = { until: 0, focus: false, wheel: performance.now() };
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(scroller);
    scroller.addEventListener('scroll', fit, { passive: true });
    scroller.addEventListener('wheel', onWheel, { passive: true });
    building.addEventListener('pointermove', onPointer, { passive: true });
    building.addEventListener('pointerdown', onPointer, { passive: true });
    building.addEventListener('pointerleave', onLeave, { passive: true });
    building.addEventListener('focusin', onFocusIn);
    building.addEventListener('focusout', onFocusOut);
    building.addEventListener('scroll', onOwnScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scroller.removeEventListener('scroll', fit);
      scroller.removeEventListener('wheel', onWheel);
      building.removeEventListener('pointermove', onPointer);
      building.removeEventListener('pointerdown', onPointer);
      building.removeEventListener('pointerleave', onLeave);
      building.removeEventListener('focusin', onFocusIn);
      building.removeEventListener('focusout', onFocusOut);
      building.removeEventListener('scroll', onOwnScroll);
    };
  }, [scroller, building, movedByOthers, resumeLater]);

  /**
   * Lleva el edificio hasta un piso o su mes, dentro de lo que se ve de él
   * (bajo la regla de horas).
   *
   * · `centre`: un piso pedido (un salto, un enlace) queda a un tercio.
   * · `follow`: el día que se lee. Nada mientras la persona está en el
   *   edificio (arriba). Si su piso ya está a la vista (entre el 15 % y el
   *   75 % de lo visible) el edificio no se mueve; si no, lo justo para meterlo.
   */
  const showFloor = useCallback(
    (key: string | null, mode: 'centre' | 'follow', smooth = false): void => {
      const building = buildingRef.current;
      const view = scrollRef.current;
      if (!building || !view || !key) return;
      if (mode === 'follow') {
        if (movedByOthers(building)) {
          ownTop.current = building.scrollTop;
          hold.current.until = performance.now() + HOLD_MS;
        }
        // El foco cuenta mientras siga dentro (un piso que desaparece al
        // virtualizar no siempre avisa al irse).
        const focused = hold.current.focus && building.contains(document.activeElement);
        hold.current.focus = focused;
        const wait = hold.current.until - performance.now();
        if (focused) return; // Sigue al soltarlo (focusout) o con la rueda.
        if (wait > 0) {
          resumeLater(wait + 30);
          return;
        }
      }
      const target =
        building.querySelector<HTMLElement>(`[data-floor="${key}"]`) ??
        building.querySelector<HTMLElement>(`[id="month-${key.slice(0, 7)}"]`);
      if (!target) return;
      const box = building.getBoundingClientRect();
      const viewBox = view.getBoundingClientRect();
      const visibleTop = Math.max(box.top + HOUR_SCALE_PX, viewBox.top);
      const visibleBottom = Math.min(box.bottom, viewBox.bottom);
      const visible = Math.max(0, visibleBottom - visibleTop);
      if (visible === 0) return;
      const floor = target.getBoundingClientRect();
      let wanted: number;
      if (mode === 'centre') {
        wanted = visibleTop + visible * BUILDING_FOCUS;
      } else {
        const upper = visibleTop + visible * FOLLOW_BAND[0];
        const lower = visibleTop + visible * FOLLOW_BAND[1];
        if (floor.top >= upper && floor.bottom <= lower) return;
        wanted = floor.top < upper ? upper : lower - floor.height;
      }
      const animate = smooth && !prefersReducedMotion();
      // Los avisos de scroll que provoca este movimiento son nuestros.
      ownScrollUntil.current = performance.now() + (animate ? 900 : 120);
      const top = Math.min(
        Math.max(0, building.scrollTop + floor.top - wanted),
        Math.max(0, building.scrollHeight - building.clientHeight),
      );
      ownTop.current = top;
      building.scrollTo({ top, behavior: animate ? 'smooth' : 'auto' });
    },
    [movedByOthers, resumeLater],
  );
  useEffect(() => {
    catchUp.current = () => {
      if (pendingFocus.current === null) showFloor(diaryTop(), 'follow');
    };
  }, [showFloor]);
  const focusBuilding = useCallback(
    (key: string): void => {
      pendingFocus.current = key;
      showFloor(key, 'centre', true);
    },
    [showFloor],
  );
  // V19-M2-B: el día que se lee vive en su almacén (`diaryTop.ts`); el
  // edificio lo sigue sin repintar la pantalla.
  useEffect(
    () =>
      subscribeDiaryTop(() => {
        pendingFocus.current = null;
        showFloor(diaryTop(), 'follow');
      }),
    [showFloor],
  );
  useEffect(() => () => setDiaryTop(null), []);

  // El mes de lejos que se ha acercado (uno a la vez): el que se pulsa, el
  // del día que se lee en el diario o el de un día enlazado (desde Stats).
  const [pickedOpen, setOpened] = useState<string | null>(null);
  const pickedMonth = picked ? monthKeyOf(picked) : null;
  const opened =
    pickedOpen ??
    (day && pickedMonth && !isNearMonth(pickedMonth, tower.today, null) ? pickedMonth : null);
  // Se ajusta al pintar (no en un efecto): al llegar el diario a un mes de
  // lejos, ese mes se acerca.
  const topMonth = useDiaryTopMonth();
  const [seenTopMonth, setSeenTopMonth] = useState<string | null>(null);
  if (topMonth !== seenTopMonth) {
    setSeenTopMonth(topMonth);
    if (topMonth && !isNearMonth(topMonth, tower.today, null)) setOpened(topMonth);
  }
  // Al acercarse o alejarse un mes, el edificio cambia de alto: se vuelve a
  // poner en el piso que tocaba.
  useLayoutEffect(() => {
    if (pendingFocus.current) showFloor(pendingFocus.current, 'centre');
    else showFloor(diaryTop(), 'follow');
  }, [opened, showFloor]);

  // Volver a Sessions desde la ficha de un juego deja el diario (y con él el
  // edificio) donde estaba (ARM-H16, V19-M2-5): no se salta al piso de la URL.
  const navigationType = useNavigationType();
  const [returning] = useState(() => navigationType === 'POP' && diaryAnchor() !== null);

  const [diaryRequest, setDiaryRequest] = useState<{ key: DayKey; at: number } | null>(
    day && !returning ? { key: dayKeyOf(day), at: 0 } : null,
  );

  // Al llegar con un día en la URL, el edificio se abre en ese piso (también
  // si cae fuera del periodo y el diario no lo lista).
  const landed = useRef(false);
  const hasFloors = tower.months.length > 0;
  useEffect(() => {
    if (landed.current || !hasFloors) return;
    landed.current = true;
    if (day && !returning) {
      pendingFocus.current = dayKeyOf(day);
      showFloor(dayKeyOf(day), 'centre');
    }
  }, [hasFloors, day, returning, showFloor]);

  const pick = (key: DayKey): void => {
    setLinkNotice(null);
    setPickedHere((previous) => (previous.has(key) ? previous : new Set(previous).add(key)));
    update({ day: new Date(`${key}T00:00:00`) });
  };
  const openMonthOf = (key: DayKey): void => {
    const month = monthKeyOf(key);
    if (!isNearMonth(month, tower.today, opened)) setOpened(month);
  };
  /** Elige un día y lleva el edificio hasta él (la fecha de un día del diario). */
  const go = (key: DayKey): void => {
    openMonthOf(key);
    pick(key);
    focusBuilding(key);
  };
  /** Elige un día y baja el diario hasta él (una frase, un aviso). */
  const goAndShow = (key: DayKey): void => {
    go(key);
    setDiaryRequest({ key, at: Date.now() });
  };
  /** Un piso pulsado en el edificio: se elige y el diario baja hasta su día. */
  const pickFloor = (key: DayKey): void => {
    pick(key);
    setDiaryRequest({ key, at: Date.now() });
  };
  /** Un salto sin elegir: el diario baja hasta el día (o el anterior con sesiones). */
  const jumpTo = (key: DayKey): void => {
    openMonthOf(key);
    focusBuilding(key);
    setDiaryRequest({ key, at: Date.now() });
  };
  const jumpToTop = (): void => {
    scrollRef.current?.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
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

  // Lo apuntado a mano sin fecha: la frase de la calle, «before it» (SES-H12).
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
    const done = floor.finished
      .filter((mark) => gameId === null || mark.gameId === gameId)
      .map((mark) => ({ title: titleOf(mark.gameId), color: colorOf(mark.gameId) }));
    const played = own > 0 ? `${longDuration(own)} in ${plural(count, 'session')}` : 'no lights';
    const finishedWords =
      done.length > 0 ? `. Finished ${done.map((entry) => entry.title).join(', ')}` : '';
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
        finished={done}
        selected={floor.key === picked}
        dim={!inPeriod(floor.key, scope)}
        dark={own === 0}
        size="tab"
        look="quiet"
        ariaLabel={`${longDay(floor.key, today)}: ${played}${finishedWords}`}
        onPick={pickFloor}
      />
    );
  };

  // Los pisos de lejos de cada mes, calculados una vez por edificio y alcance
  // (P2-H17): cada lienzo de lejos —uno por mes, más de cien con años de
  // historia— solo se repinta cuando cambian sus pisos.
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
            color: colorOf(light.gameId),
            on: lightIsOn(light, floor.key, scope),
          })),
        })),
      );
    }
    return map;
  }, [tower, scope, colorOf]);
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
            onClick={() => jumpTo(`${month.key}-31`)}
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
        <Cornice
          id={`month-${month.key}`}
          title={monthTitle(month)}
          detail={monthDetail(month)}
          action={
            recap ? (
              <button
                type="button"
                data-month-story={month.key}
                onClick={() => navigate(`/stats?view=journey&month=${month.key}`)}
                aria-label={`Read the story of ${monthTitle(month)}`}
                className={cn(
                  'min-h-6 cursor-pointer rounded-xs text-[12.5px] font-semibold whitespace-nowrap text-tube hover:underline hover:underline-offset-3',
                  focusRing,
                )}
              >
                Read its story ›
              </button>
            ) : undefined
          }
        />
        {month.floors.map(floorRow)}
        {coarse}
      </section>
    );
  };

  // Los saltos: hoy, los meses de cerca y, con varios años, uno por año.
  const years = [...new Set(tower.months.map((month) => month.year))];
  // Cada salto lleva al último día de su mes (o al anterior con sesiones).
  const jumps: Jump[] = [{ label: 'Today', key: null }];
  for (const month of tower.months) {
    const near = isNearMonth(month.key, tower.today, null);
    if (near || years.length === 1)
      jumps.push({ label: monthTitle(month), key: `${month.key}-31` });
  }
  if (years.length > 1) {
    for (const year of years) {
      const newest = tower.months.find(
        (month) => month.year === year && !isNearMonth(month.key, tower.today, null),
      );
      if (newest) jumps.push({ label: String(year), key: `${newest.key}-31` });
    }
  }

  const onlyTitle = gameId ? titleOf(gameId) : null;
  const loading = lightsQuery.isLoading;
  const empty = !loading && !lightsQuery.isError && tower.months.length === 0;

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
  // del piso en que empezó, también la que sigue en marcha. En vez de
  // desaparecer sin más, se dice dónde está y se ofrece ir. Igual con un piso
  // elegido fuera del periodo: el diario no puede bajar hasta él.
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
      // «Played»: se dicen, con las cifras del mismo edificio (P3-H3, P3-H4).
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

  // Lo que decía la tercera columna, en una frase: cuándo hay más luz, el día
  // de la semana más brillante y lo que dura una sentada; el resto, en Stats.
  const summaryParts: string[] = [];
  if (facts.sessions > 0) {
    if (facts.hour !== null)
      summaryParts.push(`Most light around ${hourOf(facts.hour, timeFormat)}.`);
    if (week.brightest !== null) summaryParts.push(weekSentence(week));
    if (facts.usual > 0) {
      summaryParts.push(
        Math.abs(facts.average - facts.usual) >= 300
          ? `A usual sitting runs ${longDuration(facts.usual)}, ${longDuration(facts.average)} on average.`
          : `A usual sitting runs ${longDuration(facts.usual)}.`,
      );
    }
  }
  const statsHref = '/stats?chapter=when-you-played';
  const summary = (
    <>
      {summaryParts.length > 0 && <>{summaryParts.join(' ')} </>}
      <StatsLink to={statsHref}>When you play and for how long, in Stats ›</StatsLink>
    </>
  );

  // Los días que merecen una visita (lo que dicen las luces y lleva a un piso).
  const says = saysRows(facts, {
    today,
    timeFormat,
    titleOf,
    withGame: gameId === null,
  }).filter((row) => row.go !== null);

  // La calle: dónde empezó todo y dónde se apuntan las horas de fuera. Al
  // final del diario (con un solo desplazamiento, el edificio no llega solo).
  const street = (
    <>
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
      {/* Dónde se apuntan esas horas (SES-126): en la ficha de cada juego,
          Edit. Con la fecha del playthrough, salen en su piso o al pie de su
          mes; sin fecha, aquí. */}
      Hours played outside Afterplay go on each game&apos;s page, under Edit: with a finish date
      they show on that day&apos;s floor, hatched.
    </>
  );

  const signBig = loading ? '' : empty ? 'No lights yet' : sign.big;
  const signSmall = loading ? 'Turning the lights on' : empty ? '' : sign.small;

  return (
    <div
      ref={attachScroller}
      data-sessions-building
      className="relative h-full overflow-x-hidden overflow-y-auto bg-cabinet [scrollbar-color:rgb(233_228_216/0.18)_transparent] [scrollbar-width:thin]"
      style={towerVars}
    >
      <div className="relative isolate min-h-full">
        <NightSky />
        <LightTipRoot />
        <div className="relative mx-auto max-w-[1800px] px-7 pt-[22px] pb-10">
          <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <h1 className="font-display text-[clamp(40px,4vw,56px)] leading-[0.95] font-extrabold tracking-[0.3px] text-bone">
              Sessions
            </h1>
            <div
              role="toolbar"
              aria-label="Session filters"
              className="flex flex-wrap items-center gap-2 min-[1300px]:ml-auto"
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

          {/* LA BANDA: qué se mira y sus cifras. */}
          <div
            data-sessions-band
            className="mt-4 flex flex-wrap items-end gap-x-10 gap-y-4 border-b border-line pb-4"
          >
            <p data-tower-sign className="flex max-w-[34ch] min-w-0 flex-col gap-1.5">
              {signBig && (
                <b
                  className={cn(
                    'font-display text-[clamp(32px,2.6vw,42px)] leading-[0.9] font-extrabold tracking-[0.5px] wrap-break-word',
                    empty ? 'text-bone/30' : 'text-phosphor-hi',
                  )}
                >
                  {signBig}
                </b>
              )}
              {signSmall && <span className="text-[13.5px] text-dust">{signSmall}</span>}
            </p>
            {!empty && !loading && !lightsQuery.isError && (
              <Scoreboard figures={figures} label="This period" className="gap-x-9" />
            )}
          </div>

          {!empty && !loading && !lightsQuery.isError && (
            <LegendRow
              games={legend}
              only={gameId}
              titleOf={titleOf}
              colorOf={colorOf}
              onOnly={(id) => update({ game: id })}
              onOpen={(id) => navigate(`/games/${id}`)}
              summary={summary}
            />
          )}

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
            // DOS ZONAS, UN DESPLAZAMIENTO. El edificio va pegado arriba con el
            // alto de la pantalla y sin scroll propio (lo mueve el día que se
            // lee); el diario corre con la pantalla.
            <div
              data-building-and-diary
              className={cn(
                'mt-4 grid items-start gap-x-8',
                'grid-cols-[minmax(0,44fr)_minmax(0,56fr)]',
                'min-[1500px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]',
              )}
            >
              <div
                ref={attachBuilding}
                data-tower
                className={cn(
                  // El alto lo pone `fit` (lo que se ve del edificio); la regla
                  // de horas va pegada arriba, así que lo que el navegador
                  // enseña dentro queda por debajo de ella (scroll-padding).
                  'sticky top-0 h-[50dvh] min-w-0 self-start overflow-hidden scroll-pt-[34px] scroll-pb-2',
                  'max-[1299px]:[--tower-lw:54px] max-[1299px]:[--tower-rw:70px]',
                )}
              >
                <Roofline />
                <HourScale labelOf={(hour) => scaleLabel(hour, timeFormat)} />
                {empty ? (
                  <EmptyFloors today={today} />
                ) : (
                  <div onKeyDown={onTowerKeyDown}>{tower.months.map(monthBlock)}</div>
                )}
                {/* Mientras carga, la calle no dice nada: «The street is quiet»
                    es lo que se dice cuando de verdad no hay nada (SES-H4). */}
                {empty ? (
                  <Street>{street}</Street>
                ) : (
                  !loading && (
                    <div aria-hidden className={cn(towerGridClass, 'pb-[40vh]')}>
                      <span className="col-start-2 -mx-[7px] block border-t-12 border-t-(--ledge)" />
                    </div>
                  )
                )}
              </div>
              {empty ? (
                <aside
                  aria-label="How it lights up"
                  className="flex max-w-[48ch] flex-col gap-3 pt-10 text-[15px] leading-6 text-[rgb(217_228_255/0.82)]"
                >
                  <h2 className="font-display text-[27px] leading-[1.05] font-bold tracking-[0.3px] text-bone">
                    How it lights up
                  </h2>
                  <p>
                    Every floor is a day, from six in the morning to six the next morning, and every
                    window is an hour.
                  </p>
                  <p>
                    When you play, the hours you played light up in the colour of the game. A gold
                    light is an achievement, a small white flag a note you left.
                  </p>
                  <p className="text-dust">
                    Play a game with Afterplay running and the first light goes on. Hours you played
                    before Afterplay go on the game&apos;s own page, under Edit: they are kept as
                    written down by hand, without windows.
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
                <div className="flex min-w-0 flex-col gap-2" data-diary-zone>
                  {outsideNotes}
                  <Diary
                    scroller={scroller}
                    aside={
                      !loading && (
                        <JumpMenu
                          jumps={jumps}
                          onJump={(key) => (key ? jumpTo(key) : jumpToTop())}
                          says={says}
                          onSay={(row) => row.go && goAndShow(row.go)}
                        />
                      )
                    }
                    footer={
                      <p
                        data-sessions-street
                        className="mt-2 border-t border-line pt-3 text-[13.5px] leading-5 text-dust [&_b]:font-semibold [&_b]:text-bone"
                      >
                        {street}
                      </p>
                    }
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
              )}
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

/** El tejado, bajo y quieto: la caseta de la escalera y la antena con su luz. */
const Roofline = (): React.JSX.Element => (
  <div aria-hidden className={cn(towerGridClass, 'h-8 items-end')}>
    <div className="relative col-start-2 -mx-[7px] h-full border-b-[6px] border-b-(--ledge)">
      <i className="absolute bottom-0 left-[12%] h-5 w-10 border-t-[3px] border-t-(--ledge) bg-[linear-gradient(90deg,var(--wall-hi),var(--wall-lo))]" />
      <i
        className={cn(
          'absolute right-[12%] bottom-0 h-7 w-0.5 bg-(--mast)',
          'before:absolute before:-top-1 before:-left-0.5 before:size-1.5 before:rounded-full before:bg-live before:shadow-[0_0_9px_2px_rgb(255_94_87/0.7)]',
          'before:motion-safe:animate-[afterplay-tower-beacon_2.4s_steps(1)_infinite]',
        )}
      />
    </div>
  </div>
);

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
          look="quiet"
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

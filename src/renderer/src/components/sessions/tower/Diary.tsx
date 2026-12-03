import { useQueryClient } from '@tanstack/react-query';
import { Flag, Flame, Loader2, PencilLine, Trophy } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigationType } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { TimeFormat } from '../../../../../shared/dateTypes';
import type { AchievementId, SessionId } from '../../../../../shared/entityIds';
import { momentsBySession, type Moment } from '../../../../../shared/memory/moments';
import type {
  SessionsFilter,
  SessionsJournalPage,
  SessionUnlock,
  SessionWithGame,
} from '../../../../../shared/types';
import { queryKeys } from '../../../hooks/queryKeys';
import { useSessionsJournal } from '../../../hooks/sessions';
import { buttonSize, focusRing, secondaryButtonClass } from '../../shell/controls';
import { firstPageOnly, shouldLoadMore, type PagedData } from './diaryWindow';
import { DiaryRow } from './DiaryRow';
import { diaryAnchor, rememberDiaryAnchor, topDayIndex } from './diaryTop';
import { lightsFromSessions } from './towerLights';
import { diaryDays, isBlip, type DiaryDay, type TowerLight } from './towerModel';
import type { DayKey } from './towerTime';
import { blipsSentence, longDay, plural, shortDuration } from './towerWords';

// EL DIARIO (pestaña Sessions, al lado del edificio): una lista de días que se
// baja, el más nuevo arriba, a tramos con el diario de siempre
// (sessions:getJournal). Cada día: su fecha, lo que sumó, lo que pasó (logros,
// un juego terminado, un récord) y sus sesiones como filas con sus acciones a
// la vista. Va al paso del edificio en los dos sentidos: elegir un piso baja
// el diario hasta ese día; el día que se lee se marca en el edificio; pulsar
// la fecha de un día lleva a su piso.
//
// UN SOLO DESPLAZAMIENTO (rediseño 2.0): el diario ya no tiene scroll propio.
// Se mueve con la pantalla entera (`scroller`, el de Sessions) y el edificio,
// pegado al lado, sigue al día que se lee.

/** Sesiones por tramo: al menos estas y siempre el día entero. */
const DIARY_CHUNK = 60;
/** Cuánto antes del final se pide el tramo siguiente (px, dentro de la pantalla). */
const DIARY_END_MARGIN_PX = 600;
/** La línea de lectura: el día que la cruza es el que se lee (parte del alto de la pantalla). */
const READING_LINE = 0.2;
/** Lo que se deja por encima de un día al bajar hasta él. */
const DAY_GAP_PX = 12;

/** Dónde empieza un elemento dentro del contenido de la pantalla que se desplaza. */
const offsetIn = (scroller: HTMLElement, element: HTMLElement): number =>
  element.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;

/**
 * Deja la pantalla con un día a una distancia de su borde de arriba, y vuelve
 * a apuntar unos fotogramas mientras los días de encima pasan de su alto
 * estimado al real (`content-visibility`); el primer gesto de la persona lo para.
 */
const pinDay = (scroller: HTMLElement, find: () => HTMLElement | null, offset: number): void => {
  let frames = 0;
  let stop = false;
  const gestures = ['wheel', 'pointerdown', 'keydown', 'touchstart'] as const;
  const halt = (): void => {
    stop = true;
    for (const type of gestures) scroller.removeEventListener(type, halt);
  };
  for (const type of gestures) scroller.addEventListener(type, halt, { passive: true });
  const apply = (): void => {
    const day = find();
    if (stop || !day || !scroller.isConnected) return halt();
    const target = offsetIn(scroller, day) + offset;
    if (Math.abs(scroller.scrollTop - target) > 1) scroller.scrollTop = target;
    frames += 1;
    if (frames < 30) requestAnimationFrame(apply);
    else halt();
  };
  apply();
};
const NO_SESSIONS: SessionWithGame[] = [];
const NO_HAND: ReadonlyMap<DayKey, { seconds: number; titles: string[] }> = new Map();

const sortKeyOf = (day: Pick<DiaryDay<unknown>, 'key' | 'kind'>): string =>
  day.kind === 'day' ? day.key : day.kind === 'month' ? `${day.key}-00` : `${day.key}-00-00`;

const dayTitle = (key: string, kind: 'day' | 'month' | 'year', today: Date): string => {
  if (kind === 'day') return longDay(key, today);
  if (kind === 'year') return `${key}, written down by hand`;
  const [year, month] = key.split('-').map(Number);
  const name = new Date(year as number, (month as number) - 1, 1).toLocaleDateString('en-GB', {
    month: 'long',
    ...(year === today.getFullYear() ? {} : { year: 'numeric' }),
  });
  return `${name}, written down by hand`;
};

const chipClass =
  'flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-micro font-semibold';

export const Diary = ({
  scroller,
  aside,
  footer,
  filter,
  now,
  today,
  timeFormat,
  thisDeviceId,
  unlockTimes,
  unlocks,
  finishedOn,
  handOn = NO_HAND,
  picked,
  request,
  coverOf,
  colorOf,
  onCurrent,
  onHeading,
  onOpenGame,
  onOpenAchievement,
  onDelete,
}: {
  /** La pantalla que se desplaza (la de Sessions): el diario no tiene scroll propio. */
  scroller: HTMLElement | null;
  /** Lo que va a la derecha del título (los saltos). */
  aside?: React.ReactNode;
  /** Lo que va al final, cuando ya no queda nada por cargar (la calle). */
  footer?: React.ReactNode;
  filter: SessionsFilter;
  now: number;
  today: Date;
  timeFormat: TimeFormat;
  thisDeviceId: string | null;
  /** El instante de cada logro (de la fachada), para las luces doradas de cada fila. */
  unlockTimes: readonly { sessionId: string; at: Date }[];
  unlocks: ReadonlyMap<SessionId, SessionUnlock[]>;
  /** Los juegos terminados por piso (el título y su color). */
  finishedOn: ReadonlyMap<DayKey, string[]>;
  /** Las horas apuntadas a mano con fecha, por piso (ya del periodo y del juego). */
  handOn?: ReadonlyMap<DayKey, { seconds: number; titles: string[] }>;
  picked: DayKey | null;
  /** Bajar el diario hasta un día (al elegir su piso). */
  request: { key: DayKey; at: number } | null;
  coverOf: (gameId: string) => string | null;
  colorOf: (gameId: string) => string;
  /** El día que queda arriba del diario al bajarlo. */
  onCurrent: (key: DayKey | null) => void;
  onHeading: (key: DayKey) => void;
  onOpenGame: (gameId: string) => void;
  onOpenAchievement: (gameId: string, achievementId: AchievementId) => void;
  onDelete: (session: SessionWithGame) => void;
}): React.JSX.Element => {
  // UNA VISITA EMPIEZA CON UN TRAMO (P2-H2, diaryWindow.ts). Antes de pedir el
  // diario: si no se vuelve con «atrás», lo que quedó en caché de otras visitas
  // se recorta a su primer tramo. Volviendo con «atrás», todo sigue donde estaba.
  const queryClient = useQueryClient();
  const navigationType = useNavigationType();
  const [returning] = useState(() => {
    const back = navigationType === 'POP';
    if (!back) {
      queryClient.setQueriesData<PagedData<SessionsJournalPage, Date | null>>(
        { queryKey: [...queryKeys.sessions.all, 'journal'] },
        firstPageOnly,
      );
    }
    return back;
  });
  const journal = useSessionsJournal(filter, DIARY_CHUNK);
  const pages = journal.data?.pages;
  const items = useMemo(() => pages?.flatMap((page) => page.items) ?? NO_SESSIONS, [pages]);
  const moments = useMemo(
    () => momentsBySession(pages?.flatMap((page) => page.moments) ?? []),
    [pages],
  );
  const lights = useMemo(() => {
    const map = new Map<string, TowerLight>();
    for (const light of lightsFromSessions(
      items.map((session) => ({ ...session, hasNote: Boolean(session.note?.trim()) })),
      unlockTimes,
      now,
      thisDeviceId,
    )) {
      map.set(light.id, light);
    }
    return map;
  }, [items, unlockTimes, now, thisDeviceId]);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = journal;
  // Los días con sesiones y, entre ellos, los que solo tienen horas apuntadas
  // a mano (SES-H12): mientras quedan tramos por cargar, solo los que caen
  // dentro de lo ya cargado, para no pintar un día suelto lejos de su sitio.
  const days = useMemo(() => {
    const list = diaryDays(items);
    // Sin el primer tramo aún no se sabe dónde caen: nada de días sueltos.
    if (handOn.size === 0 || !pages) return list;
    const known = new Set(list.map((entry) => entry.key));
    const oldest = list.filter((entry) => entry.kind === 'day').at(-1)?.key ?? null;
    const extra: DiaryDay<SessionWithGame>[] = [...handOn.keys()]
      .filter((key) => !known.has(key) && (!hasNextPage || (oldest !== null && key >= oldest)))
      .map((key) => ({ key, kind: 'day', sessions: [] }));
    if (extra.length === 0) return list;
    return [...list, ...extra].sort((a, b) => {
      const ka = sortKeyOf(a);
      const kb = sortKeyOf(b);
      return ka < kb ? 1 : ka > kb ? -1 : 0;
    });
  }, [items, pages, handOn, hasNextPage]);
  const total = pages?.[0]?.total ?? 0;

  const listRef = useRef<HTMLDivElement | null>(null);
  // El diario recuerda dónde se quedó al volver de una ficha (ARM-H16), y lo
  // recuerda por DÍA, no por píxel (V19-M2-5, `diaryTop.ts`): los días de
  // encima tienen altos estimados y un scrollTop guardado caía seis días más
  // abajo. Solo al volver con «atrás»: una visita nueva empieza arriba.
  const [restoreTo] = useState(() => (returning ? diaryAnchor() : null));
  const restored = useRef(restoreTo === null);
  const attachList = useCallback((element: HTMLDivElement | null) => {
    listRef.current = element;
  }, []);
  useEffect(() => {
    if (restored.current || !restoreTo || !scroller) return;
    const list = listRef.current;
    if (!list) return;
    const find = (): HTMLElement | null =>
      list.querySelector<HTMLElement>(`[data-diary-day="${restoreTo.key}"]`);
    if (!find()) {
      // Aún no está cargado: se piden tramos hasta él (como al elegir un piso).
      const oldest = days.at(-1)?.key ?? '';
      if (hasNextPage && !isFetchingNextPage && (oldest === '' || oldest > restoreTo.key)) {
        void fetchNextPage();
      } else if (!hasNextPage && days.length > 0) {
        restored.current = true;
      }
      return;
    }
    restored.current = true;
    pinDay(scroller, find, restoreTo.offset);
  }, [restoreTo, scroller, days, hasNextPage, isFetchingNextPage, fetchNextPage]);
  // El final del diario, visto por un observador con la pantalla de raíz (el
  // margen tiene que ensanchar SU caja, no la ventana). Arranca en «lejos»:
  // solo un aviso de verdad pide otro tramo (antes arrancaba en «cerca» y cada
  // visita pedía uno más, P2-H2).
  const [nearEnd, setNearEnd] = useState(false);
  const observeEnd = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node || !scroller) return undefined;
      const observer = new IntersectionObserver(
        (entries) => setNearEnd(entries.at(-1)?.isIntersecting ?? false),
        { root: scroller, rootMargin: `${DIARY_END_MARGIN_PX}px 0px` },
      );
      observer.observe(node);
      return () => observer.disconnect();
    },
    [scroller],
  );
  useEffect(() => {
    if (shouldLoadMore({ endSeenNear: nearEnd, hasNextPage, fetching: isFetchingNextPage })) {
      void fetchNextPage();
    }
  }, [nearEnd, hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Bajar hasta el día pedido, o hasta el más cercano de antes si ese día no
  // tiene sesiones (un piso a oscuras, el principio de un mes): si aún no está
  // cargado, se piden tramos hasta él.
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const handled = useRef<number | null>(null);
  useEffect(() => {
    if (!request || handled.current === request.at || !scroller) return;
    const list = listRef.current;
    if (!list) return;
    const target = days.find((entry) => sortKeyOf(entry) <= request.key);
    if (target) {
      handled.current = request.at;
      pinDay(
        scroller,
        () => list.querySelector<HTMLElement>(`[data-diary-day="${target.key}"]`),
        -DAY_GAP_PX,
      );
      return;
    }
    if (!hasNextPage) {
      handled.current = request.at;
      return;
    }
    if (!isFetchingNextPage) void fetchNextPage();
  }, [request, scroller, days, hasNextPage, isFetchingNextPage, fetchNextPage]);

  // El día que se lee (el que cruza la línea de lectura), para marcarlo en el
  // edificio, y dónde se quedó (V19-M2-5). Una vez por fotograma como mucho
  // (rAF), sin lecturas de posición en el propio aviso de scroll, y con una
  // búsqueda binaria entre los días (V19-M2-B): `onCurrent` solo se llama
  // cuando el día CAMBIA.
  const frame = useRef(0);
  const current = useRef<string | null>(null);
  // Se mide sobre los días PINTADOS (no sobre la lista de datos): mientras el
  // diario cargaba, la lista solo tenía los días con horas a mano y el
  // primero (marzo de 2024 en la biblioteca P3) pasaba por el día que se lee.
  const measure = useCallback((): void => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const list = listRef.current;
      if (!list || !scroller) return;
      const top = scroller.scrollTop;
      const line = top + scroller.clientHeight * READING_LINE;
      const elements = list.querySelectorAll<HTMLElement>('[data-diary-day]');
      const index = topDayIndex(
        elements.length,
        (at) => {
          const element = elements[at] as HTMLElement;
          return offsetIn(scroller, element) + element.offsetHeight;
        },
        line,
      );
      // Por encima de la línea de lectura no queda ninguno: el último.
      const element = index >= 0 ? elements[index] : elements[elements.length - 1];
      const key = element?.dataset.diaryDay ?? null;
      rememberDiaryAnchor(
        element && key ? { key, offset: top - offsetIn(scroller, element) } : null,
      );
      if (key !== current.current) {
        current.current = key;
        onCurrent(key && /^\d{4}-\d\d-\d\d$/.test(key) ? key : null);
      }
    });
  }, [scroller, onCurrent]);
  useEffect(() => {
    if (!scroller) return undefined;
    scroller.addEventListener('scroll', measure, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', measure);
      cancelAnimationFrame(frame.current);
    };
  }, [scroller, measure]);
  // Al llegar o cambiar los días (un tramo nuevo, otro filtro), se vuelve a medir.
  useEffect(() => {
    if (!journal.isLoading) measure();
  }, [days, journal.isLoading, measure]);

  const row = (session: SessionWithGame): React.JSX.Element | null => {
    const light = lights.get(session.id);
    if (!light) return null;
    const sessionMoments: Moment[] = moments.get(session.id) ?? [];
    return (
      <DiaryRow
        key={session.id}
        light={light}
        session={session}
        timeFormat={timeFormat}
        showGame
        title={session.gameTitle}
        coverUrl={session.coverUrl ?? coverOf(session.gameId)}
        color={colorOf(session.gameId)}
        moments={sessionMoments}
        achievements={(unlocks.get(session.id) ?? []).map((unlock) => ({
          achievementId: unlock.achievementId,
          displayName: unlock.displayName,
          iconUrl: unlock.iconUrl,
          globalPercent: unlock.globalPercent,
        }))}
        onOpenGame={() => onOpenGame(session.gameId)}
        onOpenAchievement={(achievementId) => onOpenAchievement(session.gameId, achievementId)}
        onDelete={() => onDelete(session)}
      />
    );
  };

  return (
    <section aria-label="Diary" className="flex min-w-0 flex-col">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h2 className="font-display text-[24px] leading-none font-bold tracking-[0.3px] text-bone">
          Diary
          {total > 0 && (
            <span className="ml-3 font-sans text-small font-normal tracking-normal text-dust">
              {plural(total, 'session')}
            </span>
          )}
        </h2>
        {aside}
      </div>
      <div ref={attachList} data-diary className="relative min-w-0">
        {journal.isLoading ? (
          <p className="py-6 text-body text-dust">Loading your diary…</p>
        ) : days.length === 0 ? (
          <p className="py-6 text-body text-dust">No sessions in this view.</p>
        ) : (
          <ol className="flex flex-col gap-3 pb-4">
            {days.map((day) => {
              const realSessions = day.sessions.filter((session) => {
                const light = lights.get(session.id);
                return light ? !isBlip(light) : true;
              });
              const blips = day.sessions.filter((session) => {
                const light = lights.get(session.id);
                return light ? isBlip(light) : false;
              });
              const hand = day.kind === 'day' ? handOn.get(day.key) : undefined;
              // La cifra del día es lo jugado en sesiones, como su piso; las
              // horas apuntadas a mano con esa fecha se dicen en su línea, no
              // se suman al día (P3-H3: «155h 13m» en un día de 24 h). Un día
              // con solo eso enseña esas horas, que es lo único que tiene.
              const played = day.sessions.reduce(
                (sum, session) => sum + (lights.get(session.id)?.seconds ?? 0),
                0,
              );
              const seconds = day.sessions.length > 0 ? played : (hand?.seconds ?? 0);
              const games = new Set(day.sessions.map((session) => session.gameId)).size;
              const trophies = day.sessions.reduce(
                (sum, session) => sum + (unlocks.get(session.id)?.length ?? 0),
                0,
              );
              const records = day.sessions.filter((session) =>
                (moments.get(session.id) ?? []).some((moment) => moment.type === 'longest_session'),
              );
              const finished = finishedOn.get(day.key) ?? [];
              const isPicked = picked === day.key;
              const opened = open.has(day.key);
              return (
                <li
                  key={day.key}
                  data-diary-day={day.key}
                  data-picked={isPicked || undefined}
                  className={cn(
                    'scroll-mt-3 rounded-lg border bg-[rgb(12_18_28/0.72)] px-3 pb-2',
                    // P2-H17: un día fuera de la vista no se maqueta ni se pinta
                    // (se queda con el alto que tuvo la última vez, o 320 px);
                    // bajar por años de diario cuesta lo que cuestan los días
                    // que se ven.
                    '[contain-intrinsic-size:auto_320px] [content-visibility:auto]',
                    isPicked
                      ? 'border-phosphor/80 shadow-[0_0_0_1px_rgb(255_179_71/0.25)]'
                      : 'border-line',
                  )}
                >
                  <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pt-1 pb-1.5">
                    {day.kind === 'day' ? (
                      <button
                        type="button"
                        onClick={() => onHeading(day.key)}
                        className={cn(
                          'min-h-9 cursor-pointer rounded-xs text-left font-display text-[21px] leading-tight font-bold tracking-[0.3px]',
                          isPicked ? 'text-phosphor-hi' : 'text-bone hover:text-phosphor-hi',
                          focusRing,
                        )}
                      >
                        {dayTitle(day.key, day.kind, today)}
                      </button>
                    ) : (
                      <h3 className="min-h-9 font-display text-[21px] leading-9 font-bold text-bone">
                        {dayTitle(day.key, day.kind, today)}
                      </h3>
                    )}
                    <span className="flex items-baseline gap-2 text-small text-dust tabular-nums">
                      <span className="font-display text-[20px] font-bold text-phosphor">
                        {shortDuration(seconds)}
                      </span>
                      {day.sessions.length > 0
                        ? plural(day.sessions.length, 'session')
                        : 'written down by hand'}
                      {games > 1 && `, ${games} games`}
                    </span>
                  </header>
                  {(trophies > 0 || finished.length > 0 || records.length > 0) && (
                    <ul aria-label="What happened" className="mt-2 flex flex-wrap gap-1.5">
                      {trophies > 0 && (
                        <li
                          className={cn(
                            chipClass,
                            'border-st-resting/35 bg-st-resting/8 text-st-resting',
                          )}
                        >
                          <Trophy aria-hidden size={12} className="flex-none" />
                          {plural(trophies, 'achievement')} unlocked
                        </li>
                      )}
                      {finished.map((title) => (
                        <li
                          key={title}
                          className={cn(
                            chipClass,
                            'border-st-beaten/40 bg-st-beaten/10 text-st-beaten',
                          )}
                        >
                          <Flag aria-hidden size={12} className="flex-none" />
                          Finished {title}
                        </li>
                      ))}
                      {records.map((session) => (
                        <li
                          key={session.id}
                          className={cn(
                            chipClass,
                            'border-phosphor/40 bg-phosphor-tint text-phosphor',
                          )}
                        >
                          <Flame aria-hidden size={12} className="flex-none" />
                          Longest {session.gameTitle} session yet
                        </li>
                      ))}
                    </ul>
                  )}
                  {hand && (
                    <p
                      data-diary-hand={day.key}
                      className="mt-1.5 flex items-start gap-1.5 pl-2 text-[13.5px] leading-5 text-dust"
                    >
                      <PencilLine aria-hidden size={13} className="mt-0.5 flex-none" />
                      <span className="min-w-0">
                        <b className="font-semibold text-bone">{shortDuration(hand.seconds)}</b>{' '}
                        written down by hand, with no time of day: {hand.titles.join(', ')}
                      </span>
                    </p>
                  )}
                  <div className="mt-1 flex flex-col">
                    {realSessions.map(row)}
                    {blips.length > 0 && (
                      <>
                        <button
                          type="button"
                          aria-expanded={opened}
                          onClick={() =>
                            setOpen((previous) => {
                              const next = new Set(previous);
                              if (next.has(day.key)) next.delete(day.key);
                              else next.add(day.key);
                              return next;
                            })
                          }
                          className={cn(
                            'min-h-9 cursor-pointer rounded-xs py-1 pl-2 text-left text-[13.5px] text-dust underline-offset-3 hover:text-bone hover:underline',
                            focusRing,
                          )}
                        >
                          {opened
                            ? 'Hide the short starts'
                            : blipsSentence(
                                blips.map((session) => session.startedAt.getTime()),
                                timeFormat,
                              )}
                        </button>
                        {opened && blips.map(row)}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {/* El final se vigila solo con el primer tramo ya pintado: mientras
            carga, el diario está vacío y el final «se ve», y ese aviso viejo
            pedía un segundo tramo en cuanto llegaba el primero. */}
        <div
          ref={journal.isLoading ? undefined : observeEnd}
          className="flex min-h-10 items-center justify-center pb-4"
        >
          {hasNextPage ? (
            <button
              type="button"
              disabled={isFetchingNextPage}
              onClick={() => void fetchNextPage()}
              className={cn(secondaryButtonClass, buttonSize.md, 'h-9')}
            >
              {isFetchingNextPage && <Loader2 aria-hidden size={14} className="animate-spin" />}
              {isFetchingNextPage ? 'Loading older days…' : 'Show older days'}
            </button>
          ) : (
            total > 0 && (
              <span className="text-small text-dust">That is all, {plural(total, 'session')}.</span>
            )
          )}
        </div>
        {!hasNextPage && !journal.isLoading && footer}
      </div>
    </section>
  );
};

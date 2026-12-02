import { formatMonthYear } from '../../../shared/format';
import { BookOpen, ChevronRight, Gamepad2, Play } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { isLiveElsewhere } from '../../../shared/liveSession';
import { currentMonthFigures, handLoggedNote } from '../../../shared/memory/monthFigures';
import { isQuietRecap } from '../../../shared/memory/payload';
import type { GameListItem, GeneratedMemorySummary } from '../../../shared/types';
import { usePlay } from '../components/home/shelf/usePlay';
import { useDeviceContext } from '../hooks/devices';
import { useRemoteOpen } from '../hooks/sessionDevice';
import { useGames } from '../hooks/games';
import { useMemories } from '../hooks/memories';
import { useGameSessions } from '../hooks/sessions';
import { useStateEvents } from '../hooks/stateEvents';
import { useJourneyTimeline } from '../hooks/stats';
import { useImageSrc } from '../hooks/useImageSrc';
import { useLiveTimer } from '../hooks/useLiveTimer';
import { useNow } from '../hooks/useNow';
import { formatElapsed, formatHours } from '../lib/format';
import { statusKeyOf } from '../lib/gameFilters';
import { STATUS_META } from '../lib/gameStatus';
import { useTvBackdrop } from './backdropContext';
import { useTvFocusable } from './focusContext';
import { forgetHome, recallHome, rememberHome, type HomeShelfKey } from './screenMemory';
import { GlowText, Odometer, ScanBeam, Ticker } from '../components/fx';
import {
  TV_HERO_BEAM_EVERY_S,
  TV_TICKER_MS,
  tvFocusHalo,
  tvFocusMotion,
  tvFocusScale,
  tvRevealClass,
  tvRevealStyle,
} from './styles';
import { TvButton, TvCoverArt, TvFigure, TvLed } from './tvUi';
import { TvGameTile } from './TvGameTile';
import { recentlyFinished } from './recentlyFinished';
import { useDayNow } from '../hooks/useDayNow';
import type { GameId } from '../../../shared/entityIds';

// La pantalla de aterrizaje del modo TV (BIG-PICTURE.md §5.1): el juego
// "actual" como hero — el vivo si lo hay, si no el último jugado — con SU
// ÚLTIMA NOTA DE SESIÓN bien visible (el dato estrella para retomar), y
// estanterías debajo. Arriba/abajo cambia de fila, izquierda/derecha dentro
// de la fila: el estándar de las teles, sin inventos.
//
// La vida: el arte del hero deriva en Ken Burns lento, la luz del estado
// respira desde el canto izquierdo, la carátula flota como ficha física
// sobre su propio charco de luz, y el contenido entra en dos cascadas
// encadenadas (la sección primero, sus líneas después).

// Dónde cae el foco al montar: una carátula DE UNA ESTANTERÍA. El mismo juego
// puede estar en varias («Playing» y «Your library»); con solo el id, la
// vuelta de una ficha abierta abajo enfocaba la primera copia, arriba (TV-H2).
type ShelfFocus = { shelf: HomeShelfKey; gameId: GameId };

const Shelf = ({
  shelfKey,
  title,
  subtitle,
  games,
  onOpen,
  revealIndex,
  autoFocus = null,
  trailing,
  onFocusGame,
}: {
  shelfKey: HomeShelfKey;
  title: string;
  subtitle?: string;
  games: GameListItem[];
  onOpen: (game: GameListItem, shelf: HomeShelfKey) => void;
  revealIndex: number;
  // Qué carátula tiene el foco — el Home reparte con ella el fondo del modo.
  onFocusGame?: (game: GameListItem) => void;
  // La carátula que debe heredar el foco al remontar (vuelta de una ficha,
  // ver screenMemory) — null en una visita normal. Solo cuenta en SU balda.
  autoFocus?: ShelfFocus | null;
  trailing?: React.ReactNode;
}): React.JSX.Element | null => {
  if (games.length === 0 && !trailing) return null;
  const autoFocusId = autoFocus?.shelf === shelfKey ? autoFocus.gameId : null;
  return (
    <section
      data-tv-shelf={shelfKey}
      className={cn('min-w-0', tvRevealClass)}
      style={tvRevealStyle(revealIndex)}
    >
      {/* Cabecera de estantería como en tv.png: título en Barlow semibold y
          un apunte en Dust; el recuento, en cifra. */}
      <div className="flex items-baseline gap-[0.6em]">
        <h2 className="text-[1.15em] font-semibold text-bone">{title}</h2>
        {subtitle && <span className="text-[0.92em] text-dust">{subtitle}</span>}
        {games.length > 0 && (
          <span className="font-display text-[1.05em] font-bold text-dust tabular-nums">
            {games.length}
          </span>
        )}
      </div>
      <ShelfRow>
        {games.map((game, index) => (
          <TvGameTile
            key={game.id}
            game={game}
            autoFocus={game.id === autoFocusId}
            revealIndex={index}
            onOpen={() => onOpen(game, shelfKey)}
            onFocusSpot={onFocusGame ? () => onFocusGame(game) : undefined}
          />
        ))}
        {trailing}
      </ShelfRow>
    </section>
  );
};

// La fila desplazable de una estantería.
//
// AQUÍ VIVÍA EL BUG DE LA RUEDA: esta fila capturaba la rueda VERTICAL y la
// traducía a scroll horizontal (con preventDefault) para que un usuario de
// ratón alcanzara las carátulas de fuera del viewport. El problema es que
// casi TODO el Home son estanterías, así que el puntero siempre estaba sobre
// una — y la página entera se quedaba inmóvil: con ratón no se podía bajar.
// Se va: la rueda vertical es del scroll de la página, punto. Lo horizontal
// sigue disponible y sin código nuestro — Chromium ya mapea Shift+rueda (y
// el desplazamiento horizontal del trackpad) al contenedor horizontal que
// haya bajo el cursor.
//
// El colchón de 1.2em alrededor deja sitio al foco (escala 1.06 + halo) sin
// que el clip del scroll lo corte.
const ShelfRow = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <div
    className="-mx-[1.2em] flex items-start gap-[0.9em] overflow-x-auto px-[1.2em] pt-[1em] pb-[0.6em]"
    style={{ scrollbarWidth: 'none' }}
  >
    {children}
  </div>
);

// "See all" al final de la estantería de biblioteca: la puerta a la parrilla
// completa sin robarle el sitio a una carátula. Placa Raised del tamaño de una
// portada, con el mismo foco.
const SeeAllTile = ({
  onSelect,
  count,
}: {
  onSelect: () => void;
  count: number;
}): React.JSX.Element => {
  const { ref, focused } = useTvFocusable({ onSelect });
  return (
    <button
      ref={ref}
      type="button"
      onClick={onSelect}
      className={cn(
        'flex aspect-3/4 w-[7.2em] flex-none flex-col items-center justify-center gap-[0.4em] rounded-sm border border-line-strong bg-raised text-bone',
        tvFocusMotion,
        focused && ['border-phosphor', tvFocusHalo, tvFocusScale],
      )}
    >
      <ChevronRight className={cn('size-[1.6em]', focused ? 'text-phosphor' : 'text-dust')} />
      <span className="text-[1em] font-semibold">See all</span>
      <span className="text-[0.88em] text-dust tabular-nums">
        {count} {count === 1 ? 'game' : 'games'}
      </span>
    </button>
  );
};

// El cronómetro de PLAYING NOW en su propio componente: useLiveTimer vivía
// en la raíz de TvHome y su tick de 1s re-renderizaba el árbol entero — 49
// componentes POR SEGUNDO con el hero en vivo (medido con el harness de 994
// juegos contando fibers que trabajaron en cada commit). Aquí el tick
// re-renderiza SOLO este span: 1 componente. Mismo texto, misma clase —
// cero cambio visual.
//
// Odómetro: cada segundo nuevo cae desde arriba, como un marcador.
const HeroLiveClock = ({ since }: { since: Date | null }): React.JSX.Element => {
  const seconds = useLiveTimer(since);
  return <Odometer value={formatElapsed(seconds)} />;
};

// Los números DEL MES en curso, a la derecha del héroe: la sala también
// cuenta lo que llevas. Solo aparecen cuando el mes ya cuenta algo.
//
// Las cifras son las del mes del Journey (`JourneyMonth` vía
// shared/memory/monthFigures), las mismas que la página de ese mes en el
// Journey de TV (TV-H3): horas con lo escrito a mano —y entonces se dice
// cuánto—, sesiones medidas y juegos distintos con tiempo. Antes el salón solo
// sumaba lo medido y el Journey sumaba también lo escrito a mano, sin decirlo.
//
// El mes es el de juego (de 06:00 a 06:00) y sale de un reloj que avanza
// (useNow, cada minuto): fijado al montar, «December so far» seguía el 1 de
// enero pasadas las 06:00 hasta salir y volver (TV-H15). En su propio
// componente para que ese tick no re-renderice el Home entero.
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const HeroMonthStats = (): React.JSX.Element | null => {
  const now = useNow(true, 60_000);
  const { data: timeline } = useJourneyTimeline();
  const figures = timeline ? currentMonthFigures(timeline.months, now) : null;
  if (!figures || figures.hours <= 0) return null;
  const note = handLoggedNote(figures);
  const stats = [
    { value: figures.hours, format: formatHours, label: 'played', hot: true },
    {
      value: figures.sessions,
      format: (value: number) => String(Math.round(value)),
      label: figures.sessions === 1 ? 'session' : 'sessions',
      hot: false,
    },
    {
      value: figures.games,
      format: (value: number) => String(Math.round(value)),
      label: figures.games === 1 ? 'game' : 'games',
      hot: false,
    },
    // Un mes solo con horas escritas a mano no tiene sesiones: «0 sessions»
    // no dice nada, y la nota de debajo ya explica de dónde salen las horas.
  ].filter((stat) => stat.hot || stat.value > 0);
  return (
    <div
      data-tv-month
      className={cn(
        'ml-auto flex flex-none flex-col items-end gap-[0.5em] self-end',
        tvRevealClass,
      )}
      style={tvRevealStyle(3)}
    >
      <span className="text-[0.92em] text-dust">{MONTH_NAMES[figures.month]} so far</span>
      <div className="flex items-end gap-[1.1em]">
        {/* Las cifras entran contando, como un marcador; la de horas con el
            bloom del fósforo. */}
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col items-end">
            <Ticker
              value={stat.value}
              format={stat.format}
              duration={TV_TICKER_MS}
              render={(value) => (
                <GlowText tone={stat.hot ? 'phosphor' : 'bone'}>
                  <TvFigure
                    value={stat.format(value)}
                    className={cn('text-[1.9em]', stat.hot ? 'text-phosphor' : 'text-bone')}
                  />
                </GlowText>
              )}
            />
            <span className="text-[0.88em] text-dust">{stat.label}</span>
          </div>
        ))}
      </div>
      {note && <span className="text-[0.88em] text-dust">{note}</span>}
    </div>
  );
};

// La puerta al Journey al pie del Home: el recap más reciente del Loop en
// una tarjeta violeta (violeta = memoria, como en toda la casa) que con A
// abre el libro entero. La historia generada deja de vivir escondida en su
// pantalla: te sale al paso.
const RecapDoor = ({
  recap,
  label,
  onSelect,
}: {
  recap: GeneratedMemorySummary;
  label: string;
  onSelect: () => void;
}): React.JSX.Element => {
  const { ref, focused } = useTvFocusable({ onSelect });
  return (
    <button
      ref={ref}
      type="button"
      onClick={onSelect}
      // scroll-my: el conductor de scroll respeta scroll-margin (ver
      // glideIntoView), así que esta tarjeta nunca queda pegada al borde del
      // clip — el halo del foco cabe dentro del margen.
      className={cn(
        'w-full flex-none scroll-my-[1.2em] rounded-md border border-l-[0.12em] border-line border-l-phosphor bg-panel px-[1.2em] py-[0.9em] text-left',
        tvFocusMotion,
        tvRevealClass,
        focused && ['bg-raised', tvFocusHalo],
      )}
      style={tvRevealStyle(6)}
    >
      <div className="flex items-center gap-[0.45em] text-[0.92em] font-semibold text-dust">
        <BookOpen className="size-[1.1em] text-phosphor" />
        Journey · {label}
      </div>
      <div className="mt-[0.3em] flex items-baseline gap-[1em]">
        <div className="min-w-0">
          <div className="font-display text-[1.6em] leading-tight font-bold text-bone">
            {recap.payload.headline}
          </div>
          <p className="mt-[0.25em] max-w-[52em] text-[0.95em] leading-relaxed text-dust">
            {recap.payload.narrative}
          </p>
        </div>
        <span
          className={cn(
            'ml-auto flex flex-none items-center gap-[0.3em] text-[0.92em] font-semibold whitespace-nowrap',
            focused ? 'text-phosphor' : 'text-dust',
          )}
        >
          Open journey
          <ChevronRight className="size-[1.1em]" />
        </span>
      </div>
    </button>
  );
};

export const TvHome = (): React.JSX.Element => {
  const navigate = useNavigate();
  const { data: games = [], isPending: gamesPending } = useGames();
  // El Play del escritorio (TV-H10): lanzar y abrir la sesión al instante; el
  // motivo de un fallo, con las palabras de la ficha (lib/launchWords).
  const play = usePlay({ onError: (message) => toast.error(message) });
  // La vuelta de una ficha aterriza donde estabas (screenMemory): scroll
  // restaurado antes del primer paint y el foco en la carátula que abriste
  // (si vive en alguna estantería; desde el hero, el Play de siempre).
  const [snapshot] = useState(recallHome);
  useEffect(() => {
    forgetHome();
  }, []);
  const scrollRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (snapshot && scrollRef.current) scrollRef.current.scrollTop = snapshot.scrollTop;
  }, [snapshot]);
  // ¿La carátula restaurada vive en alguna estantería? Si sí, ELLA hereda el
  // foco y los botones del hero no deben reclamarlo antes (se registran
  // primero en el árbol y ganarían la carrera del autoFocus).
  const restoredFocus: ShelfFocus | null = snapshot?.focus ?? null;

  // El protagonista: el juego vivo ahora mismo, o el último tocado.
  const hero = useMemo(() => {
    const live = games.find((game) => game.isLive);
    if (live) return live;
    return games
      .filter((game) => game.lastPlayedAt !== null)
      .sort((a, b) => (b.lastPlayedAt?.getTime() ?? 0) - (a.lastPlayedAt?.getTime() ?? 0))[0];
  }, [games]);

  // La última nota de sesión del hero — "dónde lo dejé", dicho por ti. Solo
  // hacen falta las sesiones de ESE juego (F-41).
  const { data: heroSessions = [] } = useGameSessions(hero?.id ?? null);
  const heroNote = useMemo(() => {
    if (!hero) return null;
    const withNote = heroSessions
      .filter((session) => session.gameId === hero.id && (session.note?.trim().length ?? 0) > 0)
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0];
    return withNote?.note?.trim() ?? null;
  }, [heroSessions, hero]);

  // §10.8: el protagonista puede estar en vivo en OTRO PC. Entonces el pill dice
  // dónde, y Play sigue ahí (una sesión por PC, §10.4): solo se esconde cuando
  // el juego corre en ESTE.
  const { thisDeviceId, nameOf } = useDeviceContext();
  const heroElsewhere = hero ? isLiveElsewhere(hero, thisDeviceId) : false;
  const heroOwnLive = hero !== undefined && hero.isLive && !heroElsewhere;
  // La de otro PC se dice con la frase de shared/liveSession (SYN-H10): con
  // señal fresca «Playing on X now, since…»; sin ella, «Still open on X…».
  const heroRemoteSession = useMemo(
    () =>
      heroElsewhere && hero
        ? (heroSessions.find(
            (session) =>
              session.gameId === hero.id &&
              session.endedAt === null &&
              session.deviceId === hero.liveDeviceId,
          ) ?? null)
        : null,
    [heroElsewhere, hero, heroSessions],
  );
  const heroRemoteOpen = useRemoteOpen(heroRemoteSession);
  const heroImage = useImageSrc(hero?.heroUrl ?? null, 'heroes');
  const heroCoverBackdrop = useImageSrc(hero?.coverUrl ?? null, 'covers');

  // EL FONDO SIGUE AL FOCO: el arte de pantalla completa es el del juego que
  // estás SEÑALANDO en las estanterías, no el del protagonista fijo — mover
  // el d-pad repinta la sala entera. La card de arriba no se mueve: sigue
  // siendo el hero (el juego vivo o el último tocado). Al volver el foco a
  // sus botones, el fondo vuelve con él (spotId a null).
  const [spotId, setSpotId] = useState<GameId | null>(null);
  const spotGame = useMemo(
    () => games.find((game) => game.id === spotId) ?? hero,
    [games, spotId, hero],
  );
  const spotHeroSrc = useImageSrc(spotGame?.heroUrl ?? null, 'heroes');
  const spotCoverSrc = useImageSrc(spotGame?.coverUrl ?? null, 'covers');
  useTvBackdrop(spotHeroSrc ?? spotCoverSrc);

  const playing = useMemo(
    () =>
      games
        .filter((game) => game.currentState === 'started' && game.id !== hero?.id)
        .sort((a, b) => (b.lastPlayedAt?.getTime() ?? 0) - (a.lastPlayedAt?.getTime() ?? 0))
        .slice(0, 12),
    [games, hero],
  );
  const recent = useMemo(
    () =>
      games
        .filter(
          (game) =>
            game.lastPlayedAt !== null && game.id !== hero?.id && game.currentState !== 'started',
        )
        .sort((a, b) => (b.lastPlayedAt?.getTime() ?? 0) - (a.lastPlayedAt?.getTime() ?? 0))
        .slice(0, 12),
    [games, hero],
  );
  const shelf = useMemo(
    () =>
      games
        .slice()
        .sort((a, b) => b.totalHours - a.totalHours)
        .slice(0, 10),
    [games],
  );

  // TERMINADOS hace poco: la fecha sale del último evento 'completed' de
  // cada juego — currentState solo dice "está completado", no cuándo.
  const { data: stateEvents = [] } = useStateEvents();
  // El orden de la galería de terminados (P3-H12): lo fechado después de hoy
  // detrás de lo pasado, lo que no tiene fecha al final (recentlyFinished.ts).
  const finishedDay = useDayNow('play');
  const finished = useMemo(
    () => recentlyFinished(games, stateEvents, new Date(finishedDay)),
    [games, stateEvents, finishedDay],
  );

  // El último recap del Loop como puerta al Journey: la historia que la IA
  // ya escribió, asomando en el salón.
  const { data: memories = [] } = useMemories();
  const latestRecap = useMemo(() => {
    // Las líneas de meses tranquilos (J3) no son "tu historia del mes".
    const months = memories.filter(
      (memory) => memory.scopeType === 'month' && !isQuietRecap(memory.payload),
    );
    return months.sort((a, b) => b.scopeKey.localeCompare(a.scopeKey))[0] ?? null;
  }, [memories]);
  const recapLabel = useMemo(() => {
    if (!latestRecap) return null;
    const [year, month] = latestRecap.scopeKey.split('-').map(Number);
    if (!year || !month) return null;
    return formatMonthYear(new Date(year, month - 1, 1));
  }, [latestRecap]);

  const shelves: [HomeShelfKey, GameListItem[]][] = [
    ['playing', playing],
    ['recent', recent],
    ['finished', finished],
    ['library', shelf],
  ];
  const hasRestoredTile =
    restoredFocus !== null &&
    shelves.some(
      ([key, list]) =>
        key === restoredFocus.shelf && list.some((game) => game.id === restoredFocus.gameId),
    );

  // Sin hero (un backlog recién estrenado: nada vivo, nada jugado) los botones
  // del hero no se renderizan, así que su autoFocus nunca corre; y las baldas
  // solo autoenfocan el tile restaurado, que aquí es null. Resultado: una
  // pantalla de 3 metros sin NADA resaltado hasta la primera pulsación de
  // mando. Se cae al primer tile de la primera balda no vacía (mismo orden
  // visual que abajo). Solo cuando no hay hero ni tile restaurado: si el hero
  // existe, es él quien reclama el foco inicial y no hay que competir.
  const firstShelf = shelves.find(([, list]) => list.length > 0);
  const fallbackFocus: ShelfFocus | null =
    hero || hasRestoredTile || !firstShelf
      ? null
      : { shelf: firstShelf[0], gameId: firstShelf[1][0].id };

  const shelfAutoFocus = hasRestoredTile ? restoredFocus : fallbackFocus;

  // El billete de vuelta: solo el viaje a la ficha guarda el sitio.
  //
  // `focusOnReturn` NO es "el juego que abres", es DÓNDE debe caer el foco al
  // volver, y desde el hero tiene que ser null: el hero también sale abajo en
  // YOUR LIBRARY y en RECENTLY FINISHED (`shelf` y `finished` no lo filtran,
  // a diferencia de `playing` y `recent`). Guardando su id, hasRestoredTile
  // salía true al volver, los botones del hero perdían su autoFocus y se lo
  // llevaba esa carátula de abajo — y el glideIntoView del foco arrastraba el
  // scroll hasta la estantería, pisando el scrollTop que el useLayoutEffect
  // acababa de restaurar. Volvías a un sitio en el que nunca estuviste.
  //
  // Desde una carátula, la vuelta recuerda el juego Y su estantería (TV-H2):
  // el mismo juego puede estar en varias, y el foco vuelve a la que abriste.
  //
  // Sin valores por defecto que lean otro parámetro en la firma: es una
  // MemberExpression no reordenable para el React Compiler y le hacía
  // saltarse TvHome ENTERO. Con la raíz sin memoizar, cada cambio de spotId
  // (cada movimiento de foco por las estanterías) re-renderizaba el árbol
  // otra vez: 50 componentes en ese commit, 91 por pulsación sumando sus 3
  // commits. Compilado, la pulsación baja a 41 — y 39 de esos son el fanout
  // del contexto de foco, que vive en focusContext.ts (medido con el harness
  // de 994 juegos).
  const openGame = (game: GameListItem, focus: ShelfFocus | null): void => {
    rememberHome({ scrollTop: scrollRef.current?.scrollTop ?? 0, focus });
    void navigate(`/tv/game/${game.id}`);
  };
  const openFromShelf = (game: GameListItem, shelfKey: HomeShelfKey): void =>
    openGame(game, { shelf: shelfKey, gameId: game.id });

  // El mismo Play que el escritorio (usePlay): lanza, abre la sesión al
  // instante y el hero pasa a «Playing now» sin esperar al watcher; un juego
  // que vive dos segundos deja su sesión (TV-H10). El botón dice «Launching…»
  // mientras dura la llamada, no un temporizador.
  const launchHero = (): void => {
    if (!hero?.executablePath) return;
    void play.play(hero.id);
  };

  // V19-M2-2: while the library is still being read, it is loading, not empty:
  // «Your shelves are waiting» flashed for ~0.15 s with 420 games.
  if (games.length === 0 && gamesPending) {
    return (
      <div data-tv-home-loading className="flex h-full items-center justify-center" aria-busy>
        <span className="text-[1em] text-dust">Loading…</span>
      </div>
    );
  }

  if (games.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center text-center">
        <div
          className={cn(
            'mb-[1em] flex size-[3.6em] items-center justify-center rounded-md border border-line bg-panel bg-(image:--scan)',
            tvRevealClass,
          )}
          style={tvRevealStyle(0)}
        >
          <Gamepad2 className="size-[1.7em] text-phosphor" />
        </div>
        <div
          className={cn('font-display text-[2em] font-bold text-bone', tvRevealClass)}
          style={tvRevealStyle(1)}
        >
          Your shelves are waiting
        </div>
        <div
          className={cn('mt-[0.4em] max-w-[26em] text-[1em] text-dust', tvRevealClass)}
          style={tvRevealStyle(2)}
        >
          Add games from the desktop app — press F11 to switch back.
        </div>
      </div>
    );
  }

  const heroStatusKey = hero ? statusKeyOf(hero) : null;

  return (
    // El -mx/px es el mismo truco que ShelfRow: este contenedor es quien
    // RECORTA (overflow-y-auto también recorta en X), y con el clip justo en
    // el borde del contenido el halo del foco salía cortado. Empujar el clip
    // hacia fuera le da aire — el padding del layout (4vw) lo absorbe.
    <div
      ref={scrollRef}
      className="-mx-[1.2em] -mt-[0.6em] flex h-full flex-col gap-[1.3em] overflow-y-auto px-[1.2em] pt-[0.6em] pb-[1.5em]"
      style={{ scrollbarWidth: 'none' }}
    >
      {hero && heroStatusKey && (
        // El héroe de tv.png: banner con el arte a la derecha (protección
        // lateral y escaneo), el estado o "Playing now", el título enorme en
        // Big Shoulders, las cifras y las acciones.
        <section
          className={cn(
            'relative min-h-[13em] flex-none overflow-hidden rounded-md border border-line bg-panel',
            tvRevealClass,
          )}
          style={tvRevealStyle(0)}
        >
          {/* El arte deriva en Ken Burns lento (28 s, ida y vuelta) dentro de
              su propio recorte; quieto con reduced motion. */}
          {heroImage ? (
            <span aria-hidden className="absolute inset-y-0 right-0 w-[70%] overflow-hidden">
              <img
                src={heroImage}
                alt=""
                className="h-full w-full animate-ken-burns object-cover opacity-80 motion-reduce:animate-none"
              />
            </span>
          ) : heroCoverBackdrop ? (
            <img
              src={heroCoverBackdrop}
              alt=""
              className="absolute inset-y-0 right-0 h-full w-[70%] object-cover opacity-50 blur-lg"
            />
          ) : null}
          <div aria-hidden className="absolute inset-0 bg-(image:--scan)" />
          {/* El haz que barre el héroe, sobre el arte y bajo el fundido. */}
          <ScanBeam every={TV_HERO_BEAM_EVERY_S} />
          <div
            aria-hidden
            className="absolute inset-0 bg-[linear-gradient(90deg,var(--color-panel)_30%,rgb(23_29_32/0.75)_55%,transparent_85%)]"
          />
          {hero.isLive && (
            <div aria-hidden className="absolute inset-0 bg-(image:--glow-ambient)" />
          )}

          <div className="relative flex h-full items-center gap-[1.8em] px-[1.8em] py-[1.4em]">
            <TvCoverArt game={hero} className="w-[7.4em] flex-none border border-line-strong" />

            <div className="flex min-w-0 flex-1 flex-col gap-[0.45em]">
              {hero.isLive ? (
                <div
                  className={cn(
                    'flex items-center gap-[0.5em] text-[1em] text-bone',
                    tvRevealClass,
                  )}
                  style={tvRevealStyle(1)}
                >
                  {heroRemoteOpen?.stale ? (
                    <span className="size-[0.55em] flex-none rounded-full border-[0.13em] border-phosphor" />
                  ) : (
                    <span className="relative flex size-[0.55em] flex-none">
                      <span className="absolute inset-0 animate-led-ring rounded-full bg-live motion-reduce:hidden" />
                      <span className="relative size-[0.55em] rounded-full bg-live" />
                    </span>
                  )}
                  {heroRemoteOpen
                    ? heroRemoteOpen.words
                    : heroElsewhere && hero.liveDeviceId
                      ? `Playing on ${nameOf(hero.liveDeviceId)}`
                      : 'Playing now'}
                </div>
              ) : (
                <div
                  className={cn(
                    'flex items-center gap-[0.5em] text-[1em] text-bone',
                    tvRevealClass,
                  )}
                  style={tvRevealStyle(1)}
                >
                  <TvLed status={heroStatusKey} />
                  {STATUS_META[heroStatusKey].label}
                </div>
              )}
              <h1
                className={cn(
                  // P2-H8: tres renglones como mucho, con «…»; entero en su ficha.
                  'line-clamp-3 max-w-[85%] font-display leading-[0.95] font-bold wrap-break-word text-bone',
                  hero.title.length > 45 ? 'text-[2.4em]' : 'text-[3.6em]',
                  tvRevealClass,
                )}
                style={tvRevealStyle(1)}
              >
                {hero.title}
              </h1>

              <div
                className={cn('mt-[0.2em] flex items-baseline gap-[1.1em]', tvRevealClass)}
                style={tvRevealStyle(2)}
              >
                {/* El cronómetro es de una sentada AQUÍ: la de otro PC no corre
                    con este reloj (P3-H2); la línea de arriba ya dice dónde. */}
                {hero.isLive && !heroElsewhere && (
                  <GlowText
                    breathe
                    className="font-display text-[2.6em] leading-none font-bold text-phosphor"
                  >
                    <HeroLiveClock since={hero.liveSince ?? null} />
                  </GlowText>
                )}
                <span className="text-[1em] text-dust tabular-nums">
                  {[
                    hero.totalHours > 0 ? `${formatHours(hero.totalHours)} played` : null,
                    hero.sessionCount > 0
                      ? `${hero.sessionCount} ${hero.sessionCount === 1 ? 'session' : 'sessions'}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>

              {/* La última nota de sesión: "dónde lo dejé", dicho por ti. */}
              {heroNote && (
                <p
                  className={cn(
                    'max-w-[42em] border-l-[0.12em] border-phosphor pl-[0.8em] text-[1em] leading-relaxed text-bone',
                    tvRevealClass,
                  )}
                  style={tvRevealStyle(2)}
                >
                  {heroNote}
                </p>
              )}

              <div
                className={cn('mt-[0.5em] flex items-center gap-[1em]', tvRevealClass)}
                style={tvRevealStyle(3)}
              >
                {/* Con el juego CORRIENDO aquí no hay botón de lanzar: Play
                    sobre un juego abierto lo relanzaría. El scroll-mt
                    desmedido es a propósito: estos botones viven al PIE del
                    hero, y "enséñame el botón" debe ser "enséñame el hero
                    entero" (el navegador clampa el scroll a 0). */}
                {hero.executablePath && !heroOwnLive && (
                  <TvButton
                    label={play.busy ? 'Launching…' : 'Play'}
                    icon={<Play className="size-[0.9em]" fill="currentColor" />}
                    variant="primary"
                    className="scroll-mt-[60em]"
                    autoFocus={!hasRestoredTile}
                    onSelect={launchHero}
                    onFocusSpot={() => setSpotId(null)}
                  />
                )}
                <TvButton
                  label={hero.isLive ? 'Open game' : 'Details'}
                  variant={hero.executablePath && !heroOwnLive ? 'secondary' : 'primary'}
                  className="scroll-mt-[60em]"
                  autoFocus={(!hero.executablePath || heroOwnLive) && !hasRestoredTile}
                  // Saliste DEL HERO: al volver, el foco es de estos botones
                  // (HomeSnapshot.focus = null), no de la carátula del
                  // hero repetida en las baldas de abajo.
                  onSelect={() => openGame(hero, null)}
                  onFocusSpot={() => setSpotId(null)}
                />
              </div>
            </div>

            {/* Los números del mes (HeroMonthStats, arriba). */}
            <HeroMonthStats />
          </div>
        </section>
      )}

      <Shelf
        shelfKey="playing"
        title="Playing"
        subtitle="games in progress"
        games={playing}
        onOpen={openFromShelf}
        onFocusGame={(game) => setSpotId(game.id)}
        autoFocus={shelfAutoFocus}
        revealIndex={3}
      />
      <Shelf
        shelfKey="recent"
        title="Recently played"
        games={recent}
        onOpen={openFromShelf}
        onFocusGame={(game) => setSpotId(game.id)}
        autoFocus={shelfAutoFocus}
        revealIndex={4}
      />
      <Shelf
        shelfKey="finished"
        title="Recently finished"
        games={finished}
        onOpen={openFromShelf}
        onFocusGame={(game) => setSpotId(game.id)}
        autoFocus={shelfAutoFocus}
        revealIndex={5}
      />
      <Shelf
        shelfKey="library"
        title="Your library"
        subtitle="most played"
        games={shelf}
        onOpen={openFromShelf}
        onFocusGame={(game) => setSpotId(game.id)}
        autoFocus={shelfAutoFocus}
        revealIndex={6}
        trailing={<SeeAllTile count={games.length} onSelect={() => void navigate('/tv/library')} />}
      />

      {/* La puerta al Journey: el último recap del Loop asomando en el
          salón — la historia YA escrita invita a hojear el libro entero. */}
      {latestRecap && recapLabel && (
        <RecapDoor
          recap={latestRecap}
          label={recapLabel}
          onSelect={() => void navigate('/tv/journey')}
        />
      )}
    </div>
  );
};

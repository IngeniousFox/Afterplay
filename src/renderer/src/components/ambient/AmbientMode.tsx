import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { GameListItem, StateEventSummary } from '../../../../shared/types';
import { useCuriosities } from '../../hooks/curiosities';
import { useDeviceContext } from '../../hooks/devices';
import { useGames } from '../../hooks/games';
import { useGameSessions, usePendingSessions } from '../../hooks/sessions';
import { isAnyOverlayOpen, mayAmbientStart } from '../../lib/shellGate';
import { useSessionStats } from '../../hooks/stats';
import { useAmbientIdleMinutes } from '../../hooks/settings';
import { useSpendEvents } from '../../hooks/spend';
import { useStateEvents } from '../../hooks/stateEvents';
import { useIdle } from '../../hooks/useIdle';
import { stampAmbientWake } from '../../lib/ambientWake';
import { usePageVisible } from '../../hooks/usePageVisible';
import { useImageSrc } from '../../hooks/useImageSrc';
import { useWindowVisible } from '../../hooks/useWindowVisible';
import { useAchievementsOverview } from '../../hooks/achievements';
import { ambientLines, type AmbientContext } from '../../lib/ambientLines';
import { formatTime } from '../../lib/format';
import { useTimeFormat } from '../../hooks/settings';
import { isLiveElsewhere } from '../../../../shared/liveSession';
import { Glitch, Grain, ScanBeam, useCrtReveal } from '../fx';
import type { GameId } from '../../../../shared/entityIds';
import { moneyTotalsOf } from '../../../../shared/domain/spend';

// El modo ambiente: cuando dejas de tocar la app, la biblioteca se pone a
// desfilar sola.
//
// Por qué existe: todo lo demás en Afterplay son herramientas que USAS. Esto
// es lo contrario — es lo único que hace algo cuando tú no haces nada, y es
// lo que separa una app con presencia de una hoja de cálculo con carátulas.
//
// Las reglas que lo mantienen del lado de "bonito" y no de "molesto":
//   · Se va al primer movimiento del ratón o tecla, con un fundido corto.
//     Rápido porque has vuelto y quieres tu app, pero no instantáneo: cortar
//     en seco se sentía como apagar la tele de un botonazo.
//   · No aparece si hay un juego en marcha. Estás jugando, la app está de
//     fondo midiendo — taparla con un salvapantallas sería absurdo.
//   · No aparece si hay algo abierto encima (un modal, un diálogo): tener a
//     medias un formulario y que se te ponga esto delante sería agresivo.
//   · No aparece si nadie puede verlo: minimizada o en la bandeja. La app
//     sigue viva ahí (vigilando procesos, sin ventana), pero el contador de
//     inactividad solo mira ratón/teclado — sin ventana visible esos eventos
//     no llegan nunca, así que sin este freno contaba como inactivo igual y
//     te encontrabas el modo ambiente encendido en cuanto reabrías desde el
//     tray, aunque llevaras minutos trabajando en otra cosa.
//   · Solo usa imágenes YA cacheadas en disco (userData/covers y /heroes).
//     Cero red.
//
// Sobre la composición: un panel de cristal con la carátula nítida a un lado
// y el texto al otro, flotando sobre la propia app desenfocada.
//
// La regla que la sostiene es de resolución, no de gusto: las carátulas de
// IGDB vienen a 264x374, así que TODA imagen que se vea con detalle se pinta
// por DEBAJO de su tamaño nativo. La primera versión estiraba un hero de
// SteamGridDB a pantalla completa con zoom encima (hasta 2.1x) y se veía
// blanda y sucia. Lo que sí se amplía — el tinte de color del panel — va
// desenfocado hasta dejar de ser una imagen, y ahí la resolución da igual
// porque nadie ve el detalle de algo borroso.

const SLIDE_MS = 26_000;
// Menos que los 264px nativos de una carátula de IGDB: pintarla por debajo
// de su tamaño real es lo que la mantiene afilada. Subir de ahí es
// exactamente el error que tenía la versión anterior.
const COVER_WIDTH = 236;

// Barajado determinista a partir de una semilla: los juegos salen en orden
// distinto cada vez que entra el modo, pero SIN Math.random durante el
// render (impuro para el compilador de React, y además haría que cada
// repintado reordenara la cola).
const shuffled = <T,>(items: T[], seed: number): T[] => {
  const copy = [...items];
  let state = seed || 1;
  for (let index = copy.length - 1; index > 0; index--) {
    // xorshift de 32 bits: barato, determinista y suficiente para barajar.
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const target = Math.abs(state) % (index + 1);
    [copy[index], copy[target]] = [copy[target], copy[index]];
  }
  return copy;
};

// A nivel de módulo (y no dentro del componente) porque useIdle la mete en
// las dependencias de su efecto: una función nueva en cada render volvería a
// montar el temporizador sesenta veces por minuto. Qué cuenta como "algo
// abierto encima" lo decide lib/shellGate (también las confirmaciones,
// `role="alertdialog"`, que antes se colaban: ARM-H10).
const isBlocked = (): boolean => isAnyOverlayOpen();

export const AmbientMode = (): React.JSX.Element | null => {
  const { data: games = [] } = useGames();
  // Una sesión de emulador sin asignar también es estar jugando (ARM-H11).
  const { data: pendingSessions = [] } = usePendingSessions();
  // Sin respuesta todavía se asume el valor por defecto en vez de 0: con 0
  // el hook arrancaría apagado y se encendería un instante después, y ese
  // parpadeo de configuración no aporta nada.
  const { data: idleMinutes = 3 } = useAmbientIdleMinutes();

  // Sin carátula no hay diapositiva: es la pieza nítida que manda en la
  // composición Y de donde sale el color del panel. Sin ella quedaría texto
  // flotando en una tarjeta gris.
  const candidates = games.filter((game) => game.coverUrl !== null);
  // Solo cuenta lo que corre en ESTE PC (§10.8): el modo ambiente es lo que
  // enseña el PC cuando nadie lo usa, y que otro PC esté jugando no cambia eso.
  const { thisDeviceId } = useDeviceContext();
  const liveGamesHere = games.filter(
    (game) => game.isLive && !isLiveElsewhere(game, thisDeviceId),
  ).length;
  const windowVisible = useWindowVisible();
  // La señal de pintado de Chromium, además del canal del main: cubre la
  // ventana TOTALMENTE TAPADA por otras (oclusión nativa de Windows), que
  // para el main sigue siendo "visible" — y era la rendija por la que el
  // modo ambiente se encendía "estando la app de fondo". Parcialmente
  // visible detrás de otra ventana sí sigue entrando: esa es la presencia
  // buscada; a pantalla completamente invisible, no hay nadie que la vea.
  const pageVisible = usePageVisible();

  // 0 minutos = apagado en Ajustes: ni se monta el temporizador. Tampoco con
  // la ventana oculta — al volver a mostrarla el efecto de useIdle arranca
  // de cero (ver su comentario), así que no hace falta nada más para que no
  // aparezca "de sopetón" recién reabierta.
  const idle = useIdle(
    idleMinutes * 60,
    mayAmbientStart({
      idleMinutes,
      liveGamesHere,
      openEmulatorSessions: pendingSessions.filter((session) => session.endedAt === null).length,
      slides: candidates.length,
      windowVisible,
      pageVisible,
    }),
    isBlocked,
  );

  // El sello del despertar (lib/ambientWake): estampado en useLayoutEffect a
  // proposito — corre SINCRONO dentro del MISMO commit que borra el atributo
  // data-afterplay-ambient de abajo, asi que para las puertas de teclado de
  // TV el atributo y el sello cambian como una sola cosa. Con useEffect (que
  // corre tras el paint) quedaba un hueco en el que ni atributo ni sello, y
  // la tecla que despierta volvia a poder actuar.
  const wasIdleRef = useRef(false);
  useLayoutEffect(() => {
    if (wasIdleRef.current && !idle) stampAmbientWake();
    wasIdleRef.current = idle;
  }, [idle]);

  // Desmontar en cuanto `idle` baja cortaba el modo ambiente de golpe, como
  // si se apagara la tele. Aquí el desmontaje se RETRASA hasta que termina el
  // fundido de salida: `mounted` sigue a `idle` al entrar, pero al salir
  // espera al onTransitionEnd de la capa.
  //
  // Ajuste de estado DURANTE EL RENDER (el patrón de react.dev que ya usa el
  // resto de la app, p.ej. useSaveBackupActivity) y no dentro de un efecto:
  // hacerlo en un efecto pinta primero un fotograma con el estado viejo.
  const [wasIdle, setWasIdle] = useState(idle);
  const [mounted, setMounted] = useState(idle);
  // Opacidad de la capa, separada de `mounted` a propósito: ver el efecto de
  // más abajo. Cada ENTRADA arranca de cero — si no, la segunda vez que
  // entrara el modo ambiente se seguiría el `shown` de la anterior y volvería
  // a aparecer de golpe.
  const [shown, setShown] = useState(false);
  if (wasIdle !== idle) {
    setWasIdle(idle);
    // Al entrar se monta ya; al salir NO se desmonta aquí — lo hará el
    // final de la transición.
    if (idle) {
      setMounted(true);
      setShown(false);
    }
  }

  // LA RED DE SEGURIDAD del desmontaje. transitionend solo llega si la
  // transición CORRE, y una ventana oculta no pinta: minimizar con el modo
  // ambiente puesto dejaba el overlay montado PARA SIEMPRE — invisible
  // (opacidad 0) pero con el pase de diapositivas girando de fondo,
  // quemando ciclos con la app en la bandeja. Reproducido con cronología:
  // idle→false estando oculta ⇒ mounted se quedaba en true tras restaurar.
  // El temporizador desmonta pase lo que pase, algo después del fundido de
  // salida (420ms); si transitionend llegó antes, el estado ya está en
  // false y este set es un no-op.
  useEffect(() => {
    if (idle || !mounted) return;
    const timer = setTimeout(() => setMounted(false), 600);
    return () => clearTimeout(timer);
  }, [idle, mounted]);

  // El fundido de ENTRADA necesita un fotograma previo con opacidad 0. Como
  // `mounted` e `idle` se ponen a true en el MISMO commit (el ajuste durante
  // el render de arriba), el div entraba en el DOM ya con opacity:1 escrito:
  // una transición CSS necesita un valor ANTERIOR sobre un elemento que ya
  // existía, y un nodo insertado con su valor final no transiciona. El velo
  // aparecía entero de un fotograma al otro y la rama de 1100ms de abajo solo
  // llegaba a correr en la SALIDA (lo que se veía moverse por dentro son las
  // animaciones de la diapositiva, que sí arrancan al insertarse).
  // Doble requestAnimationFrame porque con uno solo el cambio puede acabar
  // en el mismo estilo calculado que la inserción.
  useEffect(() => {
    if (!mounted || !idle) return undefined;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setShown(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [mounted, idle]);

  if (!mounted || candidates.length === 0) return null;

  return (
    <div
      // La capa entera se atenúa: al entrar con calma (te has ido, no hay
      // prisa) y al salir rápido, porque has vuelto y quieres tu app. Pero
      // rápido no es instantáneo — 420ms bastan para que se sienta como que
      // se aparta, no como un corte. La entrada la dispara `shown` un
      // fotograma después de montar (ver arriba); sin ese paso el 1100ms no
      // corría y el velo aparecía de golpe.
      //
      // El fondo es TU PROPIA APP desenfocada, no una imagen: backdrop-filter
      // difumina lo que hay detrás de esta capa (la pantalla en la que estabas)
      // en vez de tapar con negro. Por eso el fondo va translúcido — con un
      // color opaco no habría nada que desenfocar. Un desenfoque suave, además:
      // se trata de que la app se aleje, no de esconderla.
      // El atributo lo leen tv/gamepad.ts, BigPictureLayout y TvLibrary: la
      // pulsación de mando o tecla que despierta este salvapantallas se
      // consume y no llega al motor de foco.
      //
      // Va atado a `idle`, igual que el pointerEvents de abajo, y no a que el
      // nodo exista: el nodo sigue montado durante todo el fundido de salida
      // (hasta el onTransitionEnd de 420ms, o la red de seguridad de 600ms),
      // así que preguntando por su PRESENCIA el mando y el teclado quedaban
      // medio segundo muertos DESPUÉS de despertar — la segunda pulsación de
      // A no abría la carátula enfocada y las primeras letras de la búsqueda
      // se perdían — mientras el ratón ya pasaba. Se consume la pulsación que
      // despierta (BIG-PICTURE.md §5.5), no las que vienen detrás.
      data-afterplay-ambient={idle ? '' : undefined}
      className="fixed inset-0 z-[60]"
      style={{
        background: 'rgb(12 16 18 / .45)',
        backdropFilter: 'blur(15px) saturate(0.95) brightness(0.78)',
        opacity: shown && idle ? 1 : 0,
        transition: `opacity ${idle ? 1100 : 420}ms ${idle ? 'ease-out' : 'cubic-bezier(.4,0,1,1)'}`,
        // Mientras el salvapantallas está puesto, el velo ABSORBE los clics:
        // el mousedown que lo despierta no puede pulsar a la vez el botón que
        // hubiera debajo (misma regla que el mando y el teclado — despertar
        // se consume). En cuanto empieza a disolverse vuelve a dejar pasar.
        pointerEvents: idle ? 'auto' : 'none',
      }}
      onTransitionEnd={() => {
        if (!idle) setMounted(false);
      }}
    >
      {/* Viñeta y líneas de escaneo de Fósforo sobre la app desenfocada. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgb(8_11_12/.6))]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-(image:--scan) opacity-70"
      />
      {/* Grano de fósforo sobre toda la escena: el «ruido» de un tubo
          encendido. A saltos (5 por segundo), no a 60 fps. */}
      <Grain className="opacity-10" />
      <AmbientShow games={candidates} />
      <AmbientClock />
      {/* La pista de salida: se queda unos segundos y se desvanece sola. Con
          reduced motion no se anima: simplemente se queda, discreta. */}
      <div className="pointer-events-none absolute right-14 bottom-10 flex items-center gap-1.5 text-micro text-dust animate-out fade-out-0 fill-mode-forwards delay-[6s] duration-1000 motion-reduce:animate-none">
        Move the mouse to go back
        <kbd className="rounded-sm border border-line-strong bg-inset px-1.5 py-px text-micro font-medium text-dust">
          any key
        </kbd>
      </div>
    </div>
  );
};

// El reloj grande de arriba a la derecha. Solo presentación: lee la hora y el
// formato 12/24 h de Ajustes, y se refresca cada pocos segundos mientras el
// modo ambiente está montado (al salir, se desmonta con él).
const AmbientClock = (): React.JSX.Element => {
  const { data: timeFormat = '24h' } = useTimeFormat();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="pointer-events-none absolute top-10 right-14 text-right">
      <div className="font-display text-[72px] leading-none font-bold text-bone/90 tabular-nums [text-shadow:0_2px_20px_rgb(3_6_7/.6)]">
        <BlinkingTime text={formatTime(now, timeFormat)} />
      </div>
      <div className="mt-2 text-small text-dust">
        {now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
      </div>
    </div>
  );
};

// La hora con los dos puntos parpadeando, como un reloj de mesilla: un
// segundo encendidos, otro apagados (opacidad a saltos, nada que repintar
// más que dos puntos). El texto sigue entero en el DOM. Con reduced motion,
// quietos.
const BlinkingTime = ({ text }: { text: string }): React.JSX.Element => {
  const colon = text.indexOf(':');
  if (colon < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, colon)}
      <span className="animate-[blink_2s_steps(1)_infinite] motion-reduce:animate-none">:</span>
      {text.slice(colon + 1)}
    </>
  );
};

const AmbientShow = ({ games }: { games: GameListItem[] }): React.JSX.Element => {
  // `games` (el prop) son solo los que TIENEN carátula: es lo que se puede
  // pintar en una diapositiva. Pero los HECHOS de la biblioteca (tu #3, cuántos
  // juegos tienes, el más viejo, tu género nº1) tienen que salir de la
  // biblioteca ENTERA — si no, un juego sin carátula (habitual en emulados y
  // encontrados por escaneo) quedaba fuera y el ambiente afirmaba falsedades:
  // recuento equivocado, "donde empezó todo" equivocado, ranking equivocado.
  // La diapositiva se elige de `games`; los índices se construyen sobre todos.
  const { data: allGames = [] } = useGames();
  // Lo único que el modo ambiente saca de TODAS las sesiones es qué jugabas
  // antes de estrenar cada juego, y eso ya viene calculado del main (F-41).
  const { data: sessionStats } = useSessionStats();
  const { data: stateEvents = [] } = useStateEvents();
  const { data: spendEvents = [] } = useSpendEvents();
  const { data: curiosityRows = [] } = useCuriosities();
  // Para las frases de trofeos (LOGROS-IDEAS.md §2.7): el salón de la fama y
  // los 100% ya vienen calculados del main — aquí solo se consultan por juego.
  const { data: achievementsOverview } = useAchievementsOverview();

  // Se lee UNA vez, al montar: el orden de la cola no puede rebarajarse en
  // cada repintado.
  const [seed] = useState(() => Date.now() & 0x7fffffff);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setIndex((current) => current + 1), SLIDE_MS);
    return () => clearInterval(timer);
  }, []);

  // Los índices se construyen UNA vez para toda la sesión de modo ambiente,
  // no por diapositiva: con 300 juegos y miles de sesiones, recorrerlo todo
  // cada 26 segundos sería tirar trabajo a la basura.
  const indexes = useMemo(() => {
    const eventsByGame = new Map<GameId, StateEventSummary[]>();
    for (const event of stateEvents) {
      const list = eventsByGame.get(event.gameId) ?? [];
      list.push(event);
      eventsByGame.set(event.gameId, list);
    }

    // V19-M2-1: per game and per currency, never added across currencies.
    const spendRowsByGame = new Map<GameId, typeof spendEvents>();
    for (const event of spendEvents) {
      const list = spendRowsByGame.get(event.gameId) ?? [];
      list.push(event);
      spendRowsByGame.set(event.gameId, list);
    }
    const spendByGame = new Map<GameId, { amount: number; currency: string | null }>();
    for (const [gameId, rows] of spendRowsByGame) {
      const totals = moneyTotalsOf(rows);
      const only = totals.length === 1 ? totals[0]! : null;
      spendByGame.set(
        gameId,
        only
          ? { amount: only.amount, currency: only.currency }
          : { amount: totals.length === 0 ? 0 : 1, currency: totals.length === 0 ? 'EUR' : null },
      );
    }

    const curiositiesByGame = new Map<GameId, string[]>();
    for (const row of curiosityRows) {
      const list = curiositiesByGame.get(row.gameId) ?? [];
      list.push(row.text);
      curiositiesByGame.set(row.gameId, list);
    }

    // Ranking por horas: da el "tu juego más jugado" y el "#3 de tu
    // biblioteca". Solo cuentan los que tienen horas — un juego a cero no
    // ocupa puesto.
    const rankByGame = new Map<GameId, number>();
    allGames
      .filter((game) => game.totalHours > 0)
      .sort((a, b) => b.totalHours - a.totalHours)
      .forEach((game, position) => rankByGame.set(game.id, position + 1));

    const libraryHours = allGames.reduce((sum, game) => sum + game.totalHours, 0);

    // Los extremos de la biblioteca: el primero que añadiste y el último.
    // Cada frase la puede decir un solo juego, que es justo lo que las hace
    // especiales cuando salen.
    const byAdded = allGames.slice().sort((a, b) => a.addedAt.getTime() - b.addedAt.getTime());
    const oldestId = byAdded[0]?.id ?? null;
    const newestId = byAdded[byAdded.length - 1]?.id ?? null;
    const libraryStartYear = byAdded[0]?.addedAt.getFullYear() ?? null;

    // Su sitio entre los de su género: cuántos comparten género principal y
    // el ranking de horas dentro de esa familia ("your most played shooter").
    const genreCounts = new Map<string, number>();
    const gamesByGenre = new Map<string, GameListItem[]>();
    for (const game of allGames) {
      const genre = game.genres?.[0];
      if (!genre) continue;
      genreCounts.set(genre, (genreCounts.get(genre) ?? 0) + 1);
      const list = gamesByGenre.get(genre) ?? [];
      list.push(game);
      gamesByGenre.set(genre, list);
    }
    const genreRankByGame = new Map<GameId, number>();
    for (const list of gamesByGenre.values()) {
      list
        .filter((game) => game.totalHours > 0)
        .sort((a, b) => b.totalHours - a.totalHours)
        .forEach((game, position) => genreRankByGame.set(game.id, position + 1));
    }

    // Juegos que llegaron el mismo día de calendario — pero solo en tandas
    // PEQUEÑAS (2-3): "llegó con X" es un recuerdo cuando fueron un par, y
    // puro ruido el día que importaste media biblioteca de golpe.
    const byAddedDay = new Map<string, GameListItem[]>();
    for (const game of allGames) {
      const key = game.addedAt.toDateString();
      const list = byAddedDay.get(key) ?? [];
      list.push(game);
      byAddedDay.set(key, list);
    }
    const addedSameDayByGame = new Map<GameId, string>();
    for (const list of byAddedDay.values()) {
      if (list.length < 2 || list.length > 3) continue;
      for (const game of list) {
        const companion = list.find((other) => other.id !== game.id);
        if (companion) addedSameDayByGame.set(game.id, companion.title);
      }
    }

    // Compañeros de quinta (mismo año de lanzamiento) y el decano absoluto.
    const releaseYearCounts = new Map<number, number>();
    let oldestReleaseId: GameId | null = null;
    let oldestReleaseYear = Infinity;
    for (const game of allGames) {
      if (game.releaseYear === null) continue;
      releaseYearCounts.set(game.releaseYear, (releaseYearCounts.get(game.releaseYear) ?? 0) + 1);
      if (game.releaseYear < oldestReleaseYear) {
        oldestReleaseYear = game.releaseYear;
        oldestReleaseId = game.id;
      }
    }

    // El primer y el último 'completed' de toda la biblioteca — dos frases
    // exclusivas, como oldest/newest.
    let firstCompletionGameId: GameId | null = null;
    let latestCompletionGameId: GameId | null = null;
    let firstCompletionAt = Infinity;
    let latestCompletionAt = -Infinity;
    for (const event of stateEvents) {
      if (event.type !== 'completed') continue;
      const at = event.occurredAt.getTime();
      if (at < firstCompletionAt) {
        firstCompletionAt = at;
        firstCompletionGameId = event.gameId;
      }
      if (at > latestCompletionAt) {
        latestCompletionAt = at;
        latestCompletionGameId = event.gameId;
      }
    }

    // Cuántos juegos terminaste cada año, para el "uno de los 8 que acabaste
    // en 2024".
    const completedPerYear = new Map<number, number>();
    for (const event of stateEvents) {
      if (event.type !== 'completed') continue;
      const year = event.occurredAt.getFullYear();
      completedPerYear.set(year, (completedPerYear.get(year) ?? 0) + 1);
    }

    // Qué jugabas justo antes de estrenar cada juego: lo calcula el main
    // recorriendo la línea temporal una vez (buildSessionStats).
    const previousTitleByGame = new Map<GameId, string>(
      (sessionStats?.playedJustBefore ?? []).map((entry) => [entry.gameId, entry.title]),
    );

    return {
      eventsByGame,
      spendByGame,
      curiositiesByGame,
      rankByGame,
      libraryHours,
      oldestId,
      newestId,
      completedPerYear,
      previousTitleByGame,
      libraryStartYear,
      genreCounts,
      genreRankByGame,
      addedSameDayByGame,
      releaseYearCounts,
      oldestReleaseId,
      firstCompletionGameId,
      latestCompletionGameId,
    };
  }, [allGames, sessionStats, stateEvents, spendEvents, curiosityRows]);

  const queue = shuffled(games, seed);
  const game = queue[index % queue.length];
  // Las sesiones de ESTE juego, que son las únicas que cuentan las frases. Las
  // del siguiente se piden ya (la consulta se queda en caché) para que la
  // diapositiva no espere a la lectura al montarse.
  const { isPending: sessionsPending, data: gameSessions = [] } = useGameSessions(game.id);
  useGameSessions(queue[(index + 1) % queue.length].id);

  const gameEvents = indexes.eventsByGame.get(game.id) ?? [];
  // Los "otros" que acabaste ese mismo año: el total del año menos este.
  const completedYear = gameEvents
    .filter((event) => event.type === 'completed')
    .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())[0]
    ?.occurredAt.getFullYear();
  const completedSameYear =
    completedYear === undefined
      ? 0
      : Math.max(0, (indexes.completedPerYear.get(completedYear) ?? 1) - 1);

  const primaryGenre = game.genres?.[0];
  const context: AmbientContext = {
    sessions: gameSessions,
    events: gameEvents,
    rank: indexes.rankByGame.get(game.id) ?? null,
    libraryHours: indexes.libraryHours,
    spend: indexes.spendByGame.get(game.id)?.amount ?? 0,
    spendCurrency: indexes.spendByGame.has(game.id)
      ? (indexes.spendByGame.get(game.id)?.currency ?? null)
      : 'EUR',
    libraryGames: allGames.length,
    isOldestInLibrary: indexes.oldestId === game.id,
    isNewestInLibrary: indexes.newestId === game.id,
    completedSameYear,
    playedJustBefore: indexes.previousTitleByGame.get(game.id) ?? null,
    genrePeers: primaryGenre ? (indexes.genreCounts.get(primaryGenre) ?? 0) : 0,
    genreRank: indexes.genreRankByGame.get(game.id) ?? null,
    addedSameDayTitle: indexes.addedSameDayByGame.get(game.id) ?? null,
    sameReleaseYearCount:
      game.releaseYear !== null ? (indexes.releaseYearCounts.get(game.releaseYear) ?? 0) : 0,
    isOldestRelease: indexes.oldestReleaseId === game.id,
    isFirstCompletion: indexes.firstCompletionGameId === game.id,
    isLatestCompletion: indexes.latestCompletionGameId === game.id,
    libraryStartYear: indexes.libraryStartYear,
    curiosities: indexes.curiositiesByGame.get(game.id) ?? [],
    achievements: (() => {
      if (!achievementsOverview) return null;
      const fameIndex = achievementsOverview.hallOfFame.findIndex(
        (entry) => entry.gameId === game.id,
      );
      const fame = fameIndex >= 0 ? achievementsOverview.hallOfFame[fameIndex] : null;
      const perfect =
        achievementsOverview.perfectGames.find((entry) => entry.gameId === game.id) ?? null;
      if (!fame && !perfect) return null;
      return {
        rarest: fame
          ? {
              name: fame.displayName,
              percent: fame.globalPercent,
              unlockedAt: fame.unlockedAt,
              fameRank: fameIndex + 1,
            }
          : null,
        isPerfect: perfect !== null,
        perfectTotal: perfect?.total ?? 0,
      };
    })(),
  };

  // La línea de abajo: en qué diapositiva va el desfile y cuánto le queda a
  // esta. Pura presentación del mismo `index` y del mismo SLIDE_MS.
  const progress = (
    <div className="pointer-events-none absolute right-14 bottom-[72px] left-14 flex items-center gap-5">
      <span className="flex-none text-micro text-dust tabular-nums">
        Slide {(index % queue.length) + 1} of {queue.length}
      </span>
      <div className="h-0.5 min-w-0 flex-1 overflow-hidden rounded-full bg-bone/8">
        <div
          key={index}
          className="h-full origin-left rounded-full bg-phosphor shadow-glow-bar motion-reduce:animate-none"
          style={{ animation: `afterplay-grow-x ${SLIDE_MS}ms linear both` }}
        />
      </div>
    </div>
  );

  // Las frases se sortean sobre la lista que haya al montar: sin esperar a las
  // sesiones, una que llegara después cambiaría el número de frases y, con él,
  // la elegida, a media diapositiva.
  if (sessionsPending) return progress;

  return (
    <>
      <AmbientSlide
        key={`${game.id}-${index}`}
        game={game}
        context={context}
        // Semilla propia de ESTA diapositiva para sortear la frase. Sin ella se
        // vería siempre la primera de la lista y un juego con quince cosas que
        // contar acabaría diciendo siempre la misma.
        lineSeed={seed + index * 7919}
      />
      {progress}
    </>
  );
};

const AmbientSlide = ({
  game,
  context,
  lineSeed,
}: {
  game: GameListItem;
  context: AmbientContext;
  lineSeed: number;
}): React.JSX.Element => {
  const coverSrc = useImageSrc(game.coverUrl, 'covers');
  const { thisDeviceId, nameOf } = useDeviceContext();
  const playingLabel =
    isLiveElsewhere(game, thisDeviceId) && game.liveDeviceId
      ? `PLAYING ON ${nameOf(game.liveDeviceId).toUpperCase()}`
      : 'PLAYING RIGHT NOW';
  // El reloj se lee al montar CADA diapositiva (cada una se remonta por su
  // key), no una vez al entrar en el modo: esto puede quedarse horas abierto
  // y las frases de aniversario dependen de la fecha de hoy.
  const [now] = useState(() => Date.now());
  const lines = ambientLines(game, context, now);
  // Si el juego no tiene nada que contar, no se inventa nada: se queda la
  // carátula y su título. Mejor silencio que "0 horas jugadas".
  const line = lines.length > 0 ? lines[Math.abs(lineSeed) % lines.length] : null;

  const slideVar = { ['--afterplay-slide-ms' as string]: `${SLIDE_MS + 4000}ms` };
  // El «cambio de canal»: el panel se enciende desde una línea como un tubo
  // (CrtReveal) mientras un Glitch breve lo sacude, y una ráfaga de estática
  // tapa el salto y se apaga. Una vez por diapositiva (se remonta por key).
  const panelRef = useCrtReveal<HTMLDivElement>('panel', undefined, 120);
  // La estática se retira al apagarse: su grano no sigue corriendo a opacidad
  // cero el resto de la diapositiva.
  const [staticOn, setStaticOn] = useState(true);

  return (
    <div className="afterplay-ambient-slide animate-[afterplay-fade-in_200ms_cubic-bezier(0.4,0,0.2,1)_backwards] absolute inset-0">
      {staticOn && (
        <span
          aria-hidden
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) setStaticOn(false);
          }}
          className="pointer-events-none absolute inset-0 animate-[press-flash_900ms_var(--ease-out)_both] bg-bone/6"
        >
          <Grain className="opacity-60" />
        </span>
      )}
      {/* Sin hero de fondo: el fondo es la propia app desenfocada por la capa
          de arriba (ver AmbientMode), con su viñeta y sus líneas de escaneo. */}
      {/* Composición centrada: carátula a la izquierda, texto a la derecha,
          el conjunto enmarcado en un panel de cristal.
          Ahora que se ve la app de fondo (ver AmbientMode), el panel es lo
          que separa "esto es el contenido" de "eso es lo que había detrás" —
          sin él, texto y carátula competían con lo que se intuyera detrás. */}
      <div className="absolute inset-0 flex items-center justify-center px-24">
        <Glitch active as="div" className="flex max-w-[1240px]">
          <div
            ref={panelRef}
            className="relative max-w-[1240px] overflow-hidden rounded-md"
            style={{
              background: 'rgb(16 20 22 / .62)',
              backdropFilter: 'blur(30px) saturate(1.15)',
              // Tres sombras, cada una con su trabajo: la línea clara de arriba
              // simula la luz que pega en el canto de un cristal, el contorno
              // interior dibuja el borde (Line de Fósforo) sin la dureza de un
              // `border`, y la grande de fuera despega el panel de la app.
              boxShadow: [
                'inset 0 1px 0 rgba(233,228,216,.12)',
                'inset 0 0 0 1px rgba(233,228,216,.09)',
                '0 44px 110px -24px rgba(3,6,7,.8)',
              ].join(', '),
            }}
          >
            {/* El color del panel SALE DE LA CARÁTULA: la misma imagen, ampliada
              y desenfocada hasta ser solo color, deriva despacio por detrás
              del contenido. Cada juego tiñe su propia tarjeta — es lo que
              hace que no sean 300 diapositivas iguales con distinta foto.
              Reaprovecha la animación del hero, que quedó libre al quitarlo. */}
            {/* Ken Burns MARCADO: el tinte se acerca y deriva bastante más que
              antes (hasta ~1,7x y un 6 %), que al estar desenfocado no pierde
              nada. La escala base va en el envoltorio y el recorrido en la
              imagen (animate-ken-burns de fosforo.css con sus variables). */}
            {coverSrc && (
              <div aria-hidden className="absolute inset-0 scale-[1.3]">
                <img
                  src={coverSrc}
                  alt=""
                  className="afterplay-ambient-backdrop absolute inset-0 h-full w-full animate-ken-burns object-cover [--ken-scale:1.3] [--ken-x:-6%] [--ken-y:-4%] motion-reduce:animate-none"
                  style={{ filter: 'blur(70px) saturate(1.9)', opacity: 0.55 }}
                />
              </div>
            )}

            {/* Encima del tinte: un velo en diagonal que devuelve el contraste
              al texto, y un brillo suave en la esquina superior para que el
              cristal tenga dirección de luz en vez de estar plano. */}
            <div
              className="absolute inset-0"
              style={{
                background: [
                  'linear-gradient(160deg, rgba(233,228,216,.07), transparent 38%)',
                  'linear-gradient(115deg, rgba(12,16,18,.5), rgba(12,16,18,.3) 45%, rgba(12,16,18,.78))',
                ].join(', '),
              }}
            />
            {/* Un haz de luz que barre el panel cada pocos segundos. */}
            <ScanBeam every={8} />

            <div className="relative flex items-center gap-16 px-20 py-16">
              {coverSrc && (
                <div
                  className="afterplay-ambient-cover animate-[afterplay-ambient-cover_var(--afterplay-slide-ms,26s)_cubic-bezier(0.22,0.61,0.36,1)_forwards] will-change-[transform,opacity] motion-reduce:[animation-name:afterplay-fade-in] relative flex-none"
                  style={{ ...slideVar, width: COVER_WIDTH }}
                >
                  {/* Copia desenfocada justo detrás: la carátula parece emitir
                    su propia luz sobre el panel en vez de estar pegada. */}
                  <img
                    src={coverSrc}
                    alt=""
                    aria-hidden
                    className="absolute inset-0 w-full rounded-sm"
                    style={{
                      filter: 'blur(26px) saturate(1.7)',
                      opacity: 0.65,
                      transform: 'translateY(14px) scale(1.03)',
                    }}
                  />
                  <img
                    src={coverSrc}
                    alt=""
                    className="relative w-full rounded-sm"
                    style={{
                      boxShadow: [
                        'inset 0 0 0 1px rgba(233,228,216,.14)',
                        '0 28px 60px -12px rgba(3,6,7,.8)',
                      ].join(', '),
                    }}
                  />
                </div>
              )}

              {/* Ancho FIJO, no `max-w`: con ancho máximo el panel se encogía
                al contenido y un juego de título corto salía casi cuadrado
                mientras el de al lado salía apaisado — el desfile parecía
                descuadrado. Reservando siempre el mismo hueco, todas las
                diapositivas tienen el mismo tamaño aunque sobre sitio a la
                derecha. La ALTURA ya era constante de por sí: la marca la
                carátula, que siempre mide igual.
                `min-w-0` + encogible para que en una ventana estrecha ceda en
                vez de desbordar. */}
              <div className="w-[42rem] min-w-0">
                <div
                  className="afterplay-ambient-text animate-[afterplay-ambient-text_1.5s_cubic-bezier(0.16,1,0.3,1)_backwards] motion-reduce:[animation-name:afterplay-fade-in]"
                  style={{ animationDelay: '600ms' }}
                >
                  {game.isLive && (
                    // En Tube, el color de lo que pasa en otro PC: aquí nunca hay
                    // una sesión de ESTE PC (el modo ambiente no entra con una).
                    <div className="mb-4 flex items-center gap-2">
                      <span className="afterplay-ambient-halo size-2 animate-[afterplay-ambient-halo_2.8s_ease-in-out_infinite] rounded-full bg-tube shadow-[0_0_14px_var(--color-tube)] motion-reduce:animate-none" />
                      <span className="text-micro font-semibold tracking-[.08em] text-tube">
                        {playingLabel}
                      </span>
                    </div>
                  )}

                  {/* El título se apaga de arriba a abajo: el ojo entra por la
                    primera línea y no por un bloque de blanco macizo. */}
                  <h2
                    // Big Shoulders hasta 104 px en Bone macizo. Sin el degradado
                    // de texto de antes: aquel cortaba la cola de las minúsculas
                    // con descendente (g, y, p) si la caja de línea era más baja
                    // que la letra; en color sólido el interlineado ajustado ya
                    // no recorta nada. Escala con la ventana para que los
                    // títulos largos no se coman el panel.
                    className="font-display text-[clamp(56px,6.2vw,104px)] leading-[0.95] font-bold break-words text-bone [text-shadow:0_2px_20px_rgb(3_6_7/.6)]"
                  >
                    {game.title}
                  </h2>
                </div>

                {line && (
                  <div
                    className="afterplay-ambient-text animate-[afterplay-ambient-text_1.5s_cubic-bezier(0.16,1,0.3,1)_backwards] motion-reduce:[animation-name:afterplay-fade-in] mt-6"
                    style={{ animationDelay: '1400ms' }}
                  >
                    {/* Filete corto en Phosphor: separa el dato del título y ata
                      la diapositiva al resto de Afterplay. */}
                    <div className="mb-5 h-0.5 w-20 bg-linear-to-r from-phosphor to-transparent" />
                    <p className="text-[22px] leading-relaxed font-medium text-bone/80">{line}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </Glitch>
      </div>
    </div>
  );
};

import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { cn } from '@/lib/utils';
import type { BookcaseBook } from '../../../../../shared/domain/home/bookcase';
import type { Shelf, ShelfHand } from '../../../../../shared/domain/home/shelf';
import type { CityPick } from './City';
import { FloorBay } from './FloorBay';
import { HandsBay } from './HandsBay';
import { Board } from './parts';
import {
  heroOf,
  idOfPiece,
  type HeroPick,
  type ShelfPiece,
  type ShelfPlace,
  type ShelfVerb,
} from './piece';
import { keyOfPiece, type PieceHandlers } from './pieces';
import { ShelfWindow } from './ShelfWindow';
import type { ConfirmKind } from './StartConfirm';
import { StatusLine } from './StatusLine';
import { usePlay } from './usePlay';
import { useShelfMoves, type MoveRequest } from './useShelfMoves';
import { YearRow } from './YearRow';

// LA ESTANTERÍA: un cuarto visto de frente. Arriba, una ventana de pared a
// pared y, al otro lado del agua, la ciudad de lo que has terminado; en el
// alféizar, lo que tienes en las manos. Debajo, un aparador de madera con dos
// baldas: lo terminado este año (con lo enchufado al final) y la de la puerta.
// A la derecha, la pila de pie en el suelo, delante de la vista. Por debajo de
// ~1220 px de ancho, una sola columna: la ventana sigue detrás del alféizar y
// la pila baja a su propio tramo de pared, con su suelo.
//
// Aquí vive lo que une las piezas: el juego de delante, el diálogo de «dar la
// vuelta a la caja», la línea de estado y el arrastre con puntero (sin
// librería): un fantasma de la pieza, los sitios válidos con contorno
// discontinuo, la marca de inserción en la pila, y al soltar, el movimiento.

// El juego de delante sobrevive a salir de Home y volver, no al reinicio de la
// app (memoria de sesión, como el canal que recordaba el televisor).
let rememberedHero: HeroPick | null = null;

// La caja abierta (y sus frases) se carga al abrir la primera: no cuenta en el
// arranque de Home. La de un edificio de otro año, igual.
const ShelfBox = lazy(() => import('./ShelfBox'));
const CityBookBox = lazy(() => import('./CityBookBox'));
const StartConfirm = lazy(() => import('./StartConfirm'));
// La pila (columnas, regla, tandas) llega un instante después que el resto:
// su pared y su sitio en la rejilla ya están, y así no cuenta en el arranque.
const Pile = lazy(() => import('./PileTower').then((module) => ({ default: module.Pile })));

// Lo que se puede coger y arrastrar (el resto solo se abre). Qué pasa al
// soltar, en shelfDrag.ts, que se carga con el primer arrastre.
const DRAGGABLE: ReadonlySet<ShelfPlace> = new Set(['pile', 'door', 'order', 'hands']);

/** Lo más que se lleva la ventana del alto de la escena (en dos columnas). */
const WINDOW_SHARE = 0.56;
/** Lo fijo de las filas de la escena en dos columnas: tapa, baldas y suelo (px). */
const SCENE_RAILS = 9 + 31 * 3 + 12;

// La trasera del aparador: lamas teñidas, a la sombra de la balda de encima y
// de los dos laterales.
const bayClass = cn(
  '@container relative isolate z-3 min-w-0 px-5.5',
  'bg-[linear-gradient(180deg,rgb(0_0_0/0.62),rgb(0_0_0/0.2)_28px,transparent_84px),linear-gradient(90deg,rgb(0_0_0/0.5),transparent_30px,transparent_calc(100%-30px),rgb(0_0_0/0.5)),repeating-linear-gradient(90deg,rgb(0_0_0/0.42)_0_1px,rgb(210_232_240/0.04)_1px_2px,transparent_2px_124px),linear-gradient(180deg,var(--color-shelf-back),var(--color-shelf-back-lo))]',
  'before:pointer-events-none before:absolute before:inset-0 before:-z-1 before:bg-[linear-gradient(180deg,rgb(0_0_0/0.12),rgb(0_0_0/0.3))]',
);
// Los laterales del mueble y la jamba de la ventana.
const sideClass = 'relative z-4 bg-[linear-gradient(90deg,#6a4f36,#3c2c1e_38%,#21170f)]';

const piecesOf = (shelf: Shelf): Map<string, ShelfPiece> => {
  const all: ShelfPiece[] = [
    ...shelf.hands.map((item) => ({ place: 'hands' as const, item })),
    ...shelf.plugged.map((item) => ({ place: 'plugged' as const, item })),
    ...shelf.pile.slabs.map((item, index) => ({ place: 'pile' as const, item, index })),
    ...shelf.door.map((item) => ({ place: 'door' as const, item })),
    ...shelf.order.map((item) => ({ place: 'order' as const, item })),
    ...shelf.finished.spines.map((item) => ({ place: 'shelf' as const, item })),
  ];
  return new Map(all.map((piece) => [keyOfPiece(piece), piece]));
};

export const ShelfScene = ({
  shelf,
  pending = false,
}: {
  shelf: Shelf;
  /** Faltan datos: la escena se pinta, pero sin decir que nada está vacío (HOM-H7). */
  pending?: boolean;
}): React.JSX.Element => {
  const pieces = useMemo(() => piecesOf(shelf), [shelf]);

  // El juego de delante: el que se trajo delante (si sigue en tus manos), y si
  // no, el jugado más recientemente. Con una sesión en vivo, esa manda.
  const [heroPick, setHeroPick] = useState<HeroPick | null>(() => rememberedHero);
  const first = shelf.hands[0] ?? null;
  // REC-H15: lo traído delante dura hasta que se juega otra cosa (heroOf).
  const heroId = heroOf(shelf.hands, heroPick);
  const firstId = first?.id ?? null;
  const bringToFront = useCallback(
    (id: string | null): void => {
      const pick = id === null ? null : { id, over: firstId };
      rememberedHero = pick;
      setHeroPick(pick);
    },
    [firstId],
  );

  // La línea de estado: lo último que pasó, y al rato, el pie de siempre.
  const [message, setMessage] = useState<{ text: string; sticky: boolean } | null>(null);
  const say = useCallback((text: string, sticky = false): void => {
    setMessage((previous) =>
      previous?.text === text && previous.sticky === sticky ? previous : { text, sticky },
    );
  }, []);
  useEffect(() => {
    if (!message || message.sticky) return;
    const timer = setTimeout(() => setMessage(null), 12_000);
    return () => clearTimeout(timer);
  }, [message]);

  // Al terminar un juego desde Home, su edificio sale con el tejado puesto y
  // unas chispas encima (City.tsx).
  const [roof, setRoof] = useState<{ gameId: string; at: number } | null>(null);
  const play = usePlay();
  const moves = useShelfMoves({
    shelf,
    say: (text) => say(text),
    // Un movimiento que no cambia nada (soltar una losa en su mismo hueco):
    // la pista del arrastre no se queda 12 s en la línea (HOM-H9).
    hush: () => setMessage(null),
    bringToFront,
    onMoved: (request) => {
      if (request.verb === 'finish') setRoof({ gameId: idOfPiece(request.piece), at: Date.now() });
    },
  });

  // El diálogo: la pieza se guarda aparte de `open` para que el contenido no
  // desaparezca durante la animación de cierre.
  const [box, setBox] = useState<{ piece: ShelfPiece; open: boolean } | null>(null);
  const openBox = useCallback((piece: ShelfPiece): void => setBox({ piece, open: true }), []);
  const closeBox = (): void => setBox((current) => (current ? { ...current, open: false } : null));
  const [book, setBook] = useState<{ book: BookcaseBook; open: boolean } | null>(null);

  const justDragged = useRef(false);
  const onPiece = (piece: ShelfPiece): void => {
    if (justDragged.current) return;
    if (piece.place === 'hands' && piece.item.id !== heroId) {
      bringToFront(piece.item.id);
      say(`${piece.item.title} is in front.`);
      return;
    }
    openBox(piece);
  };
  const handlers: PieceHandlers = { shelf, onPiece };

  // Pulsar un edificio abre su caja: la de su lomo si es de este año, la del
  // mueble si es más viejo; una obra, la de ese juego en tus manos; una torre
  // sin tejado, la del enchufado.
  const current = useRef(shelf);
  useEffect(() => {
    current.current = shelf;
  }, [shelf]);
  const onPick = useCallback(
    (pick: CityPick): void => {
      if (justDragged.current) return;
      const now = current.current;
      if (pick.kind === 'book') {
        const spine = now.finished.spines.find((item) => item.key === pick.book.key);
        if (spine) openBox({ place: 'shelf', item: spine });
        else setBook({ book: pick.book, open: true });
        return;
      }
      if (pick.kind === 'site') {
        const hand = now.hands.find((item) => item.id === pick.id);
        if (hand) openBox({ place: 'hands', item: hand });
        return;
      }
      const cart = now.plugged.find((item) => item.id === pick.id);
      if (cart) openBox({ place: 'plugged', item: cart });
    },
    [openBox],
  );

  const act = (verb: ShelfVerb, piece: ShelfPiece): void => {
    const id = idOfPiece(piece);
    if (verb === 'continue') {
      // Si no arranca, la caja sigue abierta con el motivo (HOM-H5).
      void play.play(id).then((launched) => {
        if (launched) closeBox();
      });
      return;
    }
    if (verb === 'hero') {
      bringToFront(id);
      say(`${piece.item.title} is in front.`);
      closeBox();
      return;
    }
    closeBox();
    void moves.run({ verb, piece });
  };

  // ── El arrastre ───────────────────────────────────────────────────────────
  // Con ratón o lápiz (en táctil, el toque abre la caja y sus botones mueven).
  // La mecánica (fantasma, sitios válidos, marca en la pila) se carga al rato
  // de abrir Home o con el primer arrastre: no cuenta en el arranque.
  const scene = useRef<HTMLElement>(null);
  const [mark, setMark] = useState<{ top: number; left: number; width: number } | null>(null);
  const pressed = useRef(false);
  const [confirm, setConfirm] = useState<{
    request: MoveRequest;
    what: ConfirmKind;
    open: boolean;
  } | null>(null);
  const closeConfirm = (): void =>
    setConfirm((current) => (current ? { ...current, open: false } : null));
  const stopDrag = useRef<(() => void) | null>(null);
  useEffect(() => {
    const warm = setTimeout(() => void import('./shelfDrag'), 2_000);
    return () => {
      clearTimeout(warm);
      stopDrag.current?.();
    };
  }, []);

  // El tope de la ventana: con mucho alto, la ventana no pasa de ~56 % de la
  // escena; lo que sobra va a las dos baldas (cada una mide al menos `bay`,
  // con lo suyo apoyado abajo). Se mide el alto que la escena tiene para
  // llenar (el del scroll, menos lo de encima y la línea de estado), no el
  // suyo, que depende de esto.
  const [bay, setBay] = useState(0);
  // El ancho que pide la pila cuando va en varias columnas (PileTower).
  const [pileNeed, setPileNeed] = useState(0);
  useLayoutEffect(() => {
    const section = scene.current;
    // El scroll de Home (la escena va dentro de lo que se aleja con el mando).
    const scroller =
      section?.closest<HTMLElement>('[data-home-scroller]') ?? section?.parentElement;
    if (!section || !scroller) return;
    const measure = (): void => {
      const top =
        section.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop;
      const status = (section.nextElementSibling as HTMLElement | null)?.offsetHeight ?? 0;
      const room = scroller.clientHeight - top - status;
      const next = Math.max(0, Math.floor((room * (1 - WINDOW_SHARE) - SCENE_RAILS) / 2));
      setBay((previous) => (previous === next ? previous : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    if (section.nextElementSibling) observer.observe(section.nextElementSibling);
    return () => observer.disconnect();
  }, []);

  const onPointerDown = (event: React.PointerEvent<HTMLElement>): void => {
    if (event.pointerType === 'touch' || event.button !== 0 || moves.busy) return;
    const el = (event.target as HTMLElement).closest<HTMLElement>('[data-piece]');
    const piece = el ? pieces.get(el.dataset.piece ?? '') : undefined;
    const host = scene.current;
    if (!el || !piece || !host || !DRAGGABLE.has(piece.place)) return;
    pressed.current = true;
    const release = (): void => {
      pressed.current = false;
      window.removeEventListener('pointerup', release, true);
    };
    window.addEventListener('pointerup', release, true);
    const start = { x: event.clientX, y: event.clientY };
    void import('./shelfDrag').then(({ startDrag }) => {
      // Un clic suelto (soltó antes de que llegara el módulo) es un clic.
      if (!pressed.current) return;
      stopDrag.current?.();
      stopDrag.current = startDrag({
        scene: host,
        el,
        piece,
        ...start,
        say,
        setMark,
        onDrop: (request) => {
          // Empezar arrastrando pregunta antes de escribir nada, y terminar
          // arrastrando un juego en marcha también (ver StartConfirm).
          if (request.verb === 'start') {
            setConfirm({ request, what: { kind: 'start' }, open: true });
            return;
          }
          const live = request.piece.place === 'hands' ? request.piece.item.live : null;
          if (request.verb === 'finish' && live) {
            setConfirm({
              request,
              what: { kind: 'finish', remote: live.remote, deviceName: live.deviceName },
              open: true,
            });
            return;
          }
          void moves.run(request);
        },
        onEnd: (dragged) => {
          stopDrag.current = null;
          if (!dragged) return;
          justDragged.current = true;
          setTimeout(() => {
            justDragged.current = false;
          }, 0);
        },
      });
    });
  };

  return (
    <>
      <section
        ref={scene}
        aria-label="The shelf"
        data-shelf
        data-loading={pending || undefined}
        aria-busy={pending || undefined}
        onPointerDown={onPointerDown}
        className="group/shelf @container relative isolate flex min-h-0 flex-[1_0_auto] flex-col select-none"
      >
        <div
          style={{ '--bay': `${bay}px`, '--pile-need': `${pileNeed}px` } as React.CSSProperties}
          className={cn(
            'relative isolate grid flex-1 bg-wall-lo',
            'grid-cols-[12px_minmax(0,1fr)_12px] grid-rows-[9px_minmax(392px,auto)_31px_auto_31px_auto_31px_auto_minmax(31px,auto)_12px]',
            // La ventana se lleva lo que sobra, pero cada balda mide al menos
            // `--bay` (ver `bay` arriba): así la ventana no pasa de ~56 % de
            // la escena y el resto da aire a las baldas. La pila se ensancha
            // a costa del aparador hasta el 40 % si va en varias columnas, y
            // su suelo crece si su botón no cabe en la misma línea.
            '@min-[1220px]:grid-cols-[12px_minmax(0,1fr)_12px_minmax(328px,clamp(29%,var(--pile-need),40%))] @min-[1220px]:grid-rows-[9px_minmax(392px,1fr)_31px_minmax(var(--bay),auto)_31px_minmax(var(--bay),auto)_minmax(31px,auto)_12px]',
          )}
        >
          {/* La tapa, la jamba y el lateral del aparador. */}
          <div
            aria-hidden
            className="relative z-4 col-[1/-1] row-[1/2] bg-[linear-gradient(180deg,var(--color-wood-edge)_0_1px,var(--color-wood-hi)_1px_3px,var(--color-wood)_3px,var(--color-wood-lo))]"
          />
          <div aria-hidden className={cn(sideClass, 'col-[1/2] row-[2/8]')} />
          <div aria-hidden className={cn(sideClass, 'col-[3/4] row-[4/8]')} />

          <ShelfWindow
            shelf={shelf}
            leadId={heroId}
            roof={roof}
            onPick={onPick}
            className={cn('col-[2/4] row-[2/3]', '@min-[1220px]:col-[2/-1]')}
          />
          <div className="@container relative isolate z-3 col-[2/3] row-[2/3] min-w-0 px-5.5 pointer-events-none">
            <HandsBay
              hands={shelf.hands}
              heroId={heroId}
              handlers={handlers}
              play={play}
              onTurn={(hand: ShelfHand) => openBox({ place: 'hands', item: hand })}
              waiting={shelf.waiting}
              endlessPlaying={shelf.endlessPlaying}
            />
          </div>
          <Board className="col-[1/-1] row-[3/4]" />

          <div className={cn(bayClass, 'col-[2/3] row-[4/5]')}>
            <YearRow
              finished={shelf.finished}
              plugged={shelf.plugged}
              unplugged={shelf.unplugged}
              handlers={handlers}
            />
          </div>
          <Board className="col-[2/3] row-[5/6]" />
          <div className={cn(bayClass, 'col-[2/3] row-[6/7]')}>
            <FloorBay
              door={shelf.door}
              order={shelf.order}
              orderTotal={shelf.orderTotal}
              handlers={handlers}
              busy={moves.busy}
              onPin={(piece) => act('pin', piece)}
            />
          </div>
          <Board className="col-[2/3] row-[7/8]" />

          {/* La pila, de pie en el suelo bajo el alféizar, con la pared
              detrás. */}
          <div
            aria-hidden
            data-zone="pile"
            data-pile-wall
            className={cn(
              'relative z-1 col-[1/-1] row-[8/9]',
              '@min-[1220px]:col-[4/5] @min-[1220px]:row-[4/7]',
              'bg-[linear-gradient(90deg,rgb(0_0_0/0.55),transparent_46px),linear-gradient(180deg,rgb(0_0_0/0.5),transparent_38px),linear-gradient(180deg,#1a2529,var(--color-wall)_40%,#0f1619)]',
              'after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-[19px] after:bg-[linear-gradient(180deg,rgb(233_228_216/0.2)_0_1px,#222e33_1px_3px,#1a2529_3px,#141d20)] after:shadow-[0_-1px_0_rgb(0_0_0/0.45)]',
            )}
          />
          <Suspense fallback={null}>
            <Pile
              pile={shelf.pile}
              order={shelf.order}
              pace={shelf.pace}
              handlers={handlers}
              mark={mark}
              onNeed={setPileNeed}
            />
          </Suspense>
          <div
            aria-hidden
            className={cn(
              'relative z-5 col-[1/-1] row-[10/11]',
              '@min-[1220px]:row-[8/9]',
              'bg-[repeating-linear-gradient(90deg,rgb(0_0_0/0.5)_0_1px,transparent_1px_152px),linear-gradient(180deg,#7a6850_0_1px,#473b2e_1px_3px,#2c251d_3px,#1c1712)]',
            )}
          />
        </div>
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 z-6 bg-(image:--grain) bg-size-[160px] opacity-12 mix-blend-overlay"
        />
      </section>
      <div className="sticky bottom-0 z-10">
        <StatusLine message={message?.text ?? null} footer={shelf.footer} pending={pending} />
      </div>
      {confirm && (
        <Suspense fallback={null}>
          <StartConfirm
            title={confirm.request.piece.item.title}
            what={confirm.what}
            open={confirm.open}
            onCancel={() => {
              closeConfirm();
              say(`${confirm.request.piece.item.title} stays where it was.`);
            }}
            onConfirm={() => {
              closeConfirm();
              void moves.run(confirm.request);
            }}
          />
        </Suspense>
      )}
      {box && (
        <Suspense fallback={null}>
          <ShelfBox
            piece={box.piece}
            open={box.open}
            onOpenChange={(open) => {
              if (!open) closeBox();
            }}
            shelf={shelf}
            heroId={heroId}
            play={play}
            busy={moves.busy}
            onAct={act}
          />
        </Suspense>
      )}
      {book && (
        <Suspense fallback={null}>
          <CityBookBox
            book={book.book}
            open={book.open}
            onOpenChange={(open) => {
              if (!open) setBook((current) => (current ? { ...current, open: false } : null));
            }}
          />
        </Suspense>
      )}
    </>
  );
};

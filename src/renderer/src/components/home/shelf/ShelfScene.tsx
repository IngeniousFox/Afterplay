import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { Shelf, ShelfHand } from '../../../../../shared/domain/home/shelf';
import { useHomeDustCleared } from '../../../hooks/settings';
import { dustKeyOf, idOfPiece, type ShelfPiece, type ShelfPlace, type ShelfVerb } from './piece';
import { FloorBay } from './FloorBay';
import { HandsBay } from './HandsBay';
import { Board, Label } from './parts';
import { keyOfPiece, type PieceHandlers } from './pieces';
import { PileTower } from './PileTower';
import { StatusLine } from './StatusLine';
import { usePlay } from './usePlay';
import { useShelfMoves, type MoveRequest } from './useShelfMoves';
import { num } from './words';
import { StepBack, YearRow } from './YearRow';

// LA ESTANTERÍA: el mueble junto a la pantalla, visto de frente. Tres baldas a
// la izquierda (en tus manos, bajo la lámpara; lo terminado este año junto a
// lo que coge polvo; el suelo junto a la puerta) y la pila a toda altura a la
// derecha. Por debajo de ~1220 px de ancho, una sola columna.
//
// Aquí vive lo que une las piezas: el juego de delante, el diálogo de «dar la
// vuelta a la caja», la línea de estado y el arrastre con puntero (sin
// librería): un fantasma de la pieza, los sitios válidos con contorno
// discontinuo, la marca de inserción en la pila, y al soltar, el movimiento.

// El juego de delante sobrevive a salir de Home y volver, no al reinicio de la
// app (memoria de sesión, como el canal que recordaba el televisor).
let rememberedHero: string | null = null;

// La caja abierta (y sus frases) se carga al abrir la primera: no cuenta en el
// arranque de Home.
const ShelfBox = lazy(() => import('./ShelfBox'));
const StartConfirm = lazy(() => import('./StartConfirm'));

// Lo que se puede coger y arrastrar (el resto solo se abre). Qué pasa al
// soltar, en shelfDrag.ts, que se carga con el primer arrastre.
const DRAGGABLE: ReadonlySet<ShelfPlace> = new Set(['pile', 'door', 'order', 'hands', 'dust']);

const piecesOf = (shelf: Shelf): Map<string, ShelfPiece> => {
  const all: ShelfPiece[] = [
    ...shelf.hands.map((item) => ({ place: 'hands' as const, item })),
    ...shelf.plugged.map((item) => ({ place: 'plugged' as const, item })),
    ...shelf.pile.slabs.map((item, index) => ({ place: 'pile' as const, item, index })),
    ...shelf.door.map((item) => ({ place: 'door' as const, item })),
    ...shelf.order.map((item) => ({ place: 'order' as const, item })),
    ...shelf.dust.map((item) => ({ place: 'dust' as const, item })),
    ...shelf.finished.spines.map((item) => ({ place: 'shelf' as const, item })),
  ];
  return new Map(all.map((piece) => [keyOfPiece(piece), piece]));
};

export const ShelfScene = ({
  shelf: raw,
  onStepBack,
  stepBackRef,
}: {
  shelf: Shelf;
  onStepBack: () => void;
  stepBackRef?: React.Ref<HTMLButtonElement>;
}): React.JSX.Element => {
  // Lo que se sacó del rincón con «Leave it for good» ya no está en el polvo.
  const { data: cleared } = useHomeDustCleared();
  const shelf = useMemo<Shelf>(() => {
    if (!cleared?.length) return raw;
    const gone = new Set(cleared);
    return { ...raw, dust: raw.dust.filter((d) => !gone.has(dustKeyOf(d.id, d.setDownDay))) };
  }, [raw, cleared]);
  const pieces = useMemo(() => piecesOf(shelf), [shelf]);

  // El juego de delante: el que se trajo delante (si sigue en tus manos), y si
  // no, el jugado más recientemente. Con una sesión en vivo, esa manda.
  const [heroPick, setHeroPick] = useState<string | null>(() => rememberedHero);
  const first = shelf.hands[0] ?? null;
  const heroId =
    first?.live || !shelf.hands.some((hand) => hand.id === heroPick)
      ? (first?.id ?? null)
      : heroPick;
  const bringToFront = useCallback((id: string | null): void => {
    rememberedHero = id;
    setHeroPick(id);
  }, []);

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

  const play = usePlay();
  const moves = useShelfMoves({ shelf, say: (text) => say(text), bringToFront });

  // El diálogo: la pieza se guarda aparte de `open` para que el contenido no
  // desaparezca durante la animación de cierre.
  const [box, setBox] = useState<{ piece: ShelfPiece; open: boolean } | null>(null);
  const openBox = (piece: ShelfPiece): void => setBox({ piece, open: true });
  const closeBox = (): void => setBox((current) => (current ? { ...current, open: false } : null));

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

  const act = (verb: ShelfVerb, piece: ShelfPiece): void => {
    const id = idOfPiece(piece);
    if (verb === 'continue') {
      void play.play(id).then(() => closeBox());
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
  const [confirm, setConfirm] = useState<{ request: MoveRequest; open: boolean } | null>(null);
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
          // Empezar arrastrando pregunta antes de escribir nada (ver StartConfirm).
          if (request.verb === 'start') {
            setConfirm({ request, open: true });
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

  const handsCount = shelf.hands.length;
  const { finished } = shelf;
  const year = finished.year;

  return (
    <>
      <section
        ref={scene}
        aria-label="The shelf"
        data-shelf
        onPointerDown={onPointerDown}
        className="@container relative isolate flex min-h-0 flex-[1_0_auto] flex-col select-none"
      >
        <div
          className={cn(
            'grid flex-1 grid-cols-1 bg-[linear-gradient(180deg,#131a1d,#0b0f11)]',
            '@min-[1220px]:grid-cols-[minmax(0,1fr)_12px_minmax(350px,29%)] @min-[1220px]:grid-rows-[minmax(352px,1fr)_auto_minmax(180px,auto)_auto_minmax(168px,auto)_auto]',
          )}
        >
          <div className="order-1 min-w-0 @min-[1220px]:col-start-1 @min-[1220px]:row-start-1 [&>div]:h-full">
            <HandsBay
              hands={shelf.hands}
              heroId={heroId}
              plugged={shelf.plugged}
              handlers={handlers}
              play={play}
              onTurn={(hand: ShelfHand) => openBox({ place: 'hands', item: hand })}
            />
          </div>
          <Board className="order-2 @min-[1220px]:col-start-1 @min-[1220px]:row-start-2">
            <Label sub={handsCount > 0 ? `${num(handsCount)} on the go` : 'nothing on the go'}>
              In your hands
            </Label>
            <Label sub="no credits to reach">Plugged in</Label>
          </Board>
          <div className="relative order-3 min-w-0 @min-[1220px]:col-start-3 @min-[1220px]:row-span-6 @min-[1220px]:row-start-1">
            <PileTower
              pile={shelf.pile}
              order={shelf.order}
              pace={shelf.pace}
              handlers={handlers}
              mark={mark}
            />
          </div>
          <div className="order-4 min-w-0 @min-[1220px]:col-start-1 @min-[1220px]:row-start-3 [&>div]:h-full">
            <YearRow finished={finished} dust={shelf.dust} handlers={handlers} />
          </div>
          <Board className="order-5 @min-[1220px]:col-start-1 @min-[1220px]:row-start-4">
            <span className="flex flex-wrap items-center gap-2">
              <Label
                sub={`${finished.spines.length} ${finished.spines.length === 1 ? 'game' : 'games'}, ${Math.round(finished.hours)} hours`}
              >
                Finished in {year}
              </Label>
              <StepBack ref={stepBackRef} years={shelf.years} onClick={onStepBack} />
            </span>
            <Label sub="left near the end">Gathering dust</Label>
          </Board>
          <div className="order-6 min-w-0 @min-[1220px]:col-start-1 @min-[1220px]:row-start-5 [&>div]:h-full">
            <FloorBay
              door={shelf.door}
              order={shelf.order}
              dropped={shelf.droppedThisYear}
              handlers={handlers}
            />
          </div>
          <Board className="order-7 @min-[1220px]:col-start-1 @min-[1220px]:row-start-6">
            <Label sub="out, not on the pile yet">At the door</Label>
            <Label>On order</Label>
            <Label>Dropped in {year}</Label>
          </Board>
          <div
            aria-hidden
            className="hidden bg-[linear-gradient(90deg,#262f34,#171d20_55%,#0f1315)] @min-[1220px]:col-start-2 @min-[1220px]:row-span-6 @min-[1220px]:row-start-1 @min-[1220px]:block"
          />
        </div>
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 z-5 bg-(image:--grain) bg-size-[160px] opacity-12 mix-blend-overlay"
        />
      </section>
      <div className="sticky bottom-0 z-10">
        <StatusLine message={message?.text ?? null} footer={shelf.footer} />
      </div>
      {confirm && (
        <Suspense fallback={null}>
          <StartConfirm
            title={confirm.request.piece.item.title}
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
    </>
  );
};

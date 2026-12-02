import { lazy, Suspense, useId, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
import type { ShelfHand } from '../../../../../shared/domain/home/shelf';
import { formatElapsed } from '../../../../../shared/format';
import type { SessionId } from '../../../../../shared/entityIds';
import { useSetSessionNote } from '../../../hooks/sessions';
import { initialsOf } from '../../../lib/initials';
import { useLiveTimer } from '../../../hooks/useLiveTimer';
import { useNow } from '../../../hooks/useNow';
import { useTimeFormat } from '../../../hooks/settings';
import { lastEveningLine, progressLine } from './piece';
import { PieceTip, PlaceLabel, whenLoadedClass } from './parts';
import { artStyle, pieceProps, useArt, type PieceHandlers } from './pieces';
import type { PlayState } from './usePlay';
import { handsSub, remoteLiveWords, shortDay } from './words';

// EN TUS MANOS, sobre el alféizar de la ventana: la caja del juego de delante
// y, a su lado, su nombre en grande, dónde estás en palabras llanas, la barra y
// los botones; luego la tira de papel con tu última tarde, las dos últimas
// notas y dónde lo dejaste. Las demás cajas, pequeñas e inclinadas, al final.
// La balda no tiene fondo propio y deja pasar el ratón a la ciudad donde no
// hay nada suyo (`pointer-events-none` aquí, `auto` en las piezas).

// La caja de un juego: carátula con canto oscuro a la izquierda y brillo.
const caseClass = cn(
  'pointer-events-auto relative block flex-none aspect-[264/374] rounded-[3px_5px_5px_3px] border-0 bg-[#0a0d0f] bg-cover bg-center bg-no-repeat p-0',
  'shadow-[inset_0_0_0_1px_rgb(233_228_216/0.16),inset_7px_0_0_rgb(0_0_0/0.28),inset_8px_0_0_rgb(255_255_255/0.07)]',
  'drop-shadow-[10px_4px_8px_rgb(0_0_0/0.65)] transition-[translate] duration-180 ease-out',
  'after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:bg-[linear-gradient(112deg,rgb(255_255_255/0.17),transparent_26%,transparent_70%,rgb(0_0_0/0.28))]',
  'hover:-translate-y-1.5 focus-visible:-translate-y-1.5 motion-reduce:transition-none',
  focusRing,
);
const coldClass = 'brightness-60 saturate-[.55]';

export const HandCase = ({
  hand,
  handlers,
  className,
  label,
  ...rest
}: {
  hand: ShelfHand;
  handlers: PieceHandlers;
  className?: string;
  label: string;
  ref?: React.Ref<HTMLButtonElement>;
} & React.HTMLAttributes<HTMLButtonElement>): React.JSX.Element => {
  const art = useArt(hand.coverUrl);
  const piece = { place: 'hands', item: hand } as const;
  return (
    <PieceTip piece={piece} shelf={handlers.shelf}>
      <button
        type="button"
        aria-label={label}
        data-cold={hand.cold || undefined}
        {...rest}
        {...pieceProps(piece, handlers)}
        className={cn(caseClass, hand.cold && coldClass, className)}
        style={artStyle(art)}
      >
        {/* Sin carátula (un juego dado de alta a mano, sin catálogo): la placa
            con las iniciales de Library, no un rectángulo oscuro vacío. */}
        {hand.coverUrl === null && (
          <span
            aria-hidden
            data-case-initials
            className="flex h-full w-full items-center justify-center rounded-[inherit] bg-[repeating-linear-gradient(135deg,transparent_0_10px,rgb(233_228_216/0.03)_10px_11px)] px-2 text-center font-display text-[clamp(22px,2.6cqw,34px)] leading-none font-bold text-dust"
          >
            {initialsOf(hand.title)}
          </span>
        )}
      </button>
    </PieceTip>
  );
};

/** El resplandor de la carátula de delante sobre el agua, detrás de todo lo suyo. */
const Ambient = ({ hand }: { hand: ShelfHand }): React.JSX.Element => {
  const art = useArt(hand.coverUrl);
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute bottom-0 left-0 -z-1 h-full w-[46%] overflow-hidden"
    >
      <i
        className={cn(
          'absolute top-[6%] -left-[24%] h-[120%] w-full bg-cover bg-center bg-no-repeat blur-[64px] saturate-[1.6]',
          '[mask-image:radial-gradient(closest-side,#000_20%,transparent)]',
          hand.cold ? 'opacity-10' : 'opacity-32',
        )}
        style={artStyle(art)}
      />
    </span>
  );
};

const LiveLine = ({ hand }: { hand: ShelfHand }): React.JSX.Element | null => {
  const since = useMemo(() => (hand.live ? new Date(hand.live.since) : null), [hand.live]);
  const remote = hand.live?.remote ?? false;
  const seconds = useLiveTimer(since && !remote ? since : null);
  // La de otro PC no corre aquí: se dice con la frase de todas partes (SYN-H10).
  const now = useNow(remote);
  const { data: timeFormat = '24h' } = useTimeFormat();
  if (!hand.live) return null;
  const elsewhere = remoteLiveWords(hand.live, now, timeFormat);
  return (
    <p className="text-[12.5px] leading-6 font-semibold opacity-76" data-live-line>
      {elsewhere !== null ? `${elsewhere}.` : 'Playing now: '}
      {elsewhere === null && (
        <span className="tabular-nums">{formatElapsed(seconds)} this session</span>
      )}
    </p>
  );
};

const NoteForm = ({ hand }: { hand: ShelfHand }): React.JSX.Element => {
  const setNote = useSetSessionNote();
  const [text, setText] = useState('');
  const [saved, setSaved] = useState(false);
  if (!hand.lastSessionId) {
    return (
      <p className="text-[13px] leading-6 opacity-70">
        Notes go on a session. Play it once and the slip is yours.
      </p>
    );
  }
  const sessionId = hand.lastSessionId;
  const submit = (event: React.FormEvent): void => {
    event.preventDefault();
    const note = text.trim();
    if (!note) return;
    // La nota va en la última sesión. Si ya tenía una, se añade debajo: nunca
    // se pisa lo que ya estaba escrito.
    const existing = hand.notes.find((item) => item.sessionId === sessionId)?.text;
    setNote.mutate(
      { id: sessionId as SessionId, note: existing ? `${existing}\n${note}` : note },
      {
        onSuccess: () => {
          setText('');
          setSaved(true);
        },
      },
    );
  };
  return (
    <form onSubmit={submit} className="flex h-6 items-center gap-1.5">
      <input
        type="text"
        value={text}
        maxLength={200}
        onChange={(event) => {
          setText(event.target.value);
          setSaved(false);
        }}
        // Cortos para que quepan enteros en la tira más estrecha (186 px, con
        // «Save» al lado): «Where did you leave it?» salía cortado. La
        // pregunta entera va en su nombre accesible.
        placeholder={saved ? 'Written. More?' : 'Left off at…'}
        aria-label={`Where did you leave ${hand.title}?`}
        className="h-[22px] min-w-0 flex-1 border-0 border-b border-dashed border-ink/50 bg-transparent p-0 text-[14px] text-ink italic outline-hidden select-text placeholder:text-ink/58 focus-visible:border-b-2 focus-visible:border-solid focus-visible:border-ink"
      />
      <button
        type="submit"
        disabled={setNote.isPending}
        className="h-[22px] rounded-[4px] border border-ink/45 bg-transparent px-2.25 text-[12.5px] leading-5 font-semibold text-ink outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ink disabled:opacity-50"
      >
        Save
      </button>
    </form>
  );
};

/**
 * Una nota en la tira: tres renglones como mucho, cortada entre palabras con
 * «…», y «Read all» la abre entera en la tira (P2-H13: las hay de 1.500
 * caracteres). Si cabe, no hay botón.
 */
const SlipNote = ({ day, text }: { day: number; text: string }): React.JSX.Element => {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <li data-slip-note={open ? 'open' : 'clamped'}>
      <p
        id={id}
        className={cn(
          'm-0 whitespace-pre-line italic [overflow-wrap:anywhere]',
          !open && 'line-clamp-3',
        )}
      >
        <time className="mr-1.75 text-[12px] font-semibold not-italic opacity-62">
          {shortDay(day)}
        </time>
        {text}
      </p>
      <Suspense fallback={null}>
        <ClampToggle
          targetId={id}
          open={open}
          onToggle={() => setOpen((value) => !value)}
          more="Read all"
          less="Show less"
          className="h-6 rounded-[3px] bg-transparent px-0.5 text-[12.5px] font-semibold text-ink underline underline-offset-2 outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ink"
        />
      </Suspense>
    </li>
  );
};

/** La tira de papel: tu última tarde, las dos últimas notas y dónde lo dejaste. */
const Slip = ({ hand }: { hand: ShelfHand }): React.JSX.Element => {
  // Las dos últimas, la más vieja arriba (se leen en orden).
  const notes = hand.notes.slice(0, 2).reverse();
  return (
    <div
      data-slip
      className={cn(
        'pointer-events-auto relative mb-5 min-w-[186px] flex-[0_1_246px] rotate-[1.1deg] rounded-[2px] pt-1.75 pr-2.75 pb-2 pl-3.25',
        'text-[14px] leading-6 text-ink shadow-[0_8px_16px_rgb(0_0_0/0.55)]',
        'bg-[repeating-linear-gradient(180deg,transparent_0_23px,rgb(27_19_5/0.13)_23px_24px)] bg-paper [background-position:0_7px]',
      )}
    >
      {hand.live ? (
        <LiveLine hand={hand} />
      ) : (
        <p className="text-[12.5px] leading-6 font-semibold opacity-76">{lastEveningLine(hand)}</p>
      )}
      {notes.length > 0 && (
        <ul className="m-0 list-none p-0">
          {notes.map((note) => (
            <SlipNote key={note.sessionId} day={note.day} text={note.text} />
          ))}
        </ul>
      )}
      <NoteForm key={hand.id} hand={hand} />
    </div>
  );
};

/**
 * El tamaño del título de delante, por su palabra más larga y no solo por su
 * largo: la columna mide al menos 204 px, y a 58 px de letra «Tidewatch» (9
 * letras) no cabía y se partía en «Tidewatc / h» (HOM-H13). A 40 px caben
 * unas 12 letras; una palabra más larga baja a 32 px y, si ni así cabe, se
 * parte con guion (`hyphens-auto`), nunca sin él.
 */
const titleSize = (title: string): 'big' | 'long' | 'word' => {
  const longest = Math.max(0, ...title.split(/\s+/).map((word) => word.length));
  if (longest > 12) return 'word';
  if (title.length > 10 || longest > 7) return 'long';
  return 'big';
};

/** El juego de delante en palabras llanas, junto a su caja. */
const Now = ({
  hand,
  handlers,
  play,
  onTurn,
}: {
  hand: ShelfHand;
  handlers: PieceHandlers;
  play: PlayState;
  onTurn: (element: HTMLElement) => void;
}): React.JSX.Element => {
  const progress = progressLine(hand, handlers.shelf);
  const error = play.error?.gameId === hand.id ? play.error.message : null;
  const size = titleSize(hand.title);
  // P2-H8: un título de 300 letras eran veinte renglones junto a la caja. Se
  // enseñan tres, cortados entre palabras con «…», y «Full title» lo abre aquí.
  const [titleOpen, setTitleOpen] = useState(false);
  const titleId = useId();
  return (
    <div className="pointer-events-auto flex min-w-[204px] flex-[0_1_292px] flex-col gap-2.25 pb-3.5">
      <div className="flex flex-col items-start">
        <h2
          id={titleId}
          lang="en"
          data-hero-title={titleOpen ? 'open' : 'clamped'}
          className={cn(
            'font-display font-extrabold text-bone [overflow-wrap:break-word] [text-shadow:0_2px_20px_rgb(0_0_0/0.8)]',
            size === 'big' && 'text-[clamp(40px,5.2cqw,58px)] leading-[.92] tracking-[.005em]',
            size === 'long' && 'text-[clamp(30px,3.6cqw,40px)] leading-[.98]',
            // Una sola palabra que no cabe ni así: guion, y solo entonces.
            size === 'word' && 'text-[clamp(26px,3cqw,32px)] leading-[.98] hyphens-auto',
            !titleOpen && 'line-clamp-3',
          )}
        >
          {hand.title}
        </h2>
        <Suspense fallback={null}>
          <ClampToggle
            targetId={titleId}
            open={titleOpen}
            onToggle={() => setTitleOpen((open) => !open)}
            more="Full title"
            less="Shorter title"
            className={cn(
              'mt-1 min-h-7 rounded-xs text-[13.5px] font-semibold text-bone underline underline-offset-3 [text-shadow:0_1px_8px_rgb(0_0_0/0.8)] hover:text-phosphor-hi',
              focusRing,
            )}
          />
        </Suspense>
      </div>
      {progress && hand.progress !== null && (
        <>
          <p className="text-[16px] leading-[1.35] text-bone [text-shadow:0_1px_10px_rgb(0_0_0/0.7)]">
            {progress}
          </p>
          <div className="h-1.5 max-w-[300px] overflow-hidden rounded-[3px] bg-bone/20">
            <i
              className="block h-full rounded-[3px] bg-phosphor"
              style={{ width: `${Math.min(100, Math.round(hand.progress * 100))}%` }}
            />
          </div>
        </>
      )}
      <div className="mt-0.75 flex flex-wrap items-center gap-x-2.5 gap-y-2">
        {hand.live ? null : hand.canLaunch ? (
          <button
            type="button"
            disabled={play.busy}
            aria-busy={play.busy}
            onClick={() => void play.play(hand.id)}
            className={cn(
              'h-9 rounded-sm border-0 bg-phosphor px-5.5 text-[15px] font-semibold text-ink shadow-[0_0_24px_rgb(255_179_71/0.22)] hover:bg-[#ffc266] disabled:opacity-60',
              // Con foco, un filo oscuro por dentro además del aro ámbar de fuera.
              'focus-visible:shadow-[inset_0_0_0_2px_var(--color-ink),0_0_24px_rgb(255_179_71/0.22)]',
              focusRing,
            )}
          >
            {play.launching ? 'Launching…' : hand.hours > 0 ? 'Continue' : 'Start'}
          </button>
        ) : null}
        <button
          type="button"
          onClick={(event) => onTurn(event.currentTarget)}
          className={cn(
            'h-9 rounded-sm border border-bone/26 bg-[rgb(8_12_20/0.62)] px-3.5 text-[14px] font-semibold text-bone hover:border-bone/45',
            focusRing,
          )}
        >
          Turn the box over
        </button>
        {!hand.live && !hand.canLaunch && (
          <span className="text-[13.5px] text-soft">Not installed on this PC</span>
        )}
      </div>
      {error && (
        <p role="alert" className="text-[13px] leading-snug font-semibold text-live">
          {error}
        </p>
      )}
    </div>
  );
};

// Las demás cajas (con su «+N») y el juego que espera, aparte del arranque de
// Home (presupuesto de arranque): se piden en cuanto se carga este módulo.
const loadExtras = (): Promise<typeof import('./HandsMore')> => import('./HandsMore');
void loadExtras();
const OthersStrip = lazy(() => loadExtras().then((module) => ({ default: module.OthersStrip })));
// «Full title» y «Read all» (P2-H8, P2-H13): también aparte; mientras llegan,
// el texto ya sale cortado a sus renglones.
const ClampToggle = lazy(() => loadExtras().then((module) => ({ default: module.ClampToggle })));
const Waiting = lazy(() => loadExtras().then((module) => ({ default: module.Waiting })));

export const HandsBay = ({
  hands,
  heroId,
  handlers,
  play,
  onTurn,
  waiting = null,
  endlessPlaying = 0,
}: {
  hands: ShelfHand[];
  /** Los infinitos en Playing: van enchufados, no aquí, y el canto lo dice (P2-I1). */
  endlessPlaying?: number;
  heroId: string | null;
  handlers: PieceHandlers;
  play: PlayState;
  onTurn: (hand: ShelfHand, element: HTMLElement) => void;
  /** Con las manos vacías, el juego sin empezar que entró el último. */
  waiting?: { id: string; title: string } | null;
}): React.JSX.Element => {
  const hero = hands.find((hand) => hand.id === heroId) ?? hands[0] ?? null;
  const others = hands.filter((hand) => hand !== hero);
  return (
    <div
      data-zone="hands"
      className="pointer-events-none relative flex h-full min-h-[392px] min-w-0 items-end gap-[clamp(12px,1.8cqw,22px)] pt-5.5"
    >
      {/* Sin nada en las manos, solo la ventana: lo dice el nombre del sitio
          («In your hands», «nothing on the go»). */}
      {hero && (
        <>
          <Ambient hand={hero} />
          <div
            data-hero
            // Sin min-w-0: el bloque de delante no se encoge por debajo de su
            // contenido. Con dieciséis juegos en las manos se encogía él en vez
            // de la pila, y la tira de papel acababa encima de «Continue» y de
            // «Turn the box over» (ARM-H17). Ahora cede la pila de la derecha.
            className="flex flex-[0_1_auto] items-end gap-[clamp(14px,1.8cqw,22px)]"
          >
            <HandCase
              hand={hero}
              handlers={handlers}
              data-hero-case
              label={`${hero.title}, in your hands. Turn the box over`}
              className="w-[clamp(150px,19.5cqw,204px)]"
            />
            <Now
              key={hero.id}
              hand={hero}
              handlers={handlers}
              play={play}
              onTurn={(element) => onTurn(hero, element)}
            />
          </div>
          <Slip hand={hero} />
        </>
      )}
      {others.length > 0 && (
        <Suspense fallback={null}>
          <OthersStrip others={others} handlers={handlers} />
        </Suspense>
      )}
      {/* VAC-H7: con las manos vacías, el juego que acabas de añadir (sin
          empezar, así que sin sitio propio en Home) se nombra, con su puerta. */}
      {!hero && waiting && (
        <Suspense fallback={null}>
          <Waiting waiting={waiting} />
        </Suspense>
      )}
      <PlaceLabel
        sub={
          hands.length > 0 ? (
            handsSub(hands.length, endlessPlaying)
          ) : (
            <span className={whenLoadedClass}>nothing on the go</span>
          )
        }
      >
        In your hands
      </PlaceLabel>
    </div>
  );
};

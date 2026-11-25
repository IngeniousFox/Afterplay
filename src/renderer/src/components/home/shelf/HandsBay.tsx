import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
import type { ShelfCartridge, ShelfHand } from '../../../../../shared/domain/home/shelf';
import { formatElapsed } from '../../../../../shared/format';
import type { SessionId } from '../../../../../shared/entityIds';
import { useSetSessionNote } from '../../../hooks/sessions';
import { useLiveTimer } from '../../../hooks/useLiveTimer';
import { lastEveningLine, progressLine } from './piece';
import { EmptyLine, PieceTip } from './parts';
import { artStyle, pieceProps, useArt, zoneClass, type PieceHandlers } from './pieces';
import type { PlayState } from './usePlay';
import { shortDay } from './words';

// EN TUS MANOS (la balda de arriba, bajo la lámpara): la caja del juego de
// delante con la página de notas del manual abierta, las demás cajas más
// pequeñas e inclinadas, y a la derecha los cartuchos enchufados en su base.

// La caja de un juego: carátula con canto oscuro a la izquierda y brillo.
const caseClass = cn(
  'relative block flex-none aspect-[264/374] rounded-[3px_5px_5px_3px] border-0 bg-[#0a0d0f] bg-cover bg-center bg-no-repeat p-0',
  'shadow-[inset_0_0_0_1px_rgb(233_228_216/0.16),inset_7px_0_0_rgb(0_0_0/0.28),inset_8px_0_0_rgb(255_255_255/0.07)]',
  'drop-shadow-[9px_3px_7px_rgb(0_0_0/0.6)] transition-[translate] duration-180 ease-out',
  'after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:bg-[linear-gradient(112deg,rgb(255_255_255/0.17),transparent_26%,transparent_70%,rgb(0_0_0/0.28))]',
  'hover:-translate-y-1.5 focus-visible:-translate-y-1.5 motion-reduce:transition-none',
  focusRing,
);
const coldClass = 'brightness-60 saturate-[.55]';

const HandCase = ({
  hand,
  handlers,
  className,
  label,
}: {
  hand: ShelfHand;
  handlers: PieceHandlers;
  className?: string;
  label: string;
}): React.JSX.Element => {
  const art = useArt(hand.coverUrl);
  const piece = { place: 'hands', item: hand } as const;
  return (
    <PieceTip piece={piece} shelf={handlers.shelf}>
      <button
        type="button"
        aria-label={label}
        data-cold={hand.cold || undefined}
        {...pieceProps(piece, handlers)}
        className={cn(caseClass, hand.cold && coldClass, className)}
        style={artStyle(art)}
      />
    </PieceTip>
  );
};

const LiveLine = ({ hand }: { hand: ShelfHand }): React.JSX.Element | null => {
  const since = useMemo(() => (hand.live ? new Date(hand.live.since) : null), [hand.live]);
  const seconds = useLiveTimer(since && !hand.live?.remote ? since : null);
  if (!hand.live) return null;
  return hand.live.remote ? (
    <>
      <p className="text-[12px] leading-[26px] font-semibold opacity-60">Playing elsewhere</p>
      <p>On {hand.live.deviceName ?? 'another device'}, right now.</p>
    </>
  ) : (
    <>
      <p className="text-[12px] leading-[26px] font-semibold opacity-60">Playing now</p>
      <p className="font-osd text-[19px] tabular-nums">{formatElapsed(seconds)} this session</p>
    </>
  );
};

const NotesForm = ({ hand }: { hand: ShelfHand }): React.JSX.Element => {
  const setNote = useSetSessionNote();
  const [text, setText] = useState('');
  const [saved, setSaved] = useState(false);
  if (!hand.lastSessionId) {
    return (
      <p className="text-[13px] leading-[26px] opacity-70">
        Notes go on a session. Play it once and this page opens.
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
    <form onSubmit={submit} className="flex h-[26px] items-center gap-1.5">
      <input
        type="text"
        value={text}
        maxLength={200}
        onChange={(event) => {
          setText(event.target.value);
          setSaved(false);
        }}
        placeholder={saved ? 'Written. Anything else?' : 'Where did you leave it?'}
        aria-label={`Where did you leave ${hand.title}?`}
        className="h-6 min-w-0 flex-1 border-0 border-b border-dashed border-ink/50 bg-transparent p-0 text-[14px] text-ink italic outline-hidden select-text placeholder:text-ink/55 focus-visible:border-b-2 focus-visible:border-solid focus-visible:border-ink"
      />
      <button
        type="submit"
        disabled={setNote.isPending}
        className="h-[22px] rounded-[4px] border border-ink/45 bg-transparent px-2 text-[12px] leading-5 font-semibold text-ink outline-hidden focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-50"
      >
        Save
      </button>
    </form>
  );
};

const NotesPage = ({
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
  const last = lastEveningLine(hand);
  const progress = progressLine(hand, handlers.shelf);
  const error = play.error?.gameId === hand.id ? play.error.message : null;
  return (
    <div
      data-notes
      className={cn(
        'relative mt-4 flex w-[clamp(214px,26cqw,316px)] flex-none flex-col self-stretch rotate-[.7deg] rounded-[2px_4px_4px_2px] py-2.75 pr-3.5 pb-3.25 pl-7.5',
        'text-[14px] leading-[26px] text-ink drop-shadow-[9px_3px_7px_rgb(0_0_0/0.55)]',
        'bg-[linear-gradient(90deg,rgb(27_19_5/0.2),transparent_9px),repeating-linear-gradient(180deg,transparent_0_25px,rgb(27_19_5/0.13)_25px_26px)] bg-bone [background-position:0_0,0_12px]',
        'before:absolute before:top-0 before:bottom-0 before:left-[22px] before:border-l before:border-live/55',
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <b className="font-display text-[24px] leading-[26px] font-bold">Notes</b>
        <span className="text-right font-osd text-[17px] leading-[26px] opacity-70">
          {hand.title}
        </span>
      </div>
      {hand.live ? (
        <LiveLine hand={hand} />
      ) : (
        <>
          <p className="text-[12px] font-semibold opacity-60">{last.label}</p>
          <p>{last.text}</p>
        </>
      )}
      {hand.notes.length > 0 && (
        <ul className="m-0 list-none p-0">
          {[...hand.notes].reverse().map((note) => (
            <li
              key={note.sessionId}
              className="whitespace-pre-line italic [overflow-wrap:anywhere]"
            >
              <time className="mr-1.5 font-osd text-[16px] not-italic opacity-65">
                {shortDay(note.at)}
              </time>
              {note.text}
            </li>
          ))}
        </ul>
      )}
      <NotesForm key={hand.id} hand={hand} />
      {progress && hand.progress !== null && (
        <>
          <div className="my-2.5 h-1.5 overflow-hidden rounded-[3px] bg-ink/16">
            <i
              className="block h-full bg-ink"
              style={{ width: `${Math.min(100, Math.round(hand.progress * 100))}%` }}
            />
          </div>
          <p>{progress}</p>
        </>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2 pt-2.5">
        {hand.live ? null : hand.canLaunch ? (
          <button
            type="button"
            disabled={play.busy}
            aria-busy={play.busy}
            onClick={() => void play.play(hand.id)}
            className="h-8 rounded-[5px] border-0 bg-ink px-4 leading-8 font-semibold text-bone outline-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-60"
          >
            {play.launching ? 'Launching…' : hand.hours > 0 ? 'Continue' : 'Start'}
          </button>
        ) : (
          <span className="text-[12px] font-semibold opacity-62">Not installed on this PC</span>
        )}
        <button
          type="button"
          onClick={(event) => onTurn(event.currentTarget)}
          className="border-0 bg-transparent p-0 text-[13px] font-semibold text-ink underline underline-offset-3 outline-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          Turn the box over
        </button>
      </div>
      {error && (
        <p role="alert" className="pt-1 text-[13px] leading-snug font-semibold text-[#9b2618]">
          {error}
        </p>
      )}
    </div>
  );
};

const Cartridge = ({
  cart,
  handlers,
}: {
  cart: ShelfCartridge;
  handlers: PieceHandlers;
}): React.JSX.Element => {
  const art = useArt(cart.coverUrl);
  const piece = { place: 'plugged', item: cart } as const;
  return (
    <PieceTip piece={piece} shelf={handlers.shelf}>
      <button
        type="button"
        aria-label={`${cart.title}, plugged in`}
        {...pieceProps(piece, handlers)}
        className={cn(
          'aspect-[78/96] w-[clamp(50px,6cqw,78px)] rounded-[7px_7px_2px_2px] border-0 px-1.75 pt-2.5 pb-4',
          'bg-[repeating-linear-gradient(180deg,rgb(0_0_0/0.3)_0_2px,transparent_2px_5px),linear-gradient(#4a555c,#343d43)] [background-size:100%_9px,auto] [background-position:top,0_0] bg-no-repeat',
          'shadow-[inset_0_1px_0_rgb(255_255_255/0.2),inset_0_-12px_0_#252c30] transition-[translate] duration-180 ease-out',
          'hover:-translate-y-1.25 focus-visible:-translate-y-1.25 motion-reduce:transition-none',
          focusRing,
        )}
      >
        <i
          className="block h-full w-full rounded-[2px] bg-[#111] bg-cover bg-center bg-no-repeat shadow-[inset_0_0_0_1px_rgb(0_0_0/0.45)]"
          style={artStyle(art)}
        />
      </button>
    </PieceTip>
  );
};

const Dock = ({
  plugged,
  handlers,
}: {
  plugged: ShelfCartridge[];
  handlers: PieceHandlers;
}): React.JSX.Element | null => {
  if (plugged.length === 0) return null;
  return (
    <div className="ml-auto flex-none">
      <div className="flex items-end gap-1.5 px-2">
        {plugged.map((cart) => (
          <Cartridge key={cart.id} cart={cart} handlers={handlers} />
        ))}
      </div>
      <div className="relative -mt-2.5 flex gap-1.5 rounded-t-[4px] bg-[linear-gradient(#2c363b,#1b2125)] px-2 pt-1.25 pb-1 shadow-[inset_0_1px_0_rgb(255_255_255/0.1)]">
        {plugged.map((cart) => (
          <span
            key={cart.id}
            className="flex-1 text-center font-osd text-[16px] leading-none whitespace-nowrap text-dust"
          >
            <span
              aria-hidden
              className={cn(
                'mr-1 inline-block size-1.5 rounded-full align-[1px]',
                cart.light === 'lit'
                  ? 'bg-phosphor shadow-[0_0_7px_var(--color-phosphor)]'
                  : cart.light === 'warm'
                    ? 'bg-[#8a6a37]'
                    : 'bg-[#39444a]',
              )}
            />
            {Math.round(cart.hours)}h
          </span>
        ))}
      </div>
    </div>
  );
};

export const HandsBay = ({
  hands,
  heroId,
  plugged,
  handlers,
  play,
  onTurn,
}: {
  hands: ShelfHand[];
  heroId: string | null;
  plugged: ShelfCartridge[];
  handlers: PieceHandlers;
  play: PlayState;
  onTurn: (hand: ShelfHand, element: HTMLElement) => void;
}): React.JSX.Element => {
  const hero = hands.find((hand) => hand.id === heroId) ?? hands[0] ?? null;
  const others = hands.filter((hand) => hand !== hero);
  return (
    <div
      data-zone="hands"
      className={cn(
        '@container relative isolate flex min-h-[352px] min-w-0 items-end gap-[clamp(12px,1.8cqw,28px)] px-6.5 pt-7.5',
        zoneClass,
      )}
    >
      {/* La lámpara: un cono ámbar desde arriba a la izquierda que respira, y
          su tubo de luz en el borde de la balda de encima. */}
      <span
        aria-hidden
        data-lamp
        className="pointer-events-none absolute inset-0 -z-1 animate-[afterplay-shelf-lamp_7s_ease-in-out_infinite_alternate] bg-[radial-gradient(72%_125%_at_21%_-6%,rgb(255_179_71/0.3),rgb(255_179_71/0.09)_44%,transparent_74%)] motion-reduce:animate-none"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute top-0 left-6.5 h-[3px] w-[min(48%,440px)] rounded-b-[3px] bg-[linear-gradient(90deg,transparent,#ffd596_16%,#ffd596_84%,transparent)] opacity-80 shadow-[0_0_22px_5px_rgb(255_179_71/0.4)]"
      />
      {hero ? (
        <div className="flex flex-none items-end gap-3.5">
          <HandCase
            hand={hero}
            handlers={handlers}
            label={`${hero.title}, in your hands. Turn the box over`}
            className="w-[clamp(160px,20cqw,220px)]"
          />
          <NotesPage
            hand={hero}
            handlers={handlers}
            play={play}
            onTurn={(element) => onTurn(hero, element)}
          />
        </div>
      ) : (
        <EmptyLine>
          Nothing in your hands. Take something off the pile, or open what is at the door.
        </EmptyLine>
      )}
      {others.length > 0 && (
        <div className="flex min-w-0 flex-[0_1_auto] items-end">
          {others.map((hand, index) => (
            <HandCase
              key={hand.id}
              hand={hand}
              handlers={handlers}
              label={`${hand.title}, in your hands. Bring it to the front`}
              className={cn(
                'w-[clamp(90px,11cqw,136px)] min-w-11 flex-[0_1_auto] origin-bottom',
                index % 2 === 0 ? '-rotate-3' : 'rotate-[2.5deg]',
                index > 0 && '-ml-3.5',
              )}
            />
          ))}
        </div>
      )}
      <Dock plugged={plugged} handlers={handlers} />
    </div>
  );
};

import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { NotebookCall, NotebookNote } from '../../../../shared/companion';
import { GameBox } from './GameBox';
import { tiltFor } from './paper';
import { VERDICT_HEADLINES, callOutcome } from './words';

// LOS RESGUARDOS DE SUS PRONÓSTICOS (fase 4). Lo que dice es luz; a lo que se
// compromete, papel: cada «te gustará» es un resguardo firmado, con la
// carátula de pie a la izquierda, el titular en tinta y, tras la línea
// perforada, el sello: «Open» con su fecha mientras nada lo prueba, «Right» o
// «Wrong» entintados cuando lo jugado lo decide. Se distingue de una nota por
// la forma (muescas, perforado y sello), no por el color.

type Stamp = 'open' | 'right' | 'wrong' | 'aside';

const stampOf = (call: NotebookCall): Stamp =>
  call.resolution === 'right'
    ? 'right'
    : call.resolution === 'wrong'
      ? 'wrong'
      : call.notPlayedSince
        ? 'aside'
        : 'open';

const STAMP_WORDS: Record<Stamp, string> = {
  open: 'Open',
  right: 'Right',
  wrong: 'Wrong',
  aside: 'Not played',
};

const shortDate = (date: Date): string =>
  date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** El sello: contorno mientras está abierto, tinta llena cuando se decidió. */
export const StampMark = ({
  call,
  size,
}: {
  call: NotebookCall;
  size: 'lg' | 'sm';
}): React.JSX.Element => {
  const stamp = stampOf(call);
  const inked = stamp === 'right' || stamp === 'wrong';
  return (
    <span
      data-stamp={stamp}
      className={cn(
        'inline-flex flex-col items-center rounded-[5px] border-2 font-display leading-none font-extrabold whitespace-nowrap',
        size === 'lg'
          ? '-rotate-[7deg] px-2.5 pt-1.5 pb-1 text-[26px]'
          : '-rotate-6 px-1.5 pt-1 pb-0.5 text-[17px]',
        stamp === 'open' && 'border-ink/45 text-ink/60',
        stamp === 'aside' && 'border-ink/35 border-dashed text-ink/50',
        stamp === 'right' && 'border-stamp-right/80 text-stamp-right',
        stamp === 'wrong' && 'border-stamp-wrong/80 text-stamp-wrong',
        // La tinta de un sello de verdad no es pareja.
        inked && 'opacity-90 mix-blend-multiply',
      )}
    >
      {STAMP_WORDS[stamp]}
      <span
        className={cn(
          'font-sans font-semibold',
          size === 'lg' ? 'mt-1 text-[12px] leading-[14px]' : 'mt-0.5 text-[10.5px] leading-[12px]',
        )}
      >
        {shortDate(call.resolvedAt ?? call.madeAt)}
      </span>
    </span>
  );
};

// Las muescas de la línea perforada, arriba y abajo, recortadas del papel.
const notchMask = (from: string): string =>
  `radial-gradient(circle at calc(100% - ${from}) 0, transparent 7px, #000 7.5px), radial-gradient(circle at calc(100% - ${from}) 100%, transparent 7px, #000 7.5px)`;

/**
 * Un pronóstico en pequeño, como resguardo: la página del cuaderno (hasta
 * que pase a ser el agua del cielo). Un fallo enlaza con la nota a la que llevó.
 */
export const CallStub = ({
  call,
  now,
  notes,
}: {
  call: NotebookCall;
  now: Date;
  notes?: ReadonlyMap<string, NotebookNote>;
}): React.JSX.Element => {
  const stamp = stampOf(call);
  const outcome = callOutcome(call, now);
  // El sello ya dice «Open» y la fecha: la frase solo cuando añade algo.
  const reason =
    stamp === 'right' || stamp === 'wrong'
      ? call.resolutionText
      : stamp === 'aside' || call.stance === 'unsure'
        ? outcome.text
        : null;
  const ledTo = call.rewrittenNoteId ? notes?.get(call.rewrittenNoteId) : undefined;
  return (
    <li
      data-call={call.id}
      data-resolution={call.notPlayedSince ? 'not_played' : call.resolution}
      className={cn(
        'list-none drop-shadow-[0_8px_10px_rgb(3_6_7/0.55)] transition-[rotate] duration-180 ease-out hover:rotate-0 motion-reduce:transition-none',
        tiltFor(call.id),
      )}
    >
      <div
        className="flex items-stretch rounded-[2px] bg-paper text-ink [mask-composite:intersect]"
        style={{ maskImage: notchMask('76px'), WebkitMaskImage: notchMask('76px') }}
      >
        {call.gameId && (
          <GameBox
            gameId={call.gameId}
            title={call.gameTitle}
            print="xs"
            className="my-3 ml-3 w-10 self-start"
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 py-2.5 pr-3 pl-3">
          <span className="text-micro font-semibold [overflow-wrap:anywhere] text-ink-soft">
            {call.gameTitle}
          </span>
          <span className="font-display text-[19px] leading-[20px] font-extrabold text-ink">
            {VERDICT_HEADLINES[call.stance]}
          </span>
          <span className="text-body font-semibold [overflow-wrap:anywhere] text-ink">
            {call.statement}
          </span>
          {reason && <span className="text-small text-ink-soft">{reason}</span>}
          {ledTo && (
            <span className="text-small text-ink-soft">
              It led to a rewritten note:{' '}
              <Link
                to="/talk/notebook"
                className="font-semibold text-ink underline decoration-ink/40 underline-offset-2 outline-hidden hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                “{ledTo.text}”
              </Link>
            </span>
          )}
        </div>
        <div className="flex w-[76px] flex-none items-center justify-center border-l-2 border-dashed border-ink/20">
          <StampMark call={call} size="sm" />
        </div>
      </div>
    </li>
  );
};

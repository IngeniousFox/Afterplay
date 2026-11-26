import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  NotebookCall,
  NotebookNote,
  TalkErrorReason,
  TalkMessageEnding,
} from '../../../../shared/companion';
import { buttonSize, focusRing, primaryButtonClass, secondaryButtonClass } from '../shell/controls';
import { AssistantText, PlainInline } from './assistantText';
import { lookedGames } from './desk';
import { LookedCovers } from './LookedCovers';
import { NoteSlip } from './NoteSlip';
import { callsOf, notesOf, type SlipKind } from './refs';
import { PHRASE_MIN_MS, nextPhrase, type PhraseState } from './phrase';
import { VerdictStub } from './Stub';
import type { LiveRef } from './useLiveTurns';
import { useWrittenText } from './useWrittenText';
import { ERROR_ACTION_LABELS, errorCopy, lookedAtLine } from './words';

// UNA RESPUESTA DEL COMPAÑERO (fase 3), guardada o llegando: primero, en una
// línea callada, lo que miró; si dijo que te gustará o no un juego, el
// veredicto en grande; el texto; y las notas del cuaderno que usó, escribió o
// reescribió, en papel. Si no terminó, una marca discreta.

// Las entradas de lo que pasa en vivo: un fundido corto con una subida de
// 8 px (sin subida con menos movimiento). Solo al montar: lo que ya estaba no
// las repite.
const enterClass =
  'transition-[opacity,translate] duration-160 ease-out starting:opacity-0 motion-safe:starting:translate-y-2 motion-reduce:transition-none';

// Lo que entra empujando lo de debajo: la altura crece en vez de saltar.
const growClass =
  'grid grid-rows-[1fr] transition-[grid-template-rows,opacity,translate] duration-220 ease-out starting:grid-rows-[0fr] starting:opacity-0 motion-safe:starting:translate-y-2 motion-reduce:transition-none';

// Las notas entran una detrás de otra.
const SLIP_DELAYS = ['delay-0', 'delay-90', 'delay-180', 'delay-270', 'delay-360'] as const;

/** Lo que entra creciendo; sin `animate`, ya está. */
const Grow = ({
  animate,
  delay,
  children,
}: {
  animate: boolean;
  delay?: string;
  children: React.ReactNode;
}): React.JSX.Element => (
  <div className={animate ? cn(growClass, delay) : undefined}>
    {/* Recorta sin comerse la sombra ni la inclinación del papel. */}
    <div className={animate ? 'min-h-0 overflow-clip [overflow-clip-margin:24px]' : undefined}>
      {children}
    </div>
  </div>
);

export const UserBubble = ({
  text,
  enter = false,
  messageId,
  lit = false,
  className,
}: {
  text: string;
  /** Recién mandado: entra con un fundido corto. */
  enter?: boolean;
  /** El mensaje guardado (una búsqueda puede llevar a él). */
  messageId?: string;
  /** Encendida por una búsqueda que llevó a ella. */
  lit?: boolean;
  className?: string;
}): React.JSX.Element => (
  <div
    data-user-bubble
    data-message-id={messageId}
    data-lit={lit || undefined}
    className={cn(
      // Tu lado de la mesa: más callado que lo que contesta.
      'max-w-[78%] self-end rounded-[10px_10px_3px_10px] bg-raised/85 px-4 py-2.5 text-[15px] leading-[22px] whitespace-pre-wrap text-bone/92 shadow-[inset_0_1px_0_rgb(233_228_216/0.05)] [overflow-wrap:anywhere]',
      enter && enterClass,
      className,
    )}
  >
    <span className="sr-only">You said: </span>
    {text}
  </div>
);

export const LookedAt = ({
  summaries,
}: {
  summaries: readonly string[];
}): React.JSX.Element | null => {
  const line = lookedAtLine(summaries);
  if (!line) return null;
  return (
    <p data-looked-at className="m-0 flex items-start gap-2 text-small text-dust">
      <Search aria-hidden size={14} className="mt-0.5 flex-none" />
      <span>{line}</span>
    </p>
  );
};

/** La frase de actividad, que dura un mínimo y se funde en su sitio al cambiar. */
const usePhrase = (wanted: string): PhraseState => {
  const [state, setState] = useState<PhraseState>(
    () => nextPhrase(null, wanted, performance.now()).state,
  );
  useEffect(() => {
    if (state.text === wanted) return undefined;
    const wait = Math.max(0, state.since + PHRASE_MIN_MS - performance.now());
    const timer = setTimeout(() => {
      setState((current) => {
        const at = Math.max(performance.now(), current.since + PHRASE_MIN_MS);
        return nextPhrase(current, wanted, at).state;
      });
    }, wait);
    return () => clearTimeout(timer);
  }, [state, wanted]);
  return state;
};

/** Lo que hace AHORA mientras aún no escribe: una frase y una marca que late. */
const Activity = ({ phrase, fading }: { phrase: string; fading: boolean }): React.JSX.Element => {
  const state = usePhrase(phrase);
  return (
    <p
      data-activity
      aria-hidden={fading || undefined}
      className={cn(
        'm-0 flex items-start gap-2 text-small text-dust transition-opacity duration-200 ease-out motion-reduce:transition-none',
        fading && 'opacity-0',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'mt-[5px] size-2 flex-none rounded-full bg-phosphor',
          !fading && 'motion-safe:animate-pulse',
        )}
      />
      <span className="grid min-w-0 *:col-start-1 *:row-start-1">
        {state.previous && (
          <span
            key={state.previous.seq}
            aria-hidden
            className="opacity-0 transition-opacity duration-200 ease-out motion-reduce:transition-none"
          >
            {state.previous.text}
          </span>
        )}
        <span
          key={state.seq}
          data-activity-phrase
          className="transition-opacity duration-200 ease-out starting:opacity-0 motion-reduce:transition-none"
        >
          {state.text}
        </span>
      </span>
    </p>
  );
};

/** «Copy» bajo una respuesta, al pasar por encima o con el foco: «Copied» un momento. */
const CopyAnswer = ({ text }: { text: string }): React.JSX.Element => {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      data-copy-answer
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => setCopied(true));
      }}
      className={cn(
        '-ml-2 inline-flex h-9 items-center gap-1.5 self-start rounded-sm px-2 text-small font-semibold text-dust transition-[opacity,color] duration-150 ease-out hover:text-bone',
        'opacity-0 group-hover/answer:opacity-100 group-focus-within/answer:opacity-100 focus-visible:opacity-100',
        copied && 'opacity-100 text-phosphor',
        focusRing,
      )}
    >
      <Copy size={14} aria-hidden />
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
};

/**
 * Una respuesta. Guardada (y montada así) se pinta entera y quieta. Montada
 * en vivo sigue una coreografía, siempre en el mismo orden y sin que nada
 * aparezca encima de lo ya leído:
 *
 * 1. Esperando: solo la frase de actividad (sin veredicto ni notas).
 * 2. Escribiendo: la frase se funde en «Looked at…»; el veredicto que ya
 *    estaba entra como titular; el texto se escribe a su paso.
 * 3. Escrita (la última letra pintada y el turno acabado): las notas entran
 *    una detrás de otra, la marca de «Stopped» si toca, y lo que llegó tarde
 *    entra en su sitio creciendo.
 *
 * Cuando el turno se guarda, el mismo componente recibe lo guardado: no se
 * vuelve a montar ni repite nada.
 */
export const Answer = ({
  text,
  summaries,
  toolGames = [],
  refs,
  notes,
  calls,
  endedAs,
  live = false,
  running = false,
  phrase = 'Thinking…',
  refsBeforeText = null,
  hurry = false,
  onSettled,
  now,
}: {
  text: string;
  summaries: readonly string[];
  /** Los juegos de cada herramienta, en el mismo orden que `summaries`. */
  toolGames?: readonly ({ id: string; title: string }[] | undefined)[];
  refs: readonly LiveRef[];
  notes: ReadonlyMap<string, NotebookNote>;
  calls: ReadonlyMap<string, NotebookCall>;
  endedAs: TalkMessageEnding | null;
  /** Se pinta en vivo (solo cuenta al montar). */
  live?: boolean;
  /** El turno aún está en marcha (llega más). */
  running?: boolean;
  /** Lo que hace ahora, mientras espera. */
  phrase?: string;
  /** Las referencias que había al llegar el primer texto (el titular). */
  refsBeforeText?: number | null;
  /** La persona ya mandó otra cosa: lo que falte, de una vez. */
  hurry?: boolean;
  /** Cuando ya está escrita entera (una vez por respuesta). */
  onSettled?: () => void;
  now: Date;
}): React.JSX.Element => {
  const [liveMode] = useState(live);
  // Solo entra con un fundido si nace con el envío; al volver a una charla
  // que está contestando, aparece tal como está.
  const [fresh] = useState(live && text === '');
  const { shown, caughtUp } = useWrittenText(text, { live: liveMode, ended: !running, hurry });
  const settled = !liveMode || caughtUp;
  const phase: 'waiting' | 'writing' | 'settled' = settled
    ? 'settled'
    : shown.trim() === ''
      ? 'waiting'
      : 'writing';

  // El titular se decide al empezar a escribir: los pronósticos de antes del
  // primer texto. Los demás esperan a que el texto acabe.
  // Igual «Looked at…»: lo mirado hasta entonces; lo de después se suma al acabar.
  const [headline, setHeadline] = useState<readonly string[] | null>(null);
  const [toolsAtStart, setToolsAtStart] = useState<number | null>(null);
  if (liveMode && headline === null && phase === 'writing') {
    setHeadline(callsOf(refs.slice(0, refsBeforeText ?? refs.length)));
    setToolsAtStart(summaries.length);
  }

  const settledOnce = useRef(false);
  useEffect(() => {
    if (!settled || settledOnce.current) return;
    settledOnce.current = true;
    onSettled?.();
  }, [settled, onSettled]);

  const verdicts = callsOf(refs)
    .filter((id) => phase === 'settled' || (phase === 'writing' && headline?.includes(id)))
    .map((id) => calls.get(id))
    .filter((call): call is NotebookCall => call !== undefined);
  // Bajo el texto, solo lo que escribió o reescribió en esta respuesta: las
  // notas que usó y ya existían están en su cuaderno, a la derecha.
  const slips =
    phase === 'settled'
      ? notesOf(refs)
          .filter(({ kind }) => kind !== 'used')
          .map(({ id, kind }) => ({ note: notes.get(id), kind }))
          .filter((slip): slip is { note: NotebookNote; kind: SlipKind } => slip.note !== undefined)
      : [];
  const upTo = phase === 'writing' && toolsAtStart !== null ? toolsAtStart : summaries.length;
  const lookedAt = summaries.slice(0, upTo);
  const looked = lookedAtLine(lookedAt);
  // Mientras trabaja, todo lo que va mirando sale de la estantería; al escribir,
  // lo de después espera a que acabe, como la línea.
  const games = lookedGames(
    toolGames.slice(0, phase === 'waiting' ? toolGames.length : upTo).map((g) => ({ games: g })),
  );

  return (
    <section
      data-answer
      data-phase={liveMode ? phase : undefined}
      aria-label="Answer"
      className={cn('group/answer flex w-full flex-col gap-4', fresh && enterClass)}
    >
      {liveMode ? (
        // Arriba, a todo el ancho, la frase de lo que hace (y luego, en su
        // mismo sitio, «Looked at…»); debajo, las carátulas que salen de la
        // estantería. Los dos altos están reservados desde el principio: lo que
        // llega no empuja el hilo ni cambia nada de sitio al empezar a
        // escribir. Sin nada mirado, la fila se recoge con suavidad.
        <div
          className={cn(
            'grid transition-[grid-template-rows,margin,opacity] duration-220 ease-out motion-reduce:transition-none',
            phase !== 'waiting' && !looked && games.length === 0
              ? '-mb-4 grid-rows-[0fr] opacity-0'
              : 'grid-rows-[1fr]',
          )}
        >
          <div className="flex min-h-0 flex-col gap-2.5 overflow-hidden">
            <div className="grid min-h-9 min-w-0 content-start *:col-start-1 *:row-start-1">
              {phase !== 'settled' && <Activity phrase={phrase} fading={phase !== 'waiting'} />}
              {phase !== 'waiting' && looked && (
                <div className="transition-opacity duration-200 ease-out starting:opacity-0 motion-reduce:transition-none">
                  <LookedAt summaries={lookedAt} />
                </div>
              )}
            </div>
            {/* Sin ningún juego mirado, el hueco de las carátulas se recoge
                al empezar a escribir (creciendo, no de golpe). */}
            <div
              className={cn(
                'grid transition-[grid-template-rows] duration-220 ease-out motion-reduce:transition-none',
                phase !== 'waiting' && games.length === 0 ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]',
              )}
            >
              <div className="flex min-h-0 items-end overflow-hidden">
                <div className="flex min-h-12 items-end">
                  <LookedCovers games={games} animate />
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        (looked || games.length > 0) && (
          <div className="flex flex-col gap-2.5">
            <LookedAt summaries={summaries} />
            <LookedCovers games={games} animate={false} />
          </div>
        )
      )}
      {verdicts.map((call) => (
        <Grow key={call.id} animate={liveMode}>
          <VerdictStub call={call} settle={liveMode} />
        </Grow>
      ))}
      {/* Mientras se escribe, el texto no se lee en voz alta: la página
          anuncia la respuesta entera una vez, cuando acaba de escribirse. */}
      {shown.trim() !== '' && (
        <div data-answer-text aria-busy={!settled || undefined} aria-hidden={!settled || undefined}>
          <AssistantText text={shown} />
        </div>
      )}
      {endedAs && settled && (
        <p data-ended={endedAs} className={cn('m-0 text-small text-dust', liveMode && enterClass)}>
          {endedAs === 'stopped' ? 'Stopped' : "Didn't finish"}
        </p>
      )}
      {slips.length > 0 && (
        <div className="flex max-w-[540px] flex-col gap-3">
          {slips.map(({ note, kind }, index) => (
            <Grow
              key={note.id}
              animate={liveMode}
              delay={SLIP_DELAYS[Math.min(index, SLIP_DELAYS.length - 1)]}
            >
              <NoteSlip note={note} variant="thread" kind={kind} now={now} />
            </Grow>
          ))}
        </div>
      )}
      {settled && text.trim() !== '' && <CopyAnswer text={text} />}
    </section>
  );
};

/** Un fallo, en una frase, con la única acción que lo arregla. */
export const TurnErrorLine = ({
  reason,
  onRetry,
  onNewTalk,
}: {
  reason: TalkErrorReason;
  onRetry: (() => void) | null;
  onNewTalk: () => void;
}): React.JSX.Element => {
  const copy = errorCopy(reason);
  const action = copy.action;
  return (
    <div
      role="alert"
      data-talk-error={reason}
      className={cn(
        'flex w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-sm border border-live/40 bg-live/8 px-4 py-3',
        enterClass,
      )}
    >
      <p className="m-0 min-w-0 flex-[1_1_260px] text-body text-bone">
        <PlainInline text={copy.text} />
      </p>
      {action === 'settings_talk' && (
        <Link to="/settings/talk" className={cn(secondaryButtonClass, buttonSize.md)}>
          {ERROR_ACTION_LABELS.settings_talk}
        </Link>
      )}
      {action === 'settings_keys' && (
        <Link to="/settings/integrations" className={cn(secondaryButtonClass, buttonSize.md)}>
          {ERROR_ACTION_LABELS.settings_keys}
        </Link>
      )}
      {action === 'retry' && onRetry && (
        <button type="button" onClick={onRetry} className={cn(primaryButtonClass, buttonSize.md)}>
          {ERROR_ACTION_LABELS.retry}
        </button>
      )}
      {action === 'new_talk' && (
        <button
          type="button"
          onClick={onNewTalk}
          className={cn(secondaryButtonClass, buttonSize.md)}
        >
          {ERROR_ACTION_LABELS.new_talk}
        </button>
      )}
    </div>
  );
};

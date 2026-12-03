import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Globe, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  NotebookCall,
  NotebookNote,
  TalkErrorReason,
  TalkImageView,
  TalkMessageEnding,
  TalkToolSource,
} from '../../../../shared/companion';
import { MessageImages } from './TalkImages';
import { buttonSize, focusRing, primaryButtonClass, secondaryButtonClass } from '../shell/controls';
import { AssistantText, PlainInline } from './assistantText';
import { lookedGames } from './desk';
import { markHot } from './hotText';
import { LookedCovers } from './LookedCovers';
import { settleTail } from './markdown';
import { callsOf, notesOf, type SlipKind } from './refs';
import { PHRASE_MIN_MS, nextPhrase, type PhraseState } from './phrase';
import { useShoreFx } from './shore/shoreFx';
import { LANTERN_LIGHT_MS, LanternCard, NoteLine, Remembered } from './shore/ThreadPieces';
import type { LiveRef } from './useLiveTurns';
import { useWrittenText } from './useWrittenText';
import { ERROR_ACTION_LABELS, errorCopy, lookedAtLine, pagesReadLine, webSourcesOf } from './words';

// UNA RESPUESTA DEL COMPAÑERO (fase 3; la orilla), guardada o llegando:
// primero, en una línea callada, lo que miró; si dijo que te gustará o no un
// juego, el veredicto como un farolillo encendido; el texto, que sale con luz
// de farol y se templa; las notas que recordó; y las que escribió o
// reescribió, de cuya línea sube una chispa a su estrella. Si no terminó, una
// marca discreta.

/** Lo que espera cada vuelo antes de salir (ms): el farolillo, a estar encendido. */
const BEFORE_LANTERN_MS = LANTERN_LIGHT_MS + 250;
const BEFORE_SPARK_MS = 380;
/** Lo más que espera a que llegue lo que tiene que volar (la consulta de sus notas). */
const LANDING_WAIT_MS = 3_000;

/** Lo que vuela al acabar: sus pronósticos al agua y sus notas al cielo, en orden. */
type Landing =
  { kind: 'call'; id: string } | { kind: 'note'; id: string; slip: Exclude<SlipKind, 'used'> };

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

// Las entradas de lo que pasa en vivo: un fundido corto con una subida de
// 8 px (sin subida con menos movimiento). Solo al montar: lo que ya estaba no
// las repite.
const enterClass =
  'transition-[opacity,translate] duration-160 ease-out starting:opacity-0 motion-safe:starting:translate-y-2 motion-reduce:transition-none';

// Lo que entra empujando lo de debajo: la altura crece en vez de saltar.
const growClass =
  'grid grid-rows-[1fr] transition-[grid-template-rows,opacity,translate] duration-220 ease-out starting:grid-rows-[0fr] starting:opacity-0 motion-safe:starting:translate-y-2 motion-reduce:transition-none';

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
  images = [],
  onOpenImage,
}: {
  /** Las imágenes que mandó con el mensaje: miniaturas sobre el texto. */
  images?: readonly TalkImageView[];
  onOpenImage?: (index: number) => void;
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
      // Lo tuyo es luz de luna: una losa azul de luna sobre la arena, con su halo frío.
      'max-w-[min(80%,560px)] self-end rounded-[14px_14px_3px_14px] border border-[#4b6294] bg-[rgb(40_58_96/0.88)] px-4 py-2.5 text-[16px] leading-[24px] whitespace-pre-wrap text-moon shadow-[0_0_22px_rgb(160_190_255/0.14),0_10px_24px_-12px_rgb(0_0_0/0.8)] [overflow-wrap:anywhere]',
      enter && enterClass,
      className,
    )}
  >
    {images.length > 0 && (
      <MessageImages
        images={images}
        onOpen={(index) => onOpenImage?.(index)}
        className={cn(text !== '' && 'mb-2.5')}
      />
    )}
    {text !== '' && (
      <>
        <span className="sr-only">You said: </span>
        {text}
      </>
    )}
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
    <p data-looked-at className="m-0 flex items-start gap-2 text-small text-[#d8c7a8]">
      <Search aria-hidden size={14} className="mt-0.5 flex-none text-[#ffcf8a]" />
      <span>{line}</span>
    </p>
  );
};

/**
 * Las páginas de la web que usó, en un chip callado bajo la respuesta: la
 * lista está en la arena («On the sand»), y pulsarlo la trae a la vista y
 * marca un momento las filas de esta respuesta.
 */
export const PagesChip = ({
  sources,
  onShow,
}: {
  sources: readonly TalkToolSource[];
  onShow?: () => void;
}): React.JSX.Element | null => {
  const count = webSourcesOf(sources, Number.POSITIVE_INFINITY).length;
  if (count === 0) return null;
  return (
    <button
      type="button"
      data-pages-chip={count}
      onClick={onShow}
      className={cn(
        'inline-flex min-h-[30px] items-center gap-2 self-start rounded-full border border-line px-3 py-1 text-small text-tube transition-colors duration-150 ease-out hover:border-line-strong hover:text-bone',
        focusRing,
      )}
    >
      <Globe aria-hidden size={14} className="flex-none" />
      {pagesReadLine(count)}
    </button>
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
          'mt-[5px] size-2 flex-none rounded-full bg-phosphor shadow-[0_0_10px_2px_rgb(255_179_71/0.7)]',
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

/** «Copy» bajo una respuesta, siempre a la vista (callado): «Copied» un momento. */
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
        '-my-1 -ml-2 inline-flex h-9 items-center gap-1.5 self-start rounded-sm px-2 text-small font-semibold text-dust transition-colors duration-150 ease-out hover:text-bone',
        copied && 'text-phosphor',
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
 * 3. Escrita (la última letra pintada y el turno acabado): la marca de
 *    «Stopped» si toca, las notas que recordó y lo que llegó tarde entran en
 *    su sitio; luego cada farolillo deja su tarjeta y viaja al agua, y cada
 *    nota que escribió sale en su línea bajo la respuesta y de ella sube una
 *    chispa de luz a su estrella, que nace o se aviva al llegar (`onLanded`).
 *
 * Cuando el turno se guarda, el mismo componente recibe lo guardado: no se
 * vuelve a montar ni repite nada.
 */
export const Answer = ({
  text,
  summaries,
  toolGames = [],
  sources = [],
  refs,
  notes,
  calls,
  usedNotes = [],
  endedAs,
  live = false,
  running = false,
  phrase = 'Thinking…',
  refsBeforeText = null,
  hurry = false,
  onSettled,
  onLanded,
  onLandedAll,
  onShowPages,
  shownGames = null,
  actions = null,
  now,
}: {
  /** Lo que hizo o propuso en Afterplay (sus «manos»), con su Deshacer. */
  actions?: React.ReactNode;
  /** Los juegos que puso delante (`show_games`): salen bajo el texto al acabar. */
  shownGames?: React.ReactNode;
  /** El chip de las páginas: la arena trae a la vista las de esta respuesta. */
  onShowPages?: () => void;
  /** Las notas que ya tenía y usó (van calladas bajo el texto). */
  usedNotes?: readonly NotebookNote[];
  /** Un pronóstico llegó al agua o una nota al cielo (en vivo). */
  onLanded?: (id: string) => void;
  /** Todo lo de la respuesta en vivo está ya en su sitio. */
  onLandedAll?: () => void;
  text: string;
  summaries: readonly string[];
  /** Los juegos de cada herramienta, en el mismo orden que `summaries`. */
  toolGames?: readonly ({ id: string; title: string }[] | undefined)[];
  /** Las páginas de la web que usó (las de lo guardado), en orden. */
  sources?: readonly TalkToolSource[];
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
  const { shown, caughtUp, painted, hot } = useWrittenText(text, {
    live: liveMode,
    ended: !running,
    hurry,
  });
  const settled = !liveMode || caughtUp;
  // Lo último que se pinta sale caliente y se enfría (hotText.ts).
  const display =
    hot.length > 0
      ? caughtUp
        ? markHot(text, hot)
        : settleTail(markHot(text.slice(0, painted), hot))
      : shown;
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

  // Lo que vuela al acabar, en orden: sus pronósticos y luego sus notas.
  const landings: Landing[] = [
    ...callsOf(refs).map((id): Landing => ({ kind: 'call', id })),
    ...notesOf(refs).flatMap(({ id, kind }): Landing[] =>
      kind === 'used' ? [] : [{ kind: 'note', id, slip: kind }],
    ),
  ];
  // Cuántos han llegado ya. Guardada (o sin movimiento), todo está en su sitio.
  const [landed, setLanded] = useState(() => (liveMode ? 0 : Number.POSITIVE_INFINITY));
  const fx = useShoreFx();
  const sectionRef = useRef<HTMLElement | null>(null);
  const nextLanding = phase === 'settled' && landed < landings.length ? landings[landed] : null;
  const ready =
    nextLanding !== null &&
    (nextLanding.kind === 'call' ? calls.has(nextLanding.id) : notes.has(nextLanding.id));
  const nextKey = nextLanding ? `${nextLanding.kind}:${nextLanding.id}:${landed}` : null;
  // La línea de la nota que está a punto de subir (sale antes que su chispa).
  const [lineOut, setLineOut] = useState(-1);
  useEffect(() => {
    if (!nextLanding || !nextKey) return undefined;
    const index = landed;
    let active = true;
    const done = (): void => {
      if (!active) return;
      onLanded?.(nextLanding.id);
      setLanded((count) => count + 1);
    };
    // Lo que aún no ha llegado de su consulta se espera un poco; si no, se pasa.
    if (!ready) {
      const timer = setTimeout(done, LANDING_WAIT_MS);
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }
    void (async () => {
      if (!fx || hurry) return done();
      if (nextLanding.kind === 'call') {
        await wait(BEFORE_LANTERN_MS);
        const card = sectionRef.current?.querySelector<HTMLElement>(
          `[data-lantern-card="${CSS.escape(nextLanding.id)}"] [data-lantern]`,
        );
        if (card && active) await fx.flyLantern(card, nextLanding.id);
      } else {
        // La línea de la nota sale bajo la respuesta y de ella sube la chispa.
        setLineOut(index);
        await wait(BEFORE_SPARK_MS);
        const glyph = sectionRef.current?.querySelector<HTMLElement>(
          `[data-note-slip="${CSS.escape(nextLanding.id)}"] [data-star-glyph]`,
        );
        if (glyph && active) await fx.flySpark(glyph, nextLanding.id);
      }
      done();
    })();
    return () => {
      active = false;
    };
    // Cada vuelo, una vez: lo decide su clave (y si ya llegó lo que vuela).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextKey, ready]);

  const allLanded = liveMode && phase === 'settled' && landed >= landings.length;
  const landedOnce = useRef(false);
  useEffect(() => {
    if (!allLanded || landedOnce.current) return;
    landedOnce.current = true;
    onLandedAll?.();
  }, [allLanded, onLandedAll]);

  // Bajo el texto, lo que escribió o reescribió: su línea sale cuando le toca
  // (tras los farolillos), y de ella sube la chispa a su estrella.
  const slips = landings
    .slice(0, Math.min(Math.max(landed, lineOut + 1), landings.length))
    .flatMap((landing) =>
      landing.kind === 'note' && notes.has(landing.id)
        ? [{ note: notes.get(landing.id) as NotebookNote, kind: landing.slip }]
        : [],
    );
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
      ref={sectionRef}
      data-answer
      data-phase={liveMode ? phase : undefined}
      data-landed={allLanded || undefined}
      aria-label="Answer"
      className={cn(
        // Lo suyo es luz de farol: una losa cálida sobre la arena, con su resplandor.
        'group/answer flex w-full flex-col gap-4 rounded-[3px_14px_14px_14px] border border-[rgb(255_207_138/0.26)] bg-[rgb(24_18_10/0.84)] px-5 pt-4 pb-3 shadow-[0_0_34px_rgb(255_180_90/0.1),0_14px_30px_-16px_rgb(0_0_0/0.9)]',
        fresh && enterClass,
      )}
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
          <LanternCard call={call} settle={liveMode} now={now} />
        </Grow>
      ))}
      {/* Mientras se escribe, el texto no se lee en voz alta: la página
          anuncia la respuesta entera una vez, cuando acaba de escribirse. */}
      {shown.trim() !== '' && (
        <div data-answer-text aria-busy={!settled || undefined} aria-hidden={!settled || undefined}>
          <AssistantText text={display} headline />
        </div>
      )}
      {settled && shownGames && <Grow animate={liveMode}>{shownGames}</Grow>}
      {settled && actions && <Grow animate={liveMode}>{actions}</Grow>}
      {settled && sources.length > 0 && (
        <Grow animate={liveMode}>
          <PagesChip sources={sources} onShow={onShowPages} />
        </Grow>
      )}
      {endedAs && settled && (
        <p data-ended={endedAs} className={cn('m-0 text-small text-dust', liveMode && enterClass)}>
          {endedAs === 'stopped' ? 'Stopped' : "Didn't finish"}
        </p>
      )}
      {settled && usedNotes.length > 0 && (
        <Grow animate={liveMode}>
          <Remembered notes={usedNotes} />
        </Grow>
      )}
      {slips.length > 0 && (
        <div className="flex flex-col gap-3">
          {slips.map(({ note, kind }) => (
            <Grow key={note.id} animate={liveMode}>
              <NoteLine note={note} kind={kind} enter={liveMode} />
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
        'flex w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-[10px] border border-live/45 bg-[rgb(40_16_14/0.92)] px-4 py-3 shadow-[0_14px_30px_-16px_rgb(0_0_0/0.9)]',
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

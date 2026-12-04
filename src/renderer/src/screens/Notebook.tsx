import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeftRight, ChevronDown, Trash2, Undo2 } from 'lucide-react';
import { Tip } from '@/components/ui/tip';
import { cn } from '@/lib/utils';
import {
  NOTEBOOK_SECTIONS,
  NOTE_TEXT_MAX,
  type NotebookCall,
  type NotebookNote,
  type NotebookSection,
  type NotebookView,
} from '../../../shared/companion';
import { mulberry32 } from '../../../shared/domain/home/sky';
import { focusRing } from '../components/shell/controls';
import { Lantern } from '../components/talk/shore/Lantern';
import {
  canTellWhy,
  inWrittenOrder,
  lanternLastLine,
  laneX,
  skySentence,
  tellWhyKey,
  WATER_ZONE_TITLES,
  waterZones,
  type WaterZone,
} from '../components/talk/shore/sky';
import { Star } from '../components/talk/shore/Star';
import { starBrightness, starStaleLine } from '../components/talk/shore/stars';
import {
  longDay,
  noteBefore,
  noteIsStale,
  noteOrigin,
  SECTION_TITLES,
  VERDICT_HEADLINES,
} from '../components/talk/words';
import { useReducedMotion } from '../components/fx/motion';
import { useTalkSettings } from '../hooks/settings';
import { useDayNow } from '../hooks/useDayNow';
import {
  isRefusal,
  useAddNote,
  useCallChecks,
  useConfirmNote,
  useNotebook,
  useRemoveCall,
  useRemoveNote,
  useResolveCall,
  useRewriteNote,
} from '../hooks/talk';

// EL CIELO: LO QUE SABE DE TI (Talk «la orilla», /talk/notebook). No es otra
// pantalla: es la misma escena mirada hacia arriba (TalkStage inclina la
// cámara). Una página alta que baja del cielo a la ciudad, al agua y a la
// orilla:
// - el cielo: el titular, la frase, la leyenda de las estrellas y «Write a
//   note yourself»; debajo, las tres constelaciones como una carta anotada (las
//   estrellas en zigzag por su carril, unidas por orden, y de cada una una
//   línea de puntos hasta su nota, con su origen, lo que decía antes y, si ya
//   pregunta, «Still true?»). Rewrite y «Put it out» en la nota elegida (su estrella o un
//   clic en lo que dice);
//   `#note-<id>` la elige y la trae a la vista;
// - el horizonte: la misma ciudad, más grande, con su reflejo;
// - el agua: sus pronósticos, con el marcador y los farolillos por zonas, de
//   lejos a cerca; los abiertos se pueden dar por buenos o malos, a los
//   resueltos (los resuelva quien los resuelva) se les cambia el veredicto, el
//   que dio la persona se puede retirar, y un fallo del
//   que no se habló lleva a Talk con su caja elegida («Tell it why»); `#water`
//   baja hasta aquí. Mientras el agua queda abajo, una pestaña lo dice;
// - la orilla: «Back to the shore» y el aviso entero.

const CityBand = lazy(() => import('../components/talk/shore/CityBand'));

const EMPTY: NotebookView = {
  notes: [],
  calls: [],
  counts: { right: 0, wrong: 0, open: 0, notPlayedSince: 0 },
};

/** El cielo de la ciudad del horizonte y su agua (px). */
const HORIZON_SKY = 200;
const HORIZON_WATER = 120;

/** Un botón pequeño del cielo (36 px de alto). */
const miniButton = cn(
  'inline-flex h-9 items-center rounded-[8px] border border-[rgb(200_215_255/0.22)] bg-[rgb(8_13_24/0.6)] px-3 text-small whitespace-nowrap text-bone transition-colors duration-150 hover:border-phosphor disabled:opacity-50',
  focusRing,
);

/** Uno más callado, para cambiar lo ya decidido (32 px de alto, icono y texto). */
const quietButton = cn(
  'inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[rgb(200_215_255/0.14)] bg-[rgb(8_13_24/0.4)] px-2.5 text-small whitespace-nowrap text-moon/85 transition-colors duration-150 hover:border-[rgb(200_215_255/0.4)] hover:text-bone disabled:opacity-50 motion-reduce:transition-none',
  focusRing,
);

const linkBack = cn(
  'inline-flex h-9 items-center gap-2 rounded-sm text-body font-medium text-moon transition-colors duration-150 hover:text-white',
  focusRing,
);

/** Las estrellas fijas del cielo, más densas que en el panorama. */
const SKY_FIELD = { width: 2600, height: 1500 } as const;
let skyField: string | null = null;
const skyStars = (): string => {
  const random = mulberry32(977);
  const out: string[] = [];
  const count = Math.round((SKY_FIELD.width * SKY_FIELD.height) / 1300);
  for (let index = 0; index < count; index++) {
    const x = Math.round(random() * SKY_FIELD.width);
    const y = Math.round(random() * SKY_FIELD.height);
    const spread = random() < 0.12 ? 0.5 : 0;
    out.push(
      `${x}px ${y}px 0 ${spread}px rgb(226 234 255 / ${(0.12 + random() * 0.45).toFixed(2)})`,
    );
  }
  return out.join(',');
};

const SaveError = ({ shown }: { shown: boolean }): React.JSX.Element | null =>
  shown ? (
    <p role="alert" className="m-0 mt-2 text-small font-semibold text-[#ff8f89]">
      That didn&apos;t save. Try again.
    </p>
  ) : null;

/** Escribir una nota a mano: el texto, en qué constelación, guardar o no. */
const WriteNote = ({ onDone }: { onDone: () => void }): React.JSX.Element => {
  const add = useAddNote();
  const [text, setText] = useState('');
  const [section, setSection] = useState<NotebookSection>('pulls_you_in');
  const textId = useId();
  const sectionId = useId();
  const failed =
    add.isError || (add.data !== undefined && (add.data === null || isRefusal(add.data)));
  return (
    <form
      data-write-note
      onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim()) return;
        add.mutate(
          { section, text },
          {
            onSuccess: (result) => {
              if (result && !isRefusal(result)) {
                setText('');
                onDone();
              }
            },
          },
        );
      }}
      className="mt-5 flex max-w-[860px] flex-col gap-3 rounded-[12px] border border-[rgb(200_215_255/0.18)] bg-[rgb(8_12_22/0.66)] p-4 transition-[opacity,translate] duration-200 ease-out starting:-translate-y-1 starting:opacity-0 motion-reduce:transition-none"
    >
      <label htmlFor={textId} className="text-small font-medium text-moon/85">
        Your note, in your own words
      </label>
      <textarea
        id={textId}
        rows={2}
        value={text}
        maxLength={NOTE_TEXT_MAX}
        onChange={(event) => setText(event.target.value)}
        placeholder="Something it should know about how you play"
        autoFocus
        className="min-w-0 resize-y rounded-[8px] border border-[rgb(200_215_255/0.2)] bg-[rgb(4_7_13/0.7)] px-3 py-2 text-[17px] leading-[24px] text-bone italic outline-hidden placeholder:text-dust focus-visible:border-phosphor"
      />
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor={sectionId} className="text-small font-medium text-moon/85">
          Which constellation
        </label>
        <select
          id={sectionId}
          value={section}
          onChange={(event) => setSection(event.target.value as NotebookSection)}
          className={cn(
            'h-9 rounded-[8px] border border-[rgb(200_215_255/0.22)] bg-[rgb(4_7_13/0.8)] px-2 text-body text-bone',
            focusRing,
          )}
        >
          {NOTEBOOK_SECTIONS.map((key) => (
            <option key={key} value={key}>
              {SECTION_TITLES[key]}
            </option>
          ))}
        </select>
        <span className="flex-1" />
        <button type="button" onClick={onDone} className={miniButton}>
          Cancel
        </button>
        <button
          type="submit"
          disabled={add.isPending || !text.trim()}
          className={cn(
            'inline-flex h-9 items-center rounded-[8px] bg-phosphor px-4 text-small font-semibold text-ink transition-opacity hover:bg-phosphor-hi disabled:opacity-50',
            focusRing,
          )}
        >
          Put it in the sky
        </button>
      </div>
      <SaveError shown={failed} />
    </form>
  );
};

/** Una nota en su constelación: su estrella en el carril, la línea de puntos y lo que dice. */
const SkyNote = ({
  note,
  index,
  selected,
  onSelect,
  now,
}: {
  note: NotebookNote;
  index: number;
  selected: boolean;
  onSelect: (id: string) => void;
  now: Date;
}): React.JSX.Element => {
  const reduced = useReducedMotion();
  const [mode, setMode] = useState<'idle' | 'rewrite' | 'ask'>('idle');
  const [draft, setDraft] = useState(note.text);
  const [fading, setFading] = useState(false);
  const confirm = useConfirmNote();
  const rewrite = useRewriteNote();
  const remove = useRemoveNote();
  const editorId = useId();
  const x = laneX(index);
  const brightness = starBrightness(note, now);
  const stale = noteIsStale(note, now);
  const staleLine = starStaleLine(note, now);
  const checkedToday =
    note.confirmedAt !== null && longDay(note.confirmedAt, now) === longDay(now, now);
  const before = noteBefore(note, now);
  const failed =
    (confirm.data && isRefusal(confirm.data)) ||
    (rewrite.data && isRefusal(rewrite.data)) ||
    (remove.data && isRefusal(remove.data)) ||
    confirm.isError ||
    rewrite.isError ||
    remove.isError;

  const putOut = (): void => {
    setFading(true);
    setTimeout(() => remove.mutate(note.id), reduced ? 0 : 480);
  };

  return (
    <li
      id={`note-${note.id}`}
      data-sky-note={note.id}
      data-selected={selected || undefined}
      data-brightness={brightness}
      className={cn(
        'group/note relative min-h-14 scroll-mt-28 pl-[128px] transition-opacity duration-500 motion-reduce:transition-none',
        fading && 'opacity-0',
      )}
    >
      {/* La línea de puntos de la estrella a su nota. */}
      <span
        aria-hidden
        className="absolute top-[16px] border-t border-dotted border-[rgb(200_215_255/0.3)]"
        style={{ left: x + 34, width: 84 - x }}
      />
      <button
        type="button"
        data-sky-star={note.id}
        aria-pressed={selected}
        aria-label={`Select this note: ${note.text}`}
        onClick={() => onSelect(note.id)}
        className={cn(
          'absolute -top-[1px] grid size-[34px] place-items-center rounded-full',
          focusRing,
        )}
        style={{ left: x }}
      >
        <Star
          origin={note.originKind}
          brightness={brightness}
          size={brightness === 'bright' ? 16 : brightness === 'dim' ? 11 : 13}
          lit={selected}
          className="group-hover/note:scale-135"
        />
      </button>
      {mode === 'rewrite' ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const text = draft.trim();
            if (!text || text === note.text) {
              setMode('idle');
              return;
            }
            rewrite.mutate({ id: note.id, text }, { onSuccess: () => setMode('idle') });
          }}
          className="flex flex-col gap-2"
        >
          <label htmlFor={editorId} className="sr-only">
            Rewrite this note
          </label>
          <textarea
            id={editorId}
            value={draft}
            rows={2}
            maxLength={NOTE_TEXT_MAX}
            autoFocus
            onFocus={(event) =>
              event.currentTarget.setSelectionRange(
                event.currentTarget.value.length,
                event.currentTarget.value.length,
              )
            }
            onChange={(event) => setDraft(event.target.value)}
            className="w-full resize-y rounded-[8px] border border-phosphor bg-[rgb(4_7_13/0.7)] px-2.5 py-2 text-[17px] leading-[24px] text-bone italic outline-hidden"
          />
          <div className="flex gap-1.5">
            <button type="submit" disabled={rewrite.isPending} className={miniButton}>
              Save
            </button>
            <button
              type="button"
              className={miniButton}
              onClick={() => {
                setDraft(note.text);
                setMode('idle');
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        // Un clic en lo que dice también la elige (el teclado va por su
        // estrella, que es el botón): así sus acciones salen donde se mira.
        <div
          onClick={selected ? undefined : () => onSelect(note.id)}
          className={cn(!selected && 'cursor-pointer')}
        >
          <p
            className={cn(
              'm-0 text-[17px] leading-[24px] italic [overflow-wrap:anywhere]',
              brightness === 'dim' ? 'text-[#f4f0e6]/66' : 'text-[#f4f0e6]',
            )}
          >
            {note.text}
          </p>
          <p className="m-0 mt-1 text-small text-dust [overflow-wrap:anywhere]">
            {noteOrigin(note, now)}
            {checkedToday ? '. Checked today' : ''}
          </p>
          {before && note.previousText && (
            <p className="m-0 mt-0.5 text-small text-dust [overflow-wrap:anywhere]">
              {before} “{note.previousText}”
            </p>
          )}
        </div>
      )}
      {mode === 'ask' && (
        <div
          role="group"
          aria-label="Put this star out?"
          className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-small text-phosphor-hi"
        >
          <span>Put this star out? It stops using it from the next message.</span>
          <button type="button" className={miniButton} disabled={remove.isPending} onClick={putOut}>
            Put it out
          </button>
          <button type="button" className={miniButton} onClick={() => setMode('idle')}>
            Keep
          </button>
        </div>
      )}
      {mode === 'idle' && stale && !checkedToday && staleLine && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-small text-phosphor-hi">
          <span>{staleLine}. Still true?</span>
          <button
            type="button"
            className={miniButton}
            disabled={confirm.isPending}
            onClick={() => confirm.mutate(note.id)}
          >
            Still true
          </button>
          <button type="button" className={miniButton} onClick={() => setMode('ask')}>
            Not anymore
          </button>
        </div>
      )}
      {/* Las acciones de la nota ELEGIDA (su estrella, o un clic en lo que
          dice): a la vista mientras está elegida, sin depender del ratón. */}
      {mode === 'idle' && selected && !(stale && !checkedToday) && (
        <div className="mt-2 flex gap-1.5 transition-[opacity,translate] duration-150 ease-out starting:-translate-y-0.5 starting:opacity-0 motion-reduce:transition-none">
          <button
            type="button"
            className={miniButton}
            onClick={() => {
              setDraft(note.text);
              setMode('rewrite');
            }}
          >
            Rewrite
          </button>
          <button type="button" className={miniButton} onClick={() => setMode('ask')}>
            Put it out
          </button>
        </div>
      )}
      <SaveError shown={Boolean(failed)} />
    </li>
  );
};

/** Una constelación: su título y sus notas, con las estrellas unidas por orden. */
const Constellation = ({
  section,
  notes,
  selected,
  onSelect,
  now,
}: {
  section: NotebookSection;
  notes: readonly NotebookNote[];
  selected: string | null;
  onSelect: (id: string) => void;
  now: Date;
}): React.JSX.Element => {
  const box = useRef<HTMLElement | null>(null);
  const [lines, setLines] = useState<[number, number, number, number][]>([]);
  useLayoutEffect(() => {
    const host = box.current;
    if (!host) return undefined;
    const measure = (): void => {
      const origin = host.getBoundingClientRect();
      const points = [...host.querySelectorAll<HTMLElement>('[data-sky-star]')].map((star) => {
        const rect = star.getBoundingClientRect();
        return [rect.left - origin.left + rect.width / 2, rect.top - origin.top + rect.height / 2];
      });
      setLines(
        points
          .slice(1)
          .map((point, index) => [points[index]![0]!, points[index]![1]!, point[0]!, point[1]!]),
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [notes]);
  return (
    <section ref={box} data-constellation={section} className="relative min-w-0">
      <h2 className="m-0 mb-5 font-display text-[30px] leading-none font-bold tracking-[0.3px] text-[#f4efe2]">
        {SECTION_TITLES[section]}
      </h2>
      <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
        {lines.map(([x1, y1, x2, y2]) => (
          <line
            key={`${x1}:${y1}:${x2}:${y2}`}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="rgb(200 215 255 / 0.26)"
            strokeWidth="1"
          />
        ))}
      </svg>
      {notes.length === 0 ? (
        <p className="m-0 text-body text-dust">Nothing here yet.</p>
      ) : (
        <ol className="relative m-0 flex list-none flex-col gap-4 p-0">
          {notes.map((note, index) => (
            <SkyNote
              key={note.id}
              note={note}
              index={index}
              selected={selected === note.id}
              onSelect={onSelect}
              now={now}
            />
          ))}
        </ol>
      )}
    </section>
  );
};

const LANTERN_SIZE: Record<WaterZone, number> = { city: 46, water: 62, out: 62, aside: 46 };

/** Un farolillo en el agua, junto a su juego, su titular, su frase y cómo acabó. */
const WaterCall = ({
  call,
  zone,
  index,
  now,
}: {
  call: NotebookCall;
  zone: WaterZone;
  index: number;
  now: Date;
}): React.JSX.Element => {
  const navigate = useNavigate();
  const resolve = useResolveCall();
  const remove = useRemoveCall();
  const [asking, setAsking] = useState(false);
  const last = lanternLastLine(call, now);
  const out = zone === 'out';
  const failed =
    resolve.isError ||
    (resolve.data !== undefined && (resolve.data === null || isRefusal(resolve.data))) ||
    remove.isError ||
    (remove.data !== undefined && remove.data !== true);
  const removeButton = (
    <Tip side="bottom" label="Remove this prediction: it stops counting as right or wrong">
      <button
        type="button"
        data-call-remove
        className={quietButton}
        disabled={remove.isPending}
        onClick={() => setAsking(true)}
      >
        <Trash2 size={13} aria-hidden />
        Remove
      </button>
    </Tip>
  );
  return (
    <li
      data-sky-call={call.id}
      data-zone={zone}
      className="flex w-[min(390px,100%)] min-w-0 items-end gap-4.5"
    >
      <span
        className="relative flex-none px-[9px] pt-5 pb-[30px] motion-safe:animate-[afterplay-shore-bob_5s_ease-in-out_infinite_alternate]"
        style={{ animationDelay: `${-index * 1.7}s` }}
      >
        <Lantern
          gameId={call.gameId}
          externalId={call.externalId}
          title={call.gameTitle}
          width={LANTERN_SIZE[zone]}
          light={out ? 'out' : 'lit'}
          className={cn(out && 'rotate-8')}
        />
        {/* Su reflejo en el agua. */}
        {!out && (
          <span
            aria-hidden
            className="absolute inset-x-3.5 bottom-0 h-6 bg-[linear-gradient(rgb(255_190_110/0.5),transparent)] blur-[3px]"
          />
        )}
      </span>
      <div className="min-w-0 pb-6">
        {call.gameId ? (
          <Link
            to={`/games/${call.gameId}`}
            className={cn(
              'text-small text-dust hover:text-bone [overflow-wrap:anywhere]',
              focusRing,
            )}
          >
            {call.gameTitle}
          </Link>
        ) : (
          <p className="m-0 text-small text-dust [overflow-wrap:anywhere]">{call.gameTitle}</p>
        )}
        <h4 className="m-0 mt-px mb-1 font-display text-[25px] leading-none font-bold tracking-[0.2px] text-bone">
          {VERDICT_HEADLINES[call.stance]}
        </h4>
        <p className="m-0 text-[14.5px] leading-[21px] text-bone/92 [overflow-wrap:anywhere]">
          {call.statement}
        </p>
        <p data-call-last className="m-0 mt-1.5 text-small text-dust [overflow-wrap:anywhere]">
          {last.lead && (
            <span className={last.tone === 'right' ? 'text-success' : 'text-[#ff8f89]'}>
              {last.lead}
            </span>
          )}
          {last.lead ? ' ' : ''}
          {last.rest}
        </p>
        {(zone === 'water' || zone === 'aside') && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              data-call-verdict="right"
              className={miniButton}
              disabled={resolve.isPending}
              onClick={() => resolve.mutate({ id: call.id, resolution: 'right' })}
            >
              It was right
            </button>
            <button
              type="button"
              data-call-verdict="wrong"
              className={miniButton}
              disabled={resolve.isPending}
              onClick={() => resolve.mutate({ id: call.id, resolution: 'wrong' })}
            >
              It was wrong
            </button>
            {removeButton}
          </div>
        )}
        {(zone === 'city' || out) && (
          // La persona tiene la última palabra: cambiar el veredicto, y retirar el suyo.
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {out && canTellWhy(call) && (
              <button
                type="button"
                className={miniButton}
                onClick={(event) => {
                  // El botón se queda inerte al inclinar la escena: que no se lleve el foco
                  // que la orilla da a la caja elegida.
                  event.currentTarget.blur();
                  void navigate(`/talk?pick=${encodeURIComponent(tellWhyKey(call))}`);
                }}
              >
                Tell it why
              </button>
            )}
            <Tip
              side="bottom"
              label={
                out
                  ? 'Change the verdict: the lantern relights and reaches the city'
                  : 'Change the verdict: the lantern goes out'
              }
            >
              <button
                type="button"
                data-call-verdict={out ? 'right' : 'wrong'}
                className={quietButton}
                disabled={resolve.isPending}
                onClick={() => resolve.mutate({ id: call.id, resolution: out ? 'right' : 'wrong' })}
              >
                <ArrowLeftRight size={13} aria-hidden />
                {out ? 'It was right' : 'It was wrong'}
              </button>
            </Tip>
            {call.resolvedBy === 'user' && (
              <Tip
                side="bottom"
                label="Take your verdict back: the lantern floats on the water again, open"
              >
                <button
                  type="button"
                  data-call-verdict="open"
                  className={quietButton}
                  disabled={resolve.isPending}
                  onClick={() => resolve.mutate({ id: call.id, resolution: 'open' })}
                >
                  <Undo2 size={13} aria-hidden />
                  Take it back
                </button>
              </Tip>
            )}
            {removeButton}
          </div>
        )}
        {asking && (
          <div
            role="group"
            aria-label="Remove this prediction?"
            className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-small text-phosphor-hi"
          >
            <span>Remove this prediction? It won&apos;t count as right or wrong anymore.</span>
            <button
              type="button"
              data-call-remove-confirm
              className={miniButton}
              disabled={remove.isPending}
              onClick={() => remove.mutate(call.id, { onSuccess: () => setAsking(false) })}
            >
              Remove
            </button>
            <button type="button" className={miniButton} onClick={() => setAsking(false)}>
              Keep
            </button>
          </div>
        )}
        <SaveError shown={failed} />
      </div>
    </li>
  );
};

/** La orilla: el borde blando del agua y la línea clara donde toca la arena. */
const Shoreline = ({ className }: { className?: string }): React.JSX.Element => (
  <svg
    aria-hidden
    viewBox="0 0 1200 24"
    preserveAspectRatio="none"
    className={cn('pointer-events-none absolute left-0 block h-[22px] w-full', className)}
  >
    <path d="M0 14C80 4 160 20 260 11S420 2 540 12s220 10 340-2 220-6 320 3v11H0z" fill="#0d0f10" />
    <path
      d="M0 14C80 4 160 20 260 11S420 2 540 12s220 10 340-2 220-6 320 3"
      fill="none"
      stroke="rgb(200 220 255 / 0.3)"
      strokeWidth="1"
      vectorEffect="non-scaling-stroke"
    />
  </svg>
);

export const Notebook = ({
  shown = true,
  backTo = '/talk',
}: {
  /** La escena mira al cielo (TalkStage). */
  shown?: boolean;
  /** La charla de la orilla, para volver a ella. */
  backTo?: string;
}): React.JSX.Element => {
  const { data: settings } = useTalkSettings();
  const enabled = settings?.enabled === true;
  const { data } = useNotebook(enabled);
  useCallChecks(enabled && shown);
  const reduced = useReducedMotion();
  const location = useLocation();
  const [writing, setWriting] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  // Las fechas relativas de las notas: día de juego, cambia a las 06:00 con el cuaderno abierto.
  const dayNow = useDayNow('play');
  const now = useMemo(() => new Date(dayNow), [dayNow]);
  const scroller = useRef<HTMLDivElement | null>(null);
  const sea = useRef<HTMLElement | null>(null);
  const [width, setWidth] = useState(0);
  const [waterBelow, setWaterBelow] = useState(true);
  const view = data && !isRefusal(data) ? data : EMPTY;
  const stars = (skyField ??= skyStars());
  // La ciudad del horizonte no lleva farolillos encima: sus sitios no hacen falta.
  const onPlaces = useCallback(() => {}, []);

  // El ancho de la página (la ciudad del horizonte se coloca con él).
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return undefined;
    const measure = (): void => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // La pestaña de abajo: mientras el agua queda por debajo de la vista.
  useEffect(() => {
    const element = scroller.current;
    const water = sea.current;
    if (!element || !water) return undefined;
    const check = (): void => {
      const top = water.getBoundingClientRect().top - element.getBoundingClientRect().top;
      setWaterBelow(top > element.clientHeight - 160);
    };
    check();
    element.addEventListener('scroll', check, { passive: true });
    const observer = new ResizeObserver(check);
    observer.observe(element);
    return () => {
      element.removeEventListener('scroll', check);
      observer.disconnect();
    };
  }, []);

  const toWater = useCallback(
    (smooth: boolean): void => {
      const element = scroller.current;
      const water = sea.current;
      if (!element || !water) return;
      element.scrollTo({
        top: water.offsetTop - 60,
        behavior: smooth && !reduced ? 'smooth' : 'auto',
      });
    },
    [reduced],
  );

  // `#note-<id>`: esa nota, elegida y a la vista. `#water`: el agua.
  const hash = location.hash;
  const notesReady = data !== undefined;
  const hashNote = hash.startsWith('#note-') ? hash.slice('#note-'.length) : null;
  const [hashTaken, setHashTaken] = useState<string | null>(null);
  if (shown && hashNote && hashTaken !== hashNote) {
    setHashTaken(hashNote);
    setSelected(hashNote);
  } else if (!hashNote && hashTaken !== null) {
    setHashTaken(null);
  }
  useEffect(() => {
    if (!shown || !notesReady) return;
    if (hash === '#water') {
      toWater(false);
      return;
    }
    if (!hashNote) return;
    document.getElementById(`note-${hashNote}`)?.scrollIntoView({ block: 'center' });
  }, [hash, hashNote, shown, notesReady, toWater]);

  if (settings && !enabled) return <Navigate to="/home" replace />;

  const count = view.notes.length;
  const zones = waterZones(view.calls);
  const select = (id: string): void => setSelected((current) => (current === id ? null : id));

  return (
    <div data-testid="notebook-page" className="relative h-full">
      <div
        ref={scroller}
        className="h-full overflow-x-hidden overflow-y-auto bg-[#04070d] [&::-webkit-scrollbar-thumb]:bg-bone/6 hover:[&::-webkit-scrollbar-thumb]:bg-bone/16"
      >
        {/* Un solo cielo, del alto de la página al horizonte: el degradado se
            mide desde el agua hacia arriba (noche arriba, el crepúsculo solo
            en los ~150 px sobre el horizonte), sea cual sea el largo de la
            página; la nebulosa y las estrellas van encima, sin fondo propio. */}
        <div
          className="relative isolate overflow-hidden"
          style={{ '--water': `${HORIZON_WATER}px` } as React.CSSProperties}
        >
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-1 bg-[linear-gradient(0deg,#0b1424_0,#0b1424_var(--water),#4a344b_var(--water),#2c2a49_calc(var(--water)+45px),#15213a_calc(var(--water)+150px),#0a1322_calc(var(--water)+560px),#04070d_calc(var(--water)+980px),#04070d_100%)]"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 bottom-(--water) -z-1 bg-[radial-gradient(60%_420px_at_28%_300px,rgb(80_100_190/0.16),transparent_70%),radial-gradient(48%_380px_at_80%_620px,rgb(120_90_170/0.12),transparent_70%)]"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 bottom-(--water) -z-1 overflow-hidden [mask-image:linear-gradient(0deg,transparent,#000_220px)]"
          >
            {/* El campo mide 1500 px: en una página más alta, se repite. */}
            {[0, 1, 2].map((tile) => (
              <i
                key={tile}
                className="absolute left-0 size-px rounded-full"
                style={{ top: tile * SKY_FIELD.height, boxShadow: stars }}
              />
            ))}
          </span>
          {/* El cielo. */}
          <section aria-labelledby="sky-heading" className="relative px-4 pt-5 min-[1100px]:px-8">
            <div className="relative z-2 mx-auto max-w-[1480px]">
              <Link to={backTo} className={linkBack}>
                <ChevronDown size={15} aria-hidden />
                Back to the shore
              </Link>
              <div className="mt-1 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
                <div className="min-w-0">
                  <h1
                    id="sky-heading"
                    className="m-0 font-display text-[clamp(40px,5.4vw,84px)] leading-[0.95] font-extrabold tracking-[0.3px] text-bone"
                  >
                    What it knows about you
                  </h1>
                  <p className="m-0 mt-3 max-w-[64ch] text-lead leading-[24px] text-moon/85">
                    {skySentence(count)}
                  </p>
                  <ul className="m-0 mt-3.5 flex list-none flex-wrap gap-x-5.5 gap-y-1.5 p-0 text-small text-dust">
                    <li className="flex items-center gap-2.5">
                      <Star origin="talk" brightness="bright" size={9} />
                      Rose from one of your talks
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Star origin="sessions" brightness="bright" size={9} />
                      Seen in your sessions
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Star origin="user" brightness="bright" size={9} />
                      Written by you
                    </li>
                    <li className="flex items-center gap-2.5">
                      <Star origin="talk" brightness="dim" size={9} />
                      Dim: nobody has checked it in a while
                    </li>
                  </ul>
                </div>
                {!writing && (
                  <button
                    type="button"
                    onClick={() => setWriting(true)}
                    className={cn(
                      'inline-flex h-11 flex-none items-center rounded-[10px] border border-[rgb(200_215_255/0.24)] bg-[rgb(120_150_220/0.09)] px-4 text-body font-semibold text-bone transition-colors hover:border-[rgb(200_215_255/0.55)]',
                      focusRing,
                    )}
                  >
                    Write a note yourself
                  </button>
                )}
              </div>
              {writing && <WriteNote onDone={() => setWriting(false)} />}
              <div className="mt-9 grid grid-cols-1 gap-x-[clamp(20px,3.6vw,64px)] gap-y-10 pb-24 min-[980px]:grid-cols-3">
                {NOTEBOOK_SECTIONS.map((section) => (
                  <Constellation
                    key={section}
                    section={section}
                    notes={inWrittenOrder(view.notes.filter((note) => note.section === section))}
                    selected={selected}
                    onSelect={select}
                    now={now}
                  />
                ))}
              </div>
            </div>
          </section>

          {/* El horizonte: la misma ciudad, más grande, con su reflejo. */}
          <div aria-hidden className="relative" style={{ height: HORIZON_SKY + HORIZON_WATER }}>
            {width > 0 && (
              <Suspense fallback={null}>
                <CityBand
                  width={width}
                  sky={HORIZON_SKY}
                  room={HORIZON_SKY}
                  seen={[]}
                  onPlaces={onPlaces}
                />
              </Suspense>
            )}
            <i className="absolute inset-x-0 bottom-0 h-(--water) bg-[repeating-linear-gradient(180deg,transparent_0_2px,rgb(6_10_19/0.45)_2px_3px)]" />
          </div>
        </div>

        {/* El agua: sus pronósticos. */}
        <section
          id="water"
          ref={sea}
          aria-labelledby="water-heading"
          className="relative bg-[linear-gradient(180deg,#0b1424,#060a13_70%,#070a0f)] px-4 pt-6 pb-16 min-[1100px]:px-8"
        >
          <div className="relative z-2 mx-auto max-w-[1480px]">
            <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
              <div className="min-w-0">
                <h2
                  id="water-heading"
                  className="m-0 font-display text-[clamp(34px,4vw,60px)] leading-[0.95] font-extrabold tracking-[0.3px] text-bone"
                >
                  Its calls
                </h2>
                <p className="m-0 mt-2.5 max-w-[58ch] text-[15.5px] leading-[23px] text-moon/82">
                  It keeps score against itself. Each time it says you will or won&apos;t like a
                  game, it sets a lantern on the water. The lantern reaches the city when it was
                  right, and goes out when it was wrong.
                </p>
              </div>
              {view.calls.length > 0 && (
                <dl data-call-score className="m-0 flex gap-7.5">
                  {(
                    [
                      [view.counts.right, 'reached the city', 'text-success'],
                      [view.counts.wrong, 'went out', 'text-live'],
                      [view.counts.open, 'still on the water', 'text-bone'],
                    ] as const
                  ).map(([value, label, tone]) => (
                    <div key={label} data-score={label} className="flex flex-col-reverse">
                      <dt className="text-small text-dust">{label}</dt>
                      <dd
                        className={cn(
                          'm-0 font-display text-[48px] leading-none font-extrabold tabular-nums',
                          tone,
                        )}
                      >
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
            {view.calls.length === 0 ? (
              <p className="m-0 mt-8 text-body text-dust">No calls yet.</p>
            ) : (
              zones.map(({ zone, calls }) => (
                <section
                  key={zone}
                  data-water-zone={zone}
                  className="mt-8"
                  aria-label={WATER_ZONE_TITLES[zone]}
                >
                  <h3 className="m-0 mb-3.5 text-body font-medium text-moon/75">
                    {WATER_ZONE_TITLES[zone]}
                  </h3>
                  <ul className="m-0 flex list-none flex-wrap gap-x-11 gap-y-7 p-0">
                    {calls.map((call, index) => (
                      <WaterCall key={call.id} call={call} zone={zone} index={index} now={now} />
                    ))}
                  </ul>
                </section>
              ))
            )}
          </div>
        </section>

        {/* La orilla. */}
        <footer className="relative flex flex-col items-center gap-2.5 bg-[#0d0f10] px-4 pt-8 pb-8 text-center">
          <Shoreline className="-top-[21px]" />
          <Link
            to={backTo}
            className={cn(
              'inline-flex h-11 items-center rounded-[10px] border border-phosphor/40 px-4 text-body font-semibold text-phosphor-hi transition-colors hover:border-phosphor',
              focusRing,
            )}
          >
            Back to the shore
          </Link>
          <p className="m-0 max-w-[760px] text-small text-dust">
            The notes and its calls sync to your other PCs; your talks stay on this one. Each answer
            sends the notes and the parts of your library it looked up to Claude.
          </p>
        </footer>
      </div>

      {/* Mientras el agua queda abajo: una pestaña que baja hasta ella. */}
      <button
        type="button"
        data-down-tab
        tabIndex={waterBelow ? undefined : -1}
        aria-hidden={!waterBelow || undefined}
        onClick={() => toWater(true)}
        className={cn(
          'absolute bottom-0 left-1/2 z-20 flex h-9 -translate-x-1/2 items-center gap-2 rounded-t-[12px] border border-b-0 border-[rgb(255_190_110/0.3)] bg-[rgb(8_12_22/0.86)] pr-4 pl-3 text-small font-medium whitespace-nowrap text-phosphor-hi transition-[opacity,translate] duration-300 motion-reduce:transition-none',
          focusRing,
          !waterBelow && 'pointer-events-none translate-y-full opacity-0',
        )}
      >
        <ChevronDown size={14} aria-hidden />
        Its calls are down on the water
      </button>
    </div>
  );
};

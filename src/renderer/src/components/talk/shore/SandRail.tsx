import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { NoteOrigin } from '../../../../../shared/companion';
import { focusRing, primaryButtonClass, secondaryButtonClass } from '../../shell/controls';
import {
  firstWords,
  SAND_ROWS,
  SAND_STEPS_FROM,
  sandCut,
  type OutsideGame,
  type SandDone,
  type SandPage,
  type SandStep,
} from '../sand';
import { Lantern, type LanternLight } from './Lantern';
import { actionLine } from '../actions';
import { SandCover } from './SandCover';
import { Star } from './Star';

// «ON THE SAND» (Talk «la orilla»): a la derecha de una charla, lo que ha
// traído hasta ahora, tendido en la arena (sin cajas: filetes y luz). El juego
// del que preguntas y que no tienes, como una caja en contorno con «Add to
// Plan»; los juegos que miró, con su estado en cifras; las páginas que leyó;
// lo que dejó en el cielo y en el agua; y tus preguntas como pasos a los que
// saltar. Cada grupo solo si tiene algo; los largos enseñan seis filas y un
// botón de verdad con el resto.

export type SandGameRow = {
  id: string;
  title: string;
  coverUrl: string | null;
  /** Una línea con cifras de verdad (o solo dónde está). */
  line: string;
  href: string;
  /** El juego de la charla. */
  subject: boolean;
};

export type SandKeptRow =
  | { kind: 'note'; id: string; text: string; label: string; origin: NoteOrigin }
  | { kind: 'call'; id: string; text: string; label: string; light: LanternLight };

/** La cabecera de un grupo: el nombre y, a la derecha, la cuenta o lo que hace. */
const GroupHead = ({
  title,
  aside,
}: {
  title: string;
  aside?: React.ReactNode;
}): React.JSX.Element => (
  <h3 className="m-0 flex items-baseline justify-between gap-3 text-small font-semibold text-dust">
    <span className="text-bone">{title}</span>
    {aside !== undefined && <span className="font-medium tabular-nums">{aside}</span>}
  </h3>
);

/** «Show all N»: lo que no cabe en las seis primeras filas, a la vista con un botón. */
const ShowAll = ({
  total,
  open,
  onToggle,
}: {
  total: number;
  open: boolean;
  onToggle: () => void;
}): React.JSX.Element | null =>
  total <= SAND_ROWS ? null : (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className={cn(
        'self-start rounded-xs py-1 text-small font-semibold text-tube hover:text-bone',
        focusRing,
      )}
    >
      {open ? 'Show fewer' : `Show all ${total}`}
    </button>
  );

const smallButton = 'h-[30px] px-3 text-small';

/** Las carátulas de la arena, más grandes y con su sombra de luna. */
const moonCover =
  'w-16 shadow-[12px_10px_16px_rgb(0_0_0/0.55),inset_0_0_0_1px_rgb(233_228_216/0.14)]';

export const SandRail = ({
  outside,
  games,
  pages,
  kept,
  done = [],
  steps,
  markedFrom,
  enterGames,
  timeOf,
  onAddToPlan,
  onOpenOutside,
  onStep,
  onNavigate,
  className,
  id,
  headingRef,
}: {
  /** El juego de fuera del que trata la charla (ya comprobado que no está en Afterplay). */
  /** Los juegos de fuera que trajo la charla (ya comprobado que no están en Afterplay). */
  outside: readonly OutsideGame[];
  games: readonly SandGameRow[];
  pages: readonly SandPage[];
  kept: readonly SandKeptRow[];
  /** Lo que hizo en Afterplay (y los estados que aceptaste), con lo deshecho apagado. */
  done?: readonly SandDone[];
  steps: readonly SandStep[];
  /** La respuesta cuyas páginas se marcan un momento (su chip se pulsó). */
  markedFrom: string | null;
  /** Lo que llega mientras contesta entra con un fundido corto. */
  enterGames: boolean;
  timeOf: (date: Date) => string;
  onAddToPlan: (game: OutsideGame) => void;
  /** Su ficha corta, sin salir de la charla (solo los que tienen id de catálogo). */
  onOpenOutside: (game: OutsideGame) => void;
  onStep: (messageId: string) => void;
  /** Un enlace interno se pulsó (en el cajón, lo cierra). */
  onNavigate?: () => void;
  className?: string;
  id?: string;
  headingRef?: React.Ref<HTMLHeadingElement>;
}): React.JSX.Element => {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const toggle = (group: string): void =>
    setOpen((current) => ({ ...current, [group]: !current[group] }));
  const cut = <T,>(group: string, rows: readonly T[]): readonly T[] =>
    sandCut(rows, open[group] === true, group === 'steps' ? 'end' : 'start');

  // Los juegos que ya estaban no repiten la entrada; los nuevos, sí (en vivo).
  const [known, setKnown] = useState<ReadonlySet<string>>(() => new Set(games.map((g) => g.id)));
  const fresh = games.filter((game) => !known.has(game.id)).map((game) => game.id);
  if (fresh.length > 0 && !enterGames) setKnown(new Set([...known, ...fresh]));

  return (
    <aside
      id={id}
      aria-label="On the sand"
      data-sand
      className={cn(
        // Tendido en la arena, con una sombra de noche detrás para que se lea.
        'my-3 flex min-h-0 flex-col gap-[18px] overflow-y-auto rounded-[12px] bg-[linear-gradient(180deg,rgb(9_15_26/0.6),rgb(9_15_26/0.32))] px-4 pt-4 pb-4',
        '[&::-webkit-scrollbar-thumb]:bg-bone/5 hover:[&::-webkit-scrollbar-thumb]:bg-bone/16 [&::-webkit-scrollbar-thumb:hover]:bg-bone/26',
        className,
      )}
    >
      <div>
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="m-0 font-display text-[26px] leading-[26px] font-extrabold tracking-[0.3px] text-bone outline-hidden [text-shadow:0_2px_12px_#000]"
        >
          On the sand
        </h2>
        <p className="m-0 mt-1 text-small text-dust">What this talk has brought in so far.</p>
      </div>

      {outside.length > 0 && (
        <section data-sand-group="outside" className="flex flex-col gap-2.5">
          <GroupHead title="Not in Afterplay yet" aside={outside.length} />
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {cut('outside', outside).map((game) => (
              <li
                key={game.key}
                data-sand-outside={game.igdbId === null ? game.title : `igdb:${game.igdbId}`}
                className="grid grid-cols-[64px_minmax(0,1fr)] items-end gap-3.5"
              >
                <SandCover
                  coverUrl={game.coverUrl}
                  title={game.title}
                  outside
                  className={moonCover}
                />
                <div className="flex min-w-0 flex-col">
                  {game.igdbId !== null ? (
                    <button
                      type="button"
                      data-sand-outside-open
                      onClick={() => onOpenOutside(game)}
                      className={cn(
                        'self-start rounded-xs text-left font-display text-[19px] leading-[20px] font-bold text-bone underline decoration-bone/25 underline-offset-[3px] [overflow-wrap:anywhere] hover:decoration-bone/70',
                        focusRing,
                      )}
                    >
                      {game.title}
                    </button>
                  ) : (
                    <p className="m-0 font-display text-[19px] leading-[20px] font-bold text-bone [overflow-wrap:anywhere]">
                      {game.title}
                    </p>
                  )}
                  <p className="m-0 text-small text-dust">
                    {[game.year, game.genres.slice(0, 2).join(', ')].filter(Boolean).join(' · ') ||
                      'Not in your library or your Plan.'}
                  </p>
                  <button
                    type="button"
                    data-sand-add
                    onClick={() => onAddToPlan(game)}
                    className={cn(primaryButtonClass, smallButton, 'mt-1.5 self-start')}
                  >
                    Add to Plan
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <ShowAll
            total={outside.length}
            open={open.outside === true}
            onToggle={() => toggle('outside')}
          />
        </section>
      )}

      {games.length > 0 && (
        <section data-sand-group="games" className="flex flex-col gap-2.5">
          <GroupHead title="Games it looked at" aside={games.length} />
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {cut('games', games).map((game) => (
              <li
                key={game.id}
                data-sand-game={game.id}
                className={cn(
                  'grid grid-cols-[64px_minmax(0,1fr)] items-end gap-3.5',
                  enterGames &&
                    !known.has(game.id) &&
                    'transition-[opacity,translate] duration-300 ease-out starting:translate-x-2 starting:opacity-0 motion-reduce:transition-none motion-reduce:starting:translate-x-0',
                )}
              >
                <SandCover coverUrl={game.coverUrl} title={game.title} className={moonCover} />
                <div className="flex min-w-0 flex-col">
                  <p className="m-0 font-display text-[19px] leading-[20px] font-bold text-bone [overflow-wrap:anywhere]">
                    {game.title}
                  </p>
                  {game.subject && (
                    <p className="m-0 text-small font-medium text-phosphor-hi">
                      What this talk is about
                    </p>
                  )}
                  <p data-sand-line className="m-0 text-small text-dust">
                    {game.line}
                  </p>
                  <Link
                    to={game.href}
                    onClick={onNavigate}
                    aria-label={`Open ${game.title}`}
                    className={cn(secondaryButtonClass, smallButton, 'mt-1.5 self-start')}
                  >
                    Open
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          <ShowAll
            total={games.length}
            open={open.games === true}
            onToggle={() => toggle('games')}
          />
        </section>
      )}

      {pages.length > 0 && (
        <section data-sand-group="pages" className="flex scroll-mt-4 flex-col gap-1.5">
          <GroupHead title="Pages it read" aside={pages.length} />
          <ul className="m-0 flex list-none flex-col p-0">
            {cut('pages', pages).map((page) => {
              const marked = markedFrom !== null && page.from.includes(markedFrom);
              return (
                <li key={page.url} className="border-t border-line first:border-t-0">
                  <a
                    href={page.url}
                    target="_blank"
                    rel="noreferrer"
                    data-sand-page={page.url}
                    data-marked={marked || undefined}
                    className={cn(
                      '-mx-2 grid grid-cols-[minmax(0,128px)_minmax(0,1fr)] gap-x-2.5 rounded-sm px-2 py-1.5 text-[13.5px] leading-[18px] text-bone/90 transition-[background-color,color] duration-500 ease-out hover:text-bone motion-reduce:transition-none',
                      marked && 'bg-phosphor/12 duration-150',
                      !page.detail && 'grid-cols-1',
                      focusRing,
                    )}
                  >
                    {/* El sitio baja de línea por sus puntos, no a mitad de palabra (TLK-H17). */}
                    <span data-sand-site className="text-tube break-words">
                      <ArrowUpRight
                        aria-hidden
                        size={12}
                        className="mr-1 inline-block align-[-1px] text-tube"
                      />
                      {page.site.split('.').map((part, index) => (
                        <Fragment key={index}>
                          {index > 0 && (
                            <>
                              .<wbr />
                            </>
                          )}
                          {part}
                        </Fragment>
                      ))}
                    </span>
                    {page.detail && <span className="[overflow-wrap:anywhere]">{page.detail}</span>}
                  </a>
                </li>
              );
            })}
          </ul>
          <ShowAll
            total={pages.length}
            open={open.pages === true}
            onToggle={() => toggle('pages')}
          />
        </section>
      )}

      {kept.length > 0 && (
        <section data-sand-group="kept" className="flex flex-col gap-2.5">
          <GroupHead title="Kept from this talk" aside={kept.length} />
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {cut('kept', kept).map((item) => (
              <li key={`${item.kind}:${item.id}`}>
                <Link
                  to={
                    item.kind === 'note' ? `/talk/notebook#note-${item.id}` : '/talk/notebook#water'
                  }
                  onClick={onNavigate}
                  data-sand-kept={item.kind}
                  className={cn(
                    '-mx-2 grid grid-cols-[22px_minmax(0,1fr)] items-start gap-2.5 rounded-sm px-2 py-1 transition-colors duration-150 hover:bg-bone/4',
                    focusRing,
                  )}
                >
                  <span className="grid h-[22px] place-items-center">
                    {item.kind === 'note' ? (
                      <Star origin={item.origin} brightness="bright" size={10} />
                    ) : (
                      <Lantern gameId={null} title="" width={12} light={item.light} />
                    )}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="text-micro text-dust">{item.label}</span>
                    <span className="text-[14px] leading-[19px] text-bone italic [overflow-wrap:anywhere]">
                      {item.text}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <ShowAll total={kept.length} open={open.kept === true} onToggle={() => toggle('kept')} />
        </section>
      )}

      {done.length > 0 && (
        <section data-sand-group="done" className="flex flex-col gap-1.5">
          <GroupHead title="Done in this talk" aside={done.length} />
          <ul className="m-0 flex list-none flex-col p-0">
            {cut('done', done).map((item, index) => {
              const undone = item.action.state === 'undone';
              return (
                <li
                  key={`${item.messageId}:${index}`}
                  className="border-t border-line first:border-t-0"
                >
                  <button
                    type="button"
                    data-sand-done={item.action.kind}
                    data-action-state={item.action.state}
                    onClick={() => onStep(item.messageId)}
                    className={cn(
                      '-mx-2 grid w-[calc(100%+16px)] grid-cols-[minmax(0,1fr)_auto] items-start gap-2.5 rounded-sm px-2 py-1.5 text-left text-[13.5px] leading-[18px] transition-colors duration-150 hover:bg-bone/4',
                      undone ? 'text-dust' : 'text-bone/90',
                      focusRing,
                    )}
                  >
                    <span
                      className={cn(
                        '[overflow-wrap:anywhere]',
                        undone && 'line-through decoration-dust/60',
                      )}
                    >
                      {actionLine(item.action)}
                    </span>
                    {undone && <span className="text-micro">Undone</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <ShowAll total={done.length} open={open.done === true} onToggle={() => toggle('done')} />
        </section>
      )}

      {steps.length >= SAND_STEPS_FROM && (
        <section data-sand-group="steps" className="mt-auto flex flex-col gap-1.5 pt-2">
          <GroupHead title="Your steps" aside="jump to a question" />
          {/* Se ven las seis últimas; las de antes salen encima. */}
          <ShowAll
            total={steps.length}
            open={open.steps === true}
            onToggle={() => toggle('steps')}
          />
          <ol className="m-0 flex list-none flex-col p-0">
            {cut('steps', steps).map((step, index) => (
              <li key={step.id}>
                <button
                  type="button"
                  data-sand-step={step.id}
                  onClick={() => onStep(step.id)}
                  className={cn(
                    '-mx-2 grid w-[calc(100%+16px)] grid-cols-[18px_minmax(0,1fr)_auto] items-start gap-2.5 rounded-sm px-2 py-1.5 text-left text-[13.5px] leading-[18px] text-dust transition-colors duration-150 hover:text-bone',
                    focusRing,
                  )}
                >
                  {/* Una pisada: un óvalo inclinado, alternando el pie. */}
                  <span
                    aria-hidden
                    className={cn(
                      'mt-1 ml-1 block h-[9px] w-[6px] rounded-full bg-current opacity-70',
                      index % 2 === 0 ? 'rotate-[18deg]' : 'translate-x-[5px] -rotate-[18deg]',
                    )}
                  />
                  <span className="[overflow-wrap:anywhere]">{firstWords(step.text)}</span>
                  <time dateTime={step.at.toISOString()} className="text-micro tabular-nums">
                    {timeOf(step.at)}
                  </time>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}
    </aside>
  );
};

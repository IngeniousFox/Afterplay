import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { NOTEBOOK_SECTIONS, type NotebookView } from '../../../../../shared/companion';
import { moonLitPath, moonPhase, mulberry32 } from '../../../../../shared/domain/home/sky';
import { focusRing } from '../../shell/controls';
import { Tip, TipBody } from '../../ui/tip';
import { SECTION_TITLES, VERDICT_HEADLINES } from '../words';
import type { CityPlace } from './CityBand';
import { Lantern } from './Lantern';
import { useShoreFx } from './shoreFx';
import { Star } from './Star';
import { notesCount, placeStars, starBrightness, starStaleLine } from './stars';
import {
  callsLine,
  lanternStateLine,
  lanternTagLine,
  placeLanterns,
  taggedLanterns,
} from './water';

// LA VISTA AL OTRO LADO DEL AGUA (Talk «la orilla»): la franja
// de arriba de la escena. El cielo medido desde el horizonte, estrellas fijas
// (las mismas cada noche), la luna de esta noche y su camino en el agua, una
// estrella fugaz de vez en cuando; la misma ciudad que Home (CityBand, que
// llega aparte) con su reflejo; sus notas como estrellas en tres
// constelaciones; sus pronósticos como farolillos en el agua; la pestaña de
// «Look up» colgando de arriba, la línea de sus pronósticos abajo a la
// izquierda y la orilla. Todo va anclado al horizonte: al encogerse la franja,
// el cielo solo se recorta.

const CityBand = lazy(() => import('./CityBand'));

/** El agua: los 88 px de abajo. */
export const WATER_PX = 88;

/** Las estrellas fijas: un campo de tamaño fijo que la franja recorta. */
const STAR_FIELD = { width: 2600, height: 420 } as const;
let starField: string | null = null;
const starsOf = (): string => {
  const random = mulberry32(4242);
  const out: string[] = [];
  const count = Math.round((STAR_FIELD.width * STAR_FIELD.height) / 2600);
  for (let index = 0; index < count; index++) {
    const x = Math.round(random() * STAR_FIELD.width);
    const y = Math.round(random() * STAR_FIELD.height);
    const spread = random() < 0.12 ? 0.5 : 0;
    out.push(
      `${x}px ${y}px 0 ${spread}px rgb(226 234 255 / ${(0.12 + random() * 0.45).toFixed(2)})`,
    );
  }
  return out.join(',');
};

export const Panorama = ({
  view,
  held,
  born,
  lit,
  seen,
  opening,
  width,
  sky,
  room,
  cityOn,
  now,
}: {
  view: NotebookView;
  /** Notas y pronósticos de la respuesta en vivo que aún no han subido ni bajado al agua. */
  held: ReadonlySet<string>;
  /** Los que acaban de llegar (nacen, o se reavivan, a la vista). */
  born: ReadonlySet<string>;
  /** Las notas que está leyendo la respuesta en vivo. */
  lit: ReadonlySet<string>;
  /** Los juegos que mira la respuesta en vivo (sus edificios se encienden). */
  seen: readonly string[];
  opening: boolean;
  width: number;
  /** El cielo con una charla abierta (la ciudad y las estrellas se miden con él). */
  sky: number;
  /** El cielo de la apertura, más alto. */
  room: number;
  /** Ya se puede traer la ciudad (con el renderer ocioso). */
  cityOn: boolean;
  now: Date;
}): React.JSX.Element => {
  const fx = useShoreFx();
  const stars = (starField ??= starsOf());
  const moon = useMemo(() => moonPhase(now.getTime()), [now]);
  const [places, setPlaces] = useState<ReadonlyMap<string, CityPlace>>(new Map());
  const onPlaces = useCallback((next: ReadonlyMap<string, CityPlace>) => setPlaces(next), []);

  const notes = view.notes.filter((note) => !held.has(note.id) || born.has(note.id));
  const shownNotes = notes.length;
  const constellations = useMemo(() => placeStars(view.notes), [view.notes]);
  const lanterns = useMemo(
    () =>
      placeLanterns(view.calls, (gameId) => {
        const place = places.get(gameId);
        return place && width > 0 ? (place.x / width) * 100 : null;
      }),
    [view.calls, places, width],
  );
  const tagged = useMemo(() => taggedLanterns(lanterns, 28, 2), [lanterns]);
  const heldOpen = view.calls.filter(
    (call) => held.has(call.id) && !born.has(call.id) && call.resolution === 'open',
  ).length;
  const line = callsLine({ ...view.counts, open: Math.max(0, view.counts.open - heldOpen) });

  return (
    <div
      data-panorama
      className={cn(
        'relative z-2 flex-none overflow-hidden transition-[height] duration-700 ease-[cubic-bezier(.3,.7,.2,1)] motion-reduce:transition-none',
        // El agua (de la orilla al horizonte) y el cielo, con el rubor de la ciudad en el horizonte.
        'bg-[linear-gradient(0deg,#0c1530_0,#101a38_50px,#2a2550_88px,#a0565c_88px,#5a3566_104px,#2a2656_140px,#141b40_200px,#0a1128_270px,#070d1e_360px)]',
      )}
      style={
        {
          height: (opening ? room : sky) + WATER_PX,
          '--water': `${WATER_PX}px`,
        } as React.CSSProperties
      }
    >
      {/* El cielo de esta noche, anclado al horizonte. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-(--water) h-[420px] overflow-hidden [mask-image:linear-gradient(0deg,transparent_10px,#000_60px)]">
        <i className="absolute top-0 left-0 size-px rounded-full" style={{ boxShadow: stars }} />
      </div>
      <i
        aria-hidden
        className="pointer-events-none absolute left-[61%] h-px w-[74px] -rotate-28 bg-[linear-gradient(90deg,#dfe9ff,transparent)] opacity-0 motion-safe:animate-[afterplay-shore-fall_19s_linear_5s_infinite]"
        style={{ bottom: WATER_PX + sky - 26 }}
      />
      <svg
        aria-hidden
        data-moon={moon.phase.toFixed(2)}
        viewBox="0 0 34 34"
        className="pointer-events-none absolute left-[7%] size-[30px] drop-shadow-[0_0_14px_rgb(214_226_255/0.6)]"
        style={{ bottom: WATER_PX + sky - 62 }}
      >
        <circle cx="17" cy="17" r="14" fill="#1b2640" />
        <path d={moonLitPath(moon)} fill="#e8eeff" />
      </svg>
      {/* El resplandor de la ciudad en el aire. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-(--water) bg-[radial-gradient(46%_70%_at_72%_100%,rgb(255_170_110/0.2),transparent_70%),radial-gradient(34%_50%_at_40%_100%,rgb(150_140_220/0.12),transparent_70%)]"
        style={{ height: sky }}
      />
      {cityOn && width > 0 && (
        <Suspense fallback={null}>
          <CityBand
            width={width}
            sky={sky}
            room={room}
            seen={seen}
            onPlaces={onPlaces}
            labelled={opening && width >= 1000}
          />
        </Suspense>
      )}

      {/* El agua: la luz de la luna y una ondulación. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-(--water)">
        <i className="absolute bottom-0 left-[calc(7%-8px)] h-full w-[46px] bg-[linear-gradient(180deg,rgb(214_226_255/0.24),transparent_76%)] blur-[8px]" />
        <i className="absolute inset-0 bg-[repeating-linear-gradient(180deg,transparent_0_2px,rgb(6_10_19/0.6)_2px_3px)]" />
      </div>

      {/* Mirar arriba: la pestaña que cuelga del borde (la primera parada del teclado). */}
      <Link
        to="/talk/notebook"
        data-look-up
        className={cn(
          'absolute top-0 left-1/2 z-30 flex h-9 -translate-x-1/2 items-center gap-2 rounded-b-[12px] border border-t-0 border-[rgb(200_215_255/0.16)] bg-[rgb(8_12_22/0.78)] pr-3.5 pl-2.5 text-small font-medium whitespace-nowrap text-moon transition-colors duration-150 hover:border-[rgb(200_215_255/0.4)] hover:text-white',
          focusRing,
        )}
      >
        <ChevronUp size={15} aria-hidden />
        Look up
        <span data-notes-count className="font-normal text-moon/75 max-[1099px]:sr-only">
          {notesCount(shownNotes)}
        </span>
      </Link>

      {/* Sus notas: tres constelaciones sobre la ciudad. */}
      <div
        data-constellations
        className="absolute inset-x-0 bottom-(--water) z-10"
        style={{ height: sky }}
      >
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 size-full overflow-visible"
        >
          {NOTEBOOK_SECTIONS.flatMap((section) =>
            constellations[section].slice(1).map((star, index) => {
              const from = constellations[section][index]!;
              const hidden =
                (held.has(star.note.id) && !born.has(star.note.id)) ||
                (held.has(from.note.id) && !born.has(from.note.id));
              return (
                <line
                  key={star.note.id}
                  x1={`${from.spot.x}%`}
                  y1={`${from.spot.y}%`}
                  x2={`${star.spot.x}%`}
                  y2={`${star.spot.y}%`}
                  stroke="rgb(200 215 255 / 0.28)"
                  strokeWidth="1"
                  className="transition-opacity duration-1000"
                  style={{ opacity: hidden ? 0 : 1 }}
                />
              );
            }),
          )}
        </svg>
        {NOTEBOOK_SECTIONS.flatMap((section) =>
          constellations[section].map(({ note, spot }) => {
            const waiting = held.has(note.id) && !born.has(note.id);
            const stale = starStaleLine(note, now);
            return (
              <Tip
                key={note.id}
                side="bottom"
                className="max-w-[300px]"
                label={
                  <TipBody
                    title={<i className="font-medium">{note.text}</i>}
                    detail={`${SECTION_TITLES[section]}${stale ? `. ${stale}` : ''}`}
                  />
                }
              >
                <Link
                  to={`/talk/notebook#note-${note.id}`}
                  aria-label={`Note: ${note.text}`}
                  data-star={note.id}
                  data-star-state={
                    waiting
                      ? 'held'
                      : born.has(note.id)
                        ? 'born'
                        : lit.has(note.id)
                          ? 'lit'
                          : undefined
                  }
                  className={cn(
                    'group/star absolute -mt-[18px] -ml-[18px] grid size-9 place-items-center rounded-full',
                    focusRing,
                    waiting && 'pointer-events-none invisible',
                  )}
                  style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                >
                  <span ref={(element) => fx?.mark(`star:${note.id}`, element)} className="block">
                    <Star
                      origin={note.originKind}
                      brightness={starBrightness(note, now)}
                      lit={lit.has(note.id) || born.has(note.id)}
                      motion={born.has(note.id) ? 'born' : lit.has(note.id) ? 'flare' : null}
                      className="group-hover/star:scale-170 group-hover/star:opacity-100! group-focus-visible/star:scale-170"
                    />
                  </span>
                </Link>
              </Tip>
            );
          }),
        )}
      </div>

      {/* Sus pronósticos: farolillos en el agua. */}
      <div data-water className="absolute inset-x-0 bottom-0 z-20 h-(--water)">
        {/* En la apertura, los más cercanos llevan su rótulo a la vista (lo
            mismo que dice el farolillo con el foco, en corto). */}
        {opening &&
          width >= 1000 &&
          lanterns
            .filter(({ call }) => tagged.has(call.id) && !(held.has(call.id) && !born.has(call.id)))
            .map(({ call, x, y }) => (
              <span
                key={`tag:${call.id}`}
                aria-hidden
                data-lantern-tag={call.id}
                className={cn(
                  'pointer-events-none absolute z-1 w-max max-w-[min(300px,26vw)] -translate-y-1/2 rounded-[4px] bg-[rgb(9_15_26/0.78)] px-1.5 py-px text-[12px] leading-[16px] text-[#ffcf8a]',
                  x > 70 && '-translate-x-full',
                )}
                style={{
                  top: `${y}%`,
                  left: x > 70 ? `calc(${x}% - 22px)` : `calc(${x}% + 22px)`,
                }}
              >
                {lanternTagLine(call, now)}
              </span>
            ))}
        {lanterns.map(({ call, state, x, y, delay }) => {
          const waiting = held.has(call.id) && !born.has(call.id);
          return (
            <Tip
              key={call.id}
              side="top"
              className="max-w-[320px]"
              label={
                <TipBody
                  title={`${call.gameTitle}: ${VERDICT_HEADLINES[call.stance]}`}
                  detail={lanternStateLine(call, now)}
                />
              }
            >
              <Link
                to="/talk/notebook#water"
                aria-label={`${call.gameTitle}: ${VERDICT_HEADLINES[call.stance]}`}
                data-water-lantern={call.id}
                data-state={state}
                className={cn(
                  'group/lantern absolute -mt-[24px] -ml-[18px] grid size-9 place-items-center rounded-sm',
                  focusRing,
                  waiting && 'pointer-events-none invisible',
                )}
                style={{ left: `${x}%`, top: `${y}%` }}
              >
                <span
                  ref={(element) => fx?.mark(`lantern:${call.id}`, element)}
                  className={cn(
                    'relative block transition-[scale] duration-200 group-hover/lantern:scale-150 group-focus-visible/lantern:scale-150',
                    state === 'home' && 'scale-80',
                    state === 'out' && 'rotate-8',
                    'motion-safe:animate-[afterplay-shore-bob_4.6s_ease-in-out_infinite_alternate]',
                  )}
                  style={{ animationDelay: `${delay}s` }}
                >
                  <Lantern
                    gameId={call.gameId}
                    title={call.gameTitle}
                    width={14}
                    light={state === 'out' ? 'out' : 'lit'}
                  />
                  {/* Su luz en el agua. */}
                  {state !== 'out' && (
                    <i
                      aria-hidden
                      className="absolute inset-x-px top-[calc(100%+3px)] h-6 bg-[linear-gradient(rgb(255_190_110/0.55),transparent)] blur-[2px]"
                    />
                  )}
                </span>
              </Link>
            </Tip>
          );
        })}
      </div>

      {/* Lo que dice el agua, en una línea que lleva a ella. */}
      {line && (
        <Link
          to="/talk/notebook#water"
          data-calls-line
          className={cn(
            'absolute bottom-[14px] left-4 z-30 inline-flex min-h-9 items-center rounded-sm text-small text-moon/85 [text-shadow:0_1px_6px_#000,0_0_12px_#000] hover:text-white max-[759px]:max-w-[60%]',
            focusRing,
          )}
        >
          {line}
        </Link>
      )}

      {/* La orilla: un borde blando y una línea clara donde el agua toca la
          arena. En la apertura el agua sigue por debajo (la orilla va más abajo). */}
      <svg
        aria-hidden
        viewBox="0 0 1200 24"
        preserveAspectRatio="none"
        className={cn(
          'pointer-events-none absolute -bottom-px left-0 z-25 block h-[22px] w-full transition-opacity duration-500 ease-out motion-reduce:transition-none',
          opening && 'opacity-0',
        )}
      >
        <path
          d="M0 14C80 4 160 20 260 11S420 2 540 12s220 10 340-2 220-6 320 3v11H0z"
          fill="#3a2d1e"
        />
        <path
          d="M0 14C80 4 160 20 260 11S420 2 540 12s220 10 340-2 220-6 320 3"
          fill="none"
          stroke="rgb(217 199 160 / 0.4)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
};

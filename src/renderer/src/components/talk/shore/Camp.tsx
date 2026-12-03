import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
import type { OpeningBox } from '../desk';
import { GameBox } from '../GameBox';
import { boxHeight, captionWidth, ringSlots, type BoxSlot, type CampPlace } from './campLayout';
import { Lantern } from './Lantern';

// LAS CAJAS EN LA ARENA (Talk «la orilla»). En la apertura, el arco: hasta
// cuatro cajas de pie bajo la caja de escribir, con su pregunta y un dato
// callado debajo (que no gira con la caja); a la luz de la luna, un poco
// apagadas y frías; al pasar o con el foco, una se endereza, se levanta y coge
// su color. Coger una NO manda: da un paso adelante. Llegando desde un juego,
// su caja sola, ya elegida. Al empezar la charla las cajas se van, un momento,
// hundiéndose en la arena: lo que mira la charla va en «On the sand», a la
// derecha. Todas con la luz fría de arriba a la izquierda y una sombra de
// contacto blanda. Todo en px de pantalla desde el origen del grupo
// (campLayout.ts).

/** El viaje de las cajas: un solo movimiento. */
const travel =
  'transition-[left,bottom,width,opacity,translate] duration-700 ease-[cubic-bezier(.3,.7,.2,1)] motion-reduce:transition-none';

/** La luna, fría, desde arriba a la izquierda. */
const Moonlit = (): React.JSX.Element => (
  <span
    aria-hidden
    className="absolute inset-0 bg-[linear-gradient(160deg,rgb(150_180_255/0.3),transparent_55%)] mix-blend-screen"
  />
);

/** La sombra de contacto con la arena. */
const Contact = (): React.JSX.Element => (
  <span
    aria-hidden
    className="absolute inset-x-[4%] -bottom-2 -z-1 h-4 rounded-[50%] bg-black/75 blur-[6px]"
  />
);

// La sombra de luna: la luna está arriba a la izquierda, la sombra cae a la derecha.
const boxShadow =
  'rounded-[2px_4px_4px_2px] shadow-[18px_14px_22px_rgb(0_0_0/0.55),0_0_0_1px_rgb(0_0_0/0.5),inset_0_0_0_1px_rgb(255_255_255/0.12)]';

type RingBox = Extract<OpeningBox, { kind: 'game' }>;

type CampBox =
  | { kind: 'ring'; box: RingBox; slot: BoxSlot; picked: boolean }
  | { kind: 'subject'; gameId: string; title: string; slot: BoxSlot }
  | { kind: 'leaving'; gameId: string; title: string; slot: BoxSlot; wrongCall: boolean };

const gameOf = (item: CampBox): { gameId: string; title: string } =>
  item.kind === 'ring' ? { gameId: item.box.gameId, title: item.box.gameTitle } : item;

/** El dato callado de una caja del arco (la de un fallo dice cuándo se apagó). */
const ringFact = (box: RingBox): string => {
  const call = box.wrongCall;
  if (!call) return box.fact;
  const at = call.resolvedAt ?? call.madeAt;
  return `Went out on ${at.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
};

export const Camp = ({
  place,
  mode,
  ring,
  pickedKey,
  onPick,
  subject,
}: {
  place: CampPlace;
  mode: 'opening' | 'talk';
  /** Las cajas del arco (solo juegos, cuatro como mucho). */
  ring: readonly RingBox[];
  pickedKey: string | null;
  onPick: (box: OpeningBox) => void;
  /** El juego de la ficha desde la que se llegó (la caja sola de la apertura). */
  subject: { gameId: string; title: string } | null;
}): React.JSX.Element => {
  const { scale } = place;

  // Las cajas de la apertura se van al empezar la charla (un momento), la
  // elegida también: en una charla, lo suyo está en la arena de la derecha.
  const [leaving, setLeaving] = useState<readonly CampBox[] | null>(null);
  const [seenMode, setSeenMode] = useState(mode);
  if (seenMode !== mode) {
    setSeenMode(mode);
    const standing =
      ring.length > 0
        ? ring.slice(0, 4).map((box) => ({
            gameId: box.gameId,
            title: box.gameTitle,
            wrongCall: box.wrongCall !== undefined,
          }))
        : subject
          ? [{ ...subject, wrongCall: false }]
          : [];
    const slots = ringSlots(standing.length, scale);
    setLeaving(
      mode === 'talk' && standing.length > 0
        ? standing.map((box, index) => ({
            kind: 'leaving' as const,
            ...box,
            slot: slots[index] as BoxSlot,
          }))
        : null,
    );
  }
  useEffect(() => {
    if (!leaving) return undefined;
    const timer = setTimeout(() => setLeaving(null), 800);
    return () => clearTimeout(timer);
  }, [leaving]);

  const items: CampBox[] = [];
  if (mode === 'opening' && ring.length === 0 && subject) {
    // Llegando desde un juego: esa caja sola, ya elegida, delante.
    items.push({ kind: 'subject', ...subject, slot: ringSlots(1, scale)[0] as BoxSlot });
  } else if (mode === 'opening') {
    const slots = ringSlots(ring.length, scale);
    ring.slice(0, 4).forEach((box, index) => {
      items.push({
        kind: 'ring',
        box,
        slot: slots[index] as BoxSlot,
        picked: box.key === pickedKey,
      });
    });
  } else {
    items.push(...(leaving ?? []));
  }

  return (
    <div
      data-camp
      className={cn('absolute z-3 size-0', travel, place.hidden && 'hidden')}
      style={{ left: place.x, bottom: place.y }}
    >
      {items.map((item) => {
        const { slot } = item;
        const width = slot.width;
        const height = boxHeight(width);
        const picked = (item.kind === 'ring' && item.picked) || item.kind === 'subject';
        const { gameId, title } = gameOf(item);
        const caption = captionWidth(scale);
        return (
          <div
            key={`game:${gameId}`}
            data-camp-box={gameId}
            inert={item.kind === 'leaving' || undefined}
            className={cn(
              'absolute',
              travel,
              item.kind === 'ring' && 'z-2',
              item.kind === 'subject' && 'z-2',
              picked && 'z-4',
              item.kind === 'leaving' && 'pointer-events-none z-1 translate-y-11 opacity-0',
            )}
            style={{
              left: slot.x - width / 2,
              bottom: slot.y,
              width,
              // Elegida en el arco: un paso adelante, hacia quien mira. La caja
              // sola de un juego no da el paso: su borde de arriba queda donde
              // el de las cajas de dentro del arco.
              translate: picked && item.kind === 'ring' ? '0 14px' : undefined,
            }}
          >
            {item.kind === 'ring' && (
              <button
                type="button"
                data-starter={item.box.key}
                data-follow-up={item.box.wrongCall ? item.box.wrongCall.id : undefined}
                aria-pressed={item.picked}
                onClick={() => onPick(item.box)}
                className={cn(
                  'peer absolute top-0 z-1 flex flex-col items-center rounded-md text-center',
                  focusRing,
                  'focus-visible:outline-offset-4',
                )}
                style={{ left: (width - caption) / 2, width: caption, paddingTop: height + 14 }}
              >
                <span data-starter-tag className="mb-0.5 text-small text-[#ffcf8a]">
                  {item.box.tag}
                </span>
                <span className="font-display text-[18px] leading-[20px] font-bold text-balance text-bone [overflow-wrap:anywhere] [text-shadow:0_1px_8px_#000]">
                  {item.box.wrongCall ? item.box.fact : item.box.question}
                </span>
                <span
                  className={cn(
                    'mt-1 text-small [overflow-wrap:anywhere]',
                    item.picked ? 'text-phosphor-hi' : 'text-dust',
                  )}
                >
                  {item.picked ? 'Picked. Press again to put it back' : ringFact(item.box)}
                </span>
              </button>
            )}
            {item.kind === 'subject' && (
              // Llegando desde un juego: su pie, como el de una caja elegida del arco.
              <p
                data-subject-caption
                className="absolute top-full m-0 flex flex-col items-center pt-3.5 text-center"
                style={{ left: (width - caption) / 2, width: caption }}
              >
                <span className="text-[15px] leading-[19px] font-semibold text-balance text-bone [overflow-wrap:anywhere]">
                  {item.title}
                </span>
                <span className="mt-1 text-small text-phosphor-hi">Picked</span>
              </p>
            )}
            {/* La caja de pie; gira, la pregunta no. */}
            <div
              className={cn(
                'relative transition-[rotate,translate,filter,scale] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none',
                item.kind === 'ring' &&
                  !picked &&
                  'brightness-80 saturate-78 peer-hover:-translate-y-2 peer-hover:rotate-0! peer-hover:brightness-100 peer-hover:saturate-100 peer-focus-visible:-translate-y-2 peer-focus-visible:rotate-0! peer-focus-visible:brightness-100 peer-focus-visible:saturate-100',
                picked && 'scale-104 rotate-0!',
              )}
              style={{ rotate: `${slot.tilt}deg`, width, height }}
            >
              <GameBox
                gameId={gameId}
                title={title}
                print={width > 90 ? 'md' : 'sm'}
                className={cn(
                  boxShadow,
                  'w-full transition-shadow duration-300',
                  picked &&
                    'shadow-[0_22px_30px_-10px_rgb(0_0_0/0.8),0_0_0_1px_rgb(255_190_110/0.4),0_0_30px_rgb(255_190_110/0.16)]',
                )}
              >
                <Moonlit />
              </GameBox>
              <Contact />
              {((item.kind === 'ring' && item.box.wrongCall) ||
                (item.kind === 'leaving' && item.wrongCall)) && (
                <span aria-hidden className="absolute -top-4 -right-3 z-2 rotate-9">
                  <Lantern
                    gameId={gameId}
                    title={title}
                    width={Math.max(18, 26 * scale)}
                    light="out"
                  />
                </span>
              )}
              {item.kind === 'subject' && (
                <Link
                  to={`/games/${item.gameId}`}
                  aria-label={`Open ${item.title}`}
                  className={cn('absolute inset-0 z-1 rounded-[2px_4px_4px_2px]', focusRing)}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

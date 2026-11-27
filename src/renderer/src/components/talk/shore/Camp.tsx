import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
import type { OpeningBox } from '../desk';
import { GameBox } from '../GameBox';
import {
  boxHeight,
  captionWidth,
  lookedSlots,
  LOOKED_IN_CAMP,
  ringSlots,
  subjectSlot,
  type BoxSlot,
  type CampPlace,
} from './campLayout';
import { Lantern } from './Lantern';

// LAS CAJAS EN LA ARENA (Talk «la orilla»). En la apertura, el arco: hasta
// cuatro cajas de pie bajo la caja de escribir, con su pregunta y un dato
// callado debajo (que no gira con la caja); a la luz de la luna, un poco
// apagadas y frías; al pasar o con el foco, una se endereza, se levanta y coge
// su color. Coger una NO manda: da un paso adelante. En una charla, abajo a la
// derecha, un grupo suelto: la caja del juego de la charla, más grande, y las
// que miró la última respuesta, traídas una a una mientras trabaja. Todas con
// la luz fría de arriba a la izquierda y una sombra de contacto blanda en la
// arena. Sin juego ni nada mirado, solo arena. Todo en px de pantalla desde el
// origen del grupo (campLayout.ts).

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

const boxShadow =
  'rounded-[2px_4px_4px_2px] shadow-[0_14px_26px_-10px_rgb(0_0_0/0.75),0_0_0_1px_rgb(0_0_0/0.5)]';

type RingBox = Extract<OpeningBox, { kind: 'game' }>;

type CampBox =
  | { kind: 'ring'; box: RingBox; slot: BoxSlot; picked: boolean }
  | { kind: 'subject'; gameId: string; title: string; slot: BoxSlot; stepped?: boolean }
  | { kind: 'leaving'; box: RingBox; slot: BoxSlot };

const keyOf = (item: CampBox): string =>
  `game:${item.kind === 'subject' ? item.gameId : item.box.gameId}`;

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
  looked,
  animateLooked,
}: {
  place: CampPlace;
  mode: 'opening' | 'talk';
  /** Las cajas del arco (solo juegos, cuatro como mucho). */
  ring: readonly RingBox[];
  pickedKey: string | null;
  onPick: (box: OpeningBox) => void;
  /** El juego de la charla. */
  subject: { gameId: string; title: string } | null;
  /** Lo que miró la última respuesta. */
  looked: readonly { id: string; title: string }[];
  /** En vivo: lo que llega entra, una caja detrás de otra. */
  animateLooked: boolean;
}): React.JSX.Element => {
  const { scale } = place;

  // Las cajas que no se eligieron se van al empezar la charla (un momento).
  const [leaving, setLeaving] = useState<{ ring: readonly RingBox[] } | null>(null);
  const [seenMode, setSeenMode] = useState(mode);
  if (seenMode !== mode) {
    setSeenMode(mode);
    setLeaving(mode === 'talk' && ring.length > 0 ? { ring } : null);
  }
  useEffect(() => {
    if (!leaving) return undefined;
    const timer = setTimeout(() => setLeaving(null), 800);
    return () => clearTimeout(timer);
  }, [leaving]);

  const items: CampBox[] = [];
  if (mode === 'opening' && ring.length === 0 && subject) {
    // Llegando desde un juego: esa caja sola, ya elegida, delante.
    items.push({
      kind: 'subject',
      ...subject,
      slot: ringSlots(1, scale)[0] as BoxSlot,
      stepped: true,
    });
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
    if (subject) items.push({ kind: 'subject', ...subject, slot: subjectSlot(scale) });
    const gone = leaving?.ring ?? [];
    const slots = ringSlots(gone.length, scale);
    gone.slice(0, 4).forEach((box, index) => {
      if (subject && box.gameId === subject.gameId) return;
      items.push({ kind: 'leaving', box, slot: slots[index] as BoxSlot });
    });
  }

  // Lo que miró: lo nuevo entra escalonado desde lo que ya estaba.
  const shownLooked = looked.slice(0, LOOKED_IN_CAMP);
  const [track, setTrack] = useState(() => ({
    count: animateLooked ? 0 : shownLooked.length,
    base: animateLooked ? 0 : shownLooked.length,
  }));
  if (shownLooked.length !== track.count) {
    setTrack({ count: shownLooked.length, base: Math.min(track.count, shownLooked.length) });
  }
  const lookedAt = lookedSlots(scale);

  return (
    <div
      data-camp
      className={cn('absolute z-3 size-0', travel, place.hidden && 'hidden')}
      style={{ left: place.x, bottom: place.y }}
    >
      {/* Lo que miró, en un grupo suelto en la arena. */}
      {mode === 'talk' &&
        shownLooked.map((game, index) => {
          const slot = lookedAt[index] as BoxSlot;
          const fresh = animateLooked && index >= track.base;
          return (
            <span
              key={game.id}
              data-camp-looked={game.id}
              className={cn(
                'absolute block',
                slot.back ? 'z-0 brightness-75' : 'z-1',
                fresh &&
                  'motion-safe:animate-[afterplay-shore-carry_.55s_cubic-bezier(.2,.8,.2,1)_both]',
              )}
              style={
                {
                  left: slot.x - slot.width / 2,
                  bottom: slot.y,
                  width: slot.width,
                  rotate: `${slot.tilt}deg`,
                  '--side': 1,
                  animationDelay: fresh ? `${(index - track.base) * 190}ms` : undefined,
                } as React.CSSProperties
              }
            >
              <GameBox
                gameId={game.id}
                title={game.title}
                print="xs"
                className={cn(boxShadow, 'w-full')}
              >
                <Moonlit />
              </GameBox>
              <Contact />
            </span>
          );
        })}

      {items.map((item) => {
        const { slot } = item;
        const width = slot.width;
        const height = boxHeight(width);
        const picked =
          (item.kind === 'ring' && item.picked) ||
          (item.kind === 'subject' && item.stepped === true);
        const gameId = item.kind === 'subject' ? item.gameId : item.box.gameId;
        const title = item.kind === 'subject' ? item.title : item.box.gameTitle;
        const caption = captionWidth(scale);
        return (
          <div
            key={keyOf(item)}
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
                <span className="text-[15px] leading-[19px] font-semibold text-balance text-bone [overflow-wrap:anywhere]">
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
            {item.kind === 'subject' && item.stepped && (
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
              {item.kind !== 'subject' && item.box.wrongCall && (
                <span aria-hidden className="absolute -top-4 -right-3 z-2 rotate-9">
                  <Lantern
                    gameId={item.box.gameId}
                    title={item.box.gameTitle}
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

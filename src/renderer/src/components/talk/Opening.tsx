import { forwardRef } from 'react';
import { cn } from '@/lib/utils';
import type { NotebookCall } from '../../../../shared/companion';
import { TiltCover, TiltGlare } from '../fx/TiltCover';
import { focusRing } from '../shell/controls';
import type { OpeningBox } from './desk';
import { GameBox } from './GameBox';
import { StampMark } from './Stub';

// LA APERTURA DE UNA CHARLA VACÍA (fase 4): cajas sobre el escritorio. Bajo la
// lámpara, un titular corto; justo debajo, donde se escribe (lo pone Talk); y
// sobre la mesa, de pie, las cajas de los juegos de los que se puede hablar,
// cada una colocada a mano (un poco inclinada, con su sombra de contacto), con
// su pregunta y un dato callado. Un pronóstico que salió mal va primero, con
// su resguardo sellado «Wrong» grapado a la caja. El cuaderno no es una caja:
// es el propio bloc.
//
// Coger una caja NO manda nada: pasa a ser el juego de la charla (viaja a la
// cabecera) y su pregunta cae en la caja de escribir. Las cajas entran una vez,
// una detrás de otra, al mostrarse la apertura.

/** Una inclinación estable por puesto: colocadas a mano, nunca en fila de tabla. */
const BOX_TILTS = ['-rotate-[1.5deg]', 'rotate-[1.2deg]', '-rotate-[0.7deg]', 'rotate-[1.6deg]'];

// El ancho sale del sitio que hay (la fila es un contenedor): cuatro caben a
// 1280 px, crecen hasta 190 px y, desde 1800 px, hasta 230 px.
const boxWidth = 'w-[clamp(112px,21cqw,190px)] min-[1800px]:w-[clamp(112px,21cqw,230px)]';

export const OpeningHead = ({
  mode,
  gameTitle,
  gameId,
  subject = null,
  subjectRef,
}: {
  /** `boxes`: hay cajas debajo. `empty`: biblioteca vacía. `game`: llegó desde un juego. */
  mode: 'boxes' | 'empty' | 'game';
  gameTitle: string | null;
  gameId: string | null;
  /** La caja elegida en la mesa: viaja aquí, junto al titular. */
  subject?: { gameId: string; title: string } | null;
  subjectRef?: React.Ref<HTMLSpanElement>;
}): React.JSX.Element => {
  if (mode === 'game' && gameTitle) {
    return (
      <div data-opening-head className="flex items-end gap-7">
        <div className="flex-none drop-shadow-[0_18px_16px_rgb(3_6_7/0.7)]">
          <GameBox
            gameId={gameId}
            title={gameTitle}
            print="md"
            className="w-[132px] -rotate-[1.5deg] 2xl:w-[156px]"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-3 pb-1">
          <h1 className="m-0 font-display text-page font-extrabold text-balance text-bone 2xl:text-[52px] 2xl:leading-[52px]">
            Talk about {gameTitle}
          </h1>
          <p className="m-0 max-w-[520px] text-lead text-soft">
            Ask whether it is for you, or tell me how it went. I will look at what you played before
            I answer.
          </p>
        </div>
      </div>
    );
  }
  return (
    <div data-opening-head className="flex flex-col gap-3">
      {/* El sitio de la caja elegida está reservado: elegirla no mueve nada. */}
      <div className={cn('flex items-end gap-5', mode === 'boxes' && 'min-h-[86px]')}>
        {subject && (
          <span
            ref={subjectRef}
            data-subject-box={subject.gameId}
            className="block flex-none drop-shadow-[0_12px_12px_rgb(3_6_7/0.7)]"
          >
            <GameBox
              gameId={subject.gameId}
              title={subject.title}
              print="xs"
              className="w-16 -rotate-[2deg]"
            />
          </span>
        )}
        <h1 className="m-0 font-display text-page font-extrabold text-balance text-bone 2xl:text-[52px] 2xl:leading-[52px]">
          {subject
            ? `Talking about ${subject.title}`
            : mode === 'boxes'
              ? 'Which one are we talking about?'
              : 'Talk about games'}
        </h1>
      </div>
      {mode === 'empty' && (
        <p className="m-0 max-w-[620px] text-lead text-soft">
          Ask about a game, or tell me how the last one went. I look things up in your library
          before I answer, and I keep a notebook of what I learn about you.
        </p>
      )}
    </div>
  );
};

/** El resguardo de un pronóstico fallado, grapado a la esquina de la caja. */
const ClippedStub = ({ call }: { call: NotebookCall }): React.JSX.Element => (
  <span
    aria-hidden
    className="absolute -top-3 -right-4 z-1 flex rotate-[7deg] flex-col items-center rounded-[2px] bg-paper px-2 pt-3 pb-2 shadow-[0_8px_12px_-4px_rgb(3_6_7/0.8)]"
  >
    {/* La grapa. */}
    <span className="absolute -top-1.5 left-1/2 h-4 w-2.5 -translate-x-1/2 rounded-full border-2 border-[#a9b1b3] bg-transparent shadow-[0_1px_1px_rgb(0_0_0/0.4)]" />
    <StampMark call={call} size="sm" />
  </span>
);

/** El cuaderno como objeto: un bloc cerrado, con su lomo y su cuenta. */
const NotebookObject = ({ count }: { count: number }): React.JSX.Element => (
  <span
    className={cn(
      boxWidth,
      'relative block aspect-[3/4] flex-none rounded-[3px] bg-paper text-ink shadow-[0_18px_22px_-12px_rgb(3_6_7/0.95)]',
      'bg-[repeating-linear-gradient(180deg,transparent_0_19px,rgb(27_19_5/0.11)_19px_20px)] [background-position:0_34px]',
    )}
  >
    <span className="absolute inset-x-0 top-0 h-5 rounded-t-[3px] bg-[linear-gradient(180deg,#3b2d1f,#241a11)]">
      <span className="absolute inset-x-2.5 top-1/2 border-t border-dashed border-[#a8896a]/55" />
    </span>
    <span className="absolute inset-x-3.5 top-9 flex flex-col gap-1 text-left">
      <span className="font-display text-[26px] leading-[24px] font-extrabold">Its notebook</span>
      <span className="text-small font-semibold text-ink-soft">
        {count} {count === 1 ? 'entry' : 'entries'}
      </span>
    </span>
  </span>
);

export const OpeningBoxes = forwardRef<
  HTMLDivElement,
  {
    boxes: readonly OpeningBox[];
    pickedKey: string | null;
    onPick: (box: OpeningBox, cover: HTMLElement | null) => void;
    /** Ya mostradas: no vuelven a entrar. */
    entered?: boolean;
    /** Copia que se va (tras el primer envío): sin interacción, cae y se funde. */
    leaving?: boolean;
  }
>(({ boxes, pickedKey, onPick, entered = false, leaving = false }, ref) => (
  <div
    ref={ref}
    data-opening-boxes={leaving ? 'leaving' : ''}
    inert={leaving || undefined}
    aria-hidden={leaving || undefined}
    className="flex flex-wrap justify-center gap-x-[clamp(20px,4cqw,56px)] gap-y-10"
  >
    {boxes.map((box, index) => {
      const picked = box.key === pickedKey;
      return (
        <button
          key={box.key}
          type="button"
          data-starter={box.key}
          data-follow-up={box.kind === 'game' && box.wrongCall ? box.wrongCall.id : undefined}
          aria-pressed={picked}
          onClick={(event) =>
            onPick(box, event.currentTarget.querySelector<HTMLElement>('[data-box-art]'))
          }
          style={{
            animationDelay: leaving ? `${index * 40}ms` : entered ? undefined : `${index * 60}ms`,
          }}
          className={cn(
            'group/box flex w-[clamp(112px,21cqw,190px)] min-[1800px]:w-[clamp(112px,21cqw,230px)] flex-col items-start gap-3 rounded-md border-0 bg-transparent p-0 text-left',
            focusRing,
            'focus-visible:outline-offset-8',
            !entered &&
              !leaving &&
              'motion-safe:animate-in motion-safe:fill-mode-both motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-5 motion-safe:duration-320 motion-safe:ease-out',
            leaving &&
              'pointer-events-none animate-out fill-mode-forwards fade-out-0 slide-out-to-bottom-8 duration-220 ease-out motion-reduce:hidden',
          )}
        >
          <span
            data-box-cover
            className={cn(
              'relative block transition-[translate,rotate] duration-220 ease-out motion-reduce:transition-none',
              BOX_TILTS[index % BOX_TILTS.length],
              !picked &&
                'group-hover/box:-translate-y-2 group-hover/box:rotate-0 group-focus-visible/box:-translate-y-2 group-focus-visible/box:rotate-0',
            )}
          >
            {/* La sombra de contacto con la mesa. */}
            {!picked && (
              <span
                aria-hidden
                className="absolute inset-x-1 -bottom-2 h-5 rounded-[50%] bg-black/70 blur-[8px] transition-[opacity,scale] duration-220 ease-out group-hover/box:scale-x-90 group-hover/box:opacity-60"
              />
            )}
            {/* Ya viajó junto al titular: en la mesa queda su huella, y
                pulsarla la devuelve a su sitio. */}
            {picked && (
              <span
                data-box-footprint
                className="absolute inset-0 flex items-center justify-center rounded-[3px] border border-dashed border-bone/22 bg-black/18 shadow-[inset_0_3px_14px_rgb(0_0_0/0.55)] transition-[border-color,background-color] duration-150 ease-out group-hover/box:border-bone/40 group-hover/box:bg-black/10 group-focus-visible/box:border-phosphor/60"
              >
                <span className="px-2 text-center text-small font-semibold text-dust opacity-0 transition-opacity duration-150 ease-out group-hover/box:opacity-100 group-focus-visible/box:opacity-100">
                  Put it back
                </span>
              </span>
            )}
            <span data-box-art className={cn('block', picked && 'invisible')}>
              {box.kind === 'game' ? (
                <TiltCover className="rounded-[2px_4px_4px_2px]">
                  <GameBox
                    gameId={box.gameId}
                    title={box.gameTitle}
                    print="md"
                    className={cn(
                      boxWidth,
                      'transition-[filter] duration-220 ease-out group-hover/box:brightness-110 group-focus-visible/box:brightness-110',
                    )}
                  >
                    <TiltGlare />
                  </GameBox>
                </TiltCover>
              ) : (
                <NotebookObject count={box.noteCount} />
              )}
              {box.kind === 'game' && box.wrongCall && <ClippedStub call={box.wrongCall} />}
            </span>
          </span>
          <span
            className={cn(
              'flex flex-col gap-1 px-0.5 transition-opacity duration-220 ease-out',
              picked && 'opacity-45',
            )}
          >
            {box.kind === 'game' && box.wrongCall ? (
              <span className="text-lead font-semibold text-balance text-bone [overflow-wrap:anywhere]">
                {box.fact}
              </span>
            ) : (
              <>
                <span className="text-lead font-semibold text-balance text-bone [overflow-wrap:anywhere]">
                  {box.question}
                </span>
                <span className="text-small text-dust [overflow-wrap:anywhere]">{box.fact}</span>
              </>
            )}
          </span>
        </button>
      );
    })}
  </div>
));
OpeningBoxes.displayName = 'OpeningBoxes';

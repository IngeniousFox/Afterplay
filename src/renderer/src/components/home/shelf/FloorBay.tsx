import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
import type { ShelfOrder, ShelfParcel } from '../../../../../shared/domain/home/shelf';
import { EmptyLine, PieceTip, PlaceLabel } from './parts';
import type { ShelfPiece } from './piece';
import { pieceProps, zoneClass, type PieceHandlers } from './pieces';
import { ROAD_LAMPS, roadAt, roadLevels, tagAt } from './road';
import {
  aboutHours,
  atDoorSub,
  dayMonth,
  inDays,
  onOrderSub,
  ORDER_EMPTY,
  outWord,
  shortDay,
} from './words';

// LA BALDA DE ABAJO: EL CAMINO A CASA. Un corte de la casa. Fuera, la calle de
// noche, con una farola cada dos semanas: cada encargo es un paquete en la
// calzada, tan lejos de la puerta como días le faltan, y su etiqueta de papel
// (el botón) cuelga de un hilo en una fila repartida arriba, así que nunca se
// pisan aunque las fechas estén juntas. Luego la jamba de la puerta y, dentro,
// el felpudo con lo que ya llegó: cajas de cartón con su etiqueta (cuánto
// lleva fuera y tus horas) y un botón a la vista para subirla a la pila.
//
// Ancha, la calle a la izquierda y el felpudo a la derecha, junto a la pila.
// Estrecha (consulta de contenedor), la calle arriba, el umbral y el felpudo
// debajo, y la balda crece. Los nombres de los dos sitios, en el canto.

/** Lo que se sube un paquete de la calzada por cada uno que tiene debajo (px). */
const STACK_PX = 12;

/** «2026-12-26»: el día local, para `<time dateTime>`. */
const isoDay = (at: number): string => {
  const day = new Date(at);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
};

const kraft =
  'bg-[linear-gradient(90deg,transparent_7px,rgb(233_228_216/0.28)_7px_13px,transparent_13px),linear-gradient(180deg,#96794a,#6a532b)]';

// ── Fuera: la calle ─────────────────────────────────────────────────────────

/** La etiqueta de papel de un encargo: el día en grande, el título y lo que falta. */
const OrderTag = ({
  order,
  handlers,
}: {
  order: ShelfOrder;
  handlers: PieceHandlers;
}): React.JSX.Element => {
  const piece = { place: 'order', item: order } as const;
  return (
    <PieceTip piece={piece} shelf={handlers.shelf}>
      <button
        type="button"
        aria-label={`${order.title}, on order: ${dayMonth(order.releaseDay)}, ${inDays(order.daysLeft)}`}
        {...pieceProps(piece, handlers)}
        data-order-tag
        className={cn(
          'flex h-full w-full max-w-[164px] min-w-0 flex-col items-start gap-px rounded-[2px] border-0 bg-paper px-1.75 pt-1.25 pb-1.5 text-left text-ink',
          'shadow-[3px_3px_6px_rgb(0_0_0/0.5)] hover:bg-[#f4eee0]',
          focusRing,
        )}
      >
        <time
          dateTime={isoDay(order.releaseDay)}
          className="font-display text-[19px] leading-[1.1] font-extrabold tracking-[0.02em] whitespace-nowrap uppercase"
        >
          {shortDay(order.releaseDay)}
        </time>
        {/* P2-H8: tres renglones con «…»; entero en su nombre y al abrirlo. */}
        <span className="line-clamp-3 text-[12px] leading-[1.12] font-bold [overflow-wrap:anywhere]">
          {order.title}
        </span>
        <span className="text-[11.5px] leading-[1.15] whitespace-nowrap text-[#5a4d3a]">
          {inDays(order.daysLeft)}
        </span>
      </button>
    </PieceTip>
  );
};

const Road = ({
  order,
  handlers,
}: {
  order: ShelfOrder[];
  handlers: PieceHandlers;
}): React.JSX.Element => {
  const levels = roadLevels(order.map((item) => item.daysLeft));
  return (
    <div
      data-road
      className={cn(
        'relative isolate flex min-h-[158px] min-w-0 flex-col overflow-hidden',
        'bg-[linear-gradient(180deg,#0b1020,#1a1830_60%,#2a2238)]',
        // Estrecha: de lado a lado, arriba. Ancha: lo que sobra a la izquierda.
        '-mx-5.5 -mt-4.5',
        '@min-[860px]:mr-0 @min-[860px]:flex-[1_1_400px]',
      )}
    >
      {/* Arriba, la fila de etiquetas, en el orden de la calle (la más cercana
          a la derecha, la primera al tabular). */}
      <div className="relative z-3 mx-3.5 flex flex-row-reverse pt-3">
        {order.length > 0 ? (
          order.map((item) => (
            <div key={item.id} className="flex min-w-0 flex-[1_1_0] justify-center px-1">
              <OrderTag order={item} handlers={handlers} />
            </div>
          ))
        ) : (
          // «On order» son los del Plan que salen en los próximos 90 días y no
          // están en Up next (los fijados siguen en la pila, «not out yet»).
          // Vacío, se dice qué va aquí: con dos fijados saliendo en 1 y 6
          // días, «Nothing on its way.» parecía un fallo.
          <p data-order-empty className="w-full px-3 py-4 text-center text-body text-dust">
            {ORDER_EMPTY}
          </p>
        )}
      </div>

      {/* Los hilos, de cada etiqueta a su paquete. */}
      <div aria-hidden className="relative z-1 mx-3.5 min-h-10 flex-1">
        <svg
          className="absolute inset-0 h-full w-full overflow-visible"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          {order.map((item, index) => (
            <line
              key={item.id}
              x1={tagAt(index, order.length)}
              y1={0}
              x2={roadAt(item.daysLeft)}
              y2={100}
              stroke="#c9b48f"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      </div>

      {/* La calzada: farolas, paquetes y la raya; debajo, las semanas. */}
      <div
        aria-hidden
        className="relative z-2 h-[46px] flex-none bg-[linear-gradient(180deg,transparent_0_19px,#11161a_19px,#0c1012)]"
      >
        <div className="absolute inset-x-3.5 inset-y-0">
          {ROAD_LAMPS.map((lamp) => (
            <div
              key={lamp.days}
              className="absolute inset-y-0 w-0"
              style={{ left: `${roadAt(lamp.days)}%` }}
            >
              <span className="absolute bottom-[27px] -left-px h-[60px] w-0.5 bg-[#3b4350] before:absolute before:-top-1.25 before:-left-1 before:h-1.25 before:w-2.5 before:rounded-t-[5px] before:bg-[#ffd9a0] before:shadow-[0_0_14px_4px_rgb(255_190_110/0.4)]" />
              <span
                data-lamp
                className="absolute top-[25px] left-0 -translate-x-1/2 text-[11.5px] leading-none whitespace-nowrap text-dust"
              >
                {lamp.label}
              </span>
            </div>
          ))}
          {order.map((item, index) => (
            <span
              key={item.id}
              data-road-parcel
              className={cn(
                'absolute top-0 h-[17px] w-[22px] -translate-x-1/2 rounded-[1px] border border-dashed border-bone/50',
                'bg-[linear-gradient(90deg,transparent_9px,rgb(233_228_216/0.4)_9px_13px,transparent_13px),linear-gradient(#96794a,#6a532b)]',
              )}
              style={{
                left: `${roadAt(item.daysLeft)}%`,
                marginTop: `${-(levels[index] ?? 0) * STACK_PX}px`,
              }}
            />
          ))}
        </div>
        <span className="absolute inset-x-0 top-[19px] h-0.5 bg-[repeating-linear-gradient(90deg,rgb(233_228_216/0.3)_0_14px,transparent_14px_26px)]" />
      </div>
    </div>
  );
};

// ── Dentro: el felpudo ──────────────────────────────────────────────────────

/**
 * Un paquete llegado. La caja (el botón que abre y se arrastra, con su Tip y
 * su `data-piece`) y, al lado y no dentro, «To the pile»: comparten la rejilla
 * del envoltorio (subgrid), así la etiqueta nunca pasa por debajo del botón.
 */
const Parcel = ({
  parcel,
  handlers,
  busy,
  onPin,
}: {
  parcel: ShelfParcel;
  handlers: PieceHandlers;
  busy: boolean;
  onPin: () => void;
}): React.JSX.Element => {
  const piece = { place: 'door', item: parcel } as const;
  const out = outWord(parcel.daysOut);
  const hours = aboutHours(parcel.yours);
  return (
    <div
      data-parcel
      className={cn(
        'relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-1.5',
        'transition-[translate] duration-160 ease-out hover:-translate-y-0.75 has-[:focus-visible]:-translate-y-0.75 motion-reduce:transition-none',
      )}
    >
      <PieceTip piece={piece} shelf={handlers.shelf}>
        <button
          type="button"
          aria-label={`${parcel.title}, at the door: ${out}, ${hours}`}
          {...pieceProps(piece, handlers)}
          className={cn(
            'col-[1/-1] row-[1] grid min-h-[44px] grid-cols-subgrid items-center rounded-[2px] border-0 py-1.25 pr-1.5 pl-5 text-left text-ink',
            kraft,
            'shadow-[inset_0_1px_0_rgb(255_255_255/0.18),inset_0_-1px_0_rgb(0_0_0/0.4),5px_3px_7px_rgb(0_0_0/0.45)]',
            focusRing,
          )}
        >
          <span className="flex min-w-0 flex-col gap-px rounded-[1px] bg-paper px-1.5 pt-0.75 pb-1">
            <b className="line-clamp-3 text-[12.5px] leading-[1.15] font-bold [overflow-wrap:anywhere]">
              {parcel.title}
            </b>
            <span className="text-[12px] leading-[1.15] text-[#4b4030]">
              <span className="whitespace-nowrap">{out}</span>
              {', '}
              <span className="whitespace-nowrap">{hours}</span>
            </span>
          </span>
        </button>
      </PieceTip>
      <button
        type="button"
        disabled={busy}
        onClick={onPin}
        className={cn(
          'col-[2] row-[1] mr-1.5 self-center rounded-[3px] border border-bone/35 bg-[rgb(10_13_15/0.78)] px-1.5 py-1.25 text-[12px] leading-none font-semibold whitespace-nowrap text-bone',
          'hover:border-phosphor hover:text-phosphor focus-visible:border-phosphor focus-visible:text-phosphor disabled:opacity-60',
          focusRing,
        )}
      >
        To the pile
      </button>
    </div>
  );
};

export const FloorBay = ({
  door,
  order,
  orderTotal = order.length,
  handlers,
  busy,
  onPin,
}: {
  door: ShelfParcel[];
  order: ShelfOrder[];
  /** Los encargos de la ventana de 90 días, también los que no caben en la calle. */
  orderTotal?: number;
  handlers: PieceHandlers;
  busy: boolean;
  /** «To the pile»: el verbo `pin`, el mismo del botón de la caja abierta. */
  onPin: (piece: ShelfPiece) => void;
}): React.JSX.Element => {
  // Tras «To the pile» el paquete se va: el foco pasa al que ocupa su sitio
  // (o al último), para que el teclado no se quede en el aire.
  const mat = useRef<HTMLDivElement>(null);
  const leaving = useRef<{ id: string; index: number } | null>(null);
  useEffect(() => {
    const gone = leaving.current;
    if (!gone || door.some((parcel) => parcel.id === gone.id)) return;
    leaving.current = null;
    const rest = mat.current?.querySelectorAll<HTMLElement>('[data-place="door"]');
    if (!rest || rest.length === 0) return;
    rest[Math.min(gone.index, rest.length - 1)]?.focus();
  }, [door]);

  const roadSub = onOrderSub(
    order.map((item) => item.daysLeft),
    orderTotal,
  );
  // Los que no caben en la calle, a un clic: el calendario del Plan (P2-H10).
  const moreOnOrder = orderTotal > order.length;
  const doorSub = atDoorSub(door.length);
  return (
    <div
      data-zone="door"
      className={cn(
        'relative flex h-full min-h-[166px] min-w-0 flex-col pt-4.5',
        '@min-[860px]:flex-row',
        zoneClass,
      )}
    >
      <Road order={order} handlers={handlers} />

      {/* La jamba de la puerta; estrecha, el umbral. */}
      <div
        aria-hidden
        className={cn(
          '-mx-5.5 h-2 flex-none bg-[linear-gradient(180deg,#6a4f36,#3c2c1e_38%,#21170f)] shadow-[0_5px_12px_rgb(255_190_110/0.12)]',
          '@min-[860px]:mx-0 @min-[860px]:-mt-4.5 @min-[860px]:h-auto @min-[860px]:w-4 @min-[860px]:bg-[linear-gradient(90deg,#6a4f36,#3c2c1e_38%,#21170f)] @min-[860px]:shadow-[5px_0_12px_rgb(255_190_110/0.12)]',
        )}
      />

      <div
        ref={mat}
        data-mat
        className="flex min-w-0 flex-1 flex-col justify-end pt-3 @min-[860px]:ml-2.5 @min-[860px]:flex-[0_1_auto] @min-[860px]:pt-0"
      >
        {door.length > 0 ? (
          <div
            className={cn(
              'grid grid-cols-[repeat(auto-fill,minmax(212px,1fr))] items-stretch content-end gap-x-2 gap-y-0.75 px-1.5',
              door.length > 4
                ? '@min-[860px]:grid-cols-[repeat(2,minmax(205px,236px))]'
                : '@min-[860px]:grid-cols-[minmax(205px,250px)]',
            )}
          >
            {door.map((parcel, index) => (
              <Parcel
                key={parcel.id}
                parcel={parcel}
                handlers={handlers}
                busy={busy}
                onPin={() => {
                  leaving.current = { id: parcel.id, index };
                  onPin({ place: 'door', item: parcel });
                }}
              />
            ))}
          </div>
        ) : (
          <EmptyLine className="self-start pb-3 text-small">
            Nothing at the door. Plan games land here the day they come out.
          </EmptyLine>
        )}
        <div
          aria-hidden
          className="mt-0.5 h-[9px] rounded-t-[2px] bg-[repeating-linear-gradient(90deg,#5d4a33_0_3px,#4b3b29_3px_6px)] shadow-[0_-1px_0_rgb(255_255_255/0.12)]"
        />
      </div>

      {/* Los nombres de los dos sitios, en el canto: la calle a la izquierda,
          la puerta a la derecha. */}
      <div className="pointer-events-none absolute inset-x-0 top-[calc(100%+5px)] flex justify-between gap-5">
        <PlaceLabel
          sub={roadSub}
          className="static"
          after={
            moreOnOrder ? (
              <Link
                to="/plan?tab=upcoming"
                data-order-all
                className={cn(
                  'pointer-events-auto ml-2.5 rounded-xs text-[13.5px] font-semibold text-bone underline underline-offset-3 hover:text-phosphor',
                  focusRing,
                )}
              >
                See all {orderTotal}
              </Link>
            ) : null
          }
        >
          On order
        </PlaceLabel>
        <PlaceLabel sub={doorSub} className="static">
          At the door
        </PlaceLabel>
      </div>
    </div>
  );
};

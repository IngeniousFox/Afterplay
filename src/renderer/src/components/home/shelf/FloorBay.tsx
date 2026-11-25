import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
import type { ShelfOrder, ShelfParcel } from '../../../../../shared/domain/home/shelf';
import { EmptyLine, PieceTip, PlaceLabel } from './parts';
import { pieceProps, zoneClass, type PieceHandlers } from './pieces';
import { daysWord, shortDay } from './words';

// LA BALDA DE ABAJO, JUNTO A LA PUERTA: los paquetes de cartón que ya llegaron
// (salieron hace poco y no están en la pila) y los contornos discontinuos de
// lo encargado con su día. Cada sitio lleva su nombre en el canto de debajo.

const PILES_OFFSET = ['', 'left-1.25', '-left-1', 'left-1.25'];

const Parcel = ({
  parcel,
  index,
  handlers,
}: {
  parcel: ShelfParcel;
  index: number;
  handlers: PieceHandlers;
}): React.JSX.Element => {
  const piece = { place: 'door', item: parcel } as const;
  return (
    <PieceTip piece={piece} shelf={handlers.shelf}>
      <button
        type="button"
        aria-label={`${parcel.title}, at the door`}
        {...pieceProps(piece, handlers)}
        className={cn(
          'relative grid min-h-[34px] grid-cols-[minmax(0,1fr)_auto] items-center gap-1.75 rounded-[2px] border-0 py-1 pr-2 pl-5.75 text-left text-ink',
          'bg-[linear-gradient(90deg,transparent_8px,rgb(233_228_216/0.25)_8px_15px,transparent_15px),linear-gradient(180deg,#8a6e42,#6a532b)]',
          'shadow-[inset_0_1px_0_rgb(255_255_255/0.16),inset_0_-1px_0_rgb(0_0_0/0.4),5px_2px_6px_rgb(0_0_0/0.4)] transition-[translate] duration-160 ease-out',
          'hover:-translate-y-0.75 focus-visible:-translate-y-0.75 motion-reduce:transition-none',
          focusRing,
          PILES_OFFSET[index % PILES_OFFSET.length],
        )}
      >
        <b className="rounded-[1px] bg-bone px-1.5 py-0.75 text-[12.5px] leading-[1.15] font-semibold">
          {parcel.title}
        </b>
        <em className="text-[12.5px] leading-none font-semibold whitespace-nowrap text-[#f8f0dc] not-italic tabular-nums">
          {daysWord(parcel.daysOut)}
        </em>
      </button>
    </PieceTip>
  );
};

const Due = ({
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
        aria-label={`${order.title}, on order`}
        {...pieceProps(piece, handlers)}
        className={cn(
          'grid min-h-[31px] grid-cols-[auto_minmax(0,1fr)] items-center gap-2.5 rounded-[2px] border border-dashed border-bone/40 bg-[rgb(8_10_11/0.35)] px-2.25 py-0.75 text-left text-[13px] leading-[1.15] font-medium text-[#d2cbbd]',
          'hover:border-phosphor focus-visible:border-phosphor',
          focusRing,
        )}
      >
        <time className="text-[13px] leading-none font-bold whitespace-nowrap text-phosphor tabular-nums">
          {shortDay(order.releaseDay)}
        </time>
        <span>{order.title}</span>
      </button>
    </PieceTip>
  );
};

export const FloorBay = ({
  door,
  order,
  handlers,
}: {
  door: ShelfParcel[];
  order: ShelfOrder[];
  handlers: PieceHandlers;
}): React.JSX.Element => {
  const half = Math.ceil(door.length / 2);
  const stacks = door.length > 4 ? [door.slice(0, half), door.slice(half)] : [door];
  return (
    <div
      data-zone="door"
      className={cn(
        'flex h-full min-h-[166px] min-w-0 items-end gap-[clamp(16px,2.6cqw,34px)] pt-4.5',
        zoneClass,
      )}
    >
      <div className="relative flex min-w-0 flex-[0_1_auto] items-end gap-2.5 self-stretch">
        {door.length > 0 ? (
          stacks.map((stack, index) => (
            <div
              key={index}
              className="flex w-[clamp(146px,21cqw,220px)] min-w-0 flex-[0_1_auto] flex-col gap-0.5"
            >
              {stack.map((parcel, position) => (
                <Parcel key={parcel.id} parcel={parcel} index={position} handlers={handlers} />
              ))}
            </div>
          ))
        ) : (
          <EmptyLine className="self-end pb-3 text-small">
            Nothing at the door. Plan games land here the day they come out.
          </EmptyLine>
        )}
        <PlaceLabel sub="out, not on the pile yet">At the door</PlaceLabel>
      </div>
      {order.length > 0 && (
        <div className="relative flex max-w-[350px] min-w-[150px] flex-[1_1_190px] flex-col gap-0.75">
          {order.map((item) => (
            <Due key={item.id} order={item} handlers={handlers} />
          ))}
          <PlaceLabel>On order</PlaceLabel>
        </div>
      )}
    </div>
  );
};

import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
import type { ShelfOrder, ShelfParcel } from '../../../../../shared/domain/home/shelf';
import { EmptyLine, PieceTip } from './parts';
import { pieceProps, zoneClass, type PieceHandlers } from './pieces';
import { daysWord, shortDay } from './words';

// EL SUELO, JUNTO A LA PUERTA: los paquetes de cartón que ya llegaron (salieron
// hace poco y no están en la pila), los contornos discontinuos de lo encargado
// con su día, y la caja de lo abandonado este año con su contador.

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
          'relative grid min-h-[34px] grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 rounded-[2px] border-0 py-1 pr-1.75 pl-5.75 text-left text-ink',
          'bg-[linear-gradient(90deg,transparent_8px,rgb(233_228_216/0.25)_8px_15px,transparent_15px),linear-gradient(180deg,#84693e,#675029)]',
          'shadow-[inset_0_1px_0_rgb(255_255_255/0.16),inset_0_-1px_0_rgb(0_0_0/0.4)] transition-[translate] duration-160 ease-out',
          'hover:-translate-y-0.75 focus-visible:-translate-y-0.75 motion-reduce:transition-none',
          focusRing,
          PILES_OFFSET[index % PILES_OFFSET.length],
        )}
      >
        <b className="rounded-[1px] bg-bone px-1.5 py-0.75 text-[12.5px] leading-[1.15] font-semibold">
          {parcel.title}
        </b>
        <em className="font-osd text-[16px] leading-none whitespace-nowrap text-bone not-italic">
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
          'grid min-h-[31px] grid-cols-[auto_minmax(0,1fr)] items-center gap-2.25 rounded-[2px] border border-dashed border-bone/40 bg-transparent px-2 py-0.75 text-left text-[12.5px] leading-[1.15] font-medium text-dust',
          focusRing,
        )}
      >
        <time className="font-osd text-[18px] leading-none whitespace-nowrap text-phosphor">
          {shortDay(order.releaseDay)}
        </time>
        <span>{order.title}</span>
      </button>
    </PieceTip>
  );
};

const stackClass = 'flex w-[clamp(150px,22cqw,216px)] flex-none flex-col gap-0.5';

export const FloorBay = ({
  door,
  order,
  dropped,
  handlers,
}: {
  door: ShelfParcel[];
  order: ShelfOrder[];
  dropped: number;
  handlers: PieceHandlers;
}): React.JSX.Element => {
  const half = Math.ceil(door.length / 2);
  const stacks = door.length > 4 ? [door.slice(0, half), door.slice(half)] : [door];
  return (
    <div
      data-zone="door"
      className={cn(
        '@container relative isolate flex min-h-[168px] min-w-0 items-end gap-[clamp(12px,2cqw,22px)] px-6.5 pt-4',
        'before:pointer-events-none before:absolute before:inset-0 before:-z-1 before:bg-[linear-gradient(180deg,rgb(0_0_0/0.16),rgb(0_0_0/0.36))]',
        zoneClass,
      )}
    >
      {door.length > 0 ? (
        stacks.map((stack, index) => (
          <div key={index} className={stackClass}>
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
      {order.length > 0 && (
        <div className={stackClass}>
          {order.map((item) => (
            <Due key={item.id} order={item} handlers={handlers} />
          ))}
        </div>
      )}
      <div
        data-zone="box"
        data-dropped-box
        className={cn(
          'ml-auto grid h-[92px] w-[112px] flex-none place-content-center rounded-[2px] text-center brightness-80',
          'bg-[linear-gradient(180deg,rgb(0_0_0/0.28)_0_2px,transparent_2px),linear-gradient(90deg,transparent_calc(50%-7px),rgb(233_228_216/0.22)_calc(50%-7px)_calc(50%+7px),transparent_calc(50%+7px)),linear-gradient(180deg,#5d4a2a,#46381f)]',
          zoneClass,
          'data-[can]:outline-offset-2',
        )}
      >
        <b className="font-osd text-[38px] leading-none font-normal text-bone">{dropped}</b>
        <span className="text-[11.5px] leading-[1.2] font-semibold text-bone/80">in the box</span>
      </div>
    </div>
  );
};

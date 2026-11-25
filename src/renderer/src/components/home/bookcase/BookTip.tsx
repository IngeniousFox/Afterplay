import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import type { BookcaseBook } from '../../../../../shared/domain/home/bookcase';
import { TipBody } from '../../ui/tip';
import { TooltipContent } from '../../ui/tooltip';
import { bookTipLine } from './bookcaseWords';

// EL TIP DEL KIT PARA CIENTOS DE CAJAS: un solo tooltip (con el aspecto y los
// tiempos de `Tip`) y un disparador ligero por caja que le pasa su libro. Con
// un `Tip` por caja, cada lomo montaba su propio tooltip.

export type BookTipHandle = TooltipPrimitive.Handle<BookcaseBook>;

export const BookTip = ({ handle }: { handle: BookTipHandle }): React.JSX.Element => (
  <TooltipPrimitive.Root handle={handle}>
    {({ payload }) =>
      payload ? (
        <TooltipContent>
          <TipBody title={payload.title} detail={bookTipLine(payload)} />
        </TooltipContent>
      ) : null
    }
  </TooltipPrimitive.Root>
);

/** El disparador: se funde con la caja (`render`), sin añadir nodos. */
export const BookTrigger = ({
  handle,
  book,
  children,
}: {
  handle: BookTipHandle;
  book: BookcaseBook;
  children: React.ReactElement;
}): React.JSX.Element => (
  <TooltipPrimitive.Trigger handle={handle} payload={book} render={children} />
);

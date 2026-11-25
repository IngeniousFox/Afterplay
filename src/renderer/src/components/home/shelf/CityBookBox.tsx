import { useState } from 'react';
import type { BookcaseBook } from '../../../../../shared/domain/home/bookcase';
import { describeBook } from '../bookcase/bookcaseWords';
import { BoxDialog } from './BoxDialog';

// LA CAJA DE UN EDIFICIO DE AÑOS ANTERIORES: la misma que abre el mueble
// entero («Step back») para ese libro. Se carga la primera vez que se pulsa
// uno; los de este año abren la caja de su lomo (ShelfBox).

const CityBookBox = ({
  book,
  open,
  onOpenChange,
}: {
  book: BookcaseBook;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}): React.JSX.Element => {
  const [now] = useState(() => Date.now());
  const told = describeBook(book, now);
  return (
    <BoxDialog
      open={open}
      onOpenChange={onOpenChange}
      content={{
        coverUrl: book.coverUrl,
        where: told.where,
        title: book.title,
        blurb: told.blurb,
        specs: told.specs,
        link: told.link,
      }}
    />
  );
};

export default CityBookBox;

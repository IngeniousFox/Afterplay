import type { Shelf } from '../../../../../shared/domain/home/shelf';
import { BoxDialog } from './BoxDialog';
import { describe } from './describe';
import { idOfPiece, type ShelfPiece, type ShelfVerb } from './piece';
import type { PlayState } from './usePlay';
import { remoteLiveWords } from './words';
import { useNow } from '../../../hooks/useNow';
import { useTimeFormat } from '../../../hooks/settings';

// LA CAJA DE UNA PIEZA DE LA ESTANTERÍA, dada la vuelta: lo que dice
// `describe` según su sitio, en el diálogo reutilizable (BoxDialog). Se carga
// la primera vez que se abre una caja, no con Home.

const ShelfBox = ({
  piece,
  open,
  onOpenChange,
  shelf,
  heroId,
  play,
  busy,
  onAct,
}: {
  piece: ShelfPiece;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shelf: Shelf;
  heroId: string | null;
  play: PlayState;
  /** Hay un movimiento en marcha: los botones esperan. */
  busy: boolean;
  onAct: (verb: ShelfVerb, piece: ShelfPiece) => void;
}): React.JSX.Element => {
  const live = piece.place === 'hands' ? piece.item.live : null;
  const now = useNow(live?.remote ?? false);
  const { data: timeFormat = '24h' } = useTimeFormat();
  const told = describe(piece, shelf, heroId, live ? remoteLiveWords(live, now, timeFormat) : null);
  const id = idOfPiece(piece);
  const item = piece.item;
  return (
    <BoxDialog
      open={open}
      onOpenChange={onOpenChange}
      content={{
        coverUrl: item.coverUrl,
        heroUrl: 'heroUrl' in item ? item.heroUrl : null,
        where: told.where,
        title: item.title,
        blurb: told.blurb,
        quotes: told.quotes,
        specs: told.specs,
        odds: told.odds,
        link: told.link,
        gameId: id,
        error: play.error?.gameId === id ? play.error.message : null,
        actions: told.verbs.map(({ verb, label, primary }) => ({
          key: verb,
          label: verb === 'continue' && play.launching ? 'Launching…' : label,
          primary,
          disabled: busy || (verb === 'continue' && play.busy),
          onClick: () => onAct(verb, piece),
        })),
      }}
    />
  );
};

export default ShelfBox;

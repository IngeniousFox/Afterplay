import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useImageSrc } from '../../../hooks/useImageSrc';
import {
  buttonSize,
  ghostButtonClass,
  primaryButtonClass,
  secondaryButtonClass,
  textLinkClass,
} from '../../shell/controls';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '../../ui/dialog';
import { LazyTalkGameEntry } from '../../talk/LazyTalkGameEntry';

// DAR LA VUELTA A LA CAJA: la carátula a la izquierda y, detrás, dónde está,
// el título, lo que se sabe de él, las notas, los datos, la probabilidad, lo
// que se puede hacer y un enlace a su ficha. Reutilizable: no sabe nada de la
// estantería, todo llega por props (el mueble de «Step back» abre el mismo).

export type BoxAction = {
  key: string;
  label: string;
  onClick: () => void;
  primary?: boolean;
  disabled?: boolean;
};

export type BoxDialogContent = {
  coverUrl: string | null;
  heroUrl?: string | null;
  /** «In your hands», «On the bookcase, 2019»… */
  where: string;
  title: string;
  blurb: readonly string[];
  quotes?: readonly { text: string; day: string }[];
  specs?: readonly { label: string; value: string }[];
  odds?: { percent: number; text: string } | null;
  actions?: readonly BoxAction[];
  link?: { label: string; to: string } | null;
  /** El juego de la caja: con Talk encendido, la entrada al compañero. */
  gameId?: string | null;
  /** Un error de la última acción (lanzar el juego, moverlo). */
  error?: string | null;
};

export const BoxDialog = ({
  open,
  onOpenChange,
  content,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  content: BoxDialogContent | null;
}): React.JSX.Element => (
  <Dialog open={open && content !== null} onOpenChange={onOpenChange}>
    <DialogContent
      showCloseButton={false}
      data-box
      className={cn(
        'w-[min(880px,calc(100vw-32px))] max-w-none gap-0 overflow-hidden rounded-md bg-panel p-0 sm:max-w-none',
        'max-h-[calc(100dvh-32px)]',
      )}
    >
      {content && <BoxBody content={content} onClose={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);

const BoxBody = ({
  content,
  onClose,
}: {
  content: BoxDialogContent;
  onClose: () => void;
}): React.JSX.Element => {
  const cover = useImageSrc(content.coverUrl, 'covers');
  const hero = useImageSrc(content.heroUrl ?? null, 'heroes');
  return (
    <div className="grid max-h-[calc(100dvh-34px)] grid-cols-[minmax(0,310px)_minmax(0,1fr)]">
      <div
        aria-hidden
        className="min-h-[430px] bg-[#0a0d0f] bg-cover bg-center bg-no-repeat shadow-[inset_-14px_0_18px_-10px_rgb(0_0_0/0.7)]"
        style={cover ? { backgroundImage: `url("${cover}")` } : undefined}
      />
      <div className="flex min-w-0 flex-col overflow-y-auto">
        {hero && (
          <div
            aria-hidden
            className="h-[118px] flex-none bg-cover bg-[center_30%] bg-no-repeat brightness-[.85] saturate-[.85]"
            style={{ backgroundImage: `url("${hero}")` }}
          />
        )}
        <div className="flex flex-col gap-3.25 px-5.5 pt-4.5 pb-5">
          <p className="text-[13.5px] leading-[1.2] font-semibold text-phosphor">{content.where}</p>
          <DialogTitle className="font-display text-[38px] leading-none font-bold text-balance text-bone">
            {content.title}
          </DialogTitle>
          {content.blurb.length > 0 && (
            <p className="max-w-[58ch] text-[15.5px] leading-normal text-bone">
              {content.blurb.join(' ')}
            </p>
          )}
          {content.quotes?.map((quote, index) => (
            <p
              key={index}
              className="border-l-2 border-[#8a6a37] pl-2.5 text-body whitespace-pre-line text-bone italic"
            >
              {quote.text}{' '}
              <span className="ml-1 text-[13.5px] font-semibold text-phosphor not-italic">
                {quote.day}
              </span>
            </p>
          ))}
          {content.specs && content.specs.length > 0 && (
            <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4.5 gap-y-0.75 text-[14px]">
              {content.specs.map((spec) => (
                <div key={spec.label} className="contents">
                  <dt className="text-dust">{spec.label}</dt>
                  <dd className="m-0 text-bone">{spec.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {content.odds && (
            <div
              data-odds
              className="flex max-w-[46ch] items-center gap-3.25 rounded-sm border border-line-strong px-3.25 py-2 text-[14px] text-bone"
            >
              <b className="font-display text-[40px] leading-none font-bold text-phosphor">
                {content.odds.percent}%
              </b>
              <span>{content.odds.text}</span>
            </div>
          )}
          {content.gameId && <LazyTalkGameEntry gameId={content.gameId} onLeave={onClose} />}
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            {content.actions?.map((action) => (
              <button
                key={action.key}
                type="button"
                onClick={action.onClick}
                disabled={action.disabled}
                className={cn(
                  action.primary ? primaryButtonClass : secondaryButtonClass,
                  buttonSize.md,
                  'h-9.5 px-3.75',
                )}
              >
                {action.label}
              </button>
            ))}
            <DialogClose
              render={
                <button
                  type="button"
                  className={cn(
                    ghostButtonClass,
                    buttonSize.md,
                    'h-9.5 border border-line-strong px-3.75',
                  )}
                />
              }
            >
              Put it back
            </DialogClose>
          </div>
          {content.error && (
            <p role="alert" className="text-small text-live">
              {content.error}
            </p>
          )}
          {content.link && (
            <Link to={content.link.to} className={cn(textLinkClass, 'self-start text-body')}>
              {content.link.label}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};

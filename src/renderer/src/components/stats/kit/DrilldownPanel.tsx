import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { CalendarDays, ChevronRight, XIcon } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { GameCover } from '../../GameCover';
import { focusRing, focusRingInset, iconButtonClass } from '../../shell/controls';
import {
  DrilldownContext,
  sessionsHref,
  type DrilldownItem,
  type DrilldownRequest,
} from './drilldown';
import { formatNumber } from './format';

// EL DESGLOSE COMPARTIDO: un panel lateral con los juegos (o los días de
// sesiones) que forman una cifra, ordenados por peso, con su portada y dos
// enlaces: la ficha del juego y Sessions filtrado por URL
// (`/sessions?game=<id>&day=YYYY-MM-DD`, ver sessions/journalFilters.ts).
//
// Uso: la pantalla de Stats monta un `DrilldownProvider`; cualquier tarjeta
// llama a `useDrilldown().open({ title, items })` (kit/drilldown.ts).

const linkClass = cn(
  'inline-flex items-center gap-1 rounded-sm text-small font-semibold text-tube',
  'transition-colors duration-150 hover:text-tube-hi',
  focusRing,
);

const DrilldownRow = ({
  item,
  onNavigate,
}: {
  item: DrilldownItem;
  onNavigate: () => void;
}): React.JSX.Element => (
  <li className="afterplay-drilldown-row flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
    <GameCover
      url={item.coverUrl}
      className="h-14 w-10.5 flex-none overflow-hidden rounded-sm border border-line-strong"
      iconSize={16}
    />
    <div className="min-w-0 flex-1">
      <div className="text-body font-semibold text-bone">{item.title}</div>
      {item.detail && <div className="text-small text-dust">{item.detail}</div>}
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        <Link to={`/games/${item.gameId}`} className={linkClass} onClick={onNavigate}>
          Open game
          <ChevronRight size={13} aria-hidden />
        </Link>
        {item.sessions && (
          <Link
            to={sessionsHref(item.gameId, item.sessions)}
            className={linkClass}
            onClick={onNavigate}
          >
            <CalendarDays size={13} aria-hidden />
            Sessions
          </Link>
        )}
      </div>
    </div>
    {item.value && (
      <div className="flex-none font-display text-[22px] leading-none font-bold text-bone tabular-nums">
        {item.value}
      </div>
    )}
  </li>
);

export const DrilldownProvider = ({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element => {
  const [request, setRequest] = useState<DrilldownRequest | null>(null);
  const [open, setOpen] = useState(false);
  const show = useCallback((next: DrilldownRequest) => {
    setRequest(next);
    setOpen(true);
  }, []);
  const close = useCallback(() => setOpen(false), []);
  const api = useMemo(() => ({ open: show, close }), [show, close]);

  return (
    <DrilldownContext.Provider value={api}>
      {children}
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Backdrop
            className={cn(
              'fixed inset-0 z-50 bg-scrim',
              // El velo se va en el mismo tiempo que el panel y se queda apagado: si
              // acabara antes, volvería a verse entero hasta que el panel termina.
              'data-open:animate-fade-in data-closed:animate-out data-closed:fade-out-0 data-closed:duration-220 data-closed:fill-mode-forwards',
            )}
          />
          <DialogPrimitive.Popup
            className={cn(
              'afterplay-drilldown-panel fixed top-(--titlebar-height) right-0 bottom-0 z-50 flex w-[min(440px,100vw)] flex-col',
              'border-l border-line-strong bg-overlay text-bone shadow-modal outline-hidden',
              'data-open:animate-sheet-in data-closed:animate-sheet-out',
              'motion-reduce:[--sheet-fade:0] motion-reduce:[--sheet-x:0]',
            )}
          >
            <div className="flex items-start gap-3 border-b border-line px-5 pt-5 pb-4">
              <div className="min-w-0 flex-1">
                <DialogPrimitive.Title className="font-display text-[28px] leading-none font-bold text-bone">
                  {request?.title}
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="mt-1.5 text-small text-dust">
                  {request?.subtitle ?? ''}
                  {request && (
                    <span className="block">
                      {formatNumber(request.items.length)}{' '}
                      {request.items.length === 1 ? 'entry' : 'entries'}
                    </span>
                  )}
                </DialogPrimitive.Description>
              </div>
              <DialogPrimitive.Close className={cn(iconButtonClass, focusRingInset)}>
                <XIcon size={16} />
                <span className="sr-only">Close</span>
              </DialogPrimitive.Close>
            </div>
            <ul className="min-h-0 flex-1 overflow-y-auto px-5" aria-label={request?.title}>
              {request?.items.map((item) => (
                <DrilldownRow key={item.key} item={item} onNavigate={close} />
              ))}
            </ul>
          </DialogPrimitive.Popup>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </DrilldownContext.Provider>
  );
};

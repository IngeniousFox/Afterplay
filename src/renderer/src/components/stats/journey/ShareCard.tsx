import { Share2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import type { JourneyMonthGame } from '../../../../../shared/memory/journeyMonths';
import { useImageSrc } from '../../../hooks/useImageSrc';
import { cn } from '../../../lib/utils';
import type { GameArt } from './useGameArt';

// J9: compartir la página de un mes o la portada de un año como PNG.
//
// No se exporta la página tal cual (puede medir más que la ventana y lleva
// botones): se pinta una tarjeta compacta con el aspecto de la app — mosaico,
// título, titular y cifras — encima de todo un instante, el main la captura
// con capturePage y la guarda (journey:exportPng). Nada privado: ni notas ni
// nombres de máquina, solo portadas, titular y cifras.

export type ShareContent = {
  fileName: string;
  title: string;
  headline: string | null;
  standfirst: string | null;
  figures: string[];
  games: JourneyMonthGame[];
};

const CARD_WIDTH = 560;

const ShareTile = ({
  art,
  grow,
}: {
  art: GameArt | undefined;
  grow: number;
}): React.JSX.Element => {
  const src = useImageSrc(art?.coverUrl ?? null, 'covers');
  return (
    <span
      className="relative min-w-10 overflow-hidden rounded-sm bg-raised"
      style={{ flexGrow: grow, flexBasis: 0 }}
    >
      {src && <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />}
    </span>
  );
};

const Card = ({
  content,
  art,
  onReady,
}: {
  content: ShareContent;
  art: ReadonlyMap<string, GameArt>;
  onReady: (node: HTMLDivElement) => void;
}): React.JSX.Element => {
  const ref = useRef<HTMLDivElement | null>(null);
  // Una sola captura por tarjeta, aunque el padre se repinte entretanto.
  const readyRef = useRef(onReady);
  useLayoutEffect(() => {
    readyRef.current = onReady;
  });
  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    // Las portadas llegan por el protocolo de imágenes: se espera a que
    // carguen (o un tope corto) antes de capturar.
    let cancelled = false;
    const images = [...node.querySelectorAll('img')];
    const loaded = Promise.all(
      images.map((image) =>
        image.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              image.addEventListener('load', () => resolve(), { once: true });
              image.addEventListener('error', () => resolve(), { once: true });
            }),
      ),
    );
    const timeout = new Promise<void>((resolve) => setTimeout(resolve, 1500));
    void Promise.race([loaded, timeout]).then(() => {
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!cancelled && ref.current) readyRef.current(ref.current);
        }),
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const tiles = content.games.slice(0, 5);
  const total = tiles.reduce((sum, game) => sum + (game.hours || game.weight || 1), 0) || 1;
  return (
    <div
      ref={ref}
      data-share-card
      style={{ width: CARD_WIDTH }}
      className="overflow-hidden rounded-md border border-line-strong bg-panel"
    >
      {tiles.length > 0 && (
        <div className="flex h-36 gap-0.5">
          {tiles.map((game) => (
            <ShareTile
              key={game.gameId}
              art={art.get(game.gameId)}
              grow={((game.hours || game.weight || 1) / total) * 10}
            />
          ))}
        </div>
      )}
      <div className="relative px-6 pt-4 pb-5">
        <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-phosphor" />
        <div className="font-display text-[34px] leading-none font-bold text-bone">
          {content.title}
        </div>
        {content.headline && (
          <div className="mt-2 text-lead font-semibold text-bone">{content.headline}</div>
        )}
        {content.standfirst && (
          <div className="mt-1 text-small text-dust">{content.standfirst}</div>
        )}
        {content.figures.length > 0 && (
          <div className="mt-3 text-small font-semibold text-phosphor tabular-nums">
            {content.figures.join(' · ')}
          </div>
        )}
        <div className="mt-4 flex items-center justify-between border-t border-line pt-2.5 text-micro text-dust">
          <span className="font-display text-[15px] font-bold tracking-wide text-bone">
            AFTERPLAY
          </span>
          <span>My Journey</span>
        </div>
      </div>
    </div>
  );
};

export const ShareButton = ({
  content,
  art,
  label = 'Share as image',
  className,
}: {
  content: () => ShareContent;
  art: ReadonlyMap<string, GameArt>;
  label?: string;
  className?: string;
}): React.JSX.Element => {
  const [active, setActive] = useState<ShareContent | null>(null);
  const busy = active !== null;
  const onReady = async (node: HTMLDivElement): Promise<void> => {
    const rect = node.getBoundingClientRect();
    try {
      const path = await window.api.stats.exportPng({
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
        name: active?.fileName ?? 'afterplay',
      });
      if (path) toast.success('Image saved', { description: path });
    } catch (error) {
      toast.error("Couldn't save the image", {
        description: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setActive(null);
    }
  };
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => setActive(content())}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-small text-dust transition-colors duration-150 hover:text-bone',
          'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-phosphor disabled:opacity-50',
          className,
        )}
      >
        <Share2 aria-hidden size={13} />
        {label}
      </button>
      {active &&
        createPortal(
          <div className="fixed top-0 left-0 z-[300] p-0" aria-hidden>
            <Card content={active} art={art} onReady={(node) => void onReady(node)} />
          </div>,
          document.body,
        )}
    </>
  );
};

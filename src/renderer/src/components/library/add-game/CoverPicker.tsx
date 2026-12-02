import { ArrowLeft } from 'lucide-react';
import { useMemo } from 'react';
import type { ImageCacheType } from '../../../../../shared/types';
import { useIgdbDetails } from '../../../hooks/igdb';
import { useSgdbImages } from '../../../hooks/sgdb';
import { revealClass, revealStyle } from '../../../lib/styles';
import { cn } from '../../../lib/utils';
import { rejectedKeyService } from '../../../../../shared/keyHealth';
import { KeyRejectedNotice } from '../../shell/KeyRejectedNotice';
import { CoverThumb } from './CoverThumb';
import { fieldLabelClass } from './styles';

export type CoverPickerTarget = 'cover' | 'hero';

type CoverPickerProps = {
  target: CoverPickerTarget;
  // null = el juego no esta en IGDB (existe en Steam y ellos aun no lo
  // tienen): sin candidatas suyas, pero las de SteamGridDB buscan por nombre
  // y siguen saliendo igual.
  igdbId: number | null;
  title: string;
  releaseYear: number | null;
  // Puesto (no null) = buscar imágenes de SteamGridDB de ESE id concreto en
  // vez de por nombre+año — así un id editado a mano en el campo de arriba
  // se refleja aquí sin más pasos.
  steamGridDbId: number | null;
  onSelect: (url: string) => void;
  onCancel: () => void;
};

const TARGET_LABEL: Record<CoverPickerTarget, string> = { cover: 'cover', hero: 'hero image' };
const CACHE_TYPE: Record<CoverPickerTarget, ImageCacheType> = { cover: 'covers', hero: 'heroes' };
const GRID_CLASS: Record<CoverPickerTarget, string> = {
  cover: 'grid grid-cols-4 gap-2.5',
  hero: 'grid grid-cols-2 gap-2.5',
};
const TILE_CLASS: Record<CoverPickerTarget, string> = {
  cover: 'aspect-[3/4]',
  hero: 'aspect-video',
};

// Vista del modal de añadir/editar juego (SPEC 4.6) — mismo modal, cambia
// de contenido por estado, no se apila encima. Junta candidatas de IGDB
// (detail.covers/heroes, ya trae al menos una porque el juego se resolvió al
// buscar) y de SteamGridDB (grids/heroes, puede tardar más y puede no tener
// nada para el juego — sin error, solo se queda sin esa sección).
export const CoverPicker = ({
  target,
  igdbId,
  title,
  releaseYear,
  steamGridDbId,
  onSelect,
  onCancel,
}: CoverPickerProps): React.JSX.Element => {
  const detail = useIgdbDetails(igdbId);
  const sgdb = useSgdbImages(
    steamGridDbId !== null ? { sgdbId: steamGridDbId } : { title, releaseYear },
  );

  const candidates = useMemo(() => {
    const fromIgdb = target === 'cover' ? (detail.data?.covers ?? []) : (detail.data?.heroes ?? []);
    const fromSgdb =
      target === 'cover'
        ? (sgdb.data?.grids.map((candidate) => candidate.url) ?? [])
        : (sgdb.data?.heroes.map((candidate) => candidate.url) ?? []);
    return Array.from(new Set([...fromIgdb, ...fromSgdb]));
  }, [target, detail.data, sgdb.data]);
  // De dónde sale cada candidata, para su nombre: las de IGDB van primero y una
  // que esté en los dos catálogos cuenta como de IGDB.
  const fromSteamGridDb = useMemo(() => {
    const fromIgdb = new Set(
      target === 'cover' ? (detail.data?.covers ?? []) : (detail.data?.heroes ?? []),
    );
    return new Set(candidates.filter((url) => !fromIgdb.has(url)));
  }, [target, detail.data, candidates]);

  const sgdbKeyRejected = sgdb.isError && rejectedKeyService(sgdb.error) === 'sgdb';
  const cacheType = CACHE_TYPE[target];
  const isInitialLoading = detail.isLoading;
  const isFetchingMore = sgdb.isLoading;
  const skeletonCount = target === 'cover' ? 8 : 4;

  return (
    <div>
      <button
        type="button"
        onClick={onCancel}
        className="mb-3.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft size={14} />
        Back
      </button>

      <div className={fieldLabelClass}>Choose {TARGET_LABEL[target].toLowerCase()}</div>

      {/* V19-7: a key SteamGridDB turned down is not «no images». */}
      {sgdbKeyRejected && <KeyRejectedNotice service="sgdb" className="mt-2 mb-3" />}

      {isInitialLoading ? (
        <div className={cn('mt-2', GRID_CLASS[target])}>
          {Array.from({ length: skeletonCount }, (_, index) => (
            <div
              key={index}
              className={cn(
                'animate-pulse motion-reduce:animate-none rounded-lg bg-bone/[0.06]',
                TILE_CLASS[target],
              )}
            />
          ))}
        </div>
      ) : candidates.length === 0 && !isFetchingMore ? (
        sgdbKeyRejected ? null : (
          <div className="px-4 py-8 text-center text-[13px] text-muted-foreground">
            No images found for this game.
          </div>
        )
      ) : (
        <div className={cn('mt-2', GRID_CLASS[target])}>
          {candidates.map((url, index) => (
            <button
              key={url}
              type="button"
              // Sin texto dentro (solo la imagen), el botón no tenía nombre: un
              // lector de pantalla oía «button» cincuenta veces (ALT-30).
              aria-label={`Use ${TARGET_LABEL[target]} ${index + 1} of ${candidates.length}${
                fromSteamGridDb.has(url) ? ', from SteamGridDB' : ''
              }`}
              onClick={() => onSelect(url)}
              // Stagger acotado (máx. una fila y pico) — con 20 candidatas de
              // SteamGridDB, un delay por índice libre dejaría la última
              // apareciendo un segundo tarde.
              className={cn(
                'group/tile overflow-hidden rounded-lg border border-input bg-muted transition-[border-color,box-shadow,transform,scale] duration-150 hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-[0_8px_20px_rgba(3,6,7,.4)]',
                TILE_CLASS[target],
                revealClass,
              )}
              style={revealStyle(Math.min(index, 6))}
            >
              <CoverThumb
                url={url}
                type={cacheType}
                alt=""
                className="h-full w-full scale-100 object-cover transition-transform duration-300 group-hover/tile:scale-105"
              />
            </button>
          ))}
          {isFetchingMore && (
            <div
              className={cn(
                'flex animate-pulse motion-reduce:animate-none items-center justify-center rounded-lg border border-dashed border-input px-2 text-center text-micro text-muted-foreground',
                TILE_CLASS[target],
              )}
            >
              Loading more from SteamGridDB…
            </div>
          )}
        </div>
      )}
    </div>
  );
};

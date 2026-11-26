import { useLayoutEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import type { CitySnapshotLoaded } from './useCitySnapshot';

// LA INSTANTÁNEA EN PANTALLA (WindowSky): mientras llega la ciudad de verdad,
// la última que se pintó, como imagen: la ciudad, su resplandor y su reflejo
// (la misma imagen del revés), en los mismos sitios y con los mismos filtros
// que City.tsx. Es solo una imagen: nada que señalar ni pulsar. Cuando la
// ciudad de verdad está completa (`leaving`), se funde y se va.

/** Un lienzo con una imagen ya decodificada, del tamaño pedido. */
const Picture = ({
  bitmap,
  width,
  height,
  className,
}: {
  bitmap: ImageBitmap;
  width: number;
  height: number;
  className: string;
}): React.JSX.Element => {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const element = canvas.current;
    if (!element) return;
    element.width = bitmap.width;
    element.height = bitmap.height;
    element.getContext('2d')?.drawImage(bitmap, 0, 0);
  }, [bitmap]);
  return <canvas ref={canvas} className={className} style={{ width, height }} />;
};

export const CitySnapshotView = ({
  loaded,
  width,
  leaving,
}: {
  loaded: CitySnapshotLoaded;
  /** El ancho de la ventana ahora: una instantánea de otro tamaño se escala. */
  width: number;
  /** La ciudad de verdad ya está: la instantánea se funde. */
  leaving: boolean;
}): React.JSX.Element => {
  const scale = width / loaded.width;
  const size = { width: loaded.width * scale, height: loaded.height * scale };
  const fade = cn(
    'transition-opacity duration-300 ease-out motion-reduce:transition-none',
    leaving && 'opacity-0',
  );
  return (
    <div aria-hidden data-city-snapshot className="pointer-events-none contents">
      <div
        className={cn(
          'absolute inset-x-0 top-0 bottom-(--hz) overflow-hidden opacity-60 mix-blend-screen blur-[5px] brightness-170',
          fade,
        )}
      >
        <Picture bitmap={loaded.bloom} {...size} className="absolute bottom-0 left-0" />
      </div>
      <div
        className={cn(
          'absolute inset-x-0 bottom-0 h-(--hz) overflow-hidden [mask-image:linear-gradient(180deg,#000,transparent_86%)] after:absolute after:inset-0 after:bg-[repeating-linear-gradient(180deg,transparent_0_2px,rgb(5_8_15/0.5)_2px_4px)]',
          fade,
        )}
      >
        <div className="absolute bottom-full left-0 origin-bottom scale-y-[-0.82] opacity-62 blur-[2px] brightness-150 saturate-[1.3]">
          <Picture bitmap={loaded.city} {...size} className="block" />
        </div>
      </div>
      <div className={cn('absolute inset-x-0 top-0 bottom-(--hz) z-2 overflow-hidden', fade)}>
        <Picture bitmap={loaded.city} {...size} className="absolute bottom-0 left-0" />
      </div>
    </div>
  );
};

import { Check, RefreshCw, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ImageCacheType, ImageCacheUsage } from '../../../../shared/types';
import {
  useCleanUnusedImages,
  useImageCacheUsage,
  useImageRedownloadActivity,
  useRedownloadImages,
} from '../../hooks/images';
import { clearImageSrcCache } from '../../hooks/useImageSrc';
import { formatBytes, formatInteger } from '../../lib/format';
import { buttonSize, secondaryButtonClass } from '../shell/controls';
import { SettingsCard } from './SettingsCard';
import { UsageBreakdownBar } from './UsageBreakdownBar';
import type { UsageSegment } from './UsageBreakdownBar';
import { plainIpcError } from '../../lib/ipcError';

// Ajustes → Images: qué ocupa en tu disco lo que la app se ha ido bajando, y
// las dos únicas cosas que se pueden querer hacer con ello — tirar lo que ya
// no apunta a nada, o volver a bajarlo todo.
//
// Todo local: estas carpetas viven en userData y no viajan a Turso. Nada de
// lo que hagan estos botones puede perder un dato tuyo, solo copias de cosas
// que están en internet.

// Un color por carpeta. Las tres primeras son las que se quedan, con el
// color que ya tienen esas cosas en el resto de la app; las capturas van en
// GRIS a propósito, porque son las prescindibles — así el trozo de barra que
// la limpieza se va a llevar se reconoce de un vistazo, sin leer nada. (Antes
// eran violeta, y a ese tamaño no había quien lo distinguiera del azul de los
// heroes: 650 MB y 146 MB parecían el mismo bloque.)
const FOLDERS: { type: ImageCacheType; label: string; color: string }[] = [
  { type: 'covers', label: 'Covers', color: 'var(--color-success)' },
  { type: 'heroes', label: 'Heroes', color: 'var(--color-tube)' },
  { type: 'achievements', label: 'Achievements', color: 'var(--color-phosphor)' },
  { type: 'screenshots', label: 'Screenshots', color: 'var(--color-dust)' },
];

const buttonClass = cn(secondaryButtonClass, buttonSize.md);

const BAR_CLASS = 'flex h-2.5 gap-0.5 overflow-hidden rounded-full';

// Lo que dura la confirmación de la limpieza antes de devolverle el renglón
// al estado real. Suficiente para leerla sin buscarla, corto para que no se
// quede a vivir ahí (que es justo lo que pasaba cuando no caducaba nunca).
const CONFIRMATION_MS = 5000;

// El reparto por carpeta, con la clave de cada segmento siendo su tipo — la
// barra y su leyenda (con el hover sincronizado de Status Breakdown) viven
// en UsageBreakdownBar, compartida con Local copies.
const segmentsOf = (usage: ImageCacheUsage): UsageSegment[] =>
  FOLDERS.map((folder) => ({
    key: folder.type,
    label: folder.label,
    color: folder.color,
    bytes: usage.byType.find((entry) => entry.type === folder.type)?.bytes ?? 0,
  })).filter((segment) => segment.bytes > 0);

// Mientras se redescarga, la barra de reparto deja su sitio a la de progreso:
// es el mismo hueco y la misma forma, así que la tarjeta no da un salto al
// empezar ni al terminar.
const RedownloadBar = ({ done, total }: { done: number; total: number }): React.JSX.Element => (
  <div className={cn(BAR_CLASS, 'bg-inset')}>
    {/* transform y no width: la redescarga emite un evento cada 25 imágenes
        (decenas de miles entre carátulas, heroes y los dos iconos de cada uno
        de los 39.808 logros) y cada evento redirige esta transición de 500ms,
        así que la barra está en transición casi continua durante toda la
        pasada de minutos — con width eso era layout + paint en el hilo
        principal en cada frame; translateX corre entero en el compositor.
        Idéntico en pantalla: relleno a ancho completo desplazado a la
        izquierda lo que le falte, con el overflow-hidden + rounded-full del
        contenedor recortando el borde izquierdo con el mismo radio (5px,
        mitad de h-2.5) que tenía el casquete propio del relleno. */}
    <div
      className="h-full w-full rounded-full bg-phosphor transition-transform duration-500 ease-out motion-reduce:transition-none"
      style={{
        transform: `translateX(${(total === 0 ? 0 : (done / total) * 100) - 100}%)`,
      }}
    />
  </div>
);

export const ImagesSection = (): React.JSX.Element => {
  const { data: usage } = useImageCacheUsage();
  const clean = useCleanUnusedImages();
  const redownload = useRedownloadImages();
  const progress = useImageRedownloadActivity();

  // El evento manda sobre la mutación: la pasada sigue viva aunque cierres y
  // reabras Ajustes, y entonces `redownload.isPending` ya no sabe nada.
  const running = progress?.running ?? redownload.isPending;
  const busy = running || clean.isPending;
  const segments = usage ? segmentsOf(usage) : [];

  // La confirmación de la limpieza dura unos segundos y se va. Vivía en
  // `clean.data`, que no caduca: tras liberar 704 MB, el renglón se quedaba
  // con un "Freed 704 MB" fijo en el hueco donde el resto del tiempo pone
  // "704 MB reclaimable" — y con el botón ya deshabilitado al lado, eso se
  // lee como "quedan 704 MB por liberar" en vez de como "acabo de hacerlo".
  // Un resultado de un momento no puede ocupar para siempre el sitio del
  // estado; se enseña, se entiende y se quita.
  const [freed, setFreed] = useState<{ files: number; bytes: number } | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Solo el desmontaje: cerrar Ajustes con la confirmación en pantalla no
  // debe dejar un temporizador apuntando a un componente que ya no existe.
  useEffect(() => () => clearTimeout(hideTimer.current ?? undefined), []);

  const handleClean = (): void => {
    clean.mutate(undefined, {
      onSuccess: (result) => {
        // Lo que se pintaba desde un fichero borrado se vuelve a pedir al main,
        // que lo baja de nuevo (AJU-H5; ver useImageSrc).
        clearImageSrcCache();
        setFreed(result);
        clearTimeout(hideTimer.current ?? undefined);
        hideTimer.current = setTimeout(() => setFreed(null), CONFIRMATION_MS);
      },
    });
  };

  // La cifra a la derecha del titular. Es SIEMPRE el mismo sitio: lo que
  // sobra, o lo que va la pasada en marcha — el dato vivo de la tarjeta en un
  // solo renglón, en vez de una frase distinta cada vez.
  const badge = ((): { text: string; color: string; icon?: LucideIcon } | null => {
    // Antes ni clean.isError ni redownload.isError se miraban: un fallo (el
    // fichero bloqueado por el antivirus, disco lleno) devolvía el badge a
    // "reclaimable" como si nada hubiera pasado — parecía que el clic no
    // había servido de nada.
    const mutationError = clean.error ?? redownload.error;
    if (mutationError)
      return { text: `Failed — ${plainIpcError(mutationError)}`, color: 'var(--color-live)' };
    if (running && progress) {
      return { text: `${progress.done} / ${progress.total}`, color: 'var(--color-phosphor)' };
    }
    if (clean.isPending) return { text: 'Cleaning up…', color: 'var(--color-phosphor)' };
    // En verde y con el tic: lo que distingue "esto ya ha pasado" de "esto
    // te queda por hacer" no puede ser solo el tiempo verbal.
    if (freed) {
      return freed.files === 0
        ? { text: 'Nothing to free', color: 'var(--color-dust)', icon: Check }
        : {
            text: `Freed ${formatBytes(freed.bytes)}, ${formatInteger(freed.files)} ${freed.files === 1 ? 'file' : 'files'}`,
            color: 'var(--color-success)',
            icon: Check,
          };
    }
    if (!usage) return null;
    return usage.unusedFiles > 0
      ? { text: `${formatBytes(usage.unusedBytes)} reclaimable`, color: 'var(--color-phosphor)' }
      : { text: 'All in use', color: 'var(--color-dust)' };
  })();

  return (
    <SettingsCard
      title="Images"
      // Corta a propósito: con los dos botones a la derecha, esta columna se
      // queda estrecha. Lo que hacía falta explicar (que borrar no pierde
      // nada) está abajo, junto al botón que borra.
      description="Covers, heroes, achievement icons and screenshots kept on your disk, so the app works offline and instantly."
      action={
        <>
          <button
            type="button"
            onClick={() => redownload.mutate()}
            disabled={busy || (usage?.usedImages ?? 0) === 0}
            className={buttonClass}
          >
            <RefreshCw
              aria-hidden
              size={15}
              className={cn(running && 'animate-spin motion-reduce:animate-none')}
            />
            {running ? 'Downloading…' : 'Redownload'}
          </button>
          <button
            type="button"
            onClick={handleClean}
            disabled={busy || usage === undefined || usage.unusedFiles === 0}
            className={buttonClass}
          >
            <Trash2 aria-hidden size={15} />
            Clean up
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        {/* El peso primero, que es la pregunta que trae aquí a cualquiera
            ("¿cuánto me están ocupando?"), en cifra de Big Shoulders. A la
            derecha, siempre en el mismo sitio, lo que sobra o lo que va la
            pasada en marcha. */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <div className="flex items-baseline gap-2">
            <span className="font-display text-title font-bold text-bone tabular-nums">
              {usage ? formatBytes(usage.totalBytes) : '—'}
            </span>
            <span className="text-small text-dust">
              {usage ? `across ${formatInteger(usage.totalFiles)} files` : 'measuring…'}
            </span>
          </div>
          {badge && (
            <span
              className="flex flex-none items-center gap-1 text-small font-semibold tabular-nums"
              style={{ color: badge.color }}
            >
              {badge.icon && <badge.icon aria-hidden size={13} strokeWidth={3} />}
              {badge.text}
            </span>
          )}
        </div>

        {running && progress ? (
          <RedownloadBar done={progress.done} total={progress.total} />
        ) : segments.length > 0 ? (
          <UsageBreakdownBar segments={segments} />
        ) : (
          usage && (
            <div className="text-small text-dust">
              Nothing cached yet. Images download the first time you see them.
            </div>
          )
        )}

        {/* Lo que un botón que borra ficheros tiene la obligación de decir
            ANTES de que lo pulses. Las capturas se van siempre porque no
            salen de la base de datos: no hay forma de saber cuáles siguen
            valiendo, y vuelven solas al abrir la ficha del juego. */}
        {/* AJU-H3: lo que se va a borrar y cuánto, dicho antes de pulsar.
            No hay confirmación porque todo lo que borra se vuelve a bajar
            solo la próxima vez que se pinta (useImageSrc). */}
        <div className="text-micro text-dust" data-clean-up-summary>
          {usage && usage.unusedFiles > 0
            ? `Clean up deletes ${formatInteger(usage.unusedFiles)} ${usage.unusedFiles === 1 ? 'file' : 'files'} (${formatBytes(usage.unusedBytes)}): images no game, Plan entry or achievement points to anymore, plus every screenshot. They are copies of things still online, so nothing is lost: anything shown again downloads again.`
            : 'These are copies of things still online, so cleaning up never loses anything: anything shown again downloads again.'}
        </div>
      </div>
    </SettingsCard>
  );
};

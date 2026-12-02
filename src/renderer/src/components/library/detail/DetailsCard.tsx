import { Folder, HardDrive, Hash, Pencil, Tag } from 'lucide-react';
import { useState } from 'react';
import { sessionDayOf } from '../../../../../shared/playDay';
import type { GameDetail } from '../../../../../shared/types';
import { useTimeFormat } from '../../../hooks/settings';
import { formatByPrecision, formatBytes } from '../../../lib/format';
import { formatRelease } from '../../../lib/releaseDate';
import { Tip } from '../../ui/tip';
import { InfoChip } from './InfoChip';
import { SteamAppIdEditor } from './SteamAppIdEditor';

type DetailsCardProps = {
  game: GameDetail;
};

// Celda de la rejilla de ficha: etiqueta diminuta arriba, dato debajo. Dos
// por fila ocupan lo que antes ocupaba UNA fila `label —— valor`, y al ir
// alineadas en columna se comparan de un vistazo.
export const Cell = ({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}): React.JSX.Element => (
  <div className="min-w-0">
    <div className="text-micro font-semibold text-dust">{label}</div>
    {/* Sin truncar (AGENTS.md): un desarrollador o editor largo envuelve a
        otra línea en vez de cortarse y esconderse tras un tooltip. */}
    <div className="mt-0.75 text-[12.5px] font-semibold wrap-break-word text-foreground">
      {value}
    </div>
  </div>
);

// Card "Details" del sidebar. Rediseño sobre el prototipo: los datos de
// catálogo (que son etiquetas cortas) van en rejilla de dos columnas en vez
// de seis filas apiladas, los géneros dejan de ser un `join(', ')` que se
// corta feo para ser píldoras, y la carpeta de instalación gana bloque
// propio con su tamaño — es lo único aquí que es una ruta larga de verdad.
export const DetailsCard = ({ game }: DetailsCardProps): React.JSX.Element => {
  const [editingSteamId, setEditingSteamId] = useState(false);
  const { data: timeFormat = '24h' } = useTimeFormat();
  const replays = Math.max(0, game.iterations.length - 1);
  const replaysLabel = replays === 0 ? 'Never' : `${replays} ${replays === 1 ? 'time' : 'times'}`;

  const lastSession = game.iterations
    .flatMap((it) => it.sessions)
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())[0];
  const recentActivity = lastSession
    ? // El día en que se jugó (de 06:00 a 06:00 si lleva hora, `shared/playDay`).
      formatByPrecision(sessionDayOf(lastSession), 'day', timeFormat)
    : '—';

  return (
    <div className="rounded-md border border-border bg-card px-5 py-4.5">
      <div className="text-[13.5px] font-bold text-foreground">Details</div>

      <div className="mt-3.5 grid grid-cols-2 gap-x-3 gap-y-3.5">
        <Cell label="Developer" value={game.developer ?? '—'} />
        <Cell label="Publisher" value={game.publisher ?? '—'} />
        {/* La fecha COMPLETA cuando de verdad se sabe (PLAN-TO-PLAY.md
            §7bis): "March 17, 2017" si IGDB conoce el día, "March 1995" si
            solo el mes, "1995" si solo el año — nunca un día inventado para
            un juego del que solo se sabe el año. El dato viajaba en cada
            respuesta desde el principio y se estaba truncando; lo que
            faltaba no era pedirlo, era saber cuánto de él es real. */}
        <Cell label="Released" value={formatRelease(game) ?? '—'} />
        {/* Un endless nunca llega a "Beaten" (no existe ese estado para él,
            ver ENDLESS_STATUS_OPTIONS) — su única forma de generar una
            iteración nueva es Dropped -> empezar de cero, que no es lo que
            "replayed" da a entender (terminarlo y volver a jugarlo entero). */}
        {game.endless ? (
          <Cell label="Last played" value={recentActivity} />
        ) : (
          <>
            <Cell label="Replayed" value={replaysLabel} />
            <Cell label="Last played" value={recentActivity} />
          </>
        )}
      </div>

      <div className="mt-4 border-t border-line pt-3.5">
        <div className="mb-2 text-micro font-semibold text-muted-foreground">Steam App ID</div>
        <button
          type="button"
          onClick={() => setEditingSteamId(true)}
          aria-label="Edit Steam App ID"
          className="flex min-h-10 w-full items-center gap-2 rounded-sm border border-border bg-bone/[0.02] px-2.5 py-2 text-left transition-colors hover:border-primary/35 hover:bg-bone/[0.05] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-primary"
        >
          <Hash size={13} className="flex-none text-muted-foreground" />
          <span className="min-w-0 flex-1 font-mono text-[12px] text-foreground tabular-nums">
            {game.steamAppId ?? 'Not set'}
          </span>
          <Pencil size={12} className="flex-none text-muted-foreground" />
        </button>
      </div>

      {game.genres && game.genres.length > 0 && (
        <div className="mt-4 border-t border-line pt-3.5">
          <div className="mb-2 text-micro font-semibold text-muted-foreground">Genres</div>
          <div className="flex flex-wrap gap-1.5">
            {game.genres.map((genre) => (
              <InfoChip key={genre}>{genre}</InfoChip>
            ))}
          </div>
        </div>
      )}

      {/* Las etiquetas de Steam, JUSTO debajo de los géneros y para TODOS los
          juegos, no solo los del Plan (§8). Van aquí y no en su propia card
          porque son lo mismo que los géneros —cómo se clasifica este juego—
          solo que dicho por quien lo ha jugado: IGDB dice "Platform,
          Adventure" y Steam dice Metroidvania, Souls-like, Cozy. Vocabulario
          de jugadores, no de catálogo, y por eso van pegadas y no sustituyen
          a los géneros: las dos cosas son ciertas.

          Top 8 por votos y ya: Steam lista una veintena, y de la décima en
          adelante son ruido de cola larga. Sin appid (todo lo emulado de
          consola) o sin datos, el bloque simplemente no aparece — no es un
          hueco que explicar, es lo normal para media biblioteca. */}
      {game.steamTags && game.steamTags.length > 0 && (
        <div className="mt-4 border-t border-line pt-3.5">
          <div className="mb-2 flex items-center gap-1.25 text-micro font-semibold text-muted-foreground">
            <Tag size={10} />
            Steam tags
          </div>
          {/* Sin cifra en el título: el número que traen ahora las etiquetas
              es un PESO relativo de Steam, no un recuento de personas (ver
              SteamTag) — enseñarlo como "N players" sería inventarse un dato.
              El orden ya dice lo que importa. */}
          <div className="flex flex-wrap gap-1.5">
            {game.steamTags.map((tag) => (
              <InfoChip key={tag.name} tip="Player tag on Steam">
                {tag.name}
              </InfoChip>
            ))}
          </div>
        </div>
      )}

      {game.installDirectory && (
        <div className="mt-4 border-t border-line pt-3.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-micro font-semibold text-muted-foreground">Installed at</span>
            {game.installSizeBytes !== null && (
              <span className="flex items-center gap-1.25 text-micro font-semibold text-muted-foreground tabular-nums">
                <HardDrive size={11} />
                {formatBytes(game.installSizeBytes)}
              </span>
            )}
          </div>
          {/* truncate + tooltip en vez de break-all: la ruta completa sigue
              disponible al pasar el ratón, pero no rompe la card en cinco
              líneas cuando el juego vive en una carpeta anidada. */}
          <Tip
            label={game.installDirectory}
            className="font-mono text-micro break-all"
            align="start"
          >
            <div className="flex items-center gap-2 rounded-sm border border-border bg-bone/[0.02] px-2.5 py-2 transition-colors duration-150 hover:border-line-hover">
              <Folder size={13} className="flex-none text-muted-foreground" />
              <span className="truncate font-mono text-micro text-foreground">
                {game.installDirectory}
              </span>
            </div>
          </Tip>
        </div>
      )}
      {editingSteamId && <SteamAppIdEditor game={game} onClose={() => setEditingSteamId(false)} />}
    </div>
  );
};

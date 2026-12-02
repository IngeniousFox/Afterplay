import { Search, TriangleAlert } from 'lucide-react';
import type { SteamSearchResult } from '../../../../../shared/types';
import { useSteamSearch } from '../../../hooks/igdb';
import { useImageSrc } from '../../../hooks/useImageSrc';
import { BLUE } from '../../../lib/colors';
import type { OwnedGameMatch } from './SearchStep';
import { AddByHandOffer } from './ByHandStep';

type SteamFallbackProps = {
  query: string;
  onSelect: (result: SteamSearchResult) => void;
  // Lo que ya tienes, por appid. Sin esto, un juego añadido por esta misma vía
  // se seguía ofreciendo como nuevo para siempre: el cruce de arriba va por
  // igdbId, y estos juegos son precisamente los que NO lo tienen.
  ownedBySteamAppId: Map<number, OwnedGameMatch>;
  // By hand (2026-12-02): the way out when neither catalog has it.
  onAddByHand?: (title: string) => void;
};

// Una fila de resultado, con su miniatura de verdad.
//
// La imagen es una URL remota de Steam y el CSP de la app solo deja pasar
// afterplay-image: — así que NO se pinta a pelo, se resuelve por la caché de
// siempre (useImageSrc: la baja el main y la sirve por su propio protocolo),
// exactamente igual que las carátulas de IGDB en el buscador de al lado.
//
// El tratamiento de "ya lo tienes" es EL MISMO que el de los resultados de
// IGDB (SearchStep): badge con el color de su sitio, el hint en lugar del
// subtítulo, y la fila apagada y no pulsable cuando no hay a dónde llevarte.
const SteamResultRow = ({
  result,
  owned,
  onPick,
}: {
  result: SteamSearchResult;
  owned: OwnedGameMatch | undefined;
  onPick: (result: SteamSearchResult) => void;
}): React.JSX.Element => {
  const src = useImageSrc(result.thumbnailUrl, 'covers');
  // Ya es tuyo y no hay sitio al que llevarte: marcado pero apagado, en vez de
  // dejar que lo elijas para estrellarte luego al guardar.
  const isLocked = owned !== undefined && owned.onPick === undefined;

  return (
    <button
      type="button"
      disabled={isLocked}
      onClick={() => onPick(result)}
      className={`flex items-center gap-3 px-3.5 py-2.5 text-left transition-colors duration-100 ${
        isLocked ? 'cursor-default opacity-55' : 'hover:bg-bone/[0.05]'
      }`}
    >
      <div className="h-11.5 w-23 flex-none overflow-hidden rounded-sm border border-line bg-bone/[0.03]">
        {src && <img src={src} alt="" className="h-full w-full object-cover" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="truncate text-[13.5px] font-semibold text-foreground">
            {result.title}
          </span>
          {owned && (
            <span
              className="flex-none rounded-md px-1.75 py-0.5 text-micro font-semibold"
              style={{ background: `${owned.color}22`, color: owned.color }}
            >
              {owned.label}
            </span>
          )}
        </div>
        {/* Uno que ya tienes dice a dónde lleva, en vez de repetir su appid:
            lo que hay que decidir aquí ya no es "¿es este juego?" sino qué va
            a pasar al pincharlo — que no es dar de alta nada nuevo. */}
        {owned ? (
          <div className="mt-0.5 text-micro" style={{ color: owned.color }}>
            {owned.hint}
          </div>
        ) : (
          // Where the result comes from, not its store number (INT-H2 «de paso»):
          // the appid says nothing to the person choosing.
          <div
            className="mt-0.5 text-micro text-muted-foreground"
            data-testid="steam-fallback-source"
          >
            From the Steam store
          </div>
        )}
      </div>
    </button>
  );
};

// EL RESPALDO DEL BUSCADOR — lo que se enseña donde antes ponía "no hay
// juegos en el catálogo, prueba otro título".
//
// Ese mensaje era verdad a medias: el juego podía existir perfectamente y ser
// IGDB quien no lo tuviera todavía. Pasa con los recién anunciados — el caso
// que lo destapó fue "Enter the kOS", con página de tienda, tráiler y fecha,
// del que IGDB no sabía nada ni por nombre ni por appid. Decirle a alguien
// "prueba otro título" cuando el título es correcto es mandarlo a un callejón.
//
// Así que en vez de rendirse, se le pregunta a Steam. Solo cuando IGDB ha
// vuelto vacío: IGDB sigue siendo el catálogo bueno (plataformas, sagas,
// tráiler, capturas, notas de crítica) y esto es la puerta de atrás, no una
// alternativa al mismo nivel.
//
// Se avisa de lo que implica elegir por aquí, porque no es gratis: el juego
// nace con menos datos. Y se dice también que se arregla solo — los tres
// refrescos vigilan y, en cuanto IGDB lo meta, el juego cambia de fuente sin
// que haya que hacer nada (ver external/adoptIgdb.ts).
export const SteamFallback = ({
  query,
  onSelect,
  ownedBySteamAppId,
  onAddByHand,
}: SteamFallbackProps): React.JSX.Element => {
  const { data: results, isLoading, isError } = useSteamSearch(query);
  const byHand = onAddByHand ? <AddByHandOffer title={query} onAddByHand={onAddByHand} /> : null;

  // Un juego que ya tienes no se da de alta otra vez: o lleva a donde ya vive,
  // o no se puede elegir. Centralizado igual que el `pick` de SearchStep, para
  // que la decisión viva en UN sitio y no en el onClick de cada fila.
  const pick = (result: SteamSearchResult): void => {
    const owned = ownedBySteamAppId.get(result.appId);
    if (owned === undefined) {
      onSelect(result);
      return;
    }
    owned.onPick?.();
  };

  if (isLoading) {
    return (
      <div className="px-4 py-8 text-center text-[12.5px] text-muted-foreground">
        IGDB doesn&apos;t have it — asking Steam…
      </div>
    );
  }

  // Steam no contestó: NO es «no existe» (ALT-23). Mismo aviso que el del
  // catálogo caído en SearchStep, diciendo a quién no se pudo preguntar.
  if (isError) {
    return (
      <div className="flex flex-col items-center gap-2.5 px-4 py-8 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-destructive/10">
          <TriangleAlert size={18} strokeWidth={1.5} className="text-destructive/70" />
        </div>
        <p className="text-[13px] text-muted-foreground">
          IGDB doesn&apos;t have it, and Steam couldn&apos;t be reached to look there — check your
          connection and try again.
        </p>
        {byHand}
      </div>
    );
  }

  if (!results || results.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2.5 px-4 py-8 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-bone/[0.04]">
          <Search size={18} strokeWidth={1.5} className="text-muted-foreground/50" />
        </div>
        <p className="text-[13px] text-muted-foreground">
          {onAddByHand
            ? 'Nothing found in IGDB or on Steam. Try another title, or add it by hand.'
            : 'Nothing found in IGDB or on Steam — try another title.'}
        </p>
        {byHand}
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <div className="px-3.5 pt-3 pb-2">
        <div className="text-micro font-semibold" style={{ color: BLUE }}>
          Not in IGDB yet — found on Steam
        </div>
        <p className="mt-1 text-micro leading-relaxed text-muted-foreground">
          Newly announced games take a while to reach IGDB. Add it from Steam and it comes with its
          cover, description and genres — Afterplay switches it over to IGDB on its own as soon as
          it shows up there.
        </p>
      </div>
      {results.map((result) => (
        <SteamResultRow
          key={result.appId}
          result={result}
          owned={ownedBySteamAppId.get(result.appId)}
          onPick={pick}
        />
      ))}
      {byHand && (
        <div className="flex flex-col items-start gap-1 px-3.5 pt-2 pb-3">
          <p className="text-micro text-muted-foreground">None of these?</p>
          {byHand}
        </div>
      )}
    </div>
  );
};

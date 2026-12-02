import { ArrowRight, Gamepad2, KeyRound, Search, TriangleAlert, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { secondaryButtonClass } from '../../../lib/styles';
import { pressClass } from '../../fx/press';
import type { IgdbSearchResult, SteamSearchResult } from '../../../../../shared/types';
import { AddModeSwitch } from './AddModeSwitch';
import { SteamFallback } from './SteamFallback';
import { AddByHandOffer } from './ByHandStep';
import { CoverThumb } from './CoverThumb';
import { Stagger } from '../../fx/Stagger';
import { TiltCover, TiltGlare } from '../../fx/TiltCover';
import { useTiltRegion } from '../../fx/tilt';
import type { GameId } from '../../../../../shared/entityIds';
import { CATALOG_UNREACHABLE } from '../../../lib/addGame';
import { CATALOG_KEYS_REJECTED } from '../../../lib/catalogKeys';
import { searchEnterIndex } from './searchKeys';

type SearchStepProps = {
  query: string;
  onQueryChange: (query: string) => void;
  isLoading: boolean;
  // Sigue preguntando a los ~2 s y ya va por el reintento (ALT-13): se dice
  // debajo de los esqueletos en vez de esperar callado.
  retrying?: boolean;
  results: IgdbSearchResult[] | undefined;
  // Antes no llegaba hasta aquí: con la búsqueda caída, `results` se queda
  // undefined — ni entra en la rama "sin resultados" (que exige length===0),
  // ni en ninguna otra — y el área se queda visualmente en blanco, idéntica
  // a como se ve una app colgada.
  isError?: boolean;
  // CLV-H2: the failure was Twitch turning the keys down, not the network.
  // Said as such, with the door to Integrations.
  keysRejected?: boolean;
  onOpenIntegrations?: () => void;
  onSelect: (result: IgdbSearchResult) => void;
  // El respaldo: elegir un juego que solo existe en Steam.
  onSelectSteam: (result: SteamSearchResult) => void;
  // Cambia al modo "escanear mis carpetas". Opcional: el alta de un juego
  // planeado (mode='plan') no lo ofrece — ahí no hay nada instalado que
  // escanear todavía.
  onScanFolders?: () => void;
  // By hand (2026-12-02): when neither IGDB nor Steam has it, or the catalog
  // can't be reached, the game can still be added with its title.
  onAddByHand?: (title: string) => void;
  // Juegos que YA tienes, por igdbId. El catálogo de IGDB no sabe nada de tu
  // biblioteca ni de tu plan, así que sin esto salían como un resultado más
  // y darlos de alta reventaba contra el UNIQUE de igdbId al guardar.
  ownedByIgdbId: Map<number, OwnedGameMatch>;
  // Y lo mismo por appid, para el respaldo de Steam. Va aparte y no fundido
  // con el anterior porque son dos numeraciones INDEPENDIENTES: un igdbId y un
  // appid pueden coincidir sin tener nada que ver, y un solo mapa daría falsos
  // positivos — marcaría como "ya lo tienes" un juego que no es.
  ownedBySteamAppId: Map<number, OwnedGameMatch>;
};

// Un juego que ya tienes, tal como lo ven los dos pasos de alta (este y el
// escaneo). Lo monta el modal, que es quien sabe en qué flujo estamos: aquí
// no se decide nada, solo se pinta.
//
// `hint` y `onPick` son de ESTE paso — el escaneo escribe los suyos, porque
// desde una carpeta recién encontrada la frase y el destino no son los
// mismos. Sin onPick la fila se marca pero se apaga: es lo que toca cuando no
// hay ningún sitio sensato al que llevarte (ya está donde tiene que estar).
export type OwnedGameMatch = {
  gameId: GameId;
  where: 'plan' | 'library';
  label: string;
  color: string;
  hint: string;
  onPick?: () => void;
};

// Cuántos géneros se pintan como chip antes de cortar — con más, la fila se
// convierte en un muro de píldoras y tapa al resto de la información.
const MAX_GENRES = 2;

// 72×100. Antes 56×74 sobre una fuente cover_small (90×128), que ya se
// quedaba corta en pantallas HiDPI; ahora la búsqueda pide cover_big
// (264×374, ver igdb/api.ts) y sobra resolución hasta el doble de este
// tamaño. Sin nada superpuesto encima: la carátula se ve entera, que es
// media gracia de reconocer un juego de un vistazo.
const CoverFrame = ({ url }: { url: string | null }): React.JSX.Element => (
  <TiltCover className="flex-none rounded-sm">
    <span className="relative block h-25 w-18 overflow-hidden rounded-sm border border-border bg-muted">
      <CoverThumb
        url={url}
        alt=""
        className="h-full w-full scale-100 object-cover transition-transform duration-300 group-hover/result:scale-108"
      />
      <TiltGlare />
    </span>
  </TiltCover>
);

// Paso de búsqueda IGDB del modal de Add Game — el resto del modal (ficha
// elegida, playthrough, gasto…) se queda tal cual. Rediseño: además del
// repaso visual, dos mejoras de fondo — se pinta el `summary` que IGDB ya
// devolvía y la app tiraba a la basura (clave para distinguir juegos con el
// mismo nombre), y la lista se puede recorrer con el teclado sin soltar el
// buscador.
export const SearchStep = ({
  query,
  onQueryChange,
  isLoading,
  retrying = false,
  results,
  isError = false,
  keysRejected = false,
  onOpenIntegrations,
  onSelect,
  onSelectSteam,
  onScanFolders,
  onAddByHand,
  ownedByIgdbId,
  ownedBySteamAppId,
}: SearchStepProps): React.JSX.Element => {
  // Índice resaltado por TECLADO — a propósito separado del :hover del ratón
  // (que se queda en CSS puro): si el hover moviera este índice, el
  // scrollIntoView de abajo pelearía con el scroll del propio usuario.
  const [highlighted, setHighlighted] = useState(-1);
  const tiltRegion = useTiltRegion();
  const inputRef = useRef<HTMLInputElement>(null);
  // Cambiar la búsqueda descarta el resaltado anterior (apuntaría a un juego
  // que ya no está en la lista) — ajuste durante el render, sin useEffect,
  // como el resto de la app.
  const [seenQuery, setSeenQuery] = useState(query);
  if (query !== seenQuery) {
    setSeenQuery(query);
    setHighlighted(-1);
  }

  const trimmed = query.trim();
  const hasResults = results !== undefined && results.length > 0;

  // Un juego que ya tienes no se da de alta otra vez: o lleva a donde ya
  // vive, o no se puede elegir. Centralizado aquí para que el ratón y el
  // teclado (Enter) no puedan divergir.
  const pick = (result: IgdbSearchResult): void => {
    const owned = ownedByIgdbId.get(result.igdbId);
    if (owned === undefined) {
      onSelect(result);
      return;
    }
    owned.onPick?.();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (!results || results.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlighted((current) => Math.min(results.length - 1, current + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlighted((current) => Math.max(0, current - 1));
    } else if (event.key === 'Enter') {
      // REC-H13: Intro sin haber bajado con las flechas elige el primero que se
      // puede elegir. Antes no hacía nada ni decía qué faltaba.
      const index = searchEnterIndex(results.length, highlighted, (at) => {
        const owned = ownedByIgdbId.get(results[at].igdbId);
        return owned !== undefined && owned.onPick === undefined;
      });
      if (index === null) return;
      event.preventDefault();
      pick(results[index]);
    }
  };

  return (
    <>
      {onScanFolders && <AddModeSwitch mode="search" onSearch={() => {}} onScan={onScanFolders} />}
      {/* group + focus-within: el brillo del foco tiene que envolver también
          al icono y al botón de limpiar, no solo al campo de texto. */}
      <div className="group/search relative">
        <Search
          size={16}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within/search:text-primary"
        />
        <input
          ref={inputRef}
          autoFocus
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search a game by its title…"
          aria-label="Search a game"
          className="w-full rounded-sm border border-edge bg-inset py-2.75 pr-9.5 pl-9.5 text-sm text-foreground outline-hidden transition-[border-color,background-color,box-shadow] duration-150 placeholder:text-muted-foreground focus:border-phosphor  focus:shadow-[0_0_0_3px_rgba(255,179,71,.12)]"
        />
        {trimmed !== '' && (
          <button
            type="button"
            // El botón desaparece al vaciar el campo y el foco se iba al
            // diálogo: teclear ya no escribía (ALT-3). Vuelve al campo.
            onClick={() => {
              onQueryChange('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute top-1/2 right-2.75 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-bone/8 hover:text-foreground"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {hasResults && (
        <div className="mt-3.5 flex items-center justify-between px-0.5">
          <span className="text-micro font-semibold text-muted-foreground">
            {results.length} {results.length === 1 ? 'result' : 'results'}
          </span>
          <span className="text-micro text-muted-foreground">↑ ↓ to browse · ↵ to pick</span>
        </div>
      )}

      {/* Los resultados entran escalonados (fx/Stagger) cada vez que llega
          una tanda nueva —la clave es la tanda, no lo tecleado— y sus
          portadas se inclinan bajo el ratón: el modal vive en un portal
          fuera del <main>, así que lleva su propia región de tilt. */}
      <div ref={tiltRegion}>
        <Stagger replayKey={results} max={6} step={50} className="mt-2.5 flex flex-col gap-2">
          {isLoading && trimmed ? (
            [
              ...(retrying
                ? [
                    <p
                      key="retrying"
                      role="status"
                      className="px-1 text-[12.5px] text-muted-foreground"
                    >
                      The catalog didn&apos;t answer yet — trying once more…
                    </p>,
                  ]
                : []),
              ...Array.from({ length: 4 }, (_, index) => (
                <div
                  key={index}
                  className="flex animate-pulse motion-reduce:animate-none items-center gap-3.25 rounded-md border border-border p-2.75"
                >
                  {/* Mismo tamaño que CoverFrame, para que al llegar los
                  resultados la fila no cambie de alto ni dé el salto. */}
                  <div className="h-25 w-18 flex-none rounded-sm bg-bone/[0.06]" />
                  <div className="flex-1">
                    <div className="h-3.5 w-2/3 rounded bg-bone/[0.06]" />
                    <div className="mt-2 h-3 w-1/3 rounded bg-bone/[0.05]" />
                    <div className="mt-2.5 h-2.5 w-full rounded bg-bone/[0.04]" />
                    <div className="mt-1.5 h-2.5 w-4/5 rounded bg-bone/[0.04]" />
                  </div>
                </div>
              )),
            ]
          ) : isError ? (
            // Antes de esto, una búsqueda caída (sin red, token de IGDB
            // caducado, 429) llegaba con `results` en undefined — que no
            // encaja en NINGUNA de las otras ramas (ni "vacío" exige
            // length===0, ni la de resultados tiene qué pintar) — y el área se
            // quedaba en blanco, indistinguible de una app colgada.
            <div className="flex flex-col items-center gap-2.5 px-4 py-8 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-destructive/10">
                <TriangleAlert size={18} strokeWidth={1.5} className="text-destructive/70" />
              </div>
              <p className="text-[13px] text-muted-foreground">
                {keysRejected ? CATALOG_KEYS_REJECTED : CATALOG_UNREACHABLE}
              </p>
              {keysRejected && onOpenIntegrations && (
                <button
                  type="button"
                  onClick={onOpenIntegrations}
                  className={cn(secondaryButtonClass, pressClass)}
                >
                  <KeyRound aria-hidden size={15} />
                  Open Integrations
                </button>
              )}
              {onAddByHand && trimmed !== '' && (
                <AddByHandOffer title={trimmed} onAddByHand={onAddByHand} />
              )}
            </div>
          ) : trimmed === '' ? (
            // Antes esto era un hueco en blanco: el modal abría sin decir nada
            // hasta que escribías. Ahora explica de dónde salen los resultados.
            <div className="flex flex-col items-center gap-2.5 px-4 py-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-bone/[0.04]">
                <Gamepad2 size={20} strokeWidth={1.5} className="text-muted-foreground/50" />
              </div>
              <p className="text-[13px] font-semibold text-foreground">Find a game to add</p>
              <p className="max-w-64 text-[12px] text-muted-foreground">
                Type a title and pick it from the IGDB catalog — cover, genres and release year come
                filled in.
              </p>
            </div>
          ) : results?.length === 0 ? (
            <SteamFallback
              query={trimmed}
              onSelect={onSelectSteam}
              ownedBySteamAppId={ownedBySteamAppId}
              onAddByHand={onAddByHand}
            />
          ) : (
            // Sin key artificial por búsqueda: cada tecleo trae igdbId
            // distintos, así que React ya monta filas nuevas por su cuenta —
            // eso solo ya relanza animate-in, sin necesitar un key de más.
            results?.map((result, index) => {
              const isHighlighted = index === highlighted;
              const owned = ownedByIgdbId.get(result.igdbId);
              // Ya es tuyo y no hay sitio al que llevarte: se enseña marcado
              // pero apagado, en vez de dejar que lo elijas para estrellarte
              // luego contra el UNIQUE al guardar.
              const isLocked = owned !== undefined && owned.onPick === undefined;
              return (
                <button
                  key={result.igdbId}
                  type="button"
                  disabled={isLocked}
                  onClick={() => pick(result)}
                  // block:'nearest' es idempotente (no hace nada si la fila ya
                  // se ve entera), así que vale con llamarlo al pintar la fila
                  // resaltada — sin efectos ni refs que mantener.
                  ref={isHighlighted ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
                  className={`group/result flex items-start gap-3.25 rounded-md border p-2.75 text-left transition-[transform,scale,border-color,background-color,box-shadow] duration-150 ${
                    isLocked
                      ? 'cursor-default border-border bg-bone/[0.02] opacity-55'
                      : `hover:-translate-y-0.5 hover:border-primary/35 hover:bg-bone/[0.05] hover:shadow-[0_8px_20px_rgba(3,6,7,.35)] ${
                          isHighlighted
                            ? 'border-primary/45 bg-bone/[0.06] shadow-[0_8px_20px_rgba(3,6,7,.35)]'
                            : 'border-border bg-bone/[0.02]'
                        }`
                  }`}
                >
                  <CoverFrame url={result.coverUrl} />

                  <div className="min-w-0 flex-1 py-0.5">
                    {/* Título + año en la misma línea, como los nombra todo el
                      mundo ("Doom (2016)"). El año va flex-none y el título
                      truncate: por largo que sea el nombre, el año —el dato
                      que distingue un original de su remake— nunca se pierde
                      en los puntos suspensivos. */}
                    <div className="flex items-baseline gap-2">
                      <span className="truncate text-sm font-bold text-foreground">
                        {result.title}
                      </span>
                      {result.releaseYear !== null && (
                        <span className="flex-none text-[12px] font-semibold text-muted-foreground tabular-nums">
                          {result.releaseYear}
                        </span>
                      )}
                      {owned && (
                        <span
                          className="flex-none rounded-md px-1.75 py-0.5 text-micro font-semibold"
                          style={{ background: `${owned.color}22`, color: owned.color }}
                        >
                          {owned.label}
                        </span>
                      )}
                    </div>

                    <div className="mt-1.25 flex flex-wrap items-center gap-1.25">
                      {result.genres.slice(0, MAX_GENRES).map((genre) => (
                        <span
                          key={genre}
                          className="rounded-md border border-input bg-bone/[0.04] px-1.75 py-0.5 text-micro font-semibold text-muted-foreground"
                        >
                          {genre}
                        </span>
                      ))}
                      {result.platforms.length > 0 && (
                        <span className="truncate text-micro text-muted-foreground">
                          {result.platforms.slice(0, 3).join(' · ')}
                        </span>
                      )}
                    </div>

                    {/* Uno que ya tienes dice a dónde lleva en vez de su
                      sinopsis: lo que hay que decidir aquí ya no es "¿es este
                      juego?" (eso lo zanja el tenerlo ya) sino qué va a pasar
                      al pincharlo — que no es dar de alta nada nuevo. */}
                    {owned ? (
                      <p
                        className="mt-1.5 text-micro leading-relaxed"
                        style={{ color: owned.color }}
                      >
                        {owned.hint}
                      </p>
                    ) : (
                      result.summary && (
                        <p className="mt-1.5 line-clamp-2 text-micro leading-relaxed text-muted-foreground">
                          {result.summary}
                        </p>
                      )
                    )}
                  </div>

                  {/* Sin flecha en los apagados: no llevan a ningún sitio. */}
                  {!isLocked && (
                    <ArrowRight
                      size={15}
                      className={`mt-1 flex-none transition-[transform,scale,color] duration-150 group-hover/result:translate-x-0.75 group-hover/result:text-primary ${
                        isHighlighted ? 'translate-x-0.75 text-primary' : 'text-muted-foreground'
                      }`}
                    />
                  )}
                </button>
              );
            })
          )}
        </Stagger>
      </div>
    </>
  );
};

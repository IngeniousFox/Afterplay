import { Search } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { IgdbSearchResult } from '../../../../../shared/types';
import type { GameId } from '../../../../../shared/entityIds';
import { useGames, usePlannedGames } from '../../../hooks/games';
import { useCatalogSearch } from '../../../hooks/igdb';
import { BLUE } from '../../../lib/colors';
import { CATALOG_UNREACHABLE } from '../../../lib/addGame';
import { CATALOG_KEYS_REJECTED, catalogRetry } from '../../../lib/catalogKeys';
import { isIgdbKeysRejected } from '../../../../../shared/igdbErrors';
import { FIND_IN_CATALOG } from '../../../lib/addByHand';
import { primaryButtonClass, secondaryButtonClass } from '../../../lib/styles';
import { ModalShell } from '../../ui/modal-shell';
import { CoverThumb } from '../add-game/CoverThumb';
import { textInputClass, textInputFocusClass } from '../add-game/styles';

// «FIND IT IN THE CATALOG» (decision of 2026-12-02). A game with no catalog
// link picks its IGDB entry here and BECOMES it: the same write as when a
// Steam-only game is adopted by IGDB (queries/external/adoptIgdb.ts), so the
// game keeps its id, its sessions, states, notes and spending, and gains the
// catalog's title, cover and details. Then the usual refresh fills in
// HowLongToBeat and Steam.
export const FindInCatalogDialog = ({
  game,
  onClose,
}: {
  game: { id: GameId; title: string };
  onClose: () => void;
}): React.JSX.Element => {
  const [query, setQuery] = useState(game.title);
  const [picked, setPicked] = useState<IgdbSearchResult | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);
  const { asked, result } = useCatalogSearch(query, { retry: catalogRetry(1) });
  const { data: library = [] } = useGames();
  const { data: planned = [] } = usePlannedGames();
  // A catalog entry you already have is not this game: it can't be picked.
  const ownedTitle = new Map<number, string>();
  for (const owned of [...library, ...planned]) {
    if (owned.igdbId !== null && owned.id !== game.id) ownedTitle.set(owned.igdbId, owned.title);
  }
  const results = asked === query.trim() ? result.data : undefined;

  const link = async (): Promise<void> => {
    if (!picked || linking) return;
    setLinking(true);
    setProblem(null);
    try {
      const outcome = await window.api.games.linkToCatalog(game.id, picked.igdbId);
      if (outcome.status === 'linked') {
        toast(`${picked.title} is linked to the catalog.`);
        onClose();
        return;
      }
      setProblem(
        outcome.status === 'taken'
          ? `That catalog entry is already ${outcome.title}, in your games. Pick another.`
          : outcome.status === 'not-found'
            ? 'The catalog no longer has that entry. Pick another.'
            : 'This game was linked or removed meanwhile. Close this and look at its page again.',
      );
    } catch {
      setProblem(CATALOG_UNREACHABLE);
    } finally {
      setLinking(false);
    }
  };

  return (
    <ModalShell
      open
      onClose={() => {
        if (!linking) onClose();
      }}
      closeDisabled={linking}
      title={FIND_IN_CATALOG}
      icon={Search}
      color={BLUE}
      widthClass="w-150"
      maxHClass="max-h-[80vh]"
      headerExtra={
        <div className="mt-0.5 text-[12.5px] text-muted-foreground">
          Pick its entry: its title, cover and details become the catalog&apos;s. Your sessions,
          hours, states, notes and spending stay.
        </div>
      }
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={linking}
            className={secondaryButtonClass}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void link()}
            disabled={!picked || linking}
            className={primaryButtonClass}
          >
            {linking ? 'Linking…' : picked ? `Use ${picked.title}` : 'Pick an entry'}
          </button>
        </>
      }
    >
      <label htmlFor="find-in-catalog-query" className="sr-only">
        Search the catalog
      </label>
      <input
        id="find-in-catalog-query"
        autoFocus
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setPicked(null);
        }}
        placeholder="Search the catalog…"
        className={cn(textInputClass, textInputFocusClass)}
      />
      <div role="radiogroup" aria-label="Catalog entries" className="mt-3 flex flex-col gap-2">
        {query.trim() === '' ? null : result.isError ? (
          <p className="px-1 text-[13px] text-muted-foreground">
            {isIgdbKeysRejected(result.error) ? CATALOG_KEYS_REJECTED : CATALOG_UNREACHABLE}
          </p>
        ) : results === undefined ? (
          <p role="status" className="px-1 text-[13px] text-muted-foreground">
            Looking in the catalog…
          </p>
        ) : results.length === 0 ? (
          <p className="px-1 text-[13px] text-muted-foreground">
            Nothing in the catalog by that name. Try another title.
          </p>
        ) : (
          results.map((entry) => {
            const owned = ownedTitle.get(entry.igdbId);
            const chosen = picked?.igdbId === entry.igdbId;
            return (
              <button
                key={entry.igdbId}
                type="button"
                role="radio"
                aria-checked={chosen}
                disabled={owned !== undefined}
                onClick={() => setPicked(entry)}
                className={cn(
                  'flex items-center gap-3 rounded-md border p-2.5 text-left transition-colors duration-150',
                  'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-phosphor',
                  owned !== undefined
                    ? 'cursor-default border-border opacity-55'
                    : chosen
                      ? 'border-primary/55 bg-bone/[0.06]'
                      : 'border-border hover:bg-bone/[0.04]',
                )}
              >
                <span className="h-16 w-12 flex-none overflow-hidden rounded-sm border border-border bg-muted">
                  <CoverThumb url={entry.coverUrl} alt="" className="h-full w-full object-cover" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold break-words text-foreground">
                    {entry.title}
                    {entry.releaseYear !== null && (
                      <span className="ml-2 text-[12px] font-semibold text-muted-foreground tabular-nums">
                        {entry.releaseYear}
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-micro text-muted-foreground">
                    {owned !== undefined
                      ? `Already one of your games: ${owned}.`
                      : entry.platforms.slice(0, 3).join(' · ')}
                  </span>
                </span>
              </button>
            );
          })
        )}
      </div>
      {problem && (
        <p
          role="alert"
          className="mt-3 rounded-sm border border-destructive/40 bg-destructive/10 px-3 py-2 text-[12.5px] text-destructive"
        >
          {problem}
        </p>
      )}
    </ModalShell>
  );
};

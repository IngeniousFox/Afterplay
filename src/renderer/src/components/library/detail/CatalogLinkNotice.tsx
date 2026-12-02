import { BookOpen, KeyRound, Search } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { cn } from '@/lib/utils';
import { useCredentials } from '../../../hooks/settings';
import { FIND_IN_CATALOG } from '../../../lib/addByHand';
import { secondaryButtonClass } from '../../../lib/styles';
import { useShell } from '../../shell/shellContext';
import type { GameId } from '../../../../../shared/entityIds';

// Only opened on demand: it brings its own search.
const FindInCatalogDialog = lazy(() =>
  import('./FindInCatalogDialog').then((module) => ({ default: module.FindInCatalogDialog })),
);

// A GAME WITH NO CATALOG LINK (added by hand, or imported or emulated without
// one; decision of 2026-12-02). Its page says so in one line, instead of
// empty boxes that look broken, and offers the one way to fill them in:
// «Find it in the catalog» with the IGDB keys, the door to the keys without.
export const CatalogLinkNotice = ({
  game,
}: {
  game: { id: GameId; title: string; igdbId: number | null; steamAppId: number | null };
}): React.JSX.Element | null => {
  const { data: credentials, isSuccess } = useCredentials();
  const shell = useShell();
  const [open, setOpen] = useState(false);
  if (game.igdbId !== null || game.steamAppId !== null || !isSuccess) return null;
  const igdbReady = Boolean(credentials.twitchClientId && credentials.twitchClientSecret);
  return (
    <div
      data-catalog-link-notice
      className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-md border border-dashed border-line-strong px-4 py-3"
    >
      <BookOpen aria-hidden size={16} className="flex-none text-dust" />
      <p className="min-w-60 flex-1 text-small text-dust">
        {igdbReady
          ? 'Added without the catalog: no cover or catalog details yet. Find it in the catalog to fill them in; your sessions, hours and everything you wrote stay.'
          : `Added without the catalog: no cover or catalog details. They come once your IGDB keys are added, from «${FIND_IN_CATALOG}» here.`}
      </p>
      {igdbReady ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(secondaryButtonClass, 'flex-none')}
        >
          <Search aria-hidden size={15} />
          {FIND_IN_CATALOG}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => shell.openSettings({ credentials: true })}
          className={cn(secondaryButtonClass, 'flex-none')}
        >
          <KeyRound aria-hidden size={15} />
          Open Integrations
        </button>
      )}
      {open && (
        <Suspense fallback={null}>
          <FindInCatalogDialog game={game} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </div>
  );
};

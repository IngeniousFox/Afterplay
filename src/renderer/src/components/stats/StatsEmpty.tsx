import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonSize, primaryButtonClass } from '../shell/controls';
import { useShell } from '../shell/shellContext';
import { STATS_TAB_BECOMES, type StatsTab } from './tabs/statsTabs';

// STATS SIN NADA (VAC-H5): con la biblioteca vacía, cada pestaña dice en una
// frase lo que llega a ser y ofrece el único primer paso, «Add game», en su
// sitio. Antes «You» era una pared de unas 25 filas «Needs N … to show this.».
export const StatsEmpty = ({ tab }: { tab: StatsTab }): React.JSX.Element => {
  const { openAddGame } = useShell();
  return (
    <section
      data-stats-empty={tab}
      aria-labelledby="stats-empty-title"
      className="mx-auto mt-10 flex max-w-160 flex-col items-start gap-3 rounded-md border border-dashed border-line-strong px-7 py-6"
    >
      <h2 id="stats-empty-title" className="font-display text-title font-bold text-bone">
        Nothing to count yet
      </h2>
      <p className="text-body text-dust">
        {STATS_TAB_BECOMES[tab]} It starts with a game in your library: Afterplay times it while you
        play.
      </p>
      <button
        type="button"
        onClick={() => openAddGame()}
        className={cn(primaryButtonClass, buttonSize.md)}
      >
        <Plus aria-hidden size={15} />
        Add game
      </button>
    </section>
  );
};

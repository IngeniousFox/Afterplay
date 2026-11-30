import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { HeadlineText } from '../stats/kit/headlineScore';
import type { StatsChapterLink } from '../../lib/personalInsights';
import { focusRing } from '../shell/controls';
import { useOpenStatsChapter } from './useOpenStatsChapter';

// «FOR YOU»: unas pocas frases deterministas sobre ti y ESTE juego, sacadas
// de los cálculos de Stats. Las piezas que comparten las notas «For you» de la
// ficha (elevation/ForYouNote): la frase con su cifra encendida y el enlace al
// capítulo de Stats de donde sale.

export type ForYouItem = {
  id: string;
  text: HeadlineText;
  detail: string;
};

export const Emphasis = ({ text }: { text: HeadlineText }): React.JSX.Element => (
  <>
    {text.before}
    <b className="font-semibold text-phosphor">{text.emphasis}</b>
    {text.after}
  </>
);

export const SeeInStatsLink = ({
  link,
  className,
}: {
  link: StatsChapterLink;
  className?: string;
}): React.JSX.Element => {
  const open = useOpenStatsChapter();
  return (
    <button
      type="button"
      onClick={() => open(link)}
      className={cn(
        'group/stats inline-flex items-center gap-1 self-start rounded-xs text-small font-semibold text-dust transition-colors duration-150 hover:text-phosphor',
        focusRing,
        className,
      )}
    >
      See it in Stats
      <ArrowRight
        aria-hidden
        size={13}
        className="transition-transform duration-150 ease-out group-hover/stats:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover/stats:translate-x-0"
      />
    </button>
  );
};

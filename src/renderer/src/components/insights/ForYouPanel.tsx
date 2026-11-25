import { ArrowRight, Fingerprint } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { HeadlineText } from '../stats/kit/headlineScore';
import type { StatsChapterLink } from '../../lib/personalInsights';
import { focusRing } from '../shell/controls';
import { useOpenStatsChapter } from './useOpenStatsChapter';
import { Tip } from '../ui/tip';

// «FOR YOU»: unas pocas frases deterministas sobre ti y ESTE juego, sacadas
// de los cálculos de Stats. Un panel discreto de la columna lateral de la
// ficha: kicker en fósforo, frases con la cifra encendida y un enlace al
// capítulo de Stats de donde salen. Quien lo monta decide si hay frases; sin
// ellas no se pinta nada (ni el panel).
//
// `data-for-you` y `data-for-you-line` son contrato de los e2e.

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

export const ForYouPanel = ({
  scope,
  items,
  link,
}: {
  /** Dónde vive (`game`, `plan`): va en `data-for-you`. */
  scope: string;
  items: readonly ForYouItem[];
  link: StatsChapterLink;
}): React.JSX.Element | null => {
  if (items.length === 0) return null;
  return (
    <section
      aria-labelledby={`for-you-${scope}`}
      data-for-you={scope}
      className="relative flex animate-fade-in flex-col gap-3 overflow-hidden rounded-md border border-line bg-panel px-5 py-4.5 shadow-[inset_0_1px_rgb(233_228_216/0.03)]"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-[10%] top-0 h-px bg-linear-to-r from-transparent via-phosphor/45 to-transparent"
      />
      <h2
        id={`for-you-${scope}`}
        className="flex items-center gap-1.5 text-small font-semibold text-phosphor"
      >
        <Fingerprint aria-hidden size={14} className="flex-none" />
        For you
      </h2>
      <ul className="flex flex-col gap-2.5">
        {items.map((item) => (
          // De dónde sale la frase, en el tooltip; al pasar, la línea se
          // enciende un punto (texto y viñeta), sin moverse.
          <Tip key={item.id} label={item.detail} align="start">
            <li
              data-for-you-line={item.id}
              className="group/line flex gap-2.5 text-body leading-snug text-bone/90 transition-colors duration-150 hover:text-bone motion-reduce:transition-none"
            >
              <span
                aria-hidden
                className="mt-[0.55em] size-1.5 flex-none rounded-full bg-phosphor/70 shadow-[0_0_6px_rgb(255_179_71/0.55)] transition-[background-color,box-shadow] duration-150 group-hover/line:bg-phosphor group-hover/line:shadow-[0_0_9px_rgb(255_179_71/0.8)] motion-reduce:transition-none"
              />
              <span className="min-w-0">
                <Emphasis text={item.text} />
              </span>
            </li>
          </Tip>
        ))}
      </ul>
      <SeeInStatsLink link={link} />
    </section>
  );
};

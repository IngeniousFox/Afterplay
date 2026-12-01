import { cn } from '@/lib/utils';
import { monthName, sectionKey, type UpcomingSection } from './upcomingView';

// El carril para saltar: los meses pasados agrupados por año, y «Now» con
// «These weeks» y «Further out». Mismo gesto que el índice del Journey (la
// barra de fósforo en el elegido). En ventanas estrechas se tumba en una fila
// que envuelve, encima de la columna central.

const itemClass = (current: boolean): string =>
  cn(
    'relative block rounded-xs px-2 py-0.5 text-left text-body whitespace-nowrap transition-colors duration-150 xl:w-full xl:rounded-none xl:px-5 xl:py-1',
    'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-phosphor',
    current ? 'font-bold text-phosphor' : 'font-medium text-dust hover:text-bone',
  );

const CurrentBar = (): React.JSX.Element => (
  <span
    aria-hidden
    className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-phosphor shadow-glow-bar xl:inset-x-auto xl:inset-y-0.5 xl:left-0 xl:h-auto xl:w-0.5"
  />
);

const YearLabel = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <span className="px-2 font-display text-lead font-bold text-dust tabular-nums xl:block xl:px-5 xl:pt-2.5 xl:pb-0.5 xl:text-figure">
    {children}
  </span>
);

export const UpcomingRail = ({
  years,
  current,
  onJump,
}: {
  years: { year: number; months: number[] }[];
  current: UpcomingSection;
  onJump: (section: UpcomingSection) => void;
}): React.JSX.Element => {
  const currentKey = sectionKey(current);
  const item = (section: UpcomingSection, label: string, extra?: string): React.JSX.Element => {
    const isCurrent = sectionKey(section) === currentKey;
    return (
      <button
        key={sectionKey(section)}
        type="button"
        aria-current={isCurrent ? 'true' : undefined}
        onClick={() => onJump(section)}
        className={cn(itemClass(isCurrent), !isCurrent && extra)}
      >
        {isCurrent && <CurrentBar />}
        {label}
      </button>
    );
  };
  return (
    <nav
      aria-label="Jump to"
      className={cn(
        'flex flex-wrap items-center gap-x-0.5 gap-y-1 border-b border-line py-2.5',
        'xl:sticky xl:top-0 xl:block xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto xl:border-r xl:border-b-0 xl:py-4.5 xl:[scrollbar-width:thin]',
      )}
    >
      {years.map(({ year, months }) => (
        <div key={year} className="flex items-center xl:block">
          <YearLabel>{year}</YearLabel>
          {months.map((month) => item({ kind: 'month', month }, monthName(month)))}
        </div>
      ))}
      <div className="flex items-center xl:block">
        <YearLabel>Now</YearLabel>
        {item({ kind: 'weeks' }, 'These weeks', 'font-bold text-bone')}
        {item({ kind: 'later' }, 'Further out')}
      </div>
    </nav>
  );
};

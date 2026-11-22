import {
  CalendarDays,
  Clock,
  Coins,
  Compass,
  Dna,
  Flame,
  Gamepad2,
  History,
  Hourglass,
  Moon,
  Repeat,
  Skull,
  Sparkles,
  Sun,
  Target,
  Trophy,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  formatPlayerDnaValue,
  isCountableUnit,
  type PlayerDnaFact,
  type PlayerDnaIcon,
  type PlayerDnaProfile,
} from '../../../../shared/playerDna';
import { GlowText, Stagger, Ticker } from '../fx';

// LA FICHA DE PERSONAJE: el perfil ya escrito. Arquetipo en Big Shoulders con
// bloom, rasgos como tarjetas con su cifra en Ticker (la cifra es la del hecho
// citado, nunca la del texto del modelo) y el «dato que no sabías» en Tube.

const ICONS: Record<PlayerDnaIcon, LucideIcon> = {
  clock: Clock,
  moon: Moon,
  sun: Sun,
  calendar: CalendarDays,
  flame: Flame,
  trophy: Trophy,
  skull: Skull,
  hourglass: Hourglass,
  gamepad: Gamepad2,
  coins: Coins,
  sparkles: Sparkles,
  compass: Compass,
  repeat: Repeat,
  zap: Zap,
  target: Target,
  history: History,
};

export const FactFigure = ({
  fact,
  className,
}: {
  fact: PlayerDnaFact;
  className?: string;
}): React.JSX.Element =>
  isCountableUnit(fact.unit) ? (
    <Ticker
      value={fact.value}
      duration={900}
      format={(value) => formatPlayerDnaValue(fact.unit, value)}
      className={className}
    />
  ) : (
    <span className={className} data-value={formatPlayerDnaValue(fact.unit, fact.value)}>
      {formatPlayerDnaValue(fact.unit, fact.value)}
    </span>
  );

const TraitCard = ({
  trait,
  index,
}: {
  trait: PlayerDnaProfile['traits'][number];
  index: number;
}): React.JSX.Element => {
  const Icon = ICONS[trait.icon];
  return (
    <article
      className={cn(
        'afterplay-player-dna-trait group/trait relative flex min-w-0 flex-col overflow-hidden rounded-md border border-line bg-cabinet/70 p-4',
        'transition-[border-color,background-color] duration-150 hover:border-phosphor/40 hover:bg-raised/70',
      )}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,rgb(255_179_71/0.55),transparent)] opacity-0 transition-opacity duration-150 group-hover/trait:opacity-100"
      />
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-9 flex-none place-items-center rounded-sm border border-phosphor/30 bg-phosphor-tint text-phosphor shadow-[0_0_12px_rgb(255_179_71/0.18)]">
          <Icon size={18} aria-hidden />
        </span>
        <span className="font-display text-small font-semibold text-dust tabular-nums">
          {String(index + 1).padStart(2, '0')}
        </span>
      </div>
      <GlowText
        as="div"
        tone="bone"
        className="mt-3 font-display text-[40px] leading-none font-bold text-bone tabular-nums"
      >
        <FactFigure fact={trait.fact} />
      </GlowText>
      <div className="mt-1 text-small text-dust">{trait.fact.label}</div>
      <h4 className="mt-3 text-lead leading-snug font-semibold text-bone">{trait.title}</h4>
      <p className="mt-1 text-body text-dust">{trait.body}</p>
    </article>
  );
};

export const PlayerDnaSheet = ({
  profile,
  generatedAt,
  actions,
}: {
  profile: PlayerDnaProfile;
  generatedAt: Date | null;
  actions: React.ReactNode;
}): React.JSX.Element => (
  <div className="grid gap-8 min-[1180px]:grid-cols-[minmax(0,0.85fr)_minmax(0,1.6fr)]">
    <div className="flex min-w-0 flex-col">
      <div className="flex items-center gap-2 text-small font-semibold text-dust">
        <Dna size={15} className="text-phosphor" aria-hidden />
        Player 1, all time
      </div>
      <GlowText
        as="h3"
        flicker
        className="afterplay-player-dna-archetype mt-3 font-display text-[clamp(52px,4.6vw,80px)] leading-[0.9] font-bold text-phosphor"
      >
        {profile.archetype}
      </GlowText>
      {profile.tagline && <p className="mt-4 text-lead text-bone">{profile.tagline}</p>}
      {profile.closingLine && (
        <p className="mt-3 border-l-2 border-phosphor/50 pl-3 text-body text-dust italic">
          {profile.closingLine}
        </p>
      )}

      {profile.didYouKnow && (
        <aside className="afterplay-player-dna-fact mt-6 rounded-md border border-tube/30 bg-tube/6 p-4">
          <div className="flex items-center gap-2 text-small font-semibold text-tube">
            <Sparkles size={14} aria-hidden />
            Did you know
          </div>
          <p className="mt-2 text-body text-bone">{profile.didYouKnow.text}</p>
          <div className="mt-3 flex flex-wrap items-baseline gap-x-2">
            <GlowText
              tone="tube"
              className="font-display text-[30px] leading-none font-bold text-tube tabular-nums"
            >
              <FactFigure fact={profile.didYouKnow.fact} />
            </GlowText>
            <span className="text-small text-dust">{profile.didYouKnow.fact.label}</span>
          </div>
        </aside>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-6">
        {actions}
        {generatedAt && (
          <span className="text-small text-dust">
            Read on{' '}
            {generatedAt.toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </span>
        )}
      </div>
    </div>

    <Stagger
      step={60}
      className="grid min-w-0 content-start gap-3 sm:grid-cols-2 min-[1500px]:grid-cols-3"
      aria-label="Your traits"
    >
      {profile.traits.map((trait, index) => (
        <TraitCard key={trait.fact.id} trait={trait} index={index} />
      ))}
    </Stagger>
  </div>
);

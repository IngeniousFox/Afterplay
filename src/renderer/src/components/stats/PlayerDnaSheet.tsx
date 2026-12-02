import { formatDayMonthYear } from '../../../../shared/format';
import {
  CalendarDays,
  ChevronRight,
  Clock,
  Coins,
  Compass,
  Dna,
  Flame,
  Gamepad2,
  Heart,
  History,
  Hourglass,
  Map as MapIcon,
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
  PLAYER_DNA_ATTRIBUTE_NAMES,
  formatPlayerDnaValue,
  isCountableUnit,
  type PlayerDnaAttributeId,
  type PlayerDnaDetails,
  type PlayerDnaFact,
  type PlayerDnaIcon,
  type PlayerDnaLevel,
  type PlayerDnaNextQuest,
  type PlayerDnaPreviousReading,
  type PlayerDnaProfile,
  type PlayerDnaRival,
  type PlayerDnaSignatureGame,
} from '../../../../shared/playerDna';
import { GameCover } from '../GameCover';
import { GlowText, ScanBeam, Stagger, Ticker, TiltCover, TiltGlare } from '../fx';
import { AttributesPanel } from './dna/AttributesPanel';
import { TraitViz } from './dna/TraitViz';

// LA FICHA DE PERSONAJE: el perfil ya escrito, como la pantalla de selección
// de personaje de una recreativa.
//
//   cabecera   clase (el arquetipo de la IA, con bloom y parpadeo de
//              encendido), tagline, nivel con su barra de XP y, si hubo una
//              lectura anterior, «since last reading».
//   fila 1     atributos (radar + barras, deterministas) | rasgo destacado
//              con su gráfica grande + juegos firma con portada.
//   fila 2     el resto de rasgos, cada uno con su mini gráfica; los anchos
//              se reparten según cuántos hay para no dejar huecos.
//   fila 3     némesis, alma gemela, siguiente misión y el dato curioso.
//   pie        la frase de cierre, Regenerate y la fecha.
//
// Las cifras salen SIEMPRE del hecho citado o de los datos deterministas de
// la ficha; la IA solo pone textos. Un perfil del prompt v1 (sin `sheet`) se
// pinta con lo que tiene: cabecera, rasgos y dato curioso.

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

const shortDate = (date: Date): string => formatDayMonthYear(date);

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
      format={(value) => formatPlayerDnaValue(fact.unit, value, fact.currency)}
      className={className}
    />
  ) : (
    <span
      className={className}
      data-value={formatPlayerDnaValue(fact.unit, fact.value, fact.currency)}
    >
      {formatPlayerDnaValue(fact.unit, fact.value, fact.currency)}
    </span>
  );

const cardClass = cn(
  'group/card relative flex min-w-0 flex-col overflow-hidden rounded-md border border-line bg-cabinet/70 p-4',
  'transition-[border-color,background-color] duration-150 hover:border-phosphor/40 hover:bg-raised/70',
);

// El filo de luz de arriba al pasar el ratón.
const CardEdge = (): React.JSX.Element => (
  <span
    aria-hidden
    className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent,rgb(255_179_71/0.55),transparent)] opacity-0 transition-opacity duration-150 group-hover/card:opacity-100"
  />
);

const Eyebrow = ({
  icon: Icon,
  children,
  className,
}: {
  icon: LucideIcon;
  children: React.ReactNode;
  className?: string;
}): React.JSX.Element => (
  <div className={cn('flex items-center gap-2 text-small font-semibold text-dust', className)}>
    <Icon size={14} aria-hidden />
    {children}
  </div>
);

// ── Cabecera: selección de personaje ─────────────────────────────────────

const LevelBadge = ({
  level,
  previousLevel,
}: {
  level: PlayerDnaLevel;
  previousLevel: number | null;
}): React.JSX.Element => {
  const span = level.nextLevelHours - level.levelStartHours;
  const progress = span > 0 ? ((level.totalHours - level.levelStartHours) / span) * 100 : 100;
  const toNext = Math.max(0, level.nextLevelHours - level.totalHours);
  return (
    <div className="afterplay-player-dna-level relative flex min-w-[17rem] flex-col justify-end rounded-md border border-phosphor/30 bg-cabinet/80 px-5 py-4 shadow-[inset_0_0_24px_rgb(255_179_71/0.06)]">
      <div className="flex items-end justify-between gap-4">
        <div className="flex items-end gap-2">
          <span className="pb-1 font-display text-[24px] leading-none font-bold text-dust">LV</span>
          <GlowText className="font-display text-[76px] leading-[0.8] font-bold text-phosphor tabular-nums">
            <Ticker value={level.level} duration={1100} />
          </GlowText>
        </div>
        {previousLevel !== null && previousLevel !== level.level && (
          <span className="pb-1 text-small font-semibold text-success">
            Up from LV {previousLevel}
          </span>
        )}
      </div>
      <div
        className="relative mt-3 h-2.5 overflow-hidden rounded-[3px] bg-raised"
        role="progressbar"
        aria-label={`Experience toward level ${level.level + 1}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
      >
        <span
          className="absolute inset-y-0 left-0 origin-left animate-grow-x bg-[linear-gradient(90deg,var(--color-tube),var(--color-phosphor))] shadow-[0_0_10px_rgb(255_179_71/0.5)] [animation-delay:250ms] motion-reduce:animate-none"
          style={{ width: `${Math.min(100, Math.max(2, progress))}%` }}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0,transparent_calc(10%-2px),var(--color-cabinet)_calc(10%-2px),var(--color-cabinet)_10%)]"
        />
      </div>
      <p className="mt-2 text-small text-dust">
        <span className="font-semibold text-bone tabular-nums">
          {formatPlayerDnaValue('hours', level.totalHours)}
        </span>{' '}
        played
        {level.nextLevelHours > level.totalHours && (
          <>
            {' '}
            · <span className="tabular-nums">{formatPlayerDnaValue('hours', toNext)}</span> to LV{' '}
            {level.level + 1}
          </>
        )}
      </p>
    </div>
  );
};

const SinceLastReading = ({
  previous,
  profile,
}: {
  previous: PlayerDnaPreviousReading;
  profile: PlayerDnaProfile;
}): React.JSX.Element => {
  const before = new Map((previous.attributes ?? []).map((entry) => [entry.id, entry.score]));
  const changes = (profile.sheet?.attributes ?? []).flatMap((attribute) => {
    const old = before.get(attribute.id);
    if (old === undefined || old === null || attribute.score === null) return [];
    const delta = attribute.score - old;
    return delta === 0 ? [] : [{ id: attribute.id, delta }];
  });
  const archetypeChanged = previous.archetype !== profile.archetype;
  return (
    <div className="afterplay-player-dna-evolution flex flex-wrap items-center gap-x-3 gap-y-2 rounded-sm border border-line bg-inset/60 px-3 py-2">
      <span className="flex items-center gap-1.5 text-small font-semibold text-bone">
        <History size={14} className="text-phosphor" aria-hidden />
        Since last reading
        <span className="font-normal text-dust">({shortDate(previous.generatedAt)})</span>
      </span>
      {archetypeChanged && (
        <span className="text-small text-dust">
          Class was <s className="text-dust decoration-live/70">{previous.archetype}</s>
        </span>
      )}
      {changes.map((change) => (
        <span
          key={change.id}
          className={cn(
            'rounded-sm border px-2 py-0.5 text-small font-semibold tabular-nums',
            change.delta > 0
              ? 'border-success/40 bg-success/10 text-success'
              : 'border-tube/40 bg-tube/10 text-tube',
          )}
        >
          {PLAYER_DNA_ATTRIBUTE_NAMES[change.id as PlayerDnaAttributeId]}{' '}
          {change.delta > 0 ? '▲' : '▼'} {Math.abs(change.delta)}
        </span>
      ))}
      {previous.attributes !== null && changes.length === 0 && (
        <span className="text-small text-dust">Your attributes held steady.</span>
      )}
    </div>
  );
};

const SheetHeader = ({
  profile,
  previous,
}: {
  profile: PlayerDnaProfile;
  previous: PlayerDnaPreviousReading | null;
}): React.JSX.Element => (
  <header className="relative isolate overflow-hidden rounded-md border border-line bg-[linear-gradient(120deg,rgb(255_179_71/0.10),transparent_55%),var(--color-cabinet)] px-6 py-5 max-[720px]:px-4">
    <ScanBeam every={9} className="-z-1" />
    <div className="grid items-end gap-6 min-[1180px]:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <Eyebrow icon={Dna} className="text-phosphor">
          Player 1 · Your class
          <span
            aria-hidden
            className="ml-1 font-display text-[13px] tracking-wide text-phosphor/80 uppercase animate-blink motion-reduce:animate-none"
          >
            Press start
          </span>
        </Eyebrow>
        <GlowText
          as="h3"
          flicker
          className="afterplay-player-dna-archetype mt-3 font-display text-[clamp(52px,4.8vw,88px)] leading-[0.88] font-bold text-phosphor"
        >
          {profile.archetype}
        </GlowText>
        {profile.tagline && (
          <p className="mt-4 max-w-[760px] text-lead text-bone">{profile.tagline}</p>
        )}
      </div>
      {profile.sheet && (
        <LevelBadge level={profile.sheet.level} previousLevel={previous?.level ?? null} />
      )}
    </div>
    {previous && (
      <div className="mt-5">
        <SinceLastReading previous={previous} profile={profile} />
      </div>
    )}
  </header>
);

// ── Rasgos ───────────────────────────────────────────────────────────────

type Trait = PlayerDnaProfile['traits'][number];

const TraitIcon = ({ trait }: { trait: Trait }): React.JSX.Element => {
  const Icon = ICONS[trait.icon];
  return (
    <span className="grid size-9 flex-none place-items-center rounded-sm border border-phosphor/30 bg-phosphor-tint text-phosphor shadow-[0_0_12px_rgb(255_179_71/0.18)]">
      <Icon size={18} aria-hidden />
    </span>
  );
};

const FeaturedTrait = ({
  trait,
  details,
}: {
  trait: Trait;
  details: PlayerDnaDetails | undefined;
}): React.JSX.Element => (
  <article
    className={cn(
      cardClass,
      'afterplay-player-dna-trait afterplay-player-dna-trait-featured @container isolate flex-1 border-phosphor/30 p-5',
    )}
  >
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-1 bg-[radial-gradient(80%_100%_at_100%_0%,rgb(255_179_71/0.09),transparent_70%)]"
    />
    <CardEdge />
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <TraitIcon trait={trait} />
        <span className="text-small font-semibold text-phosphor">Defining trait</span>
      </div>
      <span className="font-display text-small font-semibold text-dust tabular-nums">01</span>
    </div>
    <div className="mt-4 grid flex-1 items-center gap-5 @[34rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <GlowText
          as="div"
          tone="bone"
          className="font-display text-[72px] leading-[0.85] font-bold text-bone tabular-nums"
        >
          <FactFigure fact={trait.fact} />
        </GlowText>
        <div className="mt-2 text-body text-dust">{trait.fact.label}</div>
        <h4 className="mt-4 font-display text-[28px] leading-tight font-bold text-bone">
          {trait.title}
        </h4>
        <p className="mt-1 text-lead text-dust">{trait.body}</p>
      </div>
      <TraitViz fact={trait.fact} details={details} size="lg" className="justify-center" />
    </div>
  </article>
);

const TraitCard = ({
  trait,
  index,
  details,
  className,
}: {
  trait: Trait;
  index: number;
  details: PlayerDnaDetails | undefined;
  className?: string;
}): React.JSX.Element => (
  <article className={cn(cardClass, 'afterplay-player-dna-trait @container', className)}>
    <CardEdge />
    <div className="flex items-start justify-between gap-3">
      <TraitIcon trait={trait} />
      <span className="font-display text-small font-semibold text-dust tabular-nums">
        {String(index + 1).padStart(2, '0')}
      </span>
    </div>
    <div className="mt-3 grid flex-1 gap-4 @[30rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] @[30rem]:items-center">
      <div className="min-w-0">
        <GlowText
          as="div"
          tone="bone"
          className="font-display text-[44px] leading-none font-bold text-bone tabular-nums"
        >
          <FactFigure fact={trait.fact} />
        </GlowText>
        <div className="mt-1 text-small text-dust">{trait.fact.label}</div>
      </div>
      <TraitViz fact={trait.fact} details={details} className="@[30rem]:justify-end" />
    </div>
    <h4 className="mt-4 text-lead leading-snug font-semibold text-bone">{trait.title}</h4>
    <p className="mt-1 text-body text-dust">{trait.body}</p>
  </article>
);

// Anchos por número de tarjetas, para que ninguna fila quede coja.
// Estrecho: 2 columnas. Ancho (≥1180): 6 columnas.
const TRAIT_SPANS: Record<number, string[]> = {
  1: ['col-span-2 min-[1180px]:col-span-6'],
  2: ['min-[1180px]:col-span-3', 'min-[1180px]:col-span-3'],
  3: ['min-[1180px]:col-span-2', 'min-[1180px]:col-span-2', 'col-span-2 min-[1180px]:col-span-2'],
  4: [
    'min-[1180px]:col-span-3',
    'min-[1180px]:col-span-3',
    'min-[1180px]:col-span-3',
    'min-[1180px]:col-span-3',
  ],
  5: [
    'min-[1180px]:col-span-2',
    'min-[1180px]:col-span-2',
    'min-[1180px]:col-span-2',
    'min-[1180px]:col-span-3',
    'col-span-2 min-[1180px]:col-span-3',
  ],
  6: [
    'min-[1180px]:col-span-2',
    'min-[1180px]:col-span-2',
    'min-[1180px]:col-span-2',
    'min-[1180px]:col-span-2',
    'min-[1180px]:col-span-2',
    'min-[1180px]:col-span-2',
  ],
};

// Fila de abajo: 2 columnas en estrecho, 12 en ancho.
const EXTRA_SPANS: Record<number, string[]> = {
  1: ['col-span-2 min-[1180px]:col-span-12'],
  2: ['min-[1180px]:col-span-6', 'min-[1180px]:col-span-6'],
  3: ['min-[1180px]:col-span-4', 'min-[1180px]:col-span-4', 'col-span-2 min-[1180px]:col-span-4'],
  4: [
    'min-[1180px]:col-span-3',
    'min-[1180px]:col-span-3',
    'min-[1180px]:col-span-3',
    'min-[1180px]:col-span-3',
  ],
};

// ── Juegos firma ─────────────────────────────────────────────────────────

const SignatureGames = ({ games }: { games: PlayerDnaSignatureGame[] }): React.JSX.Element => (
  <section
    aria-label="Signature games"
    className="afterplay-player-dna-signature @container flex min-w-0 flex-col rounded-md border border-line bg-cabinet/70 p-4"
  >
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h4 className="font-display text-[22px] leading-none font-bold text-bone">Signature games</h4>
      <span className="text-small text-dust">Your top 3 by hours</span>
    </div>
    <Stagger
      step={70}
      className="mt-3 grid flex-1 content-around gap-3 @[42rem]:grid-cols-3 @[42rem]:content-start"
    >
      {games.map((game, index) => (
        <div key={game.gameId} className="flex min-w-0 gap-3">
          <TiltCover className="flex-none rounded-sm">
            <span className="relative block w-[84px] overflow-hidden rounded-sm border border-line shadow-lift">
              <GameCover url={game.coverUrl} className="aspect-[3/4] w-full" iconSize={22} />
              <TiltGlare />
              <span className="absolute top-1 left-1 rounded-[3px] bg-ink/80 px-1.5 py-0.5 font-display text-small leading-none font-bold text-phosphor">
                #{index + 1}
              </span>
            </span>
          </TiltCover>
          <div className="min-w-0">
            <div className="text-body leading-snug font-semibold break-words text-bone">
              {game.title}
            </div>
            <GlowText className="mt-1 block font-display text-[28px] leading-none font-bold text-phosphor tabular-nums">
              <FactFigure fact={game.fact} />
            </GlowText>
            {game.caption && <p className="mt-1.5 text-small text-dust italic">{game.caption}</p>}
          </div>
        </div>
      ))}
    </Stagger>
  </section>
);

// ── Némesis, alma gemela, misión, dato curioso ───────────────────────────

const RivalCard = ({
  rival,
  role,
  className,
}: {
  rival: PlayerDnaRival;
  role: 'nemesis' | 'soulmate';
  className?: string;
}): React.JSX.Element => {
  const nemesis = role === 'nemesis';
  return (
    <article
      className={cn(
        cardClass,
        nemesis ? 'afterplay-player-dna-nemesis' : 'afterplay-player-dna-soulmate',
        className,
      )}
    >
      <CardEdge />
      <Eyebrow icon={nemesis ? Skull : Heart} className={nemesis ? 'text-live' : 'text-tube'}>
        {nemesis ? 'Nemesis' : 'Soulmate genre'}
      </Eyebrow>
      <div className="mt-3 flex min-w-0 gap-3">
        {rival.kind === 'game' && (
          <GameCover
            url={rival.coverUrl}
            className="aspect-[3/4] w-14 flex-none overflow-hidden rounded-sm border border-line"
            iconSize={16}
          />
        )}
        <div className="min-w-0">
          <GlowText
            as="div"
            tone={nemesis ? 'live' : 'tube'}
            className="font-display text-[32px] leading-none font-bold break-words text-bone"
          >
            {rival.name}
          </GlowText>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
            <span
              className={cn(
                'font-display text-[26px] leading-none font-bold tabular-nums',
                nemesis ? 'text-live' : 'text-tube',
              )}
            >
              <FactFigure fact={rival.fact} />
            </span>
            <span className="text-small text-dust">{rival.fact.label}</span>
          </div>
          {rival.secondary && (
            <div className="mt-1 text-small text-dust">
              <span className="font-semibold text-bone tabular-nums">
                {formatPlayerDnaValue(
                  rival.secondary.unit,
                  rival.secondary.value,
                  rival.secondary.currency,
                )}
              </span>{' '}
              {rival.secondary.label}
            </div>
          )}
        </div>
      </div>
      {rival.title && (
        <h4 className="mt-3 text-lead leading-snug font-semibold text-bone">{rival.title}</h4>
      )}
      {rival.text && <p className="mt-1 text-body text-dust">{rival.text}</p>}
    </article>
  );
};

const NextQuestCard = ({
  quest,
  className,
}: {
  quest: PlayerDnaNextQuest;
  className?: string;
}): React.JSX.Element => (
  <article className={cn(cardClass, 'afterplay-player-dna-quest border-phosphor/30', className)}>
    <CardEdge />
    <Eyebrow icon={MapIcon} className="text-phosphor">
      Next quest, from your Plan
    </Eyebrow>
    <div className="mt-3 flex min-w-0 gap-3">
      <TiltCover className="flex-none rounded-sm">
        <span className="relative block w-[72px] overflow-hidden rounded-sm border border-line shadow-lift">
          <GameCover url={quest.coverUrl} className="aspect-[3/4] w-full" iconSize={18} />
          <TiltGlare />
        </span>
      </TiltCover>
      <div className="min-w-0">
        <div className="font-display text-[26px] leading-tight font-bold break-words text-bone">
          {quest.title}
        </div>
        {quest.genres.length > 0 && (
          <div className="mt-1 text-small text-dust">{quest.genres.join(' · ')}</div>
        )}
        {quest.hltbMain !== null && (
          <div className="mt-1 flex items-center gap-1.5 text-small text-dust">
            <Hourglass size={13} aria-hidden className="text-phosphor" />
            <span className="font-semibold text-bone tabular-nums">
              {formatPlayerDnaValue('hours', quest.hltbMain)}
            </span>
            main story on HowLongToBeat
          </div>
        )}
      </div>
    </div>
    <p className="mt-3 flex gap-1.5 text-body text-bone">
      <ChevronRight size={16} aria-hidden className="mt-0.5 flex-none text-phosphor" />
      <span>{quest.text}</span>
    </p>
  </article>
);

const DidYouKnowCard = ({
  didYouKnow,
  className,
}: {
  didYouKnow: NonNullable<PlayerDnaProfile['didYouKnow']>;
  className?: string;
}): React.JSX.Element => (
  <aside
    className={cn(
      'afterplay-player-dna-fact relative flex min-w-0 flex-col rounded-md border border-tube/30 bg-tube/6 p-4',
      className,
    )}
  >
    <Eyebrow icon={Sparkles} className="text-tube">
      Did you know
    </Eyebrow>
    <p className="mt-2 text-body text-bone">{didYouKnow.text}</p>
    <div className="mt-auto flex flex-wrap items-baseline gap-x-2 pt-3">
      <GlowText
        tone="tube"
        className="font-display text-[34px] leading-none font-bold text-tube tabular-nums"
      >
        <FactFigure fact={didYouKnow.fact} />
      </GlowText>
      <span className="text-small text-dust">{didYouKnow.fact.label}</span>
    </div>
  </aside>
);

// ── La ficha ─────────────────────────────────────────────────────────────

export const PlayerDnaSheet = ({
  profile,
  generatedAt,
  previous,
  actions,
}: {
  profile: PlayerDnaProfile;
  generatedAt: Date | null;
  previous: PlayerDnaPreviousReading | null;
  actions: React.ReactNode;
}): React.JSX.Element => {
  const sheet = profile.sheet;
  const details = sheet?.details;
  // Con ficha, el primer rasgo es el destacado; sin ficha (v1), todos iguales.
  const [featured, ...rest] = profile.traits;
  const gridTraits = sheet ? rest : profile.traits;
  const traitSpans = TRAIT_SPANS[gridTraits.length] ?? [];

  const extras: { key: string; render: (className: string) => React.ReactNode }[] = [];
  if (sheet?.nemesis) {
    const nemesis = sheet.nemesis;
    extras.push({
      key: 'nemesis',
      render: (className) => <RivalCard rival={nemesis} role="nemesis" className={className} />,
    });
  }
  if (sheet?.soulmate) {
    const soulmate = sheet.soulmate;
    extras.push({
      key: 'soulmate',
      render: (className) => <RivalCard rival={soulmate} role="soulmate" className={className} />,
    });
  }
  if (sheet?.nextQuest) {
    const quest = sheet.nextQuest;
    extras.push({
      key: 'quest',
      render: (className) => <NextQuestCard quest={quest} className={className} />,
    });
  }
  if (profile.didYouKnow) {
    const didYouKnow = profile.didYouKnow;
    extras.push({
      key: 'fact',
      render: (className) => <DidYouKnowCard didYouKnow={didYouKnow} className={className} />,
    });
  }
  const extraSpans = EXTRA_SPANS[extras.length] ?? [];

  const previousScores =
    previous?.attributes != null
      ? new Map(previous.attributes.map((entry) => [entry.id, entry.score]))
      : null;

  return (
    <div className="flex flex-col gap-5">
      <SheetHeader profile={profile} previous={previous} />

      {sheet && featured && (
        <>
          <AttributesPanel attributes={sheet.attributes} previous={previousScores} />
          <div className="grid items-stretch gap-5 min-[1180px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <FeaturedTrait trait={featured} details={details} />
            {sheet.signatureGames.length > 0 && <SignatureGames games={sheet.signatureGames} />}
          </div>
        </>
      )}

      {gridTraits.length > 0 && (
        <Stagger
          step={60}
          className="grid grid-cols-2 gap-4 min-[1180px]:grid-cols-6"
          aria-label="Your traits"
        >
          {gridTraits.map((trait, index) => (
            <TraitCard
              key={trait.fact.id}
              trait={trait}
              index={sheet ? index + 1 : index}
              details={details}
              className={traitSpans[index]}
            />
          ))}
        </Stagger>
      )}

      {extras.length > 0 && (
        <Stagger step={60} className="grid grid-cols-2 gap-4 min-[1180px]:grid-cols-12">
          {extras.map((extra, index) => (
            <div key={extra.key} className={cn('flex min-w-0', extraSpans[index])}>
              {extra.render('flex-1')}
            </div>
          ))}
        </Stagger>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-5">
        {profile.closingLine ? (
          <p className="min-w-0 flex-1 font-display text-[24px] leading-tight font-semibold text-bone">
            <span className="text-phosphor" aria-hidden>
              &gt;{' '}
            </span>
            {profile.closingLine}
            <span
              aria-hidden
              className="ml-1 inline-block animate-blink text-phosphor motion-reduce:animate-none"
            >
              _
            </span>
          </p>
        ) : (
          <span className="flex-1" />
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {generatedAt && (
            <span className="text-small text-dust">Read on {shortDate(generatedAt)}</span>
          )}
          {actions}
        </div>
      </footer>
    </div>
  );
};

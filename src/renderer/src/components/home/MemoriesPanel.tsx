import { BookOpen, ChevronLeft, ChevronRight, Gamepad2, History, Lightbulb } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { GameId } from '../../../../shared/entityIds';
import type { GameListItem, GeneratedMemorySummary } from '../../../../shared/types';
import { isQuietRecap, isRecapV6 } from '../../../../shared/memory/payload';
import { useCuriosities } from '../../hooks/curiosities';
import { useMemories } from '../../hooks/memories';
import { useSessionsInRange } from '../../hooks/sessions';
import { useCredentials } from '../../hooks/settings';
import { useImageSrc } from '../../hooks/useImageSrc';
import { usePageVisible } from '../../hooks/usePageVisible';
import { DAY_MS, startOfDayMs } from '../../lib/dateMath';
import { formatHours, pluralize } from '../../lib/format';
import { ScanLines, Vignette } from '../fx/Backdrop';
import { useReducedMotion } from '../fx/motion';
import { focusRing, iconButtonClass } from '../shell/controls';
import { useShell } from '../shell/shellContext';

// "Memories" de Home: tarjetas con arte que rotan solas (y se pasan a mano).
// Nada inventado; cada tarjeta sale de algo que la app ya tiene:
//
//   · A year ago   las sesiones del mismo mes del año pasado
//                  (useSessionsInRange): el juego al que más le diste, sus
//                  horas y, si existe, el titular del recap de ese mes.
//   · Did you know las curiosidades generadas (useCuriosities) del juego del
//                  héroe de Home (el que está en marcha o el último jugado) o,
//                  si ese no tiene, del siguiente jugado más reciente que sí.
//                  Cambia de curiosidad cada día.
//   · Your story   el último recap mensual del Loop (useMemories), con el arte
//                  del juego más jugado ese mes y la puerta al Journey.
//
// Sin ninguna tarjeta: con clave de Anthropic no se pinta nada (aún no hay
// nada generado y no hay nada que pedir); sin clave, un estado vacío que lleva
// a Ajustes > Integrations. Con tarjetas pero sin clave, una línea al pie.
//
// La rotación (12 s) se para con el ratón o el foco dentro, con la ventana
// oculta y con reduced motion.

const ROTATE_MS = 12_000;
const CURIOSITY_SCAN = 10;

type Slide = {
  key: string;
  kind: 'year-ago' | 'curiosity' | 'story';
  eyebrow: string;
  title: string;
  body: string | null;
  game: GameListItem | null;
  action: { label: string; onClick: () => void } | null;
};

const monthName = (year: number, month: number, withYear: boolean): string =>
  new Date(year, month, 1).toLocaleDateString('en-US', {
    month: 'long',
    ...(withYear ? { year: 'numeric' } : {}),
  });

const scopeKeyOf = (year: number, month: number): string =>
  `${year}-${String(month + 1).padStart(2, '0')}`;

// El juego con más tiempo en unas sesiones, y los totales del mes.
const monthSummary = (
  sessions: { gameId: GameId; durationSec: number | null }[],
): { topGameId: GameId | null; seconds: number; count: number; games: number } => {
  const byGame = new Map<GameId, number>();
  let seconds = 0;
  for (const session of sessions) {
    const value = session.durationSec ?? 0;
    seconds += value;
    byGame.set(session.gameId, (byGame.get(session.gameId) ?? 0) + value);
  }
  let topGameId: GameId | null = null;
  let best = -1;
  for (const [gameId, value] of byGame) {
    if (value > best) {
      best = value;
      topGameId = gameId;
    }
  }
  return { topGameId, seconds, count: sessions.length, games: byGame.size };
};

export const MemoriesPanel = ({
  games,
  hero,
}: {
  games: GameListItem[];
  hero: GameListItem | null;
}): React.JSX.Element | null => {
  const navigate = useNavigate();
  const shell = useShell();
  const { data: credentials } = useCredentials();
  const { data: memories = [] } = useMemories();
  const { data: curiosityRows = [] } = useCuriosities();
  const hasKey = Boolean(credentials?.anthropicApiKey);

  // El mes en curso se fija al montar: Home no cambia de "hace un año" a mitad.
  const [today] = useState(() => new Date());
  const year = today.getFullYear();
  const month = today.getMonth();

  const yearAgoRange = useMemo(
    () => ({ from: new Date(year - 1, month, 1), to: new Date(year - 1, month + 1, 1) }),
    [year, month],
  );
  const { data: yearAgoSessions = [] } = useSessionsInRange(yearAgoRange);

  // El último recap de mes, como en el salón de la TV.
  const latestStory = useMemo((): GeneratedMemorySummary | null => {
    // Las líneas de meses tranquilos (J3) no son "tu historia del mes".
    const months = memories.filter(
      (memory) => memory.scopeType === 'month' && !isQuietRecap(memory.payload),
    );
    return months.sort((a, b) => b.scopeKey.localeCompare(a.scopeKey))[0] ?? null;
  }, [memories]);
  const storyRange = useMemo(() => {
    if (!latestStory) return null;
    const [storyYear, storyMonth] = latestStory.scopeKey.split('-').map(Number);
    if (!storyYear || !storyMonth) return null;
    return { from: new Date(storyYear, storyMonth - 1, 1), to: new Date(storyYear, storyMonth, 1) };
  }, [latestStory]);
  const { data: storySessions = [] } = useSessionsInRange(storyRange);

  const gamesById = useMemo(() => new Map(games.map((game) => [game.id, game])), [games]);
  const openJourney = (scopeKey: string): void => {
    navigate(`/stats?view=journey&month=${scopeKey}`);
  };

  const slides: Slide[] = [];

  const yearAgo = monthSummary(yearAgoSessions);
  const yearAgoKey = scopeKeyOf(year - 1, month);
  const yearAgoGame = yearAgo.topGameId ? (gamesById.get(yearAgo.topGameId) ?? null) : null;
  if (yearAgoGame) {
    const recap = memories.find(
      (memory) => memory.scopeType === 'month' && memory.scopeKey === yearAgoKey,
    );
    const others = yearAgo.games - 1;
    slides.push({
      key: `year-ago-${yearAgoKey}`,
      kind: 'year-ago',
      eyebrow: `A year ago · ${monthName(year - 1, month, true)}`,
      title: `You were playing ${yearAgoGame.title}`,
      body:
        recap?.payload.headline ??
        `${formatHours(yearAgo.seconds / 3600)} over ${pluralize(yearAgo.count, 'session')} that month${
          others > 0 ? `, and ${pluralize(others, 'other game')} besides` : ''
        }.`,
      game: yearAgoGame,
      action: recap
        ? { label: 'Read that month', onClick: () => openJourney(yearAgoKey) }
        : { label: 'Open game', onClick: () => navigate(`/games/${yearAgoGame.id}`) },
    });
  }

  // La curiosidad: del héroe y, si no tiene, del jugado más reciente que sí.
  const curiosity = ((): { game: GameListItem; text: string } | null => {
    const byGame = new Map<GameId, string[]>();
    for (const row of curiosityRows) {
      const list = byGame.get(row.gameId) ?? [];
      list.push(row.text);
      byGame.set(row.gameId, list);
    }
    const candidates = [
      ...(hero ? [hero] : []),
      ...games
        .filter((game) => game.lastPlayedAt !== null && game.id !== hero?.id)
        .sort((a, b) => (b.lastPlayedAt?.getTime() ?? 0) - (a.lastPlayedAt?.getTime() ?? 0))
        .slice(0, CURIOSITY_SCAN),
    ];
    for (const game of candidates) {
      const texts = byGame.get(game.id);
      if (!texts || texts.length === 0) continue;
      // Una al día: cambia de un día a otro, no en cada repintado.
      const dayIndex = Math.floor(startOfDayMs(today) / DAY_MS);
      return { game, text: texts[dayIndex % texts.length] };
    }
    return null;
  })();
  if (curiosity) {
    const { game } = curiosity;
    slides.push({
      key: `curiosity-${game.id}`,
      kind: 'curiosity',
      eyebrow: `Did you know? · ${game.title}`,
      title: curiosity.text,
      body: null,
      game,
      action: { label: 'Open game', onClick: () => navigate(`/games/${game.id}`) },
    });
  }

  if (latestStory && latestStory.scopeKey !== yearAgoKey) {
    const [storyYear, storyMonth] = latestStory.scopeKey.split('-').map(Number);
    const storyGameId = monthSummary(storySessions).topGameId;
    slides.push({
      key: `story-${latestStory.scopeKey}`,
      kind: 'story',
      eyebrow: `Your ${monthName(storyYear, storyMonth - 1, storyYear !== year)} story`,
      title: latestStory.payload.headline,
      // v6 trae un subtítulo que cuenta el mes en una línea; v5, el cierre.
      body:
        (isRecapV6(latestStory.payload) && latestStory.payload.kind === 'month'
          ? latestStory.payload.standfirst
          : '') ||
        latestStory.payload.closingLine ||
        null,
      game: storyGameId ? (gamesById.get(storyGameId) ?? null) : null,
      action: {
        label: 'Read it in your Journey',
        onClick: () => openJourney(latestStory.scopeKey),
      },
    });
  }

  if (slides.length === 0) {
    if (!credentials || hasKey) return null;
    return (
      <section
        aria-label="Memories"
        className="flex min-w-0 flex-1 flex-col justify-center rounded-md border border-dashed border-line-strong bg-panel/60 px-7 py-6"
      >
        <span className="flex size-10 items-center justify-center rounded-sm bg-tube/12">
          <BookOpen aria-hidden size={18} className="text-tube" />
        </span>
        <h2 className="mt-3 text-lead font-semibold text-bone">Memories and trivia</h2>
        <p className="mt-1 max-w-110 text-small text-dust">
          With an Anthropic key, Afterplay writes the story of each month you play and finds trivia
          about your games. They show up here.
        </p>
        <div className="mt-4">
          <button
            type="button"
            onClick={() => shell.openSettings({ section: 'integrations' })}
            className={cn(
              'inline-flex items-center gap-1.5 text-small font-semibold text-phosphor hover:underline',
              focusRing,
            )}
          >
            Open Integrations
            <ChevronRight aria-hidden size={14} />
          </button>
        </div>
      </section>
    );
  }

  return (
    <MemoriesCarousel
      slides={slides}
      keyHint={
        hasKey || !credentials ? null : (
          <button
            type="button"
            onClick={() => shell.openSettings({ section: 'integrations' })}
            className={cn('text-micro text-dust hover:text-bone hover:underline', focusRing)}
          >
            Add an Anthropic key for stories and trivia
          </button>
        )
      }
    />
  );
};

const KIND_ICON = { 'year-ago': History, curiosity: Lightbulb, story: BookOpen } as const;

const MemoriesCarousel = ({
  slides,
  keyHint,
}: {
  slides: Slide[];
  keyHint: React.ReactNode;
}): React.JSX.Element => {
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const reduced = useReducedMotion();
  const visible = usePageVisible();
  const count = slides.length;
  const current = slides[index % count];
  const auto = count > 1 && !held && !reduced && visible;

  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => setIndex((value) => (value + 1) % count), ROTATE_MS);
    return () => clearTimeout(timer);
  }, [auto, count, index]);

  const go = (step: number): void => setIndex((value) => (value + step + count) % count);
  const Icon = KIND_ICON[current.kind];

  return (
    <section
      aria-label="Memories"
      aria-roledescription="carousel"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHeld(false);
      }}
      className="relative isolate flex min-h-70 min-w-0 flex-1 flex-col overflow-hidden rounded-md border border-line bg-panel"
    >
      <SlideArt key={`art-${current.key}`} game={current.game} />

      <div
        key={current.key}
        aria-live={auto ? 'off' : 'polite'}
        className="relative flex flex-1 animate-screen-in flex-col justify-end px-7 pt-6 pb-5"
      >
        <p className="flex items-center gap-2 text-small font-semibold text-tube">
          <Icon aria-hidden size={15} className="flex-none" />
          {current.eyebrow}
        </p>
        <h2
          className={cn(
            'mt-3 max-w-[34rem] text-bone [text-shadow:0_2px_16px_rgb(3_6_7/0.7)]',
            current.kind === 'curiosity'
              ? 'text-lead font-semibold'
              : 'font-display text-title font-bold',
          )}
        >
          {current.title}
        </h2>
        {current.body && (
          <p className="mt-2 max-w-[34rem] text-body text-bone/80 [text-shadow:0_1px_10px_rgb(3_6_7/0.8)]">
            {current.body}
          </p>
        )}
        {current.action && (
          <div className="mt-4">
            <button
              type="button"
              onClick={current.action.onClick}
              className={cn(
                'inline-flex items-center gap-1.5 text-small font-semibold text-phosphor hover:underline',
                focusRing,
              )}
            >
              {current.action.label}
              <ChevronRight aria-hidden size={14} />
            </button>
          </div>
        )}
      </div>

      <div className="relative flex flex-wrap items-center gap-x-4 gap-y-2 px-7 pb-4">
        <div className="min-w-0 flex-1">{keyHint}</div>
        {count > 1 && (
          <div className="flex items-center gap-1.5">
            <ol aria-label="Choose a memory" className="mr-1 flex items-center gap-1.5">
              {slides.map((slide, slideIndex) => (
                <li key={slide.key}>
                  <button
                    type="button"
                    onClick={() => setIndex(slideIndex)}
                    aria-label={`Show ${slide.eyebrow}`}
                    aria-current={slideIndex === index % count || undefined}
                    className={cn(
                      'block h-1.5 rounded-full transition-[width,background-color] duration-200 ease-out',
                      slideIndex === index % count
                        ? 'w-5 bg-phosphor'
                        : 'w-1.5 bg-bone/30 hover:bg-bone/60',
                      focusRing,
                    )}
                  />
                </li>
              ))}
            </ol>
            <button
              type="button"
              onClick={() => go(-1)}
              aria-label="Previous memory"
              className={cn(iconButtonClass, 'size-7.5')}
            >
              <ChevronLeft aria-hidden size={16} />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              aria-label="Next memory"
              className={cn(iconButtonClass, 'size-7.5')}
            >
              <ChevronRight aria-hidden size={16} />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};

// El arte de la tarjeta: el banner del juego a la derecha, fundido hacia el
// panel por la izquierda para que el texto se lea; sin banner, la carátula
// desenfocada; sin nada, un mando tenue.
const SlideArt = ({ game }: { game: GameListItem | null }): React.JSX.Element => {
  const heroSrc = useImageSrc(game?.heroUrl ?? null, 'heroes');
  const coverSrc = useImageSrc(game?.coverUrl ?? null, 'covers');
  return (
    <div aria-hidden className="absolute inset-0 -z-10 animate-fade-in overflow-hidden">
      {heroSrc ? (
        <img
          src={heroSrc}
          alt=""
          className="absolute inset-y-0 right-0 h-full w-[78%] animate-ken-burns object-cover motion-reduce:animate-none"
        />
      ) : coverSrc ? (
        <img
          src={coverSrc}
          alt=""
          className="absolute inset-y-0 right-0 h-full w-[78%] scale-110 object-cover blur-lg brightness-75"
        />
      ) : (
        <Gamepad2
          size={120}
          strokeWidth={1}
          className="absolute top-1/2 right-12 -translate-y-1/2 text-dust/15"
        />
      )}
      <ScanLines />
      <Vignette />
      <span className="absolute inset-0 bg-[linear-gradient(90deg,var(--color-panel)_22%,rgb(23_29_32/0.82)_48%,rgb(23_29_32/0.25)_100%)]" />
    </div>
  );
};

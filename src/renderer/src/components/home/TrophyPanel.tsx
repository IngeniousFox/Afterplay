import { Trophy } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { GameListItem } from '../../../../shared/types';
import { playedDayKeysOf } from '../../../../shared/domain/sessionStats';
import { currentStreak, longestStreak } from '../../../../shared/domain/streaks';
import { useAchievementsStatus } from '../../hooks/achievements';
import { useSessionStats } from '../../hooks/stats';
import { useImageSrc } from '../../hooks/useImageSrc';
import { useOffscreenAnimation } from '../../hooks/useOffscreenAnimation';
import { requestAchievementFlash } from '../../lib/achievementFlash';
import { ULTRA_RARE, percentLabel, rarityAccent } from '../../lib/achievements';
import { DAY_MS, addDays, startOfDay, startOfDayMs } from '../../lib/dateMath';
import { formatHours, pluralize } from '../../lib/format';
import { GlowText } from '../fx/GlowText';
import { Stagger } from '../fx/Stagger';
import { Ticker } from '../fx/Ticker';
import { focusRing } from '../shell/controls';
import { Tip, TipBody } from '../ui/tip';
import { useShell } from '../shell/shellContext';
import { useRecentUnlocks, type RecentUnlock } from './useRecentUnlocks';

// "Your run" de Home: la racha de días jugando y los últimos logros.
//
// La racha sale de los mismos días que usa Stats: los días con sesión que el main
// ya agrega (useSessionStats → playedDayKeysOf) y las funciones de
// shared/domain/streaks. Aquí no se cuenta nada nuevo. Encima, las dos últimas
// semanas como casillas encendidas o apagadas, con el mismo dato.
//
// Los logros salen de useRecentUnlocks (los juegos tocados hace poco, con la
// query de la ficha). Rareza con el color de la casa (rarityAccent) y los
// ultra raros (<5 %) con el destello que cruza los del Hall of fame de Stats.

const RECENT_UNLOCKS = 5;
const STRIP_DAYS = 14;

const unlockDateLabel = (at: Date): string => {
  const days = Math.round((startOfDayMs(new Date()) - startOfDayMs(at)) / DAY_MS);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return at.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(at.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
  });
};

export const TrophyPanel = ({ games }: { games: GameListItem[] }): React.JSX.Element => {
  const navigate = useNavigate();
  const shell = useShell();
  const { data: sessionStats } = useSessionStats();
  const { unlocks, isLoading } = useRecentUnlocks(games, RECENT_UNLOCKS);
  const { data: achievementsStatus } = useAchievementsStatus();
  // Sin estado todavía no se sugiere nada: mejor callar que mandar a Ajustes
  // a quien ya lo tiene configurado.
  const connected =
    !achievementsStatus ||
    (achievementsStatus.hasApiKey && achievementsStatus.hasUserId) ||
    achievementsStatus.hasRaCredentials;

  const streak = useMemo(() => {
    const dayKeys = sessionStats ? playedDayKeysOf(sessionStats) : new Set<number>();
    const today = startOfDay(new Date());
    const dayByMs = new Map((sessionStats?.days ?? []).map((day) => [day.dayMs, day]));
    return {
      current: currentStreak(dayKeys),
      longest: longestStreak(dayKeys),
      // De más antiguo a hoy.
      strip: Array.from({ length: STRIP_DAYS }, (_, index) => {
        const day = addDays(today, index - (STRIP_DAYS - 1));
        const stats = dayByMs.get(day.getTime());
        return {
          key: day.getTime(),
          played: dayKeys.has(day.getTime()),
          day,
          seconds: stats?.seconds ?? 0,
          sessions: stats ? stats.closed + stats.opened : 0,
        };
      }),
    };
  }, [sessionStats]);
  const active = streak.current > 0;

  return (
    <section
      aria-label="Your run"
      className="flex min-w-0 flex-col rounded-md border border-line bg-panel px-6 pt-5 pb-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-lead font-semibold text-bone">Daily streak</h2>
        <span className="text-small text-dust">
          Best {pluralize(Math.max(streak.longest, streak.current), 'day')}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-end gap-x-6 gap-y-3">
        <p className="flex items-baseline gap-2">
          {active ? (
            <GlowText
              flicker
              className="font-display text-stat font-bold text-phosphor tabular-nums"
            >
              <Ticker value={streak.current} />
            </GlowText>
          ) : (
            <span className="font-display text-stat font-bold text-bone tabular-nums">0</span>
          )}
          <span className="font-display text-title font-bold text-dust">
            {streak.current === 1 ? 'day' : 'days'}
          </span>
        </p>
        <p className="mb-1.5 min-w-0 flex-1 text-small text-dust">
          {active
            ? streak.current >= streak.longest
              ? 'Your longest run yet. Keep it going tonight.'
              : `${pluralize(streak.longest - streak.current, 'day')} shy of your best.`
            : 'Play today to start a new run.'}
        </p>
      </div>

      {/* Las dos últimas semanas, día a día. Hoy, con borde. */}
      <ol aria-label="Days played in the last two weeks" className="mt-3 grid grid-cols-14 gap-1">
        {streak.strip.map((cell, index) => {
          const today = index === STRIP_DAYS - 1;
          const dayLabel = cell.day.toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
          });
          const label = `${dayLabel}: ${cell.played ? 'played' : 'not played'}`;
          return (
            <li key={cell.key} className="group/day h-3">
              <span className="sr-only">{label}</span>
              {/* El tooltip de la app (ui/tip), no el cartel gris de `title`. */}
              <Tip
                label={
                  <TipBody
                    title={today ? `${dayLabel} · Today` : dayLabel}
                    detail={
                      cell.played
                        ? pluralize(cell.sessions, 'session')
                        : today
                          ? 'Nothing yet today'
                          : 'No play'
                    }
                    value={cell.played ? formatHours(cell.seconds / 3600) : undefined}
                    tone="phosphor"
                  />
                }
              >
                <span
                  aria-hidden
                  className={cn(
                    'block h-full origin-bottom rounded-[2px] transition-[scale,filter] duration-150 group-hover/day:scale-y-150 group-hover/day:brightness-125 motion-reduce:transition-none motion-reduce:group-hover/day:scale-y-100',
                    cell.played ? 'bg-phosphor' : 'bg-line-strong',
                    cell.played &&
                      active &&
                      index >= STRIP_DAYS - streak.current &&
                      'shadow-glow-bar',
                    today && 'ring-1 ring-bone/50 ring-offset-1 ring-offset-panel',
                  )}
                />
              </Tip>
            </li>
          );
        })}
      </ol>

      <div className="mt-5 flex items-baseline justify-between gap-4 border-t border-line pt-4">
        <h3 className="text-body font-semibold text-bone">Recent achievements</h3>
      </div>

      {unlocks.length === 0 ? (
        !isLoading && (
          <p className="mt-2 text-small text-dust">
            Achievements you unlock show up here.
            {!connected && (
              <>
                {' '}
                Connect Steam or RetroAchievements in{' '}
                <button
                  type="button"
                  onClick={() => shell.openSettings({ section: 'integrations' })}
                  className={cn('font-semibold text-phosphor hover:underline', focusRing)}
                >
                  Integrations
                </button>
                .
              </>
            )}
          </p>
        )
      ) : (
        <Stagger as="ul" step={45} className="mt-2 flex flex-col">
          {unlocks.map((unlock, index) => (
            <li key={`${unlock.gameId}-${unlock.achievementId}`}>
              <UnlockRow
                unlock={unlock}
                rank={index}
                onOpen={() => {
                  // Se pide el logro ANTES de navegar (lib/achievementFlash).
                  requestAchievementFlash(unlock.achievementId);
                  navigate(`/games/${unlock.gameId}`);
                }}
              />
            </li>
          ))}
        </Stagger>
      )}
    </section>
  );
};

const UnlockRow = ({
  unlock,
  rank,
  onOpen,
}: {
  unlock: RecentUnlock;
  rank: number;
  onOpen: () => void;
}): React.JSX.Element => {
  const src = useImageSrc(unlock.iconUrl, 'achievements');
  const accent = rarityAccent(unlock.globalPercent);
  const ultra = unlock.globalPercent !== null && unlock.globalPercent < ULTRA_RARE;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'group/unlock relative -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 overflow-hidden rounded-sm px-2 py-2 text-left',
        'transition-[background-color] duration-150 ease-out hover:bg-raised',
        focusRing,
      )}
    >
      <span
        className="relative size-10 flex-none overflow-hidden rounded-sm bg-raised"
        style={{ boxShadow: `inset 0 0 0 1.5px ${accent}66` }}
      >
        {src ? (
          <img src={src} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center">
            <Trophy aria-hidden size={17} style={{ color: accent }} />
          </span>
        )}
        {ultra && <UltraGlint rank={rank} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-small font-semibold text-bone">{unlock.displayName}</span>
        <span className="block text-micro text-dust">{unlock.gameTitle}</span>
      </span>
      <span className="flex flex-none flex-col items-end gap-0.5">
        {unlock.globalPercent !== null && (
          <Tip label={`${percentLabel(unlock.globalPercent)} of players have it`} side="left">
            <span className="text-micro font-semibold tabular-nums" style={{ color: accent }}>
              {percentLabel(unlock.globalPercent)}
            </span>
          </Tip>
        )}
        <span className="text-micro text-dust tabular-nums">
          {unlockDateLabel(unlock.unlockedAt)}
        </span>
      </span>
    </button>
  );
};

// El destello de los ultra raros, el mismo de AchievementsShowcase: una banda
// de luz que cruza el icono un segundo cada siete, desfasada por puesto. Solo
// corre en vista y desaparece con reduced motion.
const UltraGlint = ({ rank }: { rank: number }): React.JSX.Element => {
  const { observe, playState } = useOffscreenAnimation();
  return (
    <span
      ref={observe}
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-sm motion-reduce:hidden"
    >
      <span
        className={cn(
          'absolute inset-y-0 left-0 block w-1/2 mix-blend-screen',
          'bg-[linear-gradient(90deg,transparent,rgb(255_226_180/0.45)_50%,transparent)]',
          'animate-[afterplay-ultra-glint_7s_var(--ease-in-out)_infinite_backwards]',
        )}
        style={{ animationDelay: `${0.6 + rank * 1.1}s`, animationPlayState: playState }}
      />
    </span>
  );
};

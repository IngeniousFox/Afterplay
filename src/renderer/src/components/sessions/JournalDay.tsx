import { Flag, Flame, Hourglass, Medal, Sparkles, Trophy, Undo2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Moment } from '../../../../shared/memory/moments';
import type { SessionUnlock, SessionWithGame } from '../../../../shared/types';
import type { AchievementId, SessionId } from '../../../../shared/entityIds';
import { humanizeSpan } from '../../lib/dateMath';
import { formatHours, pluralize } from '../../lib/format';
import { DayRuler } from './DayRuler';
import { Figure } from './Figure';
import { SessionRow } from './SessionRow';

// UN DÍA DEL DIARIO: la fecha en grande con su total, la regla de 24 h con
// las sesiones a su hora, lo que pasó ese día (logros, juegos terminados,
// récords, estrenos) y debajo las sesiones con su portada, duración,
// dispositivo y nota.
//
// Los momentos salen de lo que ya existe: los momentos derivados de las
// sesiones (shared/memory/moments), los trofeos colgados de cada sesión y los
// eventos «completed» del historial de estados. Nada se inventa.

export type JournalDayData = {
  key: string;
  /** Medianoche del día; null si la sesión solo tiene mes o año (manual). */
  dayStart: Date | null;
  weekday: string | null;
  dayNumber: string | null;
  /** "November 2026" bajo el número, o la fecha gruesa ("March 2019"). */
  caption: string;
  sessions: SessionWithGame[];
};

export type DayBeaten = { gameId: string; gameTitle: string };

type Highlight = { key: string; Icon: LucideIcon; className: string; label: string };

const momentHighlight = (moment: Moment, title: string): Highlight => {
  const key = `${moment.type}-${moment.sessionId}`;
  switch (moment.type) {
    case 'first_session':
      return {
        key,
        Icon: Sparkles,
        className: 'border-st-beaten/35 bg-st-beaten/8 text-st-beaten',
        label: `First session of ${title}`,
      };
    case 'return':
      return {
        key,
        Icon: Undo2,
        className: 'border-tube/35 bg-tube/8 text-tube',
        label: `Back to ${title} after ${humanizeSpan(moment.awayDays)}`,
      };
    case 'longest_session':
      return {
        key,
        Icon: Flame,
        className: 'border-phosphor/40 bg-phosphor-tint text-phosphor',
        label: `Longest ${title} session yet`,
      };
    case 'hours_milestone':
      return {
        key,
        Icon: Hourglass,
        className: 'border-phosphor/40 bg-phosphor-tint text-phosphor',
        label: `${title} crossed ${moment.hours}h`,
      };
    case 'sessions_milestone':
      return {
        key,
        Icon: Medal,
        className: 'border-st-resting/35 bg-st-resting/8 text-st-resting',
        label: `${title} session #${moment.count}`,
      };
  }
};

export const JournalDay = ({
  day,
  moments,
  unlocks,
  beaten,
  maxDurationSec,
  longestSessionId,
  onOpenAchievement,
  onDelete,
}: {
  day: JournalDayData;
  moments: ReadonlyMap<SessionId, Moment[]>;
  unlocks: ReadonlyMap<SessionId, SessionUnlock[]>;
  beaten: readonly DayBeaten[];
  maxDurationSec: number;
  longestSessionId: SessionId | null;
  onOpenAchievement: (session: SessionWithGame, achievementId: AchievementId) => void;
  onDelete: (session: SessionWithGame) => void;
}): React.JSX.Element => {
  const seconds = day.sessions.reduce(
    (sum, session) => (session.endedAt !== null ? sum + (session.durationSec ?? 0) : sum),
    0,
  );
  const hasLive = day.sessions.some((session) => session.endedAt === null);
  const games = new Set(day.sessions.map((session) => session.gameId)).size;

  const highlights: Highlight[] = [];
  const trophyCount = day.sessions.reduce(
    (sum, session) => sum + (unlocks.get(session.id)?.length ?? 0),
    0,
  );
  if (trophyCount > 0) {
    highlights.push({
      key: 'trophies',
      Icon: Trophy,
      className: 'border-st-resting/35 bg-st-resting/8 text-st-resting',
      label: `${pluralize(trophyCount, 'achievement')} unlocked`,
    });
  }
  for (const entry of beaten) {
    highlights.push({
      key: `beaten-${entry.gameId}`,
      Icon: Flag,
      className: 'border-st-beaten/40 bg-st-beaten/10 text-st-beaten',
      label: `Beat ${entry.gameTitle}`,
    });
  }
  for (const session of [...day.sessions].reverse()) {
    for (const moment of moments.get(session.id) ?? []) {
      highlights.push(momentHighlight(moment, session.gameTitle));
    }
  }

  return (
    <article
      aria-label={day.dayStart ? day.dayStart.toDateString() : day.caption}
      data-journal-day={day.key}
      className={cn(
        'grid gap-x-6 gap-y-3 md:grid-cols-[7.5rem_minmax(0,1fr)]',
        // Virtualización barata: Chromium no maqueta ni pinta los días que
        // quedan lejos del viewport (el diario de años es largo).
        '[contain-intrinsic-size:auto_260px] [content-visibility:auto]',
      )}
    >
      {/* La fecha en grande, pegada arriba mientras se lee el día. */}
      <header className="flex items-end gap-x-4 gap-y-1 md:sticky md:top-4 md:flex-col md:items-start md:self-start">
        <div className="flex items-baseline gap-2 md:flex-col md:gap-0">
          {day.weekday && (
            <span className={cn('text-small font-semibold', hasLive ? 'text-live' : 'text-dust')}>
              {day.weekday}
            </span>
          )}
          {day.dayNumber && (
            <span className="font-display text-[52px] leading-[0.9] font-bold text-bone tabular-nums">
              {day.dayNumber}
            </span>
          )}
          <span className="text-small text-dust">{day.caption}</span>
        </div>
        <div className="flex flex-col md:mt-2">
          <Figure value={formatHours(seconds / 3600)} className="text-[26px] text-phosphor" />
          <span className="mt-1 text-micro text-dust">
            {pluralize(day.sessions.length, 'session')}
            {games > 1 && ` · ${games} games`}
          </span>
        </div>
      </header>

      <div className="flex min-w-0 flex-col gap-3">
        {day.dayStart && <DayRuler dayStart={day.dayStart} sessions={day.sessions} />}

        {highlights.length > 0 && (
          <ul aria-label="Highlights" className="flex flex-wrap gap-1.5">
            {highlights.map(({ key, Icon, className, label }) => (
              <li
                key={key}
                className={cn(
                  'flex animate-pop-in items-center gap-1.5 rounded-sm border px-2 py-0.5 text-micro font-semibold motion-reduce:animate-none',
                  className,
                )}
              >
                <Icon aria-hidden size={12} className="flex-none" />
                {label}
              </li>
            ))}
          </ul>
        )}

        <div className="overflow-hidden rounded-md border border-line bg-panel">
          {day.sessions.map((session) => (
            <SessionRow
              key={session.id}
              session={session}
              maxDurationSec={maxDurationSec}
              isRecord={session.id === longestSessionId}
              achievements={unlocks.get(session.id)}
              onOpenAchievement={(achievementId) => onOpenAchievement(session, achievementId)}
              onDelete={() => onDelete(session)}
            />
          ))}
        </div>
      </div>
    </article>
  );
};

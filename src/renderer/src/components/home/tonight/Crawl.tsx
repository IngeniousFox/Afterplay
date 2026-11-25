import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { TonightFooter } from '../../../../../shared/domain/home/tonight';
import { requestAchievementFlash } from '../../../lib/achievementFlash';
import { formatHours, pluralize } from '../../../lib/format';
import { focusRingInset } from '../../shell/controls';
import { asAchievementId, asGameId } from './useTonight';

// EL PIE DE HOME: una línea de enlaces discretos con lo que antes eran la
// semana, la racha y los últimos logros. Lo que no haya, no sale.

const shortDate = (at: number): string =>
  new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

// «Nov 11 to 16» si es el mismo mes; «Oct 30 to Nov 2» si no.
const rangeText = (from: number, to: number): string => {
  const a = new Date(from);
  const b = new Date(to);
  return a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()
    ? `${shortDate(from)} to ${b.getDate()}`
    : `${shortDate(from)} to ${shortDate(to)}`;
};

const linkClass = cn(
  'rounded-xs px-3.5 text-left transition-colors duration-150 first:pl-0 hover:text-bone',
  '[&:not(:first-child)]:border-l [&:not(:first-child)]:border-line-strong',
  focusRingInset,
);

export const Crawl = ({ footer }: { footer: TonightFooter }): React.JSX.Element | null => {
  const navigate = useNavigate();
  const items: { key: string; content: React.ReactNode; onClick: () => void }[] = [];

  if (footer.daysSinceLast !== null) {
    items.push({
      key: 'last',
      content:
        footer.daysSinceLast <= 0 ? (
          <b className="font-semibold text-bone">Played today</b>
        ) : (
          <>
            <b className="font-semibold text-bone">{pluralize(footer.daysSinceLast, 'day')}</b>{' '}
            since your last session
          </>
        ),
      onClick: () => navigate('/sessions'),
    });
  }
  if (footer.twoWeeks) {
    items.push({
      key: 'two-weeks',
      content: (
        <>
          Last two weeks:{' '}
          <b className="font-semibold text-bone">{formatHours(footer.twoWeeks.seconds / 3600)}</b>{' '}
          in {pluralize(footer.twoWeeks.games, 'game')}
        </>
      ),
      onClick: () => navigate('/stats'),
    });
  }
  if (footer.run) {
    const { run } = footer;
    items.push({
      key: 'run',
      content:
        run.kind === 'current' ? (
          <>
            On a <b className="font-semibold text-bone">{run.days}-day</b> run
          </>
        ) : (
          <>
            Last run: <b className="font-semibold text-bone">{pluralize(run.days, 'day')}</b> in a
            row, {rangeText(run.from, run.to)}
          </>
        ),
      onClick: () => navigate('/stats'),
    });
  }
  if (footer.achievement) {
    const unlock = footer.achievement;
    items.push({
      key: 'achievement',
      content: (
        <>
          Latest achievement: <b className="font-semibold text-bone">{unlock.name}</b>,{' '}
          {unlock.gameTitle}
        </>
      ),
      onClick: () => {
        // Se pide el logro ANTES de navegar (lib/achievementFlash).
        requestAchievementFlash(asAchievementId(unlock.achievementId));
        navigate(`/games/${asGameId(unlock.gameId)}`);
      },
    });
  }
  if (items.length === 0) return null;

  return (
    <nav
      aria-label="Your recent play"
      className="flex flex-none flex-wrap gap-y-1.5 border-t border-line-strong bg-cabinet px-5 py-2.5 text-small text-dust"
    >
      {items.map((item) => (
        <button key={item.key} type="button" onClick={item.onClick} className={linkClass}>
          {item.content}
        </button>
      ))}
    </nav>
  );
};

import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { AchievementId, GameId } from '../../../../../shared/entityIds';
import type { HomeFooter } from '../../../../../shared/domain/home/shelf';
import { requestAchievementFlash } from '../../../lib/achievementFlash';
import { formatHours, pluralize } from '../../../lib/format';
import { focusRingInset } from '../../shell/controls';

// LA LÍNEA DE ESTADO, al pie del mueble con letra de terminal. En reposo, lo
// que antes era el pie de Home (última sesión, dos semanas, racha y último
// logro, cada uno con su enlace); tras un movimiento o mientras arrastras, lo
// que ha pasado o lo que pasará al soltar.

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

const FooterLinks = ({ footer }: { footer: HomeFooter }): React.JSX.Element => {
  const navigate = useNavigate();
  const items: { key: string; content: React.ReactNode; onClick: () => void }[] = [];
  const strong = (text: React.ReactNode): React.JSX.Element => (
    <b className="font-normal text-bone">{text}</b>
  );

  if (footer.daysSinceLast !== null) {
    items.push({
      key: 'last',
      content:
        footer.daysSinceLast <= 0 ? (
          strong('Played today')
        ) : (
          <>{strong(pluralize(footer.daysSinceLast, 'day'))} since your last session</>
        ),
      onClick: () => navigate('/sessions'),
    });
  }
  if (footer.twoWeeks) {
    items.push({
      key: 'two-weeks',
      content: (
        <>
          Last two weeks: {strong(formatHours(footer.twoWeeks.seconds / 3600))} in{' '}
          {pluralize(footer.twoWeeks.games, 'game')}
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
          <>On a {strong(`${run.days}-day`)} run</>
        ) : (
          <>
            Last run: {strong(pluralize(run.days, 'day'))} in a row, {rangeText(run.from, run.to)}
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
          Latest achievement: {strong(unlock.name)}, {unlock.gameTitle}
        </>
      ),
      onClick: () => {
        // Se pide el logro ANTES de navegar (lib/achievementFlash).
        requestAchievementFlash(unlock.achievementId as AchievementId);
        navigate(`/games/${unlock.gameId as GameId}`);
      },
    });
  }
  if (items.length === 0) {
    return <span>Drag a game to another place, or click one to turn its box over.</span>;
  }
  return (
    <nav aria-label="Your recent play" className="flex flex-wrap gap-y-1">
      {items.map((item) => (
        <button key={item.key} type="button" onClick={item.onClick} className={linkClass}>
          {item.content}
        </button>
      ))}
    </nav>
  );
};

export const StatusLine = ({
  message,
  footer,
}: {
  message: string | null;
  footer: HomeFooter;
}): React.JSX.Element => (
  <div
    data-status-line
    aria-live="polite"
    className="min-h-[34px] flex-none border-t border-line bg-cabinet px-5 pt-1.75 pb-1.25 font-osd text-[19px] leading-[1.15] text-dust"
  >
    {message ? <p className="text-phosphor">{message}</p> : <FooterLinks footer={footer} />}
  </div>
);

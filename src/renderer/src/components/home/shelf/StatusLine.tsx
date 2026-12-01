import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { AchievementId, GameId } from '../../../../../shared/entityIds';
import type { HomeFooter } from '../../../../../shared/domain/home/shelf';
import { requestAchievementFlash } from '../../../lib/achievementFlash';
import { formatDayMonth, formatHours, pluralize } from '../../../lib/format';
import { focusRingInset } from '../../shell/controls';

// LA LÍNEA DE ESTADO, al pie del mueble. En reposo, lo
// que antes era el pie de Home (última sesión, dos semanas, racha y último
// logro, cada uno con su enlace); tras un movimiento o mientras arrastras, lo
// que ha pasado o lo que pasará al soltar.

// «17 Apr», la fecha de la casa sin año (shared/format.ts).
const shortDate = (at: number): string => formatDayMonth(new Date(at));

// «11 to 16 Nov» si es el mismo mes; «30 Oct to 2 Nov» si no.
const rangeText = (from: number, to: number): string => {
  const a = new Date(from);
  const b = new Date(to);
  return a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()
    ? `${a.getDate()} to ${shortDate(to)}`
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
  pending = false,
}: {
  message: string | null;
  footer: HomeFooter;
  /** Sin los datos aún: el pie no dice nada (ni «Drag a game…» ni una racha a medias). */
  pending?: boolean;
}): React.JSX.Element => (
  <div
    data-status-line
    aria-live="polite"
    className="min-h-[39px] flex-none border-t border-line bg-cabinet px-5 pt-2.5 pb-2.25 text-[14.5px] leading-[1.3] font-medium text-dust"
  >
    {message ? (
      <p className="text-phosphor">{message}</p>
    ) : pending ? null : (
      <FooterLinks footer={footer} />
    )}
  </div>
);

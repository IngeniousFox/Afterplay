import { Flag, Pause, Play, ShoppingBag, Trophy, X, Moon } from 'lucide-react';
import type {
  JourneyEventKind,
  JourneyMonth,
  JourneyMonthEvent,
} from '../../../../../shared/memory/journeyMonths';
import { formatDayMonth, formatHours } from '../../../lib/format';
import { formatMoneyTotals } from '../../../../../shared/format';
import { cn } from '../../../lib/utils';
import { Tip, TipBody } from '../../ui/tip';
import { formatMoney, plural } from './format';

// La línea de eventos del mes (J2) en chips, y sus cifras. Todo sale de los
// hechos (JourneyMonth), nunca de la IA: es lo que se puede comprobar.

const KIND_META: Record<JourneyEventKind, { verb: string; icon: typeof Play; color: string }> = {
  bought: { verb: 'Bought', icon: ShoppingBag, color: 'var(--color-phosphor)' },
  started: { verb: 'Started', icon: Play, color: 'var(--color-bone)' },
  finished: { verb: 'Finished', icon: Flag, color: 'var(--color-st-beaten)' },
  dropped: { verb: 'Dropped', icon: X, color: 'var(--color-st-dropped)' },
  resting: { verb: 'Resting', icon: Moon, color: 'var(--color-st-resting)' },
  on_hold: { verb: 'On hold', icon: Pause, color: 'var(--color-st-resting)' },
};

const chipClass =
  'inline-flex max-w-full items-center gap-1.5 rounded-sm border bg-panel px-2.5 py-1 text-small text-bone transition-colors duration-150 hover:bg-raised outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-phosphor';

// «· 2 Dec», la fecha de la casa (shared/format), con el día que trae el
// evento: el de juego si lo escribió una sesión, el de calendario si no.
const eventDay = (event: JourneyMonthEvent): string =>
  event.precision === 'year' || event.precision === 'month'
    ? ''
    : ` · ${formatDayMonth(event.day)}`;

export const EventChips = ({
  month,
  onOpenGame,
  focusGameId,
  label = 'What happened this month',
}: {
  month: Pick<JourneyMonth, 'events' | 'achievementGroups'>;
  onOpenGame: (gameId: string) => void;
  focusGameId?: string | null;
  label?: string;
}): React.JSX.Element | null => {
  if (month.events.length === 0 && month.achievementGroups.length === 0) return null;
  return (
    <ul aria-label={label} className="flex flex-wrap gap-1.5">
      {month.events.map((event, index) => {
        const meta = KIND_META[event.kind];
        const Icon = meta.icon;
        return (
          <li key={`${event.kind}-${event.gameId}-${index}`} className="max-w-full">
            <button
              type="button"
              onClick={() => onOpenGame(event.gameId)}
              className={cn(chipClass, focusGameId && focusGameId !== event.gameId && 'opacity-45')}
              style={{ borderColor: `color-mix(in srgb, ${meta.color} 35%, transparent)` }}
            >
              <Icon aria-hidden size={13} style={{ color: meta.color }} className="flex-none" />
              <span className="min-w-0">
                <span className="font-semibold">{meta.verb}</span> {event.title}
                {event.kind === 'bought' && event.amount !== null && event.amount > 0 && (
                  <span className="text-dust"> · {formatMoney(event.amount, event.currency)}</span>
                )}
                <span className="text-dust tabular-nums">{eventDay(event)}</span>
              </span>
            </button>
          </li>
        );
      })}
      {month.achievementGroups.slice(0, 4).map((group) => (
        <li key={`ach-${group.gameId}`} className="max-w-full">
          <Tip
            label={
              group.rarest ? (
                <TipBody
                  title={group.rarest.name}
                  detail="The rarest of the month"
                  value={`${group.rarest.percent}%`}
                  tone="tube"
                />
              ) : null
            }
          >
            <button
              type="button"
              onClick={() => onOpenGame(group.gameId)}
              className={cn(
                chipClass,
                'border-tube/35',
                focusGameId && focusGameId !== group.gameId && 'opacity-45',
              )}
            >
              <Trophy aria-hidden size={13} className="flex-none text-tube" />
              <span className="min-w-0">
                <span className="font-semibold tabular-nums">
                  {plural(group.count, 'achievement')}
                </span>{' '}
                in {group.title}
              </span>
            </button>
          </Tip>
        </li>
      ))}
      {month.achievementGroups.length > 4 && (
        <li className="inline-flex items-center px-1 text-small text-dust">
          +
          {plural(
            month.achievementGroups.slice(4).reduce((sum, g) => sum + g.count, 0),
            'achievement',
          )}{' '}
          elsewhere
        </li>
      )}
    </ul>
  );
};

// Las cifras del mes: medidas y reconstruidas, cada una con su nombre (las
// horas a mano no se disfrazan de sesiones).
export const MonthStatsRow = ({ month }: { month: JourneyMonth }): React.JSX.Element | null => {
  const items: { value: string; label: string }[] = [];
  if (month.hours > 0) {
    items.push({
      value: formatHours(month.hours),
      label:
        month.measuredHours > 0
          ? month.measuredHours < month.hours
            ? 'played, part logged by hand'
            : 'played'
          : 'logged by hand',
    });
  }
  if (month.sessions > 0)
    items.push({
      value: String(month.sessions),
      label: month.sessions === 1 ? 'session' : 'sessions',
    });
  if (month.finishes > 0)
    items.push({
      value: String(month.finishes),
      label: month.finishes === 1 ? 'finish' : 'finishes',
    });
  const started = month.events.filter((event) => event.kind === 'started').length;
  if (started > 0) items.push({ value: String(started), label: 'started' });
  if (month.achievements > 0)
    items.push({
      value: String(month.achievements),
      label: month.achievements === 1 ? 'achievement' : 'achievements',
    });
  // P2-H14: everything paid that month (in-game included), per currency.
  if (month.spent.length > 0)
    items.push({
      value: formatMoneyTotals(month.spent),
      label:
        month.purchases > 0 ? `spent, ${plural(month.purchases, 'purchase')}` : 'spent in-game',
    });
  if (items.length === 0) return null;
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-2">
      {items.map((item) => (
        <div key={item.label} className="flex items-baseline gap-1.5">
          <dt className="order-2 text-small text-dust">{item.label}</dt>
          <dd className="order-1 font-display text-[24px] leading-none font-bold text-bone tabular-nums">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
};

import { cn } from '../../lib/utils';
import { Hourglass, Info, TrendingDown, TrendingUp } from 'lucide-react';
import { useDayNow } from '../../hooks/useDayNow';
import type { GameListItem, StateEventSummary } from '../../../../shared/types';
import { formatHours, pluralize } from '../../lib/format';
import { Tip } from '../ui/tip';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip';
import { StatCard } from './StatCard';
import type { GameId } from '../../../../shared/entityIds';

// El MOVIMIENTO del backlog en un año concreto (qué entró, qué salió, neto).
// El balance de «All time» (cuánto debes ahora y cuánto tardarías) vive en
// You › What's next (cards/H3WaitingSummary).
type BacklogDebtCardProps = {
  games: GameListItem[];
  plannedGames: GameListItem[];
  stateEvents: StateEventSummary[];
  year: number;
};

// ── El movimiento de un año ────────────────────────────────────────────────
//
// Cada juego tiene una VENTANA DE DEUDA: entra cuando llega a Afterplay
// (addedAt — da igual si por Plan to Play o directo a la biblioteca sin
// jugar: las dos cosas son deuda por las mismas horas) y sale con el primer
// evento que lo pone en marcha o lo cierra (started/completed/dropped). Con
// esas dos fechas se sabe qué debía cada juego en cualquier instante, y por
// tanto qué entró y qué salió en un año concreto.
//
// La guarda que hace falta con una biblioteca llena de historial retroactivo
// como esta: un juego añadido en 2026 con un "completado en 2015" tiene la
// salida ANTES que la entrada. Ese nunca fue backlog — se descarta entero en
// vez de contarlo como un movimiento negativo imposible.
const TERMINAL_TYPES = new Set(['started', 'completed', 'dropped']);

const BACKLOG_MEANS =
  "Your backlog is your Plan plus the games in your library you haven't started. Endless games don't count.";

type DebtWindow = { hours: number; enteredAt: number; leftAt: number | null };

type BacklogMovement = {
  addedHours: number;
  addedCount: number;
  clearedHours: number;
  clearedCount: number;
  netHours: number;
  // Saldo al terminar el año (o AHORA, si es el año en curso).
  endBalanceHours: number;
  balanceIsNow: boolean;
  withoutEstimate: number;
  // El año en que la biblioteca empezó a existir: todo lo que se importó
  // hacia atrás entra como deuda ESE año aunque el juego lleve en tu cuenta
  // desde 2018, así que su cifra no es comparable con la de los demás.
  isFirstYear: boolean;
};

const computeMovement = (
  games: GameListItem[],
  plannedGames: GameListItem[],
  stateEvents: StateEventSummary[],
  year: number,
  now: number,
): BacklogMovement => {
  // Primer evento que saca a cada juego de la deuda. Los replays no
  // molestan: quedarse con el MÁS TEMPRANO ya da el momento en que dejó de
  // estar pendiente por primera vez.
  const exitByGame = new Map<GameId, number>();
  for (const event of stateEvents) {
    if (!TERMINAL_TYPES.has(event.type)) continue;
    const time = event.occurredAt.getTime();
    const current = exitByGame.get(event.gameId);
    if (current === undefined || time < current) exitByGame.set(event.gameId, time);
  }

  // Los endless fuera, misma regla que el balance: no tienen final que
  // alcanzar, así que nunca son una deuda que se pueda saldar.
  const all = [...games, ...plannedGames].filter((game) => !game.endless);

  const windows: DebtWindow[] = [];
  let withoutEstimate = 0;
  for (const game of all) {
    const enteredAt = game.addedAt.getTime();
    const leftAt = exitByGame.get(game.id) ?? null;
    // Nunca fue backlog: se añadió ya jugado o ya terminado (la salida no es
    // posterior a la entrada).
    if (leftAt !== null && leftAt <= enteredAt) continue;

    const touchesYear =
      new Date(enteredAt).getFullYear() === year ||
      (leftAt !== null && new Date(leftAt).getFullYear() === year);
    if (game.hltbMain === null) {
      if (touchesYear) withoutEstimate++;
      continue;
    }
    windows.push({ hours: game.hltbMain, enteredAt, leftAt });
  }

  const yearStart = new Date(year, 0, 1).getTime();
  const yearEnd = new Date(year + 1, 0, 1).getTime();
  const inYear = (time: number): boolean => time >= yearStart && time < yearEnd;

  let addedHours = 0;
  let addedCount = 0;
  let clearedHours = 0;
  let clearedCount = 0;
  let endBalanceHours = 0;
  // El saldo se corta a HOY si el año todavía no ha terminado: decir "al
  // cerrar 2026" en agosto de 2026 sería inventarse un cierre.
  const balanceAt = Math.min(yearEnd, now);
  const balanceIsNow = now < yearEnd;

  for (const window of windows) {
    if (inYear(window.enteredAt)) {
      addedHours += window.hours;
      addedCount++;
    }
    if (window.leftAt !== null && inYear(window.leftAt)) {
      clearedHours += window.hours;
      clearedCount++;
    }
    // Pendiente en el instante de corte: entró antes y aún no había salido.
    if (window.enteredAt <= balanceAt && (window.leftAt === null || window.leftAt > balanceAt)) {
      endBalanceHours += window.hours;
    }
  }

  const firstAddedAt = all.reduce<number | null>(
    (earliest, game) =>
      earliest === null || game.addedAt.getTime() < earliest ? game.addedAt.getTime() : earliest,
    null,
  );

  return {
    addedHours,
    addedCount,
    clearedHours,
    clearedCount,
    netHours: addedHours - clearedHours,
    endBalanceHours,
    balanceIsNow,
    withoutEstimate,
    isFirstYear: firstAddedAt !== null && new Date(firstAddedAt).getFullYear() === year,
  };
};

export const BacklogDebtCard = (props: BacklogDebtCardProps): React.JSX.Element => {
  // El reloj se lee al montar y otra vez cuando cambia el día de juego (06:00):
  // impuro leerlo en cada render, y dentro del día el dato no cambia.
  const now = useDayNow('play');

  return <MovementCard {...props} now={now} />;
};

// ── El movimiento del año ──────────────────────────────────────────────────

const MovementCard = ({
  games,
  plannedGames,
  stateEvents,
  year,
  now,
}: BacklogDebtCardProps & { now: number }): React.JSX.Element => {
  const stats = computeMovement(games, plannedGames, stateEvents, year, now);
  const grew = stats.netHours > 0;
  const moved = stats.addedCount > 0 || stats.clearedCount > 0;
  const maxSide = Math.max(stats.addedHours, stats.clearedHours, 1);

  return (
    <StatCard className="afterplay-debt-card afterplay-movement-card relative flex h-full flex-col overflow-hidden">
      <div className="afterplay-debt-header flex items-start justify-between gap-4">
        <div>
          <div className="text-[16px] leading-tight font-semibold text-bone">Backlog movement</div>
          <div className="text-small text-dust">
            What you took on versus what you cleared in {year}, in HowLongToBeat hours
          </div>
        </div>
        <Tooltip>
          <TooltipTrigger
            className="flex-none text-dust hover:text-bone"
            aria-label="About this card"
          >
            <Info size={14} />
          </TooltipTrigger>
          <TooltipContent>
            Main Story times from HowLongToBeat. A game joins your backlog when it enters Afterplay
            and leaves it the moment you start, finish or drop it. Games added already played never
            count. Endless games are left out, and these are today&apos;s HowLongToBeat estimates,
            not the ones from back then.
          </TooltipContent>
        </Tooltip>
      </div>

      {!moved ? (
        <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
          <Hourglass size={26} className="text-dust" />
          <div className="mt-2.5 text-body font-semibold text-bone">
            Your backlog didn&apos;t move in {year}.
          </div>
          <div className="mt-1 max-w-64 text-small text-dust">
            Nothing new took it on, nothing came off it.
          </div>
        </div>
      ) : (
        <div className="afterplay-movement-stage mt-4 grid gap-8 min-[1040px]:grid-cols-[minmax(230px,0.7fr)_minmax(0,1.6fr)]">
          <div className="afterplay-movement-hero">
            <div className="flex items-center gap-2.5">
              {grew ? (
                <TrendingUp size={26} className="text-phosphor" />
              ) : (
                <TrendingDown size={26} className="text-tube" />
              )}
              <span
                className={cn(
                  'font-display text-[56px] leading-none font-bold tabular-nums',
                  grew ? 'text-phosphor' : 'text-tube',
                )}
              >
                {grew ? '+' : '−'}
                {Math.abs(Math.round(stats.netHours))}
              </span>
              {/* STA-H7: «+1 hour», no «+1 hours». */}
              <span className="text-body text-dust">
                {Math.abs(Math.round(stats.netHours)) === 1 ? 'hour' : 'hours'}
              </span>
            </div>
            {/* «Backlog» aquí NO es el Plan: es el Plan más lo que tienes en
                la biblioteca sin empezar. Se dice una vez, donde está la
                cifra. */}
            <Tip label={BACKLOG_MEANS}>
              <div
                tabIndex={0}
                className="mt-1 w-fit cursor-help rounded-xs text-body text-bone underline decoration-dust/50 decoration-dotted underline-offset-4 outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor"
              >
                {stats.netHours === 0
                  ? 'You broke even'
                  : grew
                    ? 'Your backlog grew'
                    : 'You gained ground on it'}
              </div>
            </Tip>
            {stats.withoutEstimate > 0 && (
              <div className="mt-1.5 text-small text-dust">
                + {pluralize(stats.withoutEstimate, 'game')} with no HowLongToBeat estimate
              </div>
            )}
            {/* El aviso que hace honesta la comparación entre años: el año en
                que empezaste a usar Afterplay se lleva de golpe todo lo que
                importaste hacia atrás y sigue pendiente. */}
            {stats.isFirstYear && (
              <div className="mt-1.5 text-small text-dust">
                Your first year here: everything you imported counts as taken on now
              </div>
            )}
            <div className="mt-3 text-small text-dust">Information, never a guilt counter.</div>
          </div>

          <div className="afterplay-movement-comparison flex min-w-0 flex-col justify-center gap-4">
            <MovementSide
              label="Entered the backlog"
              hours={stats.addedHours}
              count={stats.addedCount}
              countLabel="added"
              max={maxSide}
              barClass="bg-phosphor"
            />
            <MovementSide
              label="Left it (started, beaten or dropped)"
              hours={stats.clearedHours}
              count={stats.clearedCount}
              countLabel="cleared"
              max={maxSide}
              barClass="bg-tube"
            />
            <div className="flex items-center justify-between border-t border-line pt-2.5 text-body">
              <span className="text-dust">
                {stats.balanceIsNow ? `Balance, ${year} so far` : `Ended ${year} owing`}
              </span>
              <span className="font-semibold text-bone tabular-nums">
                {formatHours(stats.endBalanceHours)}
              </span>
            </div>
          </div>
        </div>
      )}
    </StatCard>
  );
};

// Un lado del movimiento (lo que entró / lo que salió), con su barra
// proporcional al lado mayor — el desequilibrio entre los dos ES la noticia.
const MovementSide = ({
  label,
  hours,
  count,
  countLabel,
  max,
  barClass,
}: {
  label: string;
  hours: number;
  count: number;
  countLabel: string;
  max: number;
  barClass: string;
}): React.JSX.Element => (
  <div className="afterplay-movement-side">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
      <span className="text-small text-dust">{label}</span>
      <span className="text-small text-dust">
        {pluralize(count, 'game')} {countLabel}
      </span>
    </div>
    <div className="font-display text-[36px] leading-none font-bold text-bone tabular-nums">
      {formatHours(hours)}
    </div>
    <div className="afterplay-movement-track mt-1.5 h-2.5 overflow-hidden rounded-[2px] bg-inset">
      <div
        className={cn(
          'afterplay-movement-fill h-full origin-left rounded-[2px]',
          'animate-[afterplay-grow-x_600ms_var(--ease-out)_backwards] motion-reduce:animate-none',
          barClass,
        )}
        style={{ width: `${(hours / max) * 100}%` }}
      />
    </div>
  </div>
);

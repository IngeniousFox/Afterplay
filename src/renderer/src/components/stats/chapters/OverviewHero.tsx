import { Gamepad2, Info } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { floatingPanelClass } from '../../../lib/styles';
import { focusRing } from '../../shell/controls';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '../../ui/popover';
import { GameCover } from '../../GameCover';
import {
  chartGroup,
  drawLine,
  GlowText,
  Stagger,
  Ticker,
  TiltCover,
  TiltGlare,
  useInView,
} from '../../fx';
import { useImageSrc } from '../../../hooks/useImageSrc';
import { formatHours } from '../../../lib/format';
import { formatMoneyIn, formatMoneyTotals, type MoneyTotals } from '../../../../../shared/format';
import { comparableMoney, singleCurrencyOf } from '../../../../../shared/domain/spend';
import { notLinkedNote } from '../../../../../shared/domain/statsTotals';
import type { GameId } from '../../../../../shared/entityIds';
import { YearMetricComparison, type YearComparisonBaseline } from '../YearOverYearCompare';
import type { Year } from '../YearPicker';
import { useYearPhraseHeadlines } from '../cards/yearPhraseData';
import { useDayNow } from '../../../hooks/useDayNow';
import { playYearOf } from '../../../../../shared/playDay';
import { formatMonthYear, useTopHeadlines } from '../kit';

// CAPÍTULO 0 DE OVERVIEW: EL HERO DEL PERIODO.
//
//   · La cifra total y, debajo, una barra que separa lo MEDIDO (sesiones con
//     reloj) de lo REGISTRADO a mano (horas manuales e importadas de la 1.x),
//     con su leyenda. Las gráficas de abajo solo usan lo medido.
//   · Juegos, terminados, gasto y €/h. Sin compras, una línea en vez de «€0.00».
//   · El líder del periodo.
//   · Los tres titulares del periodo (kit/headlines, `useTopHeadlines(3)`):
//     los candidatos más raros frente a tu historia que hayan registrado las
//     tarjetas de la pestaña. H4 «la frase del año» entra aquí: el hero
//     registra las métricas del año más alejadas de tu media (puntuación z,
//     cards/whatYouPlayedHeadlines.ts) y compiten con las de las tarjetas.
//
// Clases `afterplay-stats-*`: contrato de los e2e.

export type HeadlineGame = {
  id: GameId;
  title: string;
  heroUrl: string | null;
  coverUrl: string | null;
  hours: number;
};

export type OverviewHeroProps = {
  year: Year;
  /** Con un dispositivo elegido, todo es medido en ese PC y el gasto no aplica. */
  deviceName: string | null;
  totalGames: number;
  totalHours: number;
  /** The part of `totalHours` from emulator sessions not linked to a game yet (P3-H4). */
  pendingHours?: number;
  measuredHours: number;
  finishedCount: number;
  /** Everything paid in the period, per currency (`spentIn`); never summed across them. */
  spent: MoneyTotals;
  costPerHourBy: MoneyTotals | null;
  gamesLabel: string;
  spentLabel: string;
  /** El primer día medido (ms), para decir desde cuándo cubren las gráficas. */
  measuredSince: number | null;
  /**
   * Horas apuntadas a mano SIN fecha (ni inicio ni fin en su partida): no son
   * de ningún año, así que solo cuentan en All time. Aquí se dice cuántas.
   */
  undatedHours?: number;
  headlineGame: HeadlineGame | null;
  onOpenGame: (gameId: GameId) => void;
  comparison?: YearComparisonBaseline;
};

// Money in one currency rolls like the other figures; in several it is the
// amounts side by side («€1,820.47 + $64.99»), never one invented sum (P2-H5).
const MoneyFigure = ({ totals }: { totals: MoneyTotals }): React.JSX.Element => {
  const only = singleCurrencyOf(totals);
  return only ? (
    <Ticker
      value={only.amount}
      from="previous"
      duration={900}
      format={(amount) => formatMoneyIn(amount, only.currency)}
    />
  ) : (
    <span data-money-totals>{formatMoneyTotals(totals)}</span>
  );
};

// Una duración "179h 38m" en Big Shoulders con las unidades más pequeñas y
// apagadas: la cifra se lee primero, la unidad después.
const UnitFigure = ({
  text,
  unitClassName,
}: {
  text: string;
  unitClassName: string;
}): React.JSX.Element => (
  <>
    {text.split(/([hm])/).map((part, index) =>
      part === 'h' || part === 'm' ? (
        <span key={index} className={unitClassName}>
          {part}
        </span>
      ) : (
        <span key={index}>{part}</span>
      ),
    )}
  </>
);

// Una cifra secundaria del hero, sin caja: valor en Big Shoulders, rótulo
// debajo y, con un año elegido, la comparación con el anterior.
const HeroFigure = ({
  label,
  value,
  comparison,
}: {
  label: string;
  value: React.ReactNode;
  comparison?: React.ReactNode;
}): React.JSX.Element => (
  <div className="afterplay-stats-metric min-w-0">
    {/* La estructura rótulo -> valor se mantiene como contrato accesible
        para las pruebas de cifras derivadas. */}
    <div className="text-small text-dust">{label}</div>
    <div className="font-display text-[40px] leading-none font-bold text-bone tabular-nums">
      {value}
    </div>
    {comparison}
  </div>
);

// La barra medido / registrado. Las dos partes suman el total del hero; la
// leyenda dice cuánto es cada una y qué usan las gráficas.
const HoursOriginBar = ({
  measuredHours,
  loggedHours,
  measuredSince,
  deviceName,
  undatedHours,
  pendingHours,
}: {
  measuredHours: number;
  loggedHours: number;
  measuredSince: number | null;
  deviceName: string | null;
  undatedHours: number;
  pendingHours: number;
}): React.JSX.Element | null => {
  const notLinked = notLinkedNote(pendingHours);
  const total = measuredHours + loggedHours;
  if (total <= 0) return null;
  const measuredShare = (measuredHours / total) * 100;
  return (
    <div className="afterplay-stats-origin mt-4 max-w-[640px]" data-measured-hours={measuredHours}>
      <div
        className="flex h-2 overflow-hidden rounded-full bg-raised"
        role="img"
        aria-label={`${formatHours(measuredHours)} measured, ${formatHours(loggedHours)} logged by hand`}
      >
        <span
          className="h-full bg-phosphor shadow-glow-bar"
          style={{ width: `${measuredShare}%` }}
        />
        <span className="h-full bg-tube/70" style={{ width: `${100 - measuredShare}%` }} />
      </div>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-small text-dust">
        <span className="afterplay-stats-origin-measured flex items-center gap-1.5">
          <i className="size-2 rounded-full bg-phosphor" aria-hidden />
          <strong className="font-semibold text-bone tabular-nums">
            {formatHours(measuredHours)}
          </strong>
          {deviceName ? `measured on ${deviceName}` : 'measured by Afterplay'}
          {/* P3-H4: lo de emulador sin juego se midió y está dentro: se dice. */}
          {notLinked && <span data-not-linked>({notLinked})</span>}
        </span>
        {loggedHours > 0 && (
          <span className="afterplay-stats-origin-logged flex items-center gap-1.5">
            <i className="size-2 rounded-full bg-tube/70" aria-hidden />
            <strong className="font-semibold text-bone tabular-nums">
              {formatHours(loggedHours)}
            </strong>
            logged by hand or imported
          </span>
        )}
      </div>
      <p className="mt-1 text-small text-dust">
        {deviceName
          ? 'Hand-logged hours and spending are not tied to a device, so they stay out of this view.'
          : measuredSince === null
            ? 'Nothing measured yet: the charts below fill in as Afterplay times your sessions.'
            : `The charts below use measured time only, since ${formatMonthYear(measuredSince)}.`}
      </p>
      {undatedHours >= 1 && (
        <p className="mt-1 text-small text-dust" data-undated-hours={Math.round(undatedHours)}>
          <strong className="font-semibold text-bone tabular-nums">
            {formatHours(Math.round(undatedHours))}
          </strong>{' '}
          of the hand-logged time have no date, so they count here and in no single year. Give a
          playthrough a start or end date to place its hours.
        </p>
      )}
    </div>
  );
};

// Anillo pequeño con el porcentaje de horas del líder. Se dibuja al entrar en
// vista (pathLength 1: el trazo va de `share` oculto a entero) con un halo de
// fósforo; al cambiar de año el arco cambia de largo con una transición.
const ShareRing = ({ percent }: { percent: number }): React.JSX.Element => {
  const { observe, inView } = useInView();
  const share = Math.min(100, Math.max(0, percent)) / 100;
  return (
    <div
      ref={observe}
      data-inview={inView || undefined}
      className={cn('relative grid size-14 flex-none place-items-center', chartGroup)}
    >
      <svg width={56} height={56} viewBox="0 0 56 56" className="absolute inset-0 -rotate-90">
        <circle cx={28} cy={28} r={22} fill="none" stroke="var(--color-raised)" strokeWidth={5} />
        <circle
          cx={28}
          cy={28}
          r={22}
          fill="none"
          stroke="var(--color-phosphor)"
          strokeWidth={5}
          pathLength={1}
          className={cn(
            'afterplay-stats-share-arc',
            'drop-shadow-[0_0_4px_rgb(255_179_71/0.55)]',
            'transition-[stroke-dasharray] duration-500 ease-out motion-reduce:transition-none',
            drawLine,
          )}
          style={
            {
              strokeDasharray: `${share} 1`,
              '--draw-from': share,
              animationDelay: '280ms',
            } as React.CSSProperties
          }
        />
      </svg>
      <span className="relative text-small font-semibold text-bone tabular-nums">{percent}%</span>
    </div>
  );
};

// Cómo se eligen los titulares: lo dice el popover, como en las tarjetas.
const HeadlinesHow = (): React.JSX.Element => (
  <Popover>
    <PopoverTrigger
      className={cn(
        'afterplay-stats-headlines-how inline-flex items-center gap-1.5 rounded-sm text-small text-dust',
        'transition-colors duration-150 hover:text-bone',
        focusRing,
      )}
    >
      <Info size={14} aria-hidden className="flex-none" />
      How these are picked
    </PopoverTrigger>
    <PopoverContent align="end" className={cn('w-80 gap-2 p-3.5', floatingPanelClass)}>
      <PopoverTitle className="text-body font-semibold">Period headlines</PopoverTitle>
      <p className="text-small text-bone">
        Each line compares this period with your other years: how far it sits from your usual value
        (a z-score, with a bonus for a record) or how many of your years it beats. The three rarest
        win; written from templates, never by AI.
      </p>
      <ul className="list-disc pl-4 text-small text-dust">
        <li>
          Session length, night play and active days only compare years with measured sessions
        </li>
        <li>A metric needs three other years with data to be compared</li>
      </ul>
    </PopoverContent>
  </Popover>
);

/**
 * A headline in three lines at most (V19-M2-4: a 300-letter title made it a
 * six-line wall). When it is cut, «Show all» opens it in place: the whole
 * text stays reachable, not only on hover.
 */
const ClampedLines = ({ children }: { children: React.ReactNode }): React.JSX.Element => {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || open) return;
    const check = (): void => setCut(element.scrollHeight > element.clientHeight + 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(element);
    return () => observer.disconnect();
  }, [open]);
  return (
    <>
      <span
        ref={ref}
        data-clamped={open ? 'open' : 'clamped'}
        className={cn(!open && 'line-clamp-3')}
      >
        {children}
      </span>
      {(cut || open) && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className={cn(
            'mt-1 block rounded-xs text-small font-semibold text-dust underline underline-offset-2 hover:text-bone',
            focusRing,
          )}
        >
          {open ? 'Show less' : 'Show all'}
        </button>
      )}
    </>
  );
};

// Los tres titulares del periodo, como los récords de una recreativa: entran
// escalonados y vuelven a repartirse al cambiar de año.
const PeriodHeadlines = ({ replayKey }: { replayKey: string }): React.JSX.Element => {
  const headlines = useTopHeadlines(3);
  return (
    <div className="flex flex-col">
      <Stagger
        as="section"
        step={60}
        replayKey={replayKey}
        className="afterplay-stats-headlines flex flex-col"
        aria-label="Period headlines"
      >
        {headlines.length === 0 ? (
          <p className="border-t border-line py-2.5 text-small text-dust">
            Headlines show up here once this period stands out from the rest of your history.
          </p>
        ) : (
          headlines.map((headline) => (
            <p
              key={headline.id}
              data-headline={headline.id}
              className="afterplay-stats-headline border-t border-line py-2.5 text-lead text-bone"
            >
              <ClampedLines>
                {headline.text.before}
                <b className="font-semibold text-phosphor">{headline.text.emphasis}</b>
                {headline.text.after}
              </ClampedLines>
            </p>
          ))
        )}
      </Stagger>
      {headlines.length > 0 && (
        <div className="flex justify-end border-t border-line pt-2">
          <HeadlinesHow />
        </div>
      )}
    </div>
  );
};

const periodLabelOf = (year: Year, currentYear: number): string => {
  return year === 'all'
    ? 'All time, every year you have logged'
    : year === currentYear
      ? `${year}, still being written`
      : `${year}, the whole year`;
};

export const OverviewHero = ({
  year,
  deviceName,
  totalGames,
  totalHours,
  pendingHours,
  measuredHours,
  finishedCount,
  spent,
  costPerHourBy,
  gamesLabel,
  undatedHours,
  spentLabel,
  measuredSince,
  headlineGame,
  onOpenGame,
  comparison,
}: OverviewHeroProps): React.JSX.Element => {
  // H4: las métricas más raras del año entran en los titulares del periodo.
  useYearPhraseHeadlines(year, deviceName !== null);
  // «2026, still being written» deja de serlo el 1 de enero a las 06:00.
  const currentPlayYear = playYearOf(useDayNow('play'));
  const heroSrc = useImageSrc(headlineGame?.heroUrl ?? null, 'heroes');
  const coverSrc = useImageSrc(headlineGame?.coverUrl ?? null, 'covers');
  const art = heroSrc ?? coverSrc;
  const share = totalHours > 0 && headlineGame ? headlineGame.hours / totalHours : 0;
  const sharePercent = Math.round(share * 100);
  const headline = headlineGame
    ? year === 'all'
      ? `${headlineGame.title} leads your archive.`
      : share >= 0.45
        ? `A deep dive into ${headlineGame.title}.`
        : `${headlineGame.title} set the pace.`
    : 'Your next chapter starts here.';
  const loggedHours = Math.max(0, totalHours - measuredHours);
  const showSpend = deviceName === null;
  // P2-H5: a year compares with the one before only in one shared currency.
  const spentVersus = comparison ? comparableMoney(spent, comparison.metrics.spent) : null;
  const perHourVersus = comparison
    ? comparableMoney(costPerHourBy, comparison.metrics.costPerHourBy)
    : null;

  return (
    <section
      className={cn(
        'afterplay-stats-hero relative isolate overflow-hidden rounded-md border border-line bg-panel',
        'grid gap-8 px-9 py-8 min-[1180px]:grid-cols-[minmax(0,1fr)_440px]',
      )}
    >
      {art && (
        <img
          src={art}
          alt=""
          className={cn(
            'afterplay-stats-hero-art absolute inset-y-0 right-0 -z-2 h-full w-[70%] object-cover opacity-28',
            '[mask-image:linear-gradient(90deg,transparent,black_55%)]',
            heroSrc ? '' : 'scale-110 blur-xl',
          )}
        />
      )}
      <span
        className="pointer-events-none absolute inset-0 -z-1 bg-(image:--scan) opacity-60"
        aria-hidden="true"
      />
      <span
        className="pointer-events-none absolute inset-0 -z-1 bg-[radial-gradient(60%_80%_at_12%_100%,rgb(255_179_71/0.14),transparent_70%)]"
        aria-hidden="true"
      />

      <div className="afterplay-stats-records flex min-w-0 flex-col">
        <div className="flex items-center gap-2 text-small text-dust">
          <span className="size-2 rounded-full bg-phosphor shadow-glow-bar" aria-hidden="true" />
          {periodLabelOf(year, currentPlayYear)}
          {deviceName && <span className="text-bone">· {deviceName}</span>}
        </div>
        {/* Las cifras ruedan como un marcador (Ticker from="previous"); el
            valor final está siempre en data-value y en el texto accesible. */}
        <div className="afterplay-stats-metric afterplay-stats-total min-w-0">
          <div className="sr-only">Total playtime</div>
          <GlowText
            as="div"
            flicker
            className="mt-1 font-display text-[clamp(96px,10vw,164px)] leading-[0.86] font-bold whitespace-nowrap text-phosphor tabular-nums"
          >
            <Ticker
              value={totalHours}
              from="previous"
              duration={1100}
              format={formatHours}
              render={(hours) => (
                <UnitFigure
                  text={formatHours(hours)}
                  unitClassName="mr-[0.12em] text-[0.42em] text-phosphor-lo"
                />
              )}
            />
          </GlowText>
          {comparison && (
            <YearMetricComparison
              metric="totalHours"
              current={totalHours}
              previous={comparison.metrics.totalHours}
              previousYear={comparison.year}
            />
          )}
        </div>
        <HoursOriginBar
          measuredHours={measuredHours}
          loggedHours={loggedHours}
          measuredSince={measuredSince}
          deviceName={deviceName}
          undatedHours={year === 'all' && deviceName === null ? (undatedHours ?? 0) : 0}
          pendingHours={pendingHours ?? 0}
        />
        <h2 className="mt-4 text-[26px] leading-tight font-semibold text-bone">{headline}</h2>

        <div className="mt-5 flex flex-wrap gap-x-11 gap-y-4 border-t border-line pt-4">
          <HeroFigure
            label={gamesLabel}
            value={<Ticker value={totalGames} from="previous" duration={900} />}
            comparison={
              comparison && (
                <YearMetricComparison
                  metric="totalGames"
                  current={totalGames}
                  previous={comparison.metrics.totalGames}
                  previousYear={comparison.year}
                />
              )
            }
          />
          <HeroFigure
            label={finishedCount === 1 ? 'Game finished' : 'Games finished'}
            value={<Ticker value={finishedCount} from="previous" duration={900} />}
          />
          {showSpend && spent.length > 0 && (
            <>
              <HeroFigure
                label={spentLabel}
                value={<MoneyFigure totals={spent} />}
                comparison={
                  spentVersus ? (
                    <YearMetricComparison
                      metric="totalSpent"
                      current={spentVersus.current}
                      previous={spentVersus.previous}
                      previousYear={(comparison as YearComparisonBaseline).year}
                      currency={spentVersus.currency}
                    />
                  ) : (
                    spent.length > 1 && (
                      <p className="mt-1.5 text-micro text-dust" data-mixed-currencies>
                        Paid in {spent.length} currencies, never converted.
                      </p>
                    )
                  )
                }
              />
              <HeroFigure
                label="Average cost per hour"
                value={costPerHourBy !== null ? <MoneyFigure totals={costPerHourBy} /> : '—'}
                comparison={
                  perHourVersus && (
                    <YearMetricComparison
                      metric="costPerHour"
                      current={perHourVersus.current}
                      previous={perHourVersus.previous}
                      previousYear={(comparison as YearComparisonBaseline).year}
                      currency={perHourVersus.currency}
                    />
                  )
                }
              />
            </>
          )}
          {showSpend && spent.length === 0 && (
            <p className="afterplay-stats-no-spend self-end text-small text-dust">
              No purchases logged {year === 'all' ? 'yet' : `in ${year}`}.
            </p>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        {headlineGame ? (
          // La tarjeta del líder se inclina hacia el puntero con su reflejo
          // (TiltCover, un solo listener en el <main> de RootLayout).
          <TiltCover className="rounded-md">
            <button
              type="button"
              onClick={() => onOpenGame(headlineGame.id)}
              className={cn(
                'afterplay-stats-leader relative flex w-full items-center gap-4 overflow-hidden rounded-md border border-line-strong bg-cabinet/70 p-3.5 text-left backdrop-blur-md',
                'transition-[border-color,background-color] duration-150 hover:border-line-hover hover:bg-raised/80',
                'group-data-tilting/tilt:border-phosphor/45',
                'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor',
              )}
              aria-label={`Open ${headlineGame.title}`}
            >
              <GameCover
                url={headlineGame.coverUrl}
                className="afterplay-stats-leader-cover h-24 w-18 flex-none overflow-hidden rounded-sm border border-line-strong"
                iconSize={22}
              />
              <div className="min-w-0 flex-1">
                <div className="text-small text-dust">Most played</div>
                <div className="line-clamp-2 text-lead font-semibold text-bone">
                  {headlineGame.title}
                </div>
                <div className="mt-1 font-display text-[30px] leading-none font-bold text-bone tabular-nums">
                  <Ticker
                    value={headlineGame.hours}
                    from="previous"
                    duration={900}
                    format={formatHours}
                  />
                </div>
              </div>
              <ShareRing percent={sharePercent} />
              <TiltGlare />
            </button>
          </TiltCover>
        ) : (
          <div className="afterplay-stats-leader flex min-h-30 items-center justify-center rounded-md border border-dashed border-line-strong bg-cabinet/50 p-5 text-center">
            <div>
              <Gamepad2 size={22} className="mx-auto text-dust" />
              <div className="mt-2 text-small text-dust">No leader yet</div>
            </div>
          </div>
        )}
        <PeriodHeadlines replayKey={`${year}-${deviceName ?? 'all'}`} />
      </div>
    </section>
  );
};

import { Gamepad2, Radar, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { RadarGame } from '../../../../shared/types';
import { useDismissRadarGame, useRadarGames } from '../../hooks/radar';
import { useImageSrc } from '../../hooks/useImageSrc';
import { useNow } from '../../hooks/useNow';
import { DAY_MS, startOfDayMs } from '../../lib/dateMath';
import {
  formatRelease,
  isUnreleased,
  releaseCountdown,
  releaseSortKey,
} from '../../lib/releaseDate';
import { GlowText } from '../fx/GlowText';
import { Stagger } from '../fx/Stagger';
import { Ticker } from '../fx/Ticker';
import { TiltCover, TiltGlare } from '../fx/TiltCover';
import { focusRing, iconButtonClass, textLinkClass } from '../shell/controls';
import { Tip } from '../ui/tip';
import { useFitCount } from './useFitCount';

// "Coming soon" de Home: las entregas anunciadas de tus sagas que encontró el
// radar (useRadarGames, PLAN-TO-PLAY.md §4), con su cuenta atrás. Son las
// mismas que el Plan enseña punteadas en "On the horizon": no están en tu
// biblioteca ni en tu lista, son noticias. Por eso llevan el mismo gesto de
// descartar (para siempre, se recupera desde el Plan) y pulsarlas lleva al
// Plan, donde se decide si van a la lista o a la biblioteca.
//
// La cuenta atrás solo existe con fecha de DÍA (shared/releaseDate): un juego
// de "March 2027" enseña su mes y no se inventa días. En días de calendario,
// como el resto de la app; el día anterior al lanzamiento, en horas hasta su
// medianoche. Recién salido (hasta tres semanas) dice "Out now".
//
// Una sola fila, las que quepan (useFitCount), como las estanterías.

const CARD_MIN = 280;
const GAP = 16;

type Countdown =
  | { kind: 'days'; value: number }
  | { kind: 'hours'; value: number }
  | { kind: 'today' }
  | { kind: 'out' }
  | null;

const countdownOf = (game: RadarGame, now: number): Countdown => {
  const shared = releaseCountdown(game, new Date(now));
  if (shared?.kind === 'out-now') return { kind: 'out' };
  if (shared?.kind === 'today') return { kind: 'today' };
  if (game.releaseDate === null || game.releaseDatePrecision !== 'day') return null;
  const releaseDay = startOfDayMs(game.releaseDate);
  const days = Math.round((releaseDay - startOfDayMs(new Date(now))) / DAY_MS);
  if (days < 1) return null;
  if (days === 1) {
    const hours = Math.max(1, Math.ceil((releaseDay - now) / 3_600_000));
    if (hours < 24) return { kind: 'hours', value: hours };
  }
  return { kind: 'days', value: days };
};

export const ComingSoonStrip = (): React.JSX.Element | null => {
  const navigate = useNavigate();
  const now = useNow(true, 60_000);
  const { data: radar = [] } = useRadarGames();
  const dismiss = useDismissRadarGame();
  const { attach, count } = useFitCount(CARD_MIN, GAP);

  const items = radar
    .filter(
      (game) =>
        isUnreleased(game, new Date(now)) ||
        releaseCountdown(game, new Date(now))?.kind === 'out-now',
    )
    .sort((a, b) => releaseSortKey(a) - releaseSortKey(b));
  if (items.length === 0) return null;
  const shown = items.slice(0, Math.max(1, count));

  return (
    <section aria-label="Coming soon" className="min-w-0">
      <div className="mb-3 flex items-baseline gap-2.5">
        <h2 className="text-lead font-semibold text-bone">Coming soon</h2>
        <span className="text-small text-dust">from your sagas</span>
        <span className="flex-1" />
        <button type="button" onClick={() => navigate('/plan')} className={textLinkClass}>
          Open plan
        </button>
      </div>
      <div ref={attach}>
        <Stagger
          as="ul"
          step={60}
          className="grid gap-4"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, count)}, minmax(0, 1fr))` }}
        >
          {shown.map((game) => (
            <li key={game.id} className="min-w-0">
              <ReleaseCard
                game={game}
                countdown={countdownOf(game, now)}
                onOpen={() => navigate('/plan')}
                onDismiss={() => dismiss.mutate(game.igdbId)}
              />
            </li>
          ))}
        </Stagger>
      </div>
    </section>
  );
};

const ReleaseCard = ({
  game,
  countdown,
  onOpen,
  onDismiss,
}: {
  game: RadarGame;
  countdown: Countdown;
  onOpen: () => void;
  onDismiss: () => void;
}): React.JSX.Element => {
  const coverSrc = useImageSrc(game.coverUrl, 'covers');
  const date = formatRelease(game) ?? 'No date yet';
  const soon = countdown !== null && (countdown.kind !== 'days' || countdown.value <= 7);

  return (
    <div className="group/release relative flex h-full gap-4 rounded-md border border-dashed border-line-strong bg-panel/60 p-3 transition-[border-color,background-color] duration-150 ease-out hover:border-line-hover hover:bg-panel">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${game.title}, ${date}. Open your plan`}
        className={cn('w-20 flex-none rounded-sm', focusRing)}
      >
        <TiltCover className="rounded-sm">
          <span className="relative block aspect-3/4 overflow-hidden rounded-sm bg-raised ring-1 ring-line">
            {coverSrc ? (
              <img src={coverSrc} alt="" loading="lazy" className="h-full w-full object-cover" />
            ) : (
              <span className="flex h-full w-full items-center justify-center">
                <Gamepad2 aria-hidden size={22} strokeWidth={1.5} className="text-dust/50" />
              </span>
            )}
            <TiltGlare />
          </span>
        </TiltCover>
      </button>

      <div className="flex min-w-0 flex-1 flex-col">
        <p className="pr-7 text-small font-semibold text-bone">{game.title}</p>
        <p className="mt-0.5 flex items-center gap-1 text-micro text-dust">
          <Radar aria-hidden size={11} className="flex-none text-st-resting" />
          {game.collectionName ? `${game.collectionName} series` : 'One of your sagas'}
        </p>
        <div className="mt-auto pt-2">
          <CountdownFigure countdown={countdown} date={date} soon={soon} />
          {countdown !== null && countdown.kind !== 'out' && (
            <p className="mt-0.5 text-micro text-dust tabular-nums">{date}</p>
          )}
        </div>
      </div>

      <Tip label="Not interested — hide this one">
        <button
          type="button"
          onClick={onDismiss}
          aria-label={`Dismiss ${game.title}`}
          className={cn(
            iconButtonClass,
            'absolute top-2 right-2 size-7 opacity-0 group-hover/release:opacity-100 focus-visible:opacity-100',
          )}
        >
          <X aria-hidden size={14} />
        </button>
      </Tip>
    </div>
  );
};

// La cifra grande, en Big Shoulders, contando al entrar. En ámbar con brillo
// la última semana; antes, en hueso.
const CountdownFigure = ({
  countdown,
  date,
  soon,
}: {
  countdown: Countdown;
  date: string;
  soon: boolean;
}): React.JSX.Element => {
  const figure = cn(
    'font-display text-page leading-none font-bold tabular-nums',
    soon ? 'text-phosphor' : 'text-bone',
  );
  if (countdown === null) {
    return <p className="font-display text-title font-bold text-bone tabular-nums">{date}</p>;
  }
  if (countdown.kind === 'out') {
    return <p className={cn(figure, 'text-st-beaten')}>Out now</p>;
  }
  if (countdown.kind === 'today') {
    return (
      <GlowText as="p" flicker className={figure}>
        Out today
      </GlowText>
    );
  }
  const unit =
    countdown.kind === 'hours'
      ? countdown.value === 1
        ? 'hour'
        : 'hours'
      : countdown.value === 1
        ? 'day'
        : 'days';
  const value = (
    <>
      <Ticker value={countdown.value} />
      <span className="ml-1 text-[0.45em] font-semibold text-dust">{unit}</span>
    </>
  );
  return soon ? (
    <GlowText as="p" className={figure}>
      {value}
    </GlowText>
  ) : (
    <p className={figure}>{value}</p>
  );
};

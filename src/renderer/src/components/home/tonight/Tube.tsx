import { Play } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import type {
  ChannelState,
  Say,
  TonightAction,
  TonightChannel,
} from '../../../../../shared/domain/home/tonight';
import type { TimeFormat } from '../../../../../shared/types';
import { useLaunchExecutable } from '../../../hooks/games';
import { useStartGameSession } from '../../../hooks/sessions';
import { useImageSrc } from '../../../hooks/useImageSrc';
import { useLiveTimer } from '../../../hooks/useLiveTimer';
import { formatElapsed, formatHours, formatTime } from '../../../lib/format';
import type { HomeFact } from '../../../lib/personalInsights';
import { Grain, ScanLines, Vignette } from '../../fx/Backdrop';
import { GlowText } from '../../fx/GlowText';
import { PressButton } from '../../fx/PressButton';
import { Odometer } from '../../fx/Ticker';
import { Emphasis } from '../../insights/ForYouPanel';
import { StatusLed } from '../../library/statusLed';
import { buttonSize, focusRing, primaryButtonClass } from '../../shell/controls';
import { Tip } from '../../ui/tip';
import { asGameId } from './useTonight';
import { SNOW_HEIGHT, SNOW_WIDTH } from './snow';

// EL TUBO: el arte del canal a pantalla, el OSD (número y nombre del canal)
// arriba a la izquierda, el reloj arriba a la derecha y, abajo a la izquierda,
// lo que el canal tiene que decir. Es lo único ruidoso de Home: scanlines que
// reptan, grano, viñeta, Ken Burns lento y la nieve entre canales.
//
// El texto se apoya en dos degradados (desde la izquierda y desde abajo); el
// OSD y el reloj, que caen sobre el arte, llevan una placa oscura translúcida
// para leerse sobre un arte claro.

const osdGlow = '[text-shadow:0_0_10px_rgb(255_179_71/0.65)]';

// Botón secundario sobre el arte: el mismo de la casa con fondo translúcido.
const tubeSecondaryClass = cn(
  'inline-flex flex-none items-center justify-center gap-2 rounded-sm font-semibold whitespace-nowrap select-none',
  'border border-line-strong bg-cabinet/60 text-bone backdrop-blur-[2px]',
  'transition-[background-color,border-color,scale] duration-150 ease-out hover:border-line-hover hover:bg-raised',
  'active:scale-[.97] motion-reduce:active:scale-100',
  'disabled:cursor-not-allowed disabled:opacity-40',
  focusRing,
);

const ACTION_LABEL: Record<TonightAction['kind'], string> = {
  play: 'Play',
  'open-game': 'Open game',
  'open-plan': 'Open in Plan',
  'see-plan': 'See in Plan',
  'dismiss-radar': 'Dismiss',
  'open-upcoming': 'Open Upcoming',
  'read-month': 'Read that month',
  'see-stats': 'See it in Stats',
  'tune-random': 'Tune at random',
  'tune-again': 'Tune again',
};

export const SayText = ({
  say,
  timeFormat,
}: {
  say: Say;
  timeFormat: TimeFormat;
}): React.JSX.Element => (
  <>
    {say.map((part, index) =>
      typeof part === 'string' ? (
        <span key={index}>{part}</span>
      ) : 'strong' in part ? (
        <b key={index} className="font-semibold text-phosphor">
          {part.strong}
        </b>
      ) : (
        <b key={index} className="font-semibold text-phosphor tabular-nums">
          {formatTime(new Date(part.time), timeFormat)}
        </b>
      ),
    )}
  </>
);

const Led = ({ state }: { state: ChannelState }): React.JSX.Element => {
  if (state.led === 'status') return <StatusLed status={state.status} className="size-2.5" />;
  if (state.led === 'live') {
    return (
      <span aria-hidden className="relative inline-flex size-2.5 flex-none">
        <span className="absolute inset-0 animate-led-ring rounded-full bg-live motion-reduce:hidden" />
        <span className="relative size-2.5 rounded-full bg-live" />
      </span>
    );
  }
  if (state.led === 'remote') {
    return <span aria-hidden className="size-2.5 flex-none rounded-full border-2 border-tube" />;
  }
  return (
    <span
      aria-hidden
      className="size-2.5 flex-none rounded-full bg-tube shadow-[0_0_8px_var(--color-tube)]"
    />
  );
};

const TubeArt = ({ art }: { art: TonightChannel['art'] }): React.JSX.Element => {
  const heroSrc = useImageSrc(art.heroUrl, 'heroes');
  const coverSrc = useImageSrc(art.coverUrl, 'covers');
  return (
    <div aria-hidden className="absolute -inset-[3%] -z-30 overflow-hidden">
      {heroSrc ? (
        <img
          src={heroSrc}
          alt=""
          className="h-full w-full animate-ken-burns object-cover object-[center_28%] motion-reduce:animate-none"
        />
      ) : coverSrc ? (
        <img
          src={coverSrc}
          alt=""
          className="h-full w-full scale-110 object-cover blur-[26px] brightness-75 saturate-[1.2]"
        />
      ) : (
        <div className="h-full w-full bg-[radial-gradient(circle_at_70%_40%,#2a3338,var(--color-cabinet)_70%)]" />
      )}
    </div>
  );
};

const Clock = ({ now, timeFormat }: { now: number; timeFormat: TimeFormat }): React.JSX.Element => {
  const date = new Date(now);
  const day = date
    .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    .replace(',', '')
    .toUpperCase();
  return (
    <p
      className={cn(
        'rounded-xs bg-cabinet/65 px-2.5 pt-1 pb-0.5 text-right font-osd text-[24px] leading-[1.05] tracking-[0.03em] text-phosphor',
        osdGlow,
      )}
    >
      <span className="block">{day}</span>
      <span className="block tabular-nums">{formatTime(date, timeFormat)}</span>
    </p>
  );
};

export const Tube = ({
  channel,
  now,
  timeFormat,
  attract,
  onToggleAttract,
  onAction,
  canvasRef,
  snowing,
  children,
}: {
  channel: TonightChannel<HomeFact> | null;
  now: number;
  timeFormat: TimeFormat;
  attract: boolean;
  onToggleAttract: () => void;
  onAction: (action: TonightAction) => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  snowing: boolean;
  /** Sin canal (cargando o nada que enseñar), lo que va en su lugar. */
  children?: React.ReactNode;
}): React.JSX.Element => (
  <section
    aria-label="Tonight"
    data-tube
    data-channel={channel?.n}
    className="relative isolate flex min-h-[300px] flex-[1_0_auto] flex-col justify-between gap-6 overflow-hidden bg-cabinet px-6.5 pt-5 pb-6 [@media(max-height:900px)]:gap-3 [@media(max-height:900px)]:pt-3 [@media(max-height:900px)]:pb-3.5"
  >
    {channel && <TubeArt key={`${channel.n}-${channel.title}`} art={channel.art} />}
    <span
      aria-hidden
      className="absolute inset-0 -z-20 bg-[radial-gradient(120%_90%_at_50%_45%,transparent_55%,rgb(6_8_9/0.78)_100%),linear-gradient(90deg,rgb(10_13_15/0.93)_0%,rgb(10_13_15/0.66)_34%,rgb(10_13_15/0.1)_68%),linear-gradient(0deg,rgb(10_13_15/0.9),transparent_48%)]"
    />
    <ScanLines crawl className="-z-10" />
    <Grain className="-z-10" />
    <Vignette className="-z-10" />
    <canvas
      ref={canvasRef}
      width={SNOW_WIDTH}
      height={SNOW_HEIGHT}
      aria-hidden
      data-snow={snowing || undefined}
      className={cn(
        'pointer-events-none absolute inset-0 z-20 h-full w-full [image-rendering:pixelated]',
        snowing ? 'opacity-90' : 'opacity-0',
      )}
    />

    <div className="flex items-start justify-between gap-4">
      {channel ? (
        <p
          className={cn(
            'flex items-baseline gap-3 rounded-xs bg-cabinet/45 pt-0.5 pr-3 pl-2 font-osd leading-[0.9] text-phosphor',
            osdGlow,
          )}
        >
          <span className="text-[64px] [@media(max-height:900px)]:text-[42px]">{channel.n}</span>
          <span className="text-[26px] tracking-[0.04em]">{channel.osd}</span>
        </p>
      ) : (
        <span />
      )}
      <div className="flex flex-row-reverse items-start gap-2">
        <Clock now={now} timeFormat={timeFormat} />
        <button
          type="button"
          aria-pressed={attract}
          onClick={onToggleAttract}
          className={cn(
            'rounded-sm border bg-cabinet/60 px-2.5 py-1 text-micro font-semibold transition-colors duration-150',
            attract
              ? 'border-phosphor/70 text-phosphor'
              : 'border-line-strong text-dust hover:text-bone',
            focusRing,
          )}
        >
          Attract: {attract ? 'on' : 'off'}
        </button>
      </div>
    </div>

    {/* El anuncio del cambio de canal va aparte: el tubo cambia cada minuto (la
        hora de los créditos) y cada segundo con una sesión en marcha. */}
    <p aria-live="polite" className="sr-only">
      {channel
        ? `Channel ${channel.n}, ${channel.label}: ${channel.title || channel.rowTitle}`
        : ''}
    </p>
    <div className="min-w-0">
      {channel ? (
        <Feature
          key={`${channel.n}-${channel.title}`}
          channel={channel}
          timeFormat={timeFormat}
          onAction={onAction}
        />
      ) : (
        children
      )}
    </div>
  </section>
);

const Feature = ({
  channel,
  timeFormat,
  onAction,
}: {
  channel: TonightChannel<HomeFact>;
  timeFormat: TimeFormat;
  onAction: (action: TonightAction) => void;
}): React.JSX.Element => {
  const elapsed = useLiveTimer(channel.live ? new Date(channel.live.since) : null);
  const factTitle = channel.fact;
  const longTitle = !factTitle && channel.title.length > 28;

  const extras = channel.live !== null || channel.progress !== null || channel.note !== null;

  return (
    <div
      data-about-you={channel.fact?.id}
      className={cn(
        'flex max-w-[620px] flex-col gap-3.5 [@media(max-height:900px)]:gap-2',
        // Ventana baja y ancha: el progreso, la nota y el cronómetro pasan a
        // una columna a la derecha para que el tubo quepa sin scroll.
        '[@media(max-height:1100px)_and_(min-width:1200px)]:grid [@media(max-height:1100px)_and_(min-width:1200px)]:max-w-none [@media(max-height:1100px)_and_(min-width:1200px)]:grid-cols-[minmax(0,620px)_minmax(280px,400px)] [@media(max-height:1100px)_and_(min-width:1200px)]:items-end [@media(max-height:1100px)_and_(min-width:1200px)]:justify-between [@media(max-height:1100px)_and_(min-width:1200px)]:gap-x-10',
      )}
    >
      <div className="contents [@media(max-height:1100px)_and_(min-width:1200px)]:flex [@media(max-height:1100px)_and_(min-width:1200px)]:flex-col [@media(max-height:1100px)_and_(min-width:1200px)]:gap-2.5 [@media(max-height:900px)]:gap-2">
        <p
          className={cn(
            'flex flex-wrap items-center gap-2 text-body text-bone/85',
            channel.state.led === 'remote' && 'text-tube',
          )}
        >
          <Led state={channel.state} />
          {channel.state.text}
        </p>

        {factTitle ? (
          <h2 className="max-w-[24ch] font-display text-[clamp(34px,5vh,52px)] leading-[1.02] font-bold text-bone [text-shadow:0_0_30px_rgb(233_228_216/0.28)]">
            <Emphasis text={factTitle.text} />
          </h2>
        ) : (
          <GlowText
            as="h2"
            tone="bone"
            className={cn(
              'font-display font-bold [overflow-wrap:anywhere] text-bone [text-wrap:balance]',
              longTitle ? 'text-[clamp(36px,5.6vh,64px)]' : 'text-[clamp(44px,7.6vh,88px)]',
              // Después del tamaño: tailwind-merge quita un leading que va antes.
              'leading-[0.95]',
            )}
          >
            {channel.title}
          </GlowText>
        )}

        {channel.say && (
          <p className="max-w-[34ch] text-[21px] leading-[1.3] text-bone [@media(max-height:900px)]:text-[19px]">
            <SayText say={channel.say} timeFormat={timeFormat} />
          </p>
        )}
        {channel.sub && (
          <p className="max-w-[56ch] text-lead text-bone/85">
            <SayText say={channel.sub} timeFormat={timeFormat} />
          </p>
        )}

        <div className="order-last flex flex-col gap-2">
          <TubeActions channel={channel} onAction={onAction} />
        </div>
      </div>

      {extras && (
        <div className="contents [@media(max-height:1100px)_and_(min-width:1200px)]:flex [@media(max-height:1100px)_and_(min-width:1200px)]:flex-col [@media(max-height:1100px)_and_(min-width:1200px)]:gap-3 [@media(max-height:1100px)_and_(min-width:1200px)]:rounded-md [@media(max-height:1100px)_and_(min-width:1200px)]:bg-cabinet/70 [@media(max-height:1100px)_and_(min-width:1200px)]:p-4 [@media(max-height:1100px)_and_(min-width:1200px)]:backdrop-blur-[2px]">
          {channel.live && (
            <p className="flex items-baseline gap-2.5">
              <GlowText
                breathe
                className="font-display text-[34px] leading-none font-bold text-phosphor"
              >
                <Odometer value={formatElapsed(elapsed)} />
              </GlowText>
              <span className="text-small text-dust">this session</span>
            </p>
          )}

          {channel.progress && (
            <div className="max-w-[420px]">
              <div className="h-1.5 overflow-hidden rounded-full bg-bone/16">
                <span
                  className="block h-full bg-phosphor shadow-glow-bar"
                  style={{
                    width: `${Math.min(100, (channel.progress.playedHours / channel.progress.hltbHours) * 100)}%`,
                  }}
                />
              </div>
              <p className="mt-1.5 flex justify-between gap-4 text-small text-bone/80 tabular-nums">
                <span>{formatHours(channel.progress.playedHours)} played</span>
                <span>HowLongToBeat {formatHours(channel.progress.hltbHours)}</span>
              </p>
            </div>
          )}

          {channel.note && (
            <figure className="max-w-[48ch] border-l-2 border-line-strong pl-3 text-body">
              <figcaption className="text-bone/75">
                Your note from the last session,{' '}
                {new Date(channel.note.at).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                })}
              </figcaption>
              <blockquote className="whitespace-pre-line text-bone italic">
                “{channel.note.text}”
              </blockquote>
            </figure>
          )}
        </div>
      )}
    </div>
  );
};

const TubeActions = ({
  channel,
  onAction,
}: {
  channel: TonightChannel<HomeFact>;
  onAction: (action: TonightAction) => void;
}): React.JSX.Element => {
  // Play: lo mismo que el botón de la ficha. Lanzar el .exe y, solo si
  // arrancó, abrir la sesión con la misma función que el watcher.
  const launchExecutable = useLaunchExecutable();
  const startGameSession = useStartGameSession();
  const [launchError, setLaunchError] = useState<string | null>(null);
  const busy = launchExecutable.isPending || startGameSession.isPending;

  const play = async (gameId: string): Promise<void> => {
    setLaunchError(null);
    const result = await launchExecutable.mutateAsync(asGameId(gameId));
    if (!result.ok) {
      setLaunchError(
        result.reason === 'missing'
          ? 'Couldn’t find the executable. It may have been moved or uninstalled. Check the path in Edit.'
          : result.reason === 'not_installed'
            ? 'Not installed on this PC.'
            : `Couldn't launch the game: ${result.message}`,
      );
      return;
    }
    await startGameSession.mutateAsync(asGameId(gameId));
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        {channel.actions.map((action, index) => {
          const primary = index === 0;
          if (action.kind === 'play') {
            return (
              <PressButton
                key={action.kind}
                burst="phosphor"
                onClick={() => void play(action.gameId)}
                disabled={busy}
                aria-busy={busy}
                className={cn(primaryButtonClass, buttonSize.lg)}
              >
                <Play aria-hidden size={16} fill="currentColor" />
                {launchExecutable.isPending ? 'Launching…' : 'Play'}
              </PressButton>
            );
          }
          const button = (
            <button
              key={action.kind}
              type="button"
              onClick={() => onAction(action)}
              className={cn(primary ? primaryButtonClass : tubeSecondaryClass, buttonSize.lg)}
            >
              {ACTION_LABEL[action.kind]}
            </button>
          );
          return action.kind === 'dismiss-radar' ? (
            <Tip key={action.kind} label="Not interested. You can bring it back from the Plan.">
              {button}
            </Tip>
          ) : (
            button
          );
        })}
      </div>
      {launchError && (
        <p role="alert" className="text-small text-live">
          {launchError}
        </p>
      )}
    </>
  );
};

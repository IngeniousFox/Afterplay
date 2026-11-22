import { ArrowRight, Gamepad2, Monitor, TriangleAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { SessionWithGame } from '../../../../shared/types';
import { useSessionDevice } from '../../hooks/sessionDevice';
import { useTimeFormat } from '../../hooks/settings';
import { useImageSrc } from '../../hooks/useImageSrc';
import { useLiveTimer } from '../../hooks/useLiveTimer';
import { calendarDaysBetween, humanizeSpan } from '../../lib/dateMath';
import { formatElapsed, formatHours, formatTime } from '../../lib/format';
import {
  GlowText,
  Grain,
  Odometer,
  ScanBeam,
  ScanLines,
  TiltCover,
  TiltGlare,
  Vignette,
  VuMeter,
} from '../fx';
import { GameCover } from '../GameCover';
import { buttonSize, secondaryButtonClass } from '../shell/controls';
import { Figure } from './Figure';

// LA CABECERA VIVA del diario: la sesión en marcha (de este PC o de otro) con
// su arte, el cronómetro que rueda (Odometer + GlowText) y el VU bailando; sin
// nada en marcha, la última sesión, con su duración, cuándo fue y su nota.
//
// Mismo lenguaje que la tarjeta grande de Home: arte con Ken Burns, scanlines
// que reptan, grano, viñeta y un haz que barre cada 9 s.

const whenText = (session: SessionWithGame): string => {
  const days = calendarDaysBetween(session.startedAt, new Date());
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${humanizeSpan(days)} ago`;
};

export const SessionsHero = ({
  session,
  heroUrl,
}: {
  session: SessionWithGame;
  heroUrl: string | null;
}): React.JSX.Element => {
  const navigate = useNavigate();
  const live = session.endedAt === null;
  const elapsed = useLiveTimer(live ? session.startedAt : null);
  const device = useSessionDevice(session);
  const ownLive = live && !device.remote;
  const { data: timeFormat = '24h' } = useTimeFormat();
  const heroSrc = useImageSrc(heroUrl, 'heroes');
  const coverSrc = useImageSrc(session.coverUrl, 'covers');
  const hasClock = session.datePrecision === 'datetime';

  return (
    <article
      aria-label={live ? 'Session in progress' : 'Latest session'}
      className={cn(
        'relative isolate flex min-h-64 min-w-0 overflow-hidden rounded-md border bg-panel',
        ownLive ? 'border-live/40 shadow-[0_0_32px_-12px_rgb(255_94_87/0.45)]' : 'border-line',
      )}
    >
      {/* El arte, a sangre, con el velo hacia el texto. */}
      <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden bg-raised">
        {heroSrc ? (
          <img
            src={heroSrc}
            alt=""
            className="absolute inset-0 h-full w-full animate-ken-burns object-cover motion-reduce:animate-none"
          />
        ) : coverSrc ? (
          <img
            src={coverSrc}
            alt=""
            className="absolute inset-0 h-full w-full scale-110 object-cover blur-xl brightness-60"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-end pr-16">
            <Gamepad2 size={64} strokeWidth={1.2} className="text-dust/25" />
          </div>
        )}
        <ScanLines crawl />
        <Grain />
        <Vignette />
        <ScanBeam every={9} />
        <div className="absolute inset-0 bg-linear-to-r from-panel via-panel/85 to-panel/20" />
        <div className="absolute inset-0 bg-linear-to-t from-panel/80 via-transparent to-transparent" />
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-6 px-6 py-6">
        <button
          type="button"
          onClick={() => navigate(`/games/${session.gameId}`)}
          aria-label={`Open ${session.gameTitle}`}
          className="hidden flex-none rounded-sm outline-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor lg:block"
        >
          <TiltCover className="rounded-sm">
            <span className="relative block h-48 w-36 overflow-hidden rounded-sm border border-line-strong bg-raised shadow-lift">
              <GameCover url={session.coverUrl} className="h-full w-full" iconSize={26} />
              <TiltGlare />
            </span>
          </TiltCover>
        </button>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-small">
              {live ? (
                <>
                  <span aria-hidden className="relative inline-flex size-2.5 flex-none">
                    {ownLive && (
                      <span className="absolute inset-0 animate-led-ring rounded-full bg-live motion-reduce:hidden" />
                    )}
                    <span
                      className={cn(
                        'relative size-2.5 rounded-full',
                        ownLive
                          ? 'animate-led-live bg-live motion-reduce:animate-none'
                          : 'border-2 border-tube',
                      )}
                    />
                  </span>
                  <span className={cn('font-semibold', ownLive ? 'text-live' : 'text-tube')}>
                    {ownLive ? 'Playing now' : `Playing on ${device.deviceName}`}
                  </span>
                  {device.noSignal !== null && (
                    <span className="inline-flex items-center gap-1 font-semibold text-dust">
                      <TriangleAlert aria-hidden size={13} className="flex-none" />
                      {device.noSignal}
                    </span>
                  )}
                </>
              ) : (
                <span className="font-semibold text-dust">
                  Latest session · {whenText(session)}
                </span>
              )}
            </div>
            <GlowText
              as="h2"
              tone="bone"
              flicker={live}
              className="mt-1.5 font-display text-page leading-[1.02] font-bold text-bone"
            >
              {session.gameTitle}
            </GlowText>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-dust tabular-nums">
              {hasClock && (
                <span>
                  {live ? 'Started at ' : ''}
                  {formatTime(session.startedAt, timeFormat)}
                  {!live && session.endedAt && ` to ${formatTime(session.endedAt, timeFormat)}`}
                </span>
              )}
              {device.deviceTag !== null && !device.remote && (
                <span className="inline-flex items-center gap-1">
                  <Monitor aria-hidden size={12} className="flex-none" />
                  {device.deviceTag}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            {live ? (
              <div className="flex flex-col-reverse">
                <span className="mt-1 text-small text-dust">this session</span>
                <span className="flex items-center gap-3">
                  <GlowText
                    breathe={ownLive}
                    tone={ownLive ? 'phosphor' : 'tube'}
                    className={cn(
                      'font-display text-[52px] leading-none font-bold',
                      ownLive ? 'text-phosphor' : 'text-tube',
                    )}
                  >
                    <Odometer value={formatElapsed(elapsed)} />
                  </GlowText>
                  <VuMeter
                    tone={ownLive ? 'live' : 'tube'}
                    active={device.noSignal === null}
                    className="h-6"
                  />
                </span>
              </div>
            ) : (
              <div className="flex flex-col-reverse">
                <span className="mt-1 text-small text-dust">played</span>
                <Figure
                  value={formatHours((session.durationSec ?? 0) / 3600)}
                  className="text-[52px] text-phosphor"
                />
              </div>
            )}
            {session.note && (
              <p className="max-w-md min-w-0 border-l-2 border-phosphor/50 pl-3 text-small text-bone/85 italic">
                “{session.note}”
              </p>
            )}
          </div>

          <div>
            <button
              type="button"
              onClick={() => navigate(`/games/${session.gameId}`)}
              className={cn(secondaryButtonClass, buttonSize.md, 'bg-raised/80 backdrop-blur-sm')}
            >
              Open game
              <ArrowRight aria-hidden size={15} />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};

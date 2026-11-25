import { cn } from '@/lib/utils';
import type { TonightChannel, TonightGuide } from '../../../../../shared/domain/home/tonight';
import type { TimeFormat } from '../../../../../shared/types';
import { formatTime } from '../../../lib/format';
import type { HomeFact } from '../../../lib/personalInsights';
import { GameCover } from '../../GameCover';
import { focusRingInset } from '../../shell/controls';

// LA GUÍA DE LA NOCHE: una fila por canal sobre la misma escala de tiempo.
// Cada bloque mide lo que ese canal dura esta noche; de fondo, sombreadas, las
// horas en que sueles jugar este día de la semana; una línea de fósforo en
// «ahora». Sobria: lo ruidoso es el tubo.
//
// Posición, ancho y rótulos salen del mismo cálculo (guidePct en
// shared/domain/home/tonightTime.ts): lo que se dibuja está a escala.

const ROW_GRID = 'grid grid-cols-[minmax(220px,268px)_minmax(0,1fr)]';

const pct = (value: number): string => `${value}%`;

const Ruler = ({
  guide,
  timeFormat,
}: {
  guide: TonightGuide;
  timeFormat: TimeFormat;
}): React.JSX.Element => (
  <div
    aria-hidden
    className="relative min-h-12 border-l border-line [@media(max-height:900px)]:min-h-10"
  >
    <span
      className="absolute top-2 text-micro whitespace-nowrap text-dust"
      style={{ left: `calc(${pct(guide.nowPct)} + 6px)` }}
    >
      now
    </span>
    {guide.ticks.map((tick, index) => (
      <span
        key={tick.at}
        className={cn(
          'absolute bottom-1.5 font-osd text-[18px] leading-none whitespace-nowrap text-dust tabular-nums',
          index === 0
            ? 'translate-x-1.5'
            : index === guide.ticks.length - 1
              ? '-translate-x-[calc(100%+6px)]'
              : '-translate-x-1/2',
        )}
        style={{ left: pct(tick.pct) }}
      >
        {formatTime(new Date(tick.at), timeFormat)}
      </span>
    ))}
  </div>
);

const Track = ({
  channel,
  guide,
  selected,
  timeFormat,
}: {
  channel: TonightChannel<HomeFact>;
  guide: TonightGuide;
  selected: boolean;
  timeFormat: TimeFormat;
}): React.JSX.Element => {
  const { track } = channel;
  return (
    <span className="relative block border-l border-line">
      {guide.shaded.map((span) => (
        <span
          key={span.left}
          aria-hidden
          className="absolute inset-y-0 bg-phosphor/[0.045]"
          style={{ left: pct(span.left), width: pct(span.width) }}
        />
      ))}
      <span
        aria-hidden
        className="absolute inset-y-0 w-px bg-phosphor/70"
        style={{ left: pct(guide.nowPct) }}
      />
      {track.kind === 'block' ? (
        <>
          {track.played && (
            <span
              aria-hidden
              className="absolute top-1/2 h-6.5 -translate-y-1/2 rounded-l-xs bg-live/75"
              style={{ left: pct(track.played.left), width: pct(track.played.width) }}
            />
          )}
          <span
            data-block
            className={cn(
              'absolute top-1/2 flex h-6.5 -translate-y-1/2 items-center overflow-hidden rounded-xs px-2.5 text-small font-semibold whitespace-nowrap',
              selected
                ? 'bg-phosphor text-ink shadow-[0_0_14px_rgb(255_179_71/0.35)]'
                : 'bg-phosphor/40 text-bone',
              track.block.fade && 'mask-[linear-gradient(90deg,#000_62%,transparent)]',
            )}
            style={{
              left: `calc(${pct(track.block.left)} + 1px)`,
              width: `max(calc(${pct(track.block.width)} - 1px), 0px)`,
            }}
          >
            {track.block.label}
          </span>
          {track.block.until !== null && (
            <span
              className={cn(
                'absolute top-1/2 -translate-y-1/2 pl-2 font-osd text-[20px] leading-none whitespace-nowrap tabular-nums',
                selected ? 'text-phosphor' : 'text-dust',
              )}
              style={{ left: pct(track.block.left + track.block.width) }}
            >
              {formatTime(new Date(track.block.until), timeFormat)}
            </span>
          )}
        </>
      ) : (
        <span
          className="absolute inset-y-0 right-3 flex items-center text-small text-dust"
          style={{ left: `calc(${pct(guide.nowPct)} + 18px)` }}
        >
          {track.text}
        </span>
      )}
    </span>
  );
};

export const Guide = ({
  channels,
  guide,
  selectedIndex,
  timeFormat,
  onSelect,
}: {
  channels: TonightChannel<HomeFact>[];
  guide: TonightGuide;
  selectedIndex: number;
  timeFormat: TimeFormat;
  onSelect: (index: number) => void;
}): React.JSX.Element => {
  const plural = `${guide.weekday}s`;
  return (
    <section
      aria-label="Tonight's guide"
      className="flex-none border-t border-line-strong bg-panel"
    >
      <div className={ROW_GRID}>
        <div className="px-4 py-2 text-small leading-4 text-dust [@media(max-height:900px)]:py-1.5">
          <h2 className="mb-0.5 text-body leading-5 font-semibold text-bone">Tonight’s guide</h2>
          {guide.usual ? (
            <p>
              On {plural} most of your play falls between{' '}
              {formatTime(new Date(guide.usual.from), timeFormat)} and{' '}
              {formatTime(new Date(guide.usual.to), timeFormat)}
            </p>
          ) : (
            <p>Not enough {plural} measured yet</p>
          )}
        </div>
        <Ruler guide={guide} timeFormat={timeFormat} />
      </div>
      <ol>
        {channels.map((channel, index) => {
          const selected = index === selectedIndex;
          return (
            <li key={channel.n}>
              <button
                type="button"
                aria-pressed={selected}
                data-guide-row={channel.n}
                onClick={() => onSelect(index)}
                className={cn(
                  ROW_GRID,
                  'min-h-[clamp(38px,4.4vh,54px)] w-full border-t border-line text-left transition-colors duration-150',
                  selected
                    ? 'bg-raised shadow-[inset_3px_0_0_var(--color-phosphor)]'
                    : 'hover:bg-bone/4',
                  focusRingInset,
                )}
              >
                <span className="grid grid-cols-[22px_30px_minmax(0,1fr)] items-center gap-2.5 px-4 py-1 [@media(max-height:900px)]:py-0.5">
                  <span
                    className={cn(
                      'font-osd text-[24px] leading-none',
                      selected
                        ? 'text-phosphor [text-shadow:0_0_8px_rgb(255_179_71/0.6)]'
                        : 'text-dust',
                    )}
                  >
                    {channel.n}
                  </span>
                  {channel.rowGlyph !== null || channel.rowCover === null ? (
                    <span
                      aria-hidden
                      className="grid h-10 w-7.5 place-items-center [@media(max-height:900px)]:h-9 rounded-[2px] border border-dashed border-line-strong font-osd text-[22px] text-dust"
                    >
                      {channel.rowGlyph ?? ''}
                    </span>
                  ) : (
                    <GameCover
                      url={channel.rowCover}
                      iconSize={14}
                      className="h-10 w-7.5 overflow-hidden rounded-[2px] border border-line-strong [@media(max-height:900px)]:h-9"
                    />
                  )}
                  <span className="min-w-0">
                    <span className="block text-micro leading-[14px] font-semibold text-tube">
                      {channel.label}
                    </span>
                    <span className="block text-body leading-[17px] font-semibold text-bone">
                      {channel.rowTitle}
                    </span>
                  </span>
                </span>
                <Track
                  channel={channel}
                  guide={guide}
                  selected={selected}
                  timeFormat={timeFormat}
                />
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
};

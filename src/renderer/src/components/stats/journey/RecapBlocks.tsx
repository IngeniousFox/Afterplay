import { BookOpen, Feather, Quote, RefreshCw, Sparkles } from 'lucide-react';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { RecapPayload, RecapYearV6 } from '../../../../../shared/memory/payload';
import { isRecapV6, recapParagraphs } from '../../../../../shared/memory/payload';
import type { GeneratedMemorySummary, MemoriesRewriteRequest } from '../../../../../shared/types';
import { useRunMemoriesRewrite } from '../../../hooks/memories';
import { useCredentials } from '../../../hooks/settings';
import { useImageSrc } from '../../../hooks/useImageSrc';
import { cn } from '../../../lib/utils';
import { useInView } from '../../fx/chart';
import { playCrt } from '../../fx/crt';
import { MOOD_THEME, moodAccent } from './format';
import type { GameArt } from './useGameArt';

// Los recaps dentro de la página del mes y en la portada del año. Pintan los
// DOS formatos: el v6 completo (titular, subtítulo, párrafos, momento, cifras,
// viñetas, actos, premios) y el v5 de siempre, con lo que tenga — nunca roto,
// solo marcado como «older format» con la opción de reescribirlo a mano.

// Se encienden como un tubo (CrtReveal, variante panel) la primera vez que
// entran en vista. Reduced motion: un fundido (playCrt ya lo resuelve).
export const StoryReveal = ({
  className,
  style,
  children,
}: {
  className: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}): React.JSX.Element => {
  const { observe, inView } = useInView();
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const attach = useCallback(
    (node: HTMLDivElement | null) => {
      nodeRef.current = node;
      return observe(node);
    },
    [observe],
  );
  useLayoutEffect(() => {
    if (!inView || !nodeRef.current) return undefined;
    const animation = playCrt(nodeRef.current, 'panel');
    return () => animation?.cancel();
  }, [inView]);
  return (
    <div ref={attach} className={className} style={style}>
      {children}
    </div>
  );
};

// «Escribir» o «reescribir» un periodo suelto: encola y nada más. Sin clave,
// no aparece.
export const RewriteButton = ({
  request,
  label,
  className,
}: {
  request: MemoriesRewriteRequest;
  label: string;
  className?: string;
}): React.JSX.Element | null => {
  const { data: creds } = useCredentials();
  const rewrite = useRunMemoriesRewrite();
  const [queued, setQueued] = useState(false);
  if (!creds?.anthropicApiKey) return null;
  if (queued || rewrite.isPending) {
    return (
      <span className={cn('text-small text-dust', className)}>
        Queued, it will appear here when it is written
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={() => {
        setQueued(true);
        rewrite.mutate(request);
      }}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-sm border border-line-strong px-2.5 py-1 text-small font-semibold text-bone',
        'transition-colors duration-150 hover:border-phosphor hover:text-phosphor outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-phosphor',
        className,
      )}
    >
      {label.startsWith('Rewrite') ? (
        <RefreshCw aria-hidden size={13} />
      ) : (
        <Sparkles aria-hidden size={13} />
      )}
      {label}
    </button>
  );
};

const OlderFormat = ({ request }: { request: MemoriesRewriteRequest }): React.JSX.Element => (
  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line pt-2.5">
    <span className="text-small text-dust">
      Written in the older, shorter format. It can be rewritten with more detail.
    </span>
    <RewriteButton request={request} label="Rewrite this story" />
  </div>
);

const VignetteCover = ({ art }: { art: GameArt | undefined }): React.JSX.Element => {
  const src = useImageSrc(art?.coverUrl ?? null, 'covers');
  return src ? (
    <img
      src={src}
      alt=""
      loading="lazy"
      className="h-21 w-15 flex-none rounded-sm border border-line-strong object-cover"
    />
  ) : (
    <span className="h-21 w-15 flex-none rounded-sm border border-line bg-raised" />
  );
};

const Figure = ({
  value,
  label,
  accent,
}: {
  value: string;
  label: string;
  accent: string;
}): React.JSX.Element => (
  <div className="min-w-0">
    <div
      className="font-display text-[40px] leading-none font-bold tabular-nums"
      style={{ color: accent }}
    >
      {value}
    </div>
    <div className="mt-1 text-small text-dust">{label}</div>
  </div>
);

export const MonthRecap = ({
  recap,
  scopeKey,
  art,
  onOpenGame,
}: {
  recap: GeneratedMemorySummary;
  scopeKey: string;
  art: ReadonlyMap<string, GameArt>;
  onOpenGame: (gameId: string) => void;
}): React.JSX.Element => {
  const payload: RecapPayload = recap.payload;
  const v6 = isRecapV6(payload) && payload.kind === 'month' ? payload : null;
  const accent = moodAccent(v6?.mood);
  const paragraphs = recapParagraphs(payload);
  return (
    <StoryReveal
      className="relative overflow-hidden rounded-md border border-line bg-panel px-6 py-5"
      style={{ ['--mood' as string]: accent }}
    >
      <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-(--mood) shadow-glow-bar" />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small font-semibold text-(--mood)">
        <span className="inline-flex items-center gap-1.5">
          <BookOpen aria-hidden size={13} />
          The story
        </span>
        {v6?.mood && <span className="font-normal text-dust">{MOOD_THEME[v6.mood].label}</span>}
      </div>
      <div
        className={cn(
          'mt-1 grid gap-x-8 gap-y-5',
          v6 && v6.numbers.length > 0 && 'min-[1180px]:grid-cols-[minmax(0,1fr)_13rem]',
        )}
      >
        <div className="min-w-0">
          <h3 className="font-display text-[30px] leading-[1.08] font-bold text-bone">
            {payload.headline}
          </h3>
          {v6?.standfirst && <p className="mt-1.5 text-lead text-bone/90">{v6.standfirst}</p>}
          <div className="mt-3 flex max-w-180 flex-col gap-2.5">
            {paragraphs.map((paragraph) => (
              <p key={paragraph} className="text-body text-dust">
                {paragraph}
              </p>
            ))}
          </div>
          {!v6 && payload.highlights.length > 0 && (
            <div className="mt-3 flex flex-col gap-1">
              {payload.highlights.map((line) => (
                <div key={line} className="flex items-start gap-2 text-small text-bone">
                  <span className="mt-1.5 size-1.5 flex-none rounded-full bg-phosphor" />
                  {line}
                </div>
              ))}
            </div>
          )}
          {v6?.moment && (
            <blockquote className="mt-4 flex max-w-170 items-start gap-2.5 border-l-2 border-(--mood) pl-3.5">
              <Quote aria-hidden size={16} className="mt-0.5 flex-none text-(--mood)" />
              <p className="text-lead font-semibold text-bone">{v6.moment.text}</p>
            </blockquote>
          )}
          {payload.closingLine.length > 0 && (
            <p className="mt-3 text-small text-dust italic">{payload.closingLine}</p>
          )}
        </div>
        {v6 && v6.numbers.length > 0 && (
          <div className="grid grid-cols-3 gap-4 self-start min-[1180px]:grid-cols-1 min-[1180px]:border-l min-[1180px]:border-line min-[1180px]:pl-6">
            {v6.numbers.map((number) => (
              <Figure
                key={number.factId}
                value={number.value}
                label={number.label}
                accent={accent}
              />
            ))}
          </div>
        )}
      </div>
      {v6 && v6.vignettes.length > 0 && (
        <div className="mt-5 grid gap-3 border-t border-line pt-4 min-[1100px]:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
          {v6.vignettes.map((vignette) => (
            <button
              key={vignette.gameId}
              type="button"
              onClick={() => onOpenGame(vignette.gameId)}
              className="flex items-start gap-3 rounded-sm p-1.5 text-left transition-colors duration-150 hover:bg-raised outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-phosphor"
            >
              <VignetteCover art={art.get(vignette.gameId)} />
              <span className="min-w-0">
                <span className="block text-small font-semibold text-bone">{vignette.title}</span>
                <span className="mt-0.5 block text-small text-dust">{vignette.text}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {!v6 && <OlderFormat request={{ kind: 'scope', scope: 'month', key: scopeKey }} />}
    </StoryReveal>
  );
};

// La portada del año (J4): v6 con actos, premios y cinco cifras; v5 con su
// titular y su relato. Sin recap, solo las cifras del año.
export const YearCover = ({
  year,
  recap,
  figures,
  onOpenGame,
  actions,
  closed,
}: {
  year: number;
  closed: boolean;
  recap: GeneratedMemorySummary | undefined;
  figures: { value: string; label: string }[];
  onOpenGame: (gameId: string) => void;
  actions?: React.ReactNode;
}): React.JSX.Element | null => {
  const payload = recap?.payload;
  const v6: (RecapYearV6 & { headline: string; closingLine: string }) | null =
    payload && isRecapV6(payload) && payload.kind === 'year' ? payload : null;
  const accent = moodAccent(v6?.mood);
  const shownFigures = v6 && v6.numbers.length > 0 ? v6.numbers : figures;
  if (!payload && shownFigures.length === 0) return null;
  return (
    <StoryReveal
      className="relative mb-6 overflow-hidden rounded-md border border-line bg-panel px-7 py-6"
      style={{ ['--mood' as string]: accent }}
    >
      <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-(--mood) shadow-glow-bar" />
      <span
        aria-hidden
        className="pointer-events-none absolute -right-3 -bottom-8 font-display text-[150px] leading-none font-bold text-bone/[0.035] select-none"
      >
        {year}
      </span>
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-small font-semibold text-(--mood)">
            <BookOpen aria-hidden size={14} />
            The story of {year}
          </div>
          {actions}
        </div>
        {payload && (
          <>
            <h3 className="mt-1 max-w-240 font-display text-[40px] leading-[1.05] font-bold text-bone">
              {payload.headline}
            </h3>
            {v6?.standfirst && (
              <p className="mt-1.5 max-w-200 text-lead text-bone/90">{v6.standfirst}</p>
            )}
          </>
        )}
        {shownFigures.length > 0 && (
          <div className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-x-6 gap-y-4">
            {shownFigures.map((figure) => (
              <Figure
                key={figure.label}
                value={figure.value}
                label={figure.label}
                accent={accent}
              />
            ))}
          </div>
        )}
        {v6 && v6.awards.length > 0 && (
          <div className="mt-6">
            <div className="text-small font-semibold text-dust">The awards</div>
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {v6.awards.map((award) => (
                <li
                  key={award.id}
                  className="grid gap-x-4 gap-y-0.5 py-2.5 min-[900px]:grid-cols-[9rem_minmax(0,1fr)_auto] min-[900px]:items-baseline"
                >
                  <span className="text-small font-semibold text-(--mood)">{award.label}</span>
                  <span className="min-w-0 text-body text-bone">
                    {award.gameId ? (
                      <button
                        type="button"
                        onClick={() => onOpenGame(award.gameId as string)}
                        className="text-left font-semibold hover:text-phosphor outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-phosphor"
                      >
                        {award.subject}
                      </button>
                    ) : (
                      <span className="font-semibold">{award.subject}</span>
                    )}
                    {award.line && <span className="block text-small text-dust">{award.line}</span>}
                  </span>
                  <span className="font-display text-[22px] leading-none font-bold text-bone tabular-nums">
                    {award.value}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {v6 && v6.acts.length > 0 && (
          <ol className="mt-6 grid gap-4 min-[1100px]:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))]">
            {v6.acts.map((act, index) => (
              <li key={act.title} className="min-w-0 border-t-2 border-(--mood)/60 pt-2.5">
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-[15px] font-bold text-(--mood)">
                    Act {['I', 'II', 'III', 'IV'][index]}
                  </span>
                  <span className="text-body font-semibold text-bone">{act.title}</span>
                </div>
                <p className="mt-1 text-small text-dust">{act.text}</p>
              </li>
            ))}
          </ol>
        )}
        {payload && !v6 && (
          <>
            <p className="mt-2 max-w-200 text-body text-dust">{payload.narrative}</p>
            {payload.highlights.length > 0 && (
              <div className="mt-3 flex flex-col gap-1.25">
                {payload.highlights.map((line) => (
                  <div key={line} className="flex items-start gap-2 text-small text-bone">
                    <span className="mt-1.5 size-1.5 flex-none rounded-full bg-phosphor" />
                    {line}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        {payload && payload.closingLine.length > 0 && (
          <p className="mt-4 flex items-center gap-2 text-small text-dust italic">
            <Feather aria-hidden size={13} className="flex-none" />
            {payload.closingLine}
          </p>
        )}
        {payload && !v6 && (
          <OlderFormat request={{ kind: 'scope', scope: 'year', key: String(year) }} />
        )}
        {!payload && closed && (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-3">
            <span className="text-small text-dust">
              This year&apos;s story has not been written yet.
            </span>
            <RewriteButton
              request={{ kind: 'scope', scope: 'year', key: String(year) }}
              label="Write it"
            />
          </div>
        )}
      </div>
    </StoryReveal>
  );
};

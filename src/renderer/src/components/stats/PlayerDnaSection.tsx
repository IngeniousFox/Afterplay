import { Dna, KeyRound, Lock, RefreshCw, Sparkles, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useGeneratePlayerDna, usePlayerDna } from '../../hooks/playerDna';
import { useCredentials } from '../../hooks/settings';
import { KEYS_TAB } from '../../lib/settingsTabs';
import { revealClass, revealStyle } from '../../lib/styles';
import {
  CrtReveal,
  Glitch,
  GlowText,
  Grain,
  pressClass,
  PressButton,
  ScanBeam,
  ScanLines,
  useReducedMotion,
  Vignette,
} from '../fx';
import { buttonSize, primaryButtonClass, secondaryButtonClass } from '../shell/controls';
import { PlayerDnaSheet } from './PlayerDnaSheet';

// «TU ADN DE JUGADOR»: el capítulo final del Overview de Stats. Un perfil que
// la IA escribe a petición a partir de un resumen AGREGADO de tu historial
// (src/main/playerDna: horas por género, abandonos, ritmo frente a
// HowLongToBeat, franjas y días, rachas…; nunca notas ni rutas). Se guarda con
// su fecha y no se regenera solo: si el historial cambia bastante, se marca
// como desactualizado y se ofrece regenerar.
//
// Estados (data-state en la sección, para los e2e):
//   no-key        sin clave de Anthropic: enlace a Ajustes > Integrations
//   not-enough    menos de tres juegos con horas
//   empty         nunca generado: «Read my player DNA»
//   generating    haz y barrido «escribiendo»
//   error         el último intento falló: reintentar
//   ready / stale la ficha; stale añade el aviso y «Regenerate»

type DnaViewState =
  'loading' | 'no-key' | 'not-enough' | 'empty' | 'generating' | 'error' | 'ready' | 'stale';

const WRITING_STEPS = [
  'Sorting your genres',
  'Timing your sessions',
  'Racing HowLongToBeat',
  'Counting the late nights',
  'Writing your character sheet',
];

const panelClass = cn(
  'afterplay-player-dna relative isolate overflow-hidden rounded-md border border-line bg-panel px-9 py-8',
  'max-[720px]:px-5 max-[720px]:py-6',
);

const Backdrop = (): React.JSX.Element => (
  <>
    <ScanLines crawl className="-z-1 opacity-50" />
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-1 bg-[radial-gradient(55%_75%_at_8%_0%,rgb(255_179_71/0.13),transparent_70%)]"
    />
    <Grain className="-z-1" />
    <Vignette className="-z-1" />
  </>
);

// Las seis ranuras vacías de la ficha, como el «select your fighter» de una
// recreativa sin monedas: dicen qué va a aparecer sin inventar nada.
const LockedSlots = (): React.JSX.Element => (
  <div className="grid content-start gap-3 sm:grid-cols-2 min-[1500px]:grid-cols-3" aria-hidden>
    {Array.from({ length: 6 }, (_, index) => (
      <div
        key={index}
        className="flex min-h-36 flex-col justify-between rounded-md border border-dashed border-line-strong bg-cabinet/40 p-4"
      >
        <div className="flex items-center justify-between">
          <span className="grid size-9 place-items-center rounded-sm border border-line text-dust/70">
            <Lock size={16} />
          </span>
          <span className="font-display text-small font-semibold text-dust/70 tabular-nums">
            {String(index + 1).padStart(2, '0')}
          </span>
        </div>
        <div>
          <div className="font-display text-[40px] leading-none font-bold text-dust/40">??</div>
          <div className="mt-2 h-2 w-3/5 rounded-full bg-line" />
        </div>
      </div>
    ))}
  </div>
);

const Intro = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.JSX.Element => (
  <div className="flex min-w-0 flex-col">
    <div className="flex items-center gap-2 text-small font-semibold text-dust">
      <Dna size={15} className="text-phosphor" aria-hidden />
      Player 1, all time
    </div>
    <GlowText
      as="h3"
      className="mt-3 font-display text-[clamp(44px,3.8vw,64px)] leading-[0.9] font-bold text-bone"
    >
      {title}
    </GlowText>
    <p className="mt-4 max-w-[560px] text-lead text-dust">
      Afterplay sends a compact summary of your stats to Claude: hours by genre, what you drop and
      when, your pace against HowLongToBeat, the hours and days you play. Never your notes or files.
      Back comes your character sheet.
    </p>
    {children}
  </div>
);

const introGrid = 'grid gap-8 min-[1180px]:grid-cols-[minmax(0,0.85fr)_minmax(0,1.6fr)]';

// Mientras escribe: el haz barre el panel, la línea de estado va cambiando con
// un cursor de terminal y las tarjetas se rellenan con un barrido de luz.
const Writing = (): React.JSX.Element => {
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (reduced) return undefined;
    const timer = window.setInterval(
      () => setStep((current) => Math.min(current + 1, WRITING_STEPS.length - 1)),
      2200,
    );
    return () => window.clearInterval(timer);
  }, [reduced]);

  return (
    <div className={introGrid} role="status" aria-live="polite">
      <div className="flex min-w-0 flex-col">
        <div className="flex items-center gap-2 text-small font-semibold text-phosphor">
          <Dna size={15} aria-hidden className="animate-pulse-soft motion-reduce:animate-none" />
          Reading your player DNA
        </div>
        <GlowText
          as="h3"
          breathe
          className="mt-3 font-display text-[clamp(44px,3.8vw,64px)] leading-[0.9] font-bold text-phosphor"
        >
          Decoding
          <span className="ml-1 inline-block animate-blink motion-reduce:animate-none" aria-hidden>
            _
          </span>
        </GlowText>
        <p className="mt-4 font-display text-[22px] leading-tight font-semibold text-bone">
          {reduced ? 'Writing your character sheet' : WRITING_STEPS[step]}
          <span className="text-phosphor">…</span>
        </p>
        <div className="mt-5 flex flex-col gap-2.5" aria-hidden>
          {['w-11/12', 'w-4/5', 'w-2/3'].map((width) => (
            <span
              key={width}
              className={cn('relative block h-2.5 overflow-hidden rounded-full bg-raised', width)}
            >
              <span className="absolute inset-0 animate-sweep bg-[linear-gradient(100deg,transparent_25%,rgb(255_179_71/0.55)_50%,transparent_75%)] bg-size-[250%_100%] motion-reduce:hidden" />
            </span>
          ))}
        </div>
        <p className="mt-5 text-small text-dust">This takes a few seconds.</p>
      </div>
      <div className="grid content-start gap-3 sm:grid-cols-2 min-[1500px]:grid-cols-3" aria-hidden>
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className="relative flex min-h-36 flex-col justify-between overflow-hidden rounded-md border border-line bg-cabinet/60 p-4"
          >
            <span
              className="absolute inset-0 animate-sweep bg-[linear-gradient(100deg,transparent_30%,rgb(255_179_71/0.12)_50%,transparent_70%)] bg-size-[250%_100%] motion-reduce:hidden"
              style={{ animationDelay: `${index * 160}ms` }}
            />
            <span className="size-9 rounded-sm bg-raised" />
            <div className="flex flex-col gap-2">
              <span className="h-7 w-2/5 rounded-sm bg-raised" />
              <span className="h-2 w-4/5 rounded-full bg-raised" />
              <span className="h-2 w-3/5 rounded-full bg-raised" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const Notice = ({
  tone,
  children,
  action,
  className,
}: {
  tone: 'warn' | 'error';
  children: React.ReactNode;
  action: React.ReactNode;
  className?: string;
}): React.JSX.Element => (
  <div
    role={tone === 'error' ? 'alert' : undefined}
    className={cn(
      'afterplay-player-dna-notice mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-sm border px-4 py-2.5',
      tone === 'error' ? 'border-live/40 bg-live/8' : 'border-phosphor/35 bg-phosphor/8',
      className,
    )}
  >
    <Glitch active={tone === 'error'}>
      <TriangleAlert
        size={16}
        aria-hidden
        className={tone === 'error' ? 'text-live' : 'text-phosphor'}
      />
    </Glitch>
    <span className="min-w-0 flex-1 text-body text-bone">{children}</span>
    {action}
  </div>
);

export const PlayerDnaSection = (): React.JSX.Element => {
  const navigate = useNavigate();
  const { data: creds } = useCredentials();
  const { data: state } = usePlayerDna();
  const generate = useGeneratePlayerDna();

  const hasKey = Boolean(creds?.anthropicApiKey);
  const generating = generate.isPending || Boolean(state?.running);
  const errorMessage = generate.error?.message ?? state?.lastError ?? null;

  const viewState: DnaViewState = ((): DnaViewState => {
    if (!state || !creds) return 'loading';
    if (generating) return 'generating';
    if (!hasKey) return 'no-key';
    if (errorMessage && !state.profile) return 'error';
    if (state.profile) return state.stale ? 'stale' : 'ready';
    if (!state.enoughData) return 'not-enough';
    return 'empty';
  })();

  const run = (): void => {
    if (!generating) generate.mutate();
  };

  const readButton = (label: string): React.JSX.Element => (
    <PressButton
      burst="phosphor"
      type="button"
      onClick={run}
      className={cn(primaryButtonClass, buttonSize.lg, pressClass)}
    >
      <Sparkles size={16} aria-hidden />
      {label}
    </PressButton>
  );

  const regenerateButton = (primary: boolean): React.JSX.Element => (
    <button
      type="button"
      onClick={run}
      className={cn(primary ? primaryButtonClass : secondaryButtonClass, buttonSize.md, pressClass)}
    >
      <RefreshCw size={14} aria-hidden />
      Regenerate
    </button>
  );

  const body = ((): React.ReactNode => {
    switch (viewState) {
      case 'loading':
        return <div className="min-h-60" />;
      case 'generating':
        return (
          <>
            <ScanBeam every={2.6} className="-z-1" />
            <Writing />
          </>
        );
      case 'no-key':
        return (
          <div className={introGrid}>
            <Intro title="Who are you, player?">
              <p className="mt-4 text-body text-bone">
                Add your Anthropic key in {KEYS_TAB} to read your player DNA.
              </p>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => void navigate('/settings/integrations')}
                  className={cn(secondaryButtonClass, buttonSize.lg, pressClass)}
                >
                  <KeyRound size={16} aria-hidden />
                  Open {KEYS_TAB}
                </button>
              </div>
            </Intro>
            <LockedSlots />
          </div>
        );
      case 'not-enough':
        return (
          <div className={introGrid}>
            <Intro title="Who are you, player?">
              <p className="mt-4 text-body text-bone">
                Play a few more games first: your DNA needs at least three games with play time.
              </p>
            </Intro>
            <LockedSlots />
          </div>
        );
      case 'empty':
        return (
          <div className={introGrid}>
            <Intro title="Who are you, player?">
              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
                {readButton('Read my player DNA')}
                <span className="text-small text-dust">Uses your Anthropic key, a few cents.</span>
              </div>
            </Intro>
            <LockedSlots />
          </div>
        );
      case 'error':
        return (
          <div className={introGrid}>
            <Intro title="Signal lost">
              <Notice tone="error" action={null} className="mt-5 mb-5">
                Couldn&apos;t read your DNA. {errorMessage}
              </Notice>
              <div>{readButton('Try again')}</div>
            </Intro>
            <LockedSlots />
          </div>
        );
      case 'ready':
      case 'stale':
        if (!state?.profile) return null;
        return (
          <>
            {errorMessage ? (
              <Notice tone="error" action={regenerateButton(false)}>
                Couldn&apos;t regenerate. {errorMessage}
              </Notice>
            ) : (
              viewState === 'stale' && (
                <Notice tone="warn" action={regenerateButton(true)}>
                  Out of date. {state.staleReason}
                </Notice>
              )
            )}
            <CrtReveal replayKey={state.generatedAt?.getTime()}>
              <PlayerDnaSheet
                profile={state.profile}
                generatedAt={state.generatedAt}
                previous={state.previous}
                actions={viewState === 'ready' && !errorMessage ? regenerateButton(false) : null}
              />
            </CrtReveal>
          </>
        );
    }
  })();

  return (
    <div className={revealClass} style={revealStyle(10)}>
      <div
        id="stats-dna"
        className="afterplay-stats-dna-heading mt-12 mb-4 flex scroll-mt-21 flex-wrap items-baseline gap-x-5 gap-y-1"
      >
        <h2 className="font-display text-[34px] leading-none font-bold text-bone">
          Your player DNA
        </h2>
        <p className="text-body text-dust">
          A character sheet written by AI from your history, only when you ask.
        </p>
      </div>
      <section
        className={panelClass}
        data-state={viewState}
        aria-label="Your player DNA"
        aria-busy={viewState === 'generating'}
      >
        <Backdrop />
        {body}
      </section>
    </div>
  );
};

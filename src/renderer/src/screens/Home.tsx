import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  landLuckyDip,
  type ChannelKind,
  type TonightAction,
} from '../../../shared/domain/home/tonight';
import { HomeNotices } from '../components/home/HomeNotices';
import { Crawl } from '../components/home/tonight/Crawl';
import { Guide } from '../components/home/tonight/Guide';
import { DIP_ZAP_MS, useSnow } from '../components/home/tonight/snow';
import { Tube } from '../components/home/tonight/Tube';
import { useTonight } from '../components/home/tonight/useTonight';
import { useReducedMotion } from '../components/fx/motion';
import { useOpenStatsChapter } from '../components/insights/useOpenStatsChapter';
import { LibraryOnboarding } from '../components/library/LibraryOnboarding';
import { textLinkClass } from '../components/shell/controls';
import { useDismissRadarGame } from '../hooks/radar';
import { useHomeAttract, useSetHomeAttract, useTimeFormat } from '../hooks/settings';
import { useIdle } from '../hooks/useIdle';
import { useNow } from '../hooks/useNow';

// HOME 2.0: EL TELEVISOR (Fósforo). Afterplay es una pantalla de fósforo en un
// mueble y Home es el propio aparato, ya encendido:
//
//   · El tubo: el canal sintonizado a pantalla, con su número y su nombre en
//     el OSD, el reloj, y una frase que lee los números (en hora de reloj
//     cuando puede) con sus acciones.
//   · La guía de la noche: una fila por canal sobre la misma escala de tiempo.
//   · El pie: la última sesión, las dos últimas semanas, la racha y el último
//     logro.
//
// Qué canal existe y qué dice lo decide `buildTonight`
// (shared/domain/home/tonight.ts), puro y con tests. Aquí: sintonizar
// (clic en la guía, teclas 1-9 y flechas), la nieve entre canales, el modo
// «Attract» y el canal que se recuerda al volver.

// El canal sintonizado sobrevive a salir de Home y volver, no al reinicio de
// la app (memoria de sesión, como el scroll de las pantallas).
let rememberedKind: ChannelKind | null = null;

const ATTRACT_IDLE_SECONDS = 60;
const ATTRACT_STEP_MS = 12_000;

// Ni teclas ni modo «Attract» con un diálogo (la paleta de Ctrl K incluida)
// abierto. Estable, a nivel de módulo (useIdle la consulta en cada sondeo).
const dialogOpen = (): boolean =>
  document.querySelector(
    '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-slot="dialog-portal"]',
  ) !== null;
const attractBlocked = (): boolean => !document.hasFocus() || dialogOpen();

const isTypingTarget = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

export const Home = (): React.JSX.Element => {
  const navigate = useNavigate();
  const now = useNow(true, 15_000);
  const { data: timeFormat = '24h' } = useTimeFormat();
  const { tonight, games, isLoading } = useTonight(now);
  const reduced = useReducedMotion();
  const { data: attract = true } = useHomeAttract();
  const setAttract = useSetHomeAttract();
  const dismissRadar = useDismissRadarGame();
  const openStats = useOpenStatsChapter();
  const { canvasRef, snowing, zap } = useSnow();

  const { channels } = tonight;
  const [selectedKind, setSelectedKind] = useState<ChannelKind | null>(() => rememberedKind);
  const found = channels.findIndex((channel) => channel.kind === selectedKind);
  const selectedIndex = found >= 0 ? found : 0;
  const tuned = channels[selectedIndex] ?? null;

  // El Lucky dip, cuando ya giró: el juego en que aterrizó.
  const [dipId, setDipId] = useState<string | null>(null);
  const dipGame =
    tuned?.kind === 'lucky-dip' && dipId !== null
      ? (tuned.pool?.find((game) => game.id === dipId) ?? null)
      : null;
  const channel = tuned && dipGame ? landLuckyDip(tonight, tuned, dipGame) : tuned;

  const select = useCallback(
    (index: number, instant = false): void => {
      if (channels.length === 0) return;
      const target = channels[(index + channels.length) % channels.length];
      if (!target) return;
      const apply = (): void => {
        rememberedKind = target.kind;
        setSelectedKind(target.kind);
        setDipId(null);
      };
      if (instant) apply();
      else zap(apply);
    },
    [channels, zap],
  );

  const tuneRandom = (): void => {
    const pool = tuned?.pool ?? [];
    const options = pool.filter((game) => game.id !== dipId);
    const pick = options[Math.floor(Math.random() * options.length)];
    if (!pick) return;
    zap(() => setDipId(pick.id), DIP_ZAP_MS);
  };

  const onAction = (action: TonightAction): void => {
    switch (action.kind) {
      case 'open-game':
        navigate(`/games/${action.gameId}`);
        return;
      case 'open-plan':
        navigate(`/plan/${action.plannedId}`);
        return;
      case 'see-plan':
        navigate('/plan');
        return;
      case 'dismiss-radar':
        dismissRadar.mutate(action.igdbId);
        return;
      case 'open-upcoming':
        navigate('/plan?tab=upcoming');
        return;
      case 'read-month':
        navigate(`/stats?view=journey&month=${action.scopeKey}`);
        return;
      case 'see-stats':
        if (channel?.fact) openStats(channel.fact.link);
        return;
      case 'tune-random':
      case 'tune-again':
        tuneRandom();
        return;
      case 'play':
        // Lo resuelve el propio botón (Tube), que lanza y abre la sesión.
        return;
    }
  };

  // Teclado: 1-9 sintoniza ese canal; las flechas, el anterior o el
  // siguiente (cíclico). Nada si se escribe en un campo o hay un diálogo.
  const selectRef = useRef({ select, selectedIndex, count: channels.length });
  useEffect(() => {
    selectRef.current = { select, selectedIndex, count: channels.length };
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target) || dialogOpen()) return;
      const { select: tune, selectedIndex: current, count } = selectRef.current;
      if (count === 0) return;
      if (/^[1-9]$/.test(event.key)) {
        const index = Number(event.key) - 1;
        if (index < count) {
          event.preventDefault();
          tune(index);
        }
      } else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault();
        tune(current + 1);
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        tune(current - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Modo «Attract»: tras un minuto sin tocar nada (con la ventana enfocada)
  // el aparato surfea solo, un canal cada 12 s y sin entrar en el Lucky dip.
  // Tocar cualquier cosa lo para donde esté. Ni con movimiento reducido ni
  // con una sesión en marcha en este PC.
  const liveHere = channels.some((item) => item.live !== null && !item.live.remote);
  const surfable = channels.filter((item) => item.kind !== 'lucky-dip').length > 1;
  const idle = useIdle(
    ATTRACT_IDLE_SECONDS,
    attract && !reduced && !liveHere && surfable,
    attractBlocked,
  );
  useEffect(() => {
    if (!idle) return;
    const timer = window.setInterval(() => {
      const { select: tune, selectedIndex: current, count } = selectRef.current;
      let next = (current + 1) % count;
      if (channels[next]?.kind === 'lucky-dip') next = (next + 1) % count;
      tune(next);
    }, ATTRACT_STEP_MS);
    return () => window.clearInterval(timer);
  }, [idle, channels]);

  const emptyLibrary = !isLoading && games.length === 0;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-x-hidden overflow-y-auto">
      {emptyLibrary ? (
        <div className="mx-auto w-full max-w-[1600px] animate-screen-in px-7 py-8">
          <LibraryOnboarding />
        </div>
      ) : (
        <>
          <div className="flex-none px-5 pt-3 empty:hidden">
            <HomeNotices />
          </div>
          <Tube
            channel={channel}
            now={now}
            timeFormat={timeFormat}
            attract={attract}
            onToggleAttract={() => setAttract.mutate(!attract)}
            onAction={onAction}
            canvasRef={canvasRef}
            snowing={snowing}
          >
            {!isLoading && channels.length === 0 && <NothingPlayedYet />}
          </Tube>
          {channels.length > 0 && (
            <Guide
              channels={channels}
              guide={tonight.guide}
              selectedIndex={selectedIndex}
              timeFormat={timeFormat}
              onSelect={(index) => select(index)}
            />
          )}
          <Crawl footer={tonight.footer} />
        </>
      )}
    </div>
  );
};

// Hay juegos pero ninguno se ha jugado todavía y el Plan está vacío: el tubo
// no tiene canal que enseñar.
const NothingPlayedYet = (): React.JSX.Element => {
  const navigate = useNavigate();
  return (
    <div className="max-w-[620px]">
      <h2 className="font-display text-page font-bold text-bone">Nothing played yet</h2>
      <p className="mt-2 max-w-110 text-body text-bone/80">
        Launch a game from its page and Afterplay starts timing it. It will show up here next time.
      </p>
      <div className="mt-4">
        <button type="button" onClick={() => navigate('/games')} className={textLinkClass}>
          Browse your library
        </button>
      </div>
    </div>
  );
};

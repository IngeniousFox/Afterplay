import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { moonLitPath, moonPhase, mulberry32 } from '../../../../../shared/domain/home/sky';
import type { Shelf } from '../../../../../shared/domain/home/shelf';
import type { CityPick } from './City';
import { CitySnapshotView } from './CitySnapshotView';
import { useCitySnapshot } from './useCitySnapshot';

// EL CIELO DE LA VENTANA (ShelfWindow): la luna en la fase de esta noche,
// estrellas fijas (las mismas todas las noches), una estrella fugaz muy de vez
// en cuando, el camino de la luna en el agua y el cristal. Llega en cuanto Home
// se pinta; la ciudad (City), cuando además el renderer está ocioso: mientras,
// cielo, luna y agua.

const City = lazy(() => import('./City'));

// Encendida una vez, la ciudad no vuelve a esperar al volver a Home.
let warmed = false;

const useIdle = (): boolean => {
  const [on, setOn] = useState(warmed);
  useEffect(() => {
    if (on) return;
    let idle = 0;
    const timer = setTimeout(() => {
      const go = (): void => {
        warmed = true;
        setOn(true);
      };
      if (typeof window.requestIdleCallback === 'function') {
        idle = window.requestIdleCallback(go, { timeout: 1_000 });
      } else {
        go();
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      if (idle) window.cancelIdleCallback(idle);
    };
  }, [on]);
  return on;
};

/** Las estrellas: las mismas todas las noches (semilla fija). */
const starsOf = (width: number, sky: number): string => {
  const random = mulberry32(4242);
  const stars: string[] = [];
  for (let index = 0; index < Math.round(width / 8); index++) {
    const x = Math.round(random() * width);
    const y = Math.round(random() * Math.max(40, sky - 80));
    const spread = random() < 0.14 ? 0.5 : 0;
    stars.push(
      `${x}px ${y}px 0 ${spread}px rgb(226 234 255 / ${(0.2 + random() * 0.65).toFixed(2)})`,
    );
  }
  return stars.join(',');
};

const WindowSky = ({
  shelf,
  leadId,
  width,
  sky,
  start,
  roof,
  onPick,
}: {
  shelf: Shelf;
  leadId: string | null;
  width: number;
  sky: number;
  start: number;
  roof: { gameId: string; at: number } | null;
  onPick: (pick: CityPick) => void;
}): React.JSX.Element => {
  const on = useIdle();
  // La instantánea de la última ciudad pintada, mientras llega la de verdad.
  const [settled, setSettled] = useState(false);
  const snapshot = useCitySnapshot(width, sky, !settled);
  const [gone, setGone] = useState(false);
  const settle = useCallback(() => setSettled(true), []);
  // Por si la ciudad no llega a completarse (sin datos, un error): la
  // instantánea no se queda para siempre.
  useEffect(() => {
    if (snapshot.status !== 'shown') return;
    const timer = setTimeout(settle, 10_000);
    return () => clearTimeout(timer);
  }, [snapshot.status, settle]);
  useEffect(() => {
    if (!settled) return;
    const timer = setTimeout(() => setGone(true), 400);
    return () => clearTimeout(timer);
  }, [settled]);
  const covering = snapshot.status === 'shown' && !gone;
  const stars = useMemo(() => starsOf(width, sky), [width, sky]);
  const moon = useMemo(() => moonPhase(shelf.now), [shelf.now]);
  // La luna, en lo alto del cielo que haya y algo más grande con mucho cielo.
  const moonSize = Math.round(30 * Math.min(1.45, Math.sqrt(Math.max(1, sky / 214))));
  const moonTop = Math.round(Math.max(20, sky * 0.09));
  return (
    <>
      <i
        className="pointer-events-none absolute top-0 left-0 size-px rounded-full"
        style={{ boxShadow: stars }}
      />
      <i className="pointer-events-none absolute top-[11%] left-[58%] h-px w-[74px] -rotate-[28deg] bg-[linear-gradient(90deg,#dfe9ff,transparent)] opacity-0 motion-safe:animate-[afterplay-city-fall_23s_linear_7s_infinite]" />
      <svg
        data-moon={moon.phase.toFixed(2)}
        viewBox="0 0 34 34"
        className="pointer-events-none absolute left-[23%] drop-shadow-[0_0_14px_rgb(214_226_255/0.6)]"
        style={{ top: moonTop, width: moonSize, height: moonSize }}
      >
        <circle cx="17" cy="17" r="14" fill="#1b2640" />
        <path d={moonLitPath(moon)} fill="#e8eeff" />
      </svg>
      <i className="pointer-events-none absolute bottom-0 left-[calc(23%-6px)] h-(--hz) w-[42px] bg-[linear-gradient(180deg,rgb(214_226_255/0.26),transparent_72%)] blur-[8px]" />
      {/* El resplandor de la ciudad en el cielo, aunque aún no haya llegado. */}
      <span className="pointer-events-none absolute inset-x-0 top-0 bottom-(--hz) bg-[radial-gradient(46%_62%_at_70%_100%,rgb(255_170_110/0.2),transparent_70%),radial-gradient(34%_44%_at_40%_100%,rgb(150_140_220/0.12),transparent_70%)]" />
      <i hidden data-city-snapshot-status={snapshot.status} />
      {snapshot.loaded && !gone && (
        <CitySnapshotView loaded={snapshot.loaded} width={width} leaving={settled} />
      )}
      {on && (
        <Suspense fallback={null}>
          <City
            shelf={shelf}
            leadId={leadId}
            width={width}
            sky={sky}
            start={start}
            roof={roof}
            onPick={onPick}
            still={snapshot.status !== 'none'}
            covered={covering && !settled}
            onSettled={settle}
          />
        </Suspense>
      )}
      {/* El cristal: sombra por dentro del marco y dos reflejos en diagonal. */}
      <span className="pointer-events-none absolute inset-0 z-[7000] bg-[linear-gradient(115deg,transparent_0_41%,rgb(190_215_255/0.035)_41%_46%,transparent_46%_48.5%,rgb(190_215_255/0.025)_48.5%_50%,transparent_50%)] shadow-[inset_0_16px_30px_rgb(0_0_0/0.75),inset_0_0_70px_rgb(0_0_0/0.4)]" />
    </>
  );
};

export default WindowSky;

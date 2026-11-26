import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { Shelf } from '../../../../../shared/domain/home/shelf';
import {
  moonShade,
  nextSkyCue,
  planeCourseOf,
  skyMoment,
  type BoatPass,
  type CloudPass,
  type PlaneCourse,
  type PlaneFlight,
  type SkyMoment,
  type SkyMomentKind,
  type StarFall,
} from '../../../../../shared/domain/home/windowLife';

// LA VIDA DE LA VENTANA (WindowSky): de uno en uno y con mucha calma, una
// estrella fugaz, un avión que trae lo que está en camino, una barca con su
// farol cruzando el agua o una nube fina que pasa por delante de la luna y la
// apaga un poco. Qué toca, cuándo y cómo lo decide windowLife.ts; aquí, un solo
// temporizador y unos pocos nodos que solo existen mientras pasan, animados
// con `translate` y `opacity` (nada se calcula por fotograma). Con la ventana
// de la app oculta no corre nada, y con movimiento reducido no sale nada.
//
// Los tests piden una cosa ya con un evento en la ventana (`SKY_CUE_EVENT`):
// no es un mando, la ventana es solo para mirar.

/** El evento con que los tests piden un momento sin esperar minutos. */
export const SKY_CUE_EVENT = 'afterplay:sky';
export type SkyCueDetail = { kind: SkyMomentKind; course?: PlaneCourse; seed?: number };

/** Lo que mide la luna en la ventana (px). */
export type MoonBox = { left: number; top: number; size: number };

const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const randomSeed = (): number => Math.floor(Math.random() * 0xffffffff);

/**
 * El turno: espera, pasa una cosa, espera otra vez. Se para con la ventana de
 * la app oculta (y lo que estaba pasando se quita) y vuelve a esperar al
 * volver.
 */
const useSkyTurn = (
  anchor: React.RefObject<HTMLElement | null>,
  course: PlaneCourse,
): SkyMoment | null => {
  const [moment, setMoment] = useState<SkyMoment | null>(null);
  const courseRef = useRef(course);
  useEffect(() => {
    courseRef.current = course;
  }, [course]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let previous: SkyMomentKind | null = null;
    const stop = (): void => {
      if (timer) clearTimeout(timer);
      timer = null;
    };
    const play = (kind: SkyMomentKind, seed: number, planeCourse: PlaneCourse): void => {
      stop();
      const next = skyMoment(kind, seed, planeCourse);
      previous = kind;
      setMoment(reducedMotion() ? null : next);
      timer = setTimeout(() => {
        setMoment(null);
        queue();
      }, next.duration + 400);
    };
    const queue = (): void => {
      stop();
      if (document.hidden) return;
      const cue = nextSkyCue(Math.random, previous, courseRef.current);
      timer = setTimeout(() => play(cue.kind, cue.seed, courseRef.current), cue.wait);
    };
    const onVisibility = (): void => {
      if (document.hidden) {
        stop();
        setMoment(null);
      } else {
        queue();
      }
    };
    const onCue = (event: Event): void => {
      const detail = (event as CustomEvent<SkyCueDetail | null>).detail;
      if (!detail) return;
      play(detail.kind, detail.seed ?? randomSeed(), detail.course ?? courseRef.current);
    };
    const target = anchor.current?.closest('[data-window]') ?? null;
    target?.addEventListener(SKY_CUE_EVENT, onCue);
    document.addEventListener('visibilitychange', onVisibility);
    queue();
    return () => {
      stop();
      target?.removeEventListener(SKY_CUE_EVENT, onCue);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [anchor]);
  return moment;
};

/**
 * De un punto a otro, en lo que dura: `afterplay-city-pass`. Las posiciones
 * son longitudes de CSS, en unidades de su capa (`cqw`, `cqh`) cuando
 * dependen del tamaño de la ventana: así lo que está pasando sigue a la
 * ventana mientras se cambia de tamaño la app, sin saltos al recolocarse.
 */
const passStyle = (
  from: { x: string; y: string },
  to: { x: string; y: string },
  duration: number,
  delay = 0,
): React.CSSProperties =>
  ({
    '--from-x': from.x,
    '--from-y': from.y,
    '--to-x': to.x,
    '--to-y': to.y,
    animationDuration: `${Math.round(duration)}ms`,
    animationDelay: delay > 0 ? `${Math.round(delay)}ms` : undefined,
  }) as React.CSSProperties;

const passClass = 'absolute top-0 left-0 animate-[afterplay-city-pass_1s_linear_both]';

const Star = ({ star }: { star: StarFall }): React.JSX.Element => (
  <i
    data-sky-moment="star"
    className="absolute h-px w-[74px] -rotate-[28deg] bg-[linear-gradient(90deg,#dfe9ff,transparent)] opacity-0 animate-[afterplay-city-shoot_1s_ease-out_both]"
    style={{
      left: `${star.left * 100}%`,
      top: `${star.top * 100}%`,
      animationDuration: `${star.duration}ms`,
    }}
  />
);

/**
 * El avión: de noche, solo sus luces. Una blanca fija y, a los lados, la roja
 * y la verde, que parpadean despacio y por turnos.
 */
const Plane = ({ flight }: { flight: PlaneFlight }): React.JSX.Element => {
  const at = (point: PlaneFlight['from']): { x: string; y: string } => ({
    x: `${(point.x * 100).toFixed(2)}cqw`,
    y: `${((1 - point.altitude) * 100).toFixed(2)}cqh`,
  });
  const navClass =
    'absolute top-0 size-[2px] rounded-full animate-[afterplay-city-nav_2.6s_steps(1)_infinite]';
  return (
    <span
      data-sky-moment="plane"
      data-plane-course={flight.course.kind}
      data-altitude={flight.from.altitude}
      className={passClass}
      style={passStyle(at(flight.from), at(flight.to), flight.duration)}
    >
      <i className="absolute -top-px -left-px size-[2px] rounded-full bg-[#f2f5ff] shadow-[0_0_4px_1px_rgb(226_234_255/0.5)]" />
      <i className={cn(navClass, '-left-[5px] bg-[#ff6a5e]')} />
      <i className={cn(navClass, 'left-[4px] bg-[#6ee39a] [animation-delay:1.3s]')} />
    </span>
  );
};

/**
 * Una o dos nubes finas, de izquierda a derecha y muy despacio; la primera
 * cruza la luna y, mientras, la luna se apaga un poco.
 */
const Clouds = ({
  pass,
  width,
  moon,
}: {
  pass: CloudPass;
  width: number;
  moon: MoonBox;
}): React.JSX.Element => {
  const base = Math.round(moon.size * 6.5);
  const moonX = moon.left + moon.size / 2;
  const moonY = moon.top + moon.size / 2;
  const shade = moonShade(width, base, moonX);
  const pad = Math.round(moon.size * 0.45);
  return (
    <>
      <i
        data-moon-shade
        className="absolute rounded-full bg-[radial-gradient(closest-side,rgb(6_10_20/0.38)_58%,rgb(6_10_20/0.14)_80%,transparent)] opacity-0 animate-[afterplay-city-dim_1s_ease-in-out_both]"
        style={{
          left: moon.left - pad,
          top: moon.top - pad,
          width: moon.size + pad * 2,
          height: moon.size + pad * 2,
          animationDuration: `${Math.round(shade.length * pass.duration)}ms`,
          animationDelay: `${Math.round(shade.start * pass.duration)}ms`,
        }}
      />
      {pass.clouds.map((cloud, index) => {
        const w = Math.round(base * cloud.scale);
        const h = Math.max(8, Math.round(moon.size * 0.95 * cloud.scale));
        const y = Math.max(4, moonY + cloud.lane * moon.size - h / 2);
        const delay = cloud.delay * pass.duration;
        return (
          <i
            key={index}
            data-sky-moment="cloud"
            className={cn(
              passClass,
              // Unos lóbulos sueltos, no una elipse: oscuros por dentro y con
              // un borde de arriba apenas tocado por la luna.
              'bg-[radial-gradient(34%_46%_at_28%_58%,rgb(22_29_49/0.6),transparent_72%),radial-gradient(30%_52%_at_55%_46%,rgb(26_34_57/0.55),transparent_72%),radial-gradient(26%_38%_at_80%_60%,rgb(22_29_49/0.45),transparent_72%),radial-gradient(52%_26%_at_50%_30%,rgb(168_180_220/0.09),transparent_72%)]',
            )}
            style={{
              width: w,
              height: h,
              ...passStyle(
                { x: `${-w}px`, y: `${Math.round(y)}px` },
                { x: '100cqw', y: `${Math.round(y)}px` },
                pass.duration - delay,
                delay,
              ),
            }}
          />
        );
      })}
    </>
  );
};

/**
 * La barca: casco bajo, cabina y un farol cálido con su reflejo, y una estela
 * apenas detrás. Cruza la franja de agua junto al horizonte, nunca sobre la
 * ciudad.
 */
const Boat = ({ boat }: { boat: BoatPass }): React.JSX.Element => {
  const near = '-80px';
  const far = 'calc(100cqw + 80px)';
  const from = boat.ltr ? near : far;
  const to = boat.ltr ? far : near;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 bottom-0 z-1 h-(--hz) overflow-hidden [container-type:size] motion-reduce:hidden"
    >
      <span
        data-sky-moment="boat"
        data-boat-way={boat.ltr ? 'ltr' : 'rtl'}
        className={passClass}
        style={{
          ...passStyle({ x: from, y: '0px' }, { x: to, y: '0px' }, boat.duration),
          top: `calc(var(--hz) * ${(0.08 + boat.lane * 0.05).toFixed(3)})`,
        }}
      >
        <span className={cn('absolute top-0 left-0 block', !boat.ltr && '-scale-x-100')}>
          <i className="absolute top-[3px] right-[8px] h-px w-[52px] bg-[linear-gradient(270deg,rgb(186_202_240/0.26),transparent)]" />
          <i className="absolute top-[5px] right-[12px] h-px w-[30px] bg-[linear-gradient(270deg,rgb(186_202_240/0.14),transparent)]" />
          <i className="absolute -top-[2px] -left-[7px] h-[2px] w-[5px] bg-[#0b0f1a]" />
          <i className="absolute top-0 -left-[9px] h-[3px] w-[17px] rounded-b-[3px] bg-[#06090f] shadow-[0_-1px_0_rgb(130_146_185/0.28)]" />
          <i className="absolute -top-[4px] left-[3px] h-[4px] w-px bg-[#0b0f1a]" />
          <i className="absolute -top-[6px] left-[3px] size-[2px] rounded-full bg-[#ffd394] shadow-[0_0_7px_3px_rgb(255_188_110/0.5)]" />
          <i className="absolute top-[4px] left-[3px] h-[16px] w-[2px] bg-[linear-gradient(180deg,rgb(255_196_120/0.42),transparent)] blur-[0.5px]" />
        </span>
      </span>
    </div>
  );
};

const SkyLife = ({
  shelf,
  width,
  moon,
}: {
  shelf: Shelf;
  width: number;
  moon: MoonBox;
}): React.JSX.Element => {
  const anchor = useRef<HTMLDivElement>(null);
  const course = useMemo(() => planeCourseOf(shelf), [shelf]);
  const moment = useSkyTurn(anchor, course);
  return (
    <>
      <div
        ref={anchor}
        data-sky-life={moment?.kind ?? ''}
        data-plane-next={course.kind}
        className="pointer-events-none absolute inset-x-0 top-0 bottom-(--hz) overflow-hidden [container-type:size] motion-reduce:hidden"
      >
        {moment?.kind === 'star' && <Star key={moment.seed} star={moment.star} />}
        {moment?.kind === 'plane' && <Plane key={moment.seed} flight={moment.flight} />}
        {moment?.kind === 'cloud' && (
          <Clouds key={moment.seed} pass={moment.cloud} width={width} moon={moon} />
        )}
      </div>
      {moment?.kind === 'boat' && <Boat key={moment.seed} boat={moment.boat} />}
    </>
  );
};

export default SkyLife;

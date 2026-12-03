import { cn } from '@/lib/utils';

// EL SUELO DE LA ORILLA (Talk «la orilla»): todo lo que hay bajo el panorama,
// detrás de la interfaz. Arena de verdad (cálida junto al agua y oscura hacia
// quien mira, con sus ondas y su grano) y, en la apertura, el agua que sigue
// bajo el titular y la caja de escribir hasta una orilla con su línea clara.
// Al empezar la charla el agua se retira al panorama en un solo movimiento
// (con menos movimiento, un corte). Nada se mueve solo: es paisaje quieto.

/** Las ondas de la arena (fijas): curvas suaves que cruzan de lado a lado. */
const RIPPLES = [70, 150, 240, 340, 450, 570];

const travel =
  'transition-[height,top] duration-700 ease-[cubic-bezier(.3,.7,.2,1)] motion-reduce:transition-none';

export const ShoreGround = ({
  water,
}: {
  /** Cuánta agua hay bajo el panorama antes de la orilla (px; 0 en una charla). */
  water: number;
}): React.JSX.Element => (
  <div
    aria-hidden
    data-shore-ground
    className="pointer-events-none absolute inset-0 overflow-hidden"
  >
    {/* La arena. */}
    <div
      className={cn(
        'absolute inset-x-0 bottom-0 bg-[linear-gradient(180deg,#3a2d1e_0,#2c2217_110px,#1c150e_42%,#110d08_100%)]',
        travel,
      )}
      style={{ top: water }}
    >
      <svg viewBox="0 0 1440 700" preserveAspectRatio="none" className="absolute inset-0 size-full">
        {RIPPLES.map((y, index) => (
          <path
            key={y}
            d={`M-40 ${y} q380 ${-26 + index * 6} 760 0 t760 -6`}
            fill="none"
            stroke="#8a6f46"
            strokeOpacity={0.2 - index * 0.02}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      <div className="absolute inset-0 bg-(image:--grain) bg-size-[180px] opacity-[0.09] mix-blend-screen" />
      {/* El frío de la luna sobre la arena, arriba a la izquierda. */}
      <div className="absolute inset-0 bg-[radial-gradient(60%_40%_at_8%_0%,rgb(150_175_235/0.08),transparent_70%)]" />
    </div>

    {/* El agua de la apertura, con el camino de la luna. */}
    <div
      className={cn(
        'absolute inset-x-0 top-0 overflow-hidden bg-[linear-gradient(180deg,#0c1530,#09122a_60%,#070d1c)]',
        travel,
      )}
      style={{ height: water }}
    >
      <i className="absolute inset-y-0 left-[calc(7%-8px)] w-[46px] bg-[linear-gradient(180deg,rgb(214_226_255/0.2),rgb(214_226_255/0.05)_70%,transparent)] blur-[8px]" />
      <i className="absolute inset-0 bg-[repeating-linear-gradient(180deg,transparent_0_3px,rgb(6_10_19/0.45)_3px_4px)]" />
    </div>

    {/* La orilla: donde el agua toca la arena. */}
    <svg
      viewBox="0 0 1200 24"
      preserveAspectRatio="none"
      className={cn(
        'absolute left-0 block h-[22px] w-full -translate-y-[11px]',
        travel,
        water <= 0 && 'opacity-0',
      )}
      style={{ top: water }}
    >
      <path
        d="M0 14C80 4 160 20 260 11S420 2 540 12s220 10 340-2 220-6 320 3v11H0z"
        fill="#3a2d1e"
      />
      <path
        d="M0 14C80 4 160 20 260 11S420 2 540 12s220 10 340-2 220-6 320 3"
        fill="none"
        stroke="rgb(217 199 160 / 0.4)"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  </div>
);

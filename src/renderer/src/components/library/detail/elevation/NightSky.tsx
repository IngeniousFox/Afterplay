import { cn } from '@/lib/utils';

// LA NOCHE EN LA QUE ESTÁ EL EDIFICIO: el degradado del cielo de Talk (los
// mismos azules de la orilla) y unas pocas estrellas fijas, sin movimiento.
// Va detrás de toda la ficha mientras se ve el Overview.

/** El cielo: los azules de la orilla de Talk, de la noche alta a la calle. */
export const nightSkyClass =
  'bg-[linear-gradient(180deg,#04070d_0,#0a1322_300px,#15213a_780px,#0b1424_1700px,var(--color-cabinet)_2600px)]';

const FIELD = { width: 2600, height: 1500 } as const;

// mulberry32: las mismas estrellas en cada visita.
const random = (seed: number): (() => number) => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

let field: string | null = null;
const starsOf = (): string => {
  if (field) return field;
  const next = random(1717);
  const out: string[] = [];
  const count = Math.round((FIELD.width * FIELD.height) / 26_000);
  for (let index = 0; index < count; index++) {
    const x = Math.round(next() * FIELD.width);
    // Más estrellas arriba, donde el cielo es más oscuro.
    const y = Math.round(next() ** 1.6 * FIELD.height);
    const spread = next() < 0.1 ? 0.5 : 0;
    out.push(`${x}px ${y}px 0 ${spread}px rgb(226 234 255 / ${(0.1 + next() * 0.42).toFixed(2)})`);
  }
  field = out.join(',');
  return field;
};

export const NightStars = ({ className }: { className?: string }): React.JSX.Element => (
  <div
    aria-hidden
    className={cn(
      'pointer-events-none absolute inset-x-0 top-0 h-[1500px] overflow-hidden',
      className,
    )}
  >
    <span className="absolute top-0 left-0 size-px rounded-full" style={{ boxShadow: starsOf() }} />
  </div>
);

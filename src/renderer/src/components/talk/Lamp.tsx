import { cn } from '@/lib/utils';

// LA LÁMPARA (fase 4): su presencia. Un charco de luz cálida que cae desde
// encima de la columna central sobre el escritorio oscuro, con un grano muy
// fino para que se lea como luz sobre una superficie y no como un degradado.
// Quieta en reposo, respira mientras trabaja, un poco más viva mientras
// escribe, y vuelve a su sitio al acabar. Solo respira UNA capa (opacidad,
// compuesta: el hilo no se repinta). Con menos movimiento no respira: solo
// cambia de brillo, sin transición.
//
// Va dentro de la columna central (posicionada), detrás de todo (-z-1 dentro
// del `isolate` de la página), y se sale por los lados sobre las otras dos
// zonas: lo que separa las zonas es la caída de la luz, no una línea.

export type LampState = 'idle' | 'working' | 'writing';

export const Lamp = ({ state }: { state: LampState }): React.JSX.Element => (
  <div
    aria-hidden
    data-lamp={state}
    className="pointer-events-none absolute inset-x-0 top-0 -z-1 h-full overflow-visible"
  >
    {/* El charco ancho: ámbar muy bajo que se funde con el suelo mucho antes de los bordes. */}
    <div className="absolute top-[-260px] left-1/2 h-[1180px] w-[min(1700px,190%)] -translate-x-1/2 bg-[radial-gradient(closest-side,rgb(255_179_71/0.14),rgb(255_170_60/0.075)_36%,rgb(255_160_50/0.028)_64%,transparent)]" />
    {/* El núcleo, más caliente, justo bajo la pantalla de la lámpara. */}
    <div
      className={cn(
        'absolute top-[-200px] left-1/2 h-[620px] w-[min(1000px,120%)] -translate-x-1/2 transition-opacity duration-600 ease-out motion-reduce:transition-none',
        state === 'idle' ? 'opacity-70' : state === 'working' ? 'opacity-85' : 'opacity-100',
      )}
    >
      <div
        data-lamp-breath
        className={cn(
          'size-full bg-[radial-gradient(closest-side,rgb(255_206_140/0.16),rgb(255_179_71/0.06)_55%,transparent)]',
          state === 'working' &&
            'motion-safe:animate-[pulse-soft_3.2s_var(--ease-in-out)_infinite] motion-safe:will-change-[opacity]',
        )}
      />
    </div>
    {/* La boca de la lámpara, justo fuera del cuadro: un brillo estrecho arriba. */}
    <div className="absolute top-[-70px] left-1/2 h-[150px] w-[min(520px,70%)] -translate-x-1/2 bg-[radial-gradient(closest-side,rgb(255_222_170/0.2),rgb(255_190_100/0.06)_60%,transparent)]" />
    {/* El grano, solo donde hay luz. */}
    <div className="absolute top-[-260px] left-1/2 h-[1000px] w-[min(1500px,170%)] -translate-x-1/2 bg-(image:--grain) bg-size-[160px] opacity-[0.09] mix-blend-soft-light [mask-image:radial-gradient(closest-side,#000,transparent)]" />
    {/* La luz que cae sobre donde se escribe, abajo. */}
    <div className="absolute bottom-[-120px] left-1/2 h-[360px] w-[min(1100px,130%)] -translate-x-1/2 bg-[radial-gradient(closest-side,rgb(255_179_71/0.05),transparent)]" />
  </div>
);

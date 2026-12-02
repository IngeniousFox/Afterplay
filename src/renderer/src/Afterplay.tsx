import { useQueryClient } from '@tanstack/react-query';
import { CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { RouterProvider } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AmbientMode } from './components/ambient/AmbientMode';
import { TooltipProvider } from './components/ui/tooltip';
import { useAchievementsActivitySync } from './hooks/achievements';
import { useDataChangedSync } from './hooks/useDataChangedSync';
import { useCuriositiesActivitySync } from './hooks/curiosities';
import { useExternalRefreshActivity } from './hooks/external';
import { useRadarActivity } from './hooks/radar';
import { useBigPicture } from './hooks/useBigPicture';
import { useKeysImportToast } from './hooks/useKeysImportToast';
import { useStartupContentSignal } from './hooks/useStartupContentSignal';
import { BLUE, GREEN, RED } from './lib/colors';
import { router } from './router';
import { TvModeTransition } from './tv/TvModeTransition';
import { tvToastLayout, useViewportHeight } from './tv/tvToastLayout';

// Icono con chip de color — mismo lenguaje que el aviso de recap
// (useMemoryArrivalToast) y las cards de la ficha (SavesSection y
// compañía): un cuadro redondeado con el acento al 24 de alpha detrás del
// icono. Hacía falta: con el Toaster en unstyled (más abajo), un
// toast.success/error/info de una sola línea no tenía NINGÚN estilo propio
// — nada de fondo, borde ni icono a color, solo texto suelto flotando en la
// esquina, indistinguible de cualquier otra cosa en pantalla.
const ToastIconChip = ({
  icon: Icon,
  color,
}: {
  icon: typeof CircleCheck;
  color: string;
}): React.JSX.Element => (
  <span
    className="flex h-9 w-9 flex-none items-center justify-center rounded-[10px]"
    style={{ background: `${color}24` }}
  >
    <Icon size={16} style={{ color }} />
  </span>
);

// Mismo trío borde/fondo/sombra que los avisos hechos a medida
// (SessionClosedToast, useMemoryArrivalToast) — así un básico y uno a
// medida se sienten de la MISMA familia si coinciden apilados, en vez de
// que uno luzca y el otro parezca un aviso del sistema operativo. El aviso de
// sesión cerrada (`.afterplay-toast`) trae su propio panel entero: sin el
// `has-[…]`, Sonner le ponía este marco alrededor y se veía doble.
const toastClassNames = {
  toast:
    'flex w-full items-center gap-3 rounded-[14px] border border-input bg-overlay px-3.5 py-3 shadow-[0_20px_55px_rgba(3,6,7,.6)] has-[.afterplay-toast]:border-0 has-[.afterplay-toast]:bg-transparent has-[.afterplay-toast]:p-0 has-[.afterplay-toast]:shadow-none',
  icon: 'flex-none',
  content: 'flex min-w-0 flex-1 flex-col justify-center gap-0.5',
  title: 'text-[13px] font-bold leading-snug text-foreground',
  description: 'text-micro font-semibold text-muted-foreground',
  // El «Undo» de los avisos que deshacen algo (Home, la estantería).
  actionButton:
    'flex-none rounded-sm border border-line-strong bg-raised px-3 py-1.5 text-small font-semibold text-bone transition-colors duration-150 hover:border-line-hover hover:bg-raised-hover outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor',
};

// Los avisos salen abajo a la derecha, justo donde se acopla la barra "Now
// playing" (72 px, 112 con una segunda sesión, y ninguna sin sesión en
// marcha). Se mide la barra de verdad para apilar los avisos ENCIMA de ella y
// no tapar su Stop: el alto cambia con lo que haya en marcha, y la barra vive
// dentro del router, lejos de aquí. Con ella fuera (o en modo TV), 0.
const VIEWPORT_OFFSET_PX = 24;
const useNowPlayingDockHeight = (): number => {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    let observed: Element | null = null;
    let frame: number | null = null;
    const resize = new ResizeObserver((entries) => {
      const box = entries[0]?.borderBoxSize?.[0];
      setHeight(Math.round(box ? box.blockSize : (entries[0]?.contentRect.height ?? 0)));
    });
    const sync = (): void => {
      frame = null;
      const dock = document.querySelector('[data-testid="now-playing"]');
      if (dock === observed) return;
      if (observed) resize.unobserve(observed);
      observed = dock;
      if (dock) resize.observe(dock, { box: 'border-box' });
      else setHeight(0);
    };
    sync();
    // La barra aparece y desaparece con las sesiones: se vuelve a buscar
    // cuando cambia el árbol, como mucho una vez por frame.
    const mutations = new MutationObserver(() => {
      if (frame === null) frame = requestAnimationFrame(sync);
    });
    mutations.observe(document.body, { childList: true, subtree: true });
    return () => {
      mutations.disconnect();
      resize.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, []);
  return height;
};

// Shell raíz de la app — routing de verdad (Bloque 3A, SPEC 10.6): rail
// lateral + Games/Sessions/Stats, ver router.tsx.
const Afterplay = (): React.JSX.Element => {
  // El único oyente de 'data:changed' (§15.4): mantiene el caché al día con
  // todo lo que el main cambia sin que ninguna mutation del renderer pase por
  // ahí (watcher, bajadas del sync) y con las propias mutaciones.
  useDataChangedSync();
  // Y al cambiar el día (medianoche y las 06:00) lo que el main calculó con
  // «hoy» se vuelve a pedir (REL-H1, REL-H2). Cargado aparte, fuera del
  // presupuesto del arranque: nadie lo necesita en el primer pintado.
  const queryClient = useQueryClient();
  useEffect(() => {
    let stop: (() => void) | null = null;
    let alive = true;
    void import('./lib/dayChangeRefresh').then(({ startDayChangeRefresh }) => {
      if (alive) stop = startDayChangeRefresh(queryClient);
    });
    return () => {
      alive = false;
      stop?.();
    };
  }, [queryClient]);
  // El tercer reloj del arranque: avisa al main cuando la biblioteca tiene
  // datos y sus primeras carátulas decodificadas, que es cuando de verdad
  // hay algo que enseñar — el splash aguanta hasta entonces (ver el hook).
  useStartupContentSignal();
  // Y si dejaste un fichero de claves en la carpeta de datos, el main ya lo
  // importó en ese mismo arranque — esto es lo que te lo cuenta, en cuanto
  // hay ventana donde contarlo.
  useKeysImportToast();
  // Los avisos del fichero de ajustes (RES-H6/H7), cargados aparte: fuera del
  // presupuesto de arranque.
  useEffect(() => {
    void import('./hooks/useConfigNoticeToast').then((module) => module.watchConfigNotices());
  }, []);
  // Curiosidades generadas de fondo (alta de un juego, backfill): invalida
  // sus queries en cuanto el main avisa — aquí y no solo en Ajustes, porque
  // un juego recién añadido genera con el modal de Ajustes cerrado. La
  // variante SIN estado a propósito, igual que los logros de abajo: el
  // progreso de la pasada es cosa de la tarjeta de Ajustes, no de la raíz.
  useCuriositiesActivitySync();
  // Y los logros, por lo mismo: se sincronizan de fondo (alta de un juego,
  // cierre de sesión, vigilancia de emuladores) estés en la pantalla que
  // estés, y sus queries son staleTime Infinity — sin este aviso, una ficha
  // abierta antes de que llegara su catálogo se quedaba vacía hasta reiniciar.
  useAchievementsActivitySync();
  // Y el refresco de datos externos (PLAN-TO-PLAY.md 5): su parte de
  // el barrido dura minutos, mucho mas de lo que nadie deja Ajustes abierto.
  // La suscripcion vive AQUI para que la pasada se siga viendo desde
  // cualquier pantalla y su aviso de "ya esta" te llegue estes donde estes.
  useExternalRefreshActivity();
  // Y el radar de secuelas: su pasada semanal puede caer estes en la pantalla
  // que estes (o con la app en la bandeja), asi que su aviso vive aqui.
  useRadarActivity();
  // Modo TV: los toasts que sobrevivan en él (errores, conexión de mando) se
  // escalan para leerse desde el sofá (BIG-PICTURE.md §4).
  const bigPicture = useBigPicture();
  const dockHeight = useNowPlayingDockHeight();
  const tvToast = tvToastLayout(useViewportHeight());

  return (
    <TooltipProvider>
      <RouterProvider router={router} />
      {/* Avisos efímeros (por ahora, el cierre de sesión). Fuera del router a
          propósito: un aviso puede llegar estando en cualquier pantalla y no
          debe morir al navegar. El toast del cierre se monta desde dentro del
          router (useSessionClosedToast en RootLayout), que es donde hay
          navigate. */}
      {/* unstyled: los toasts de la app se pintan enteros con sus propias
          clases (mismo lenguaje de panel flotante que dropdowns y popovers),
          en vez de pelearse con el CSS por defecto de Sonner. Los "a medida"
          (toast.custom: SessionClosedToast, el recap) ya traían su propio
          panel completo y no les toca nada de esto. Los básicos
          (toast.success/error/info, un mensaje de una línea) SÍ vivían sin
          ningún estilo — toastOptions.classNames + icons de abajo es su
          panel, coherente con el resto de la familia. Solo success/error/
          info llevan icono a color: son los tres tipos que la app usa de
          verdad hoy (ver toast.success/error/info en el código) — warning y
          loading, sin ninguna llamada todavía, se quedan con el icono de
          serie de Sonner en vez de inventarles un color de antemano. */}
      <Toaster
        // En modo TV, arriba al centro bajo la cabecera y escalados a la letra
        // de la tele (tv/tvToastLayout.ts, TV-H12): abajo a la derecha tapaban
        // el «Start menu» del pie y se leían a 17 px.
        position={bigPicture ? 'top-center' : 'bottom-right'}
        // Más ancho que el de serie (356px): el aviso de cierre lleva
        // carátula, título, cifra y un campo de texto — apretado ahí dentro se
        // veía estrecho y pobre.
        // Encima de la barra Now playing acoplada, nunca sobre ella.
        offset={bigPicture ? { top: tvToast.top } : { bottom: VIEWPORT_OFFSET_PX + dockHeight }}
        style={{
          width: 424,
          ...(bigPicture
            ? { transform: `scale(${tvToast.scale})`, transformOrigin: 'top center' }
            : {}),
        }}
        toastOptions={{ unstyled: true, classNames: toastClassNames }}
        icons={{
          success: <ToastIconChip icon={CircleCheck} color={GREEN} />,
          error: <ToastIconChip icon={TriangleAlert} color={RED} />,
          info: <ToastIconChip icon={Info} color={BLUE} />,
        }}
      />
      {/* Lo último del árbol y por encima de todo: cuando dejas de tocar la
          app, la biblioteca se pone a desfilar sola. Fuera del router porque
          no pertenece a ninguna pantalla — es la app entera la que se queda
          quieta, no una sección. */}
      <AmbientMode />
      {/* La cortina de Big Picture: tapa la tramoya del cambio de modo
          (fullscreen + salto de ruta). Fuera del router por lo mismo que el
          ambiente — aparece en el mismo frame en que el main cambia el
          estado, navegue lo que navegue por debajo. */}
      <TvModeTransition />
    </TooltipProvider>
  );
};

export default Afterplay;

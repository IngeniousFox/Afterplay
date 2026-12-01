import { useEffect, useRef, useState } from 'react';

// ¿Llevas un rato sin tocar LA APP? Ojo: la app, no el ordenador.
//
// La primera versión preguntaba al sistema (powerMonitor.getSystemIdleTime) y
// estaba mal planteada: con Afterplay abierta detrás y tú escribiendo en el
// navegador, el sistema decía "activo" y el modo ambiente no entraba nunca.
// Pero la app SÍ estaba sola — que es justo el momento en el que tiene
// sentido. Perder el foco cuenta como no tocarla: no se reinicia el contador
// al irte a otra ventana, precisamente para que entre mientras estás en otra
// cosa.
//
// Sondeo cada segundo sobre una marca de tiempo, en vez de un temporizador
// que se crea y destruye en cada movimiento del ratón.
const POLL_MS = 1000;

// 'afterplay:activity' es la actividad SINTÉTICA del mando en modo TV
// (tv/gamepad.ts la despacha en cada pulsación): el gamepad no genera
// eventos DOM, y sin esta vía el modo ambiente te taparía la pantalla
// mientras navegas con el mando.
const ACTIVITY_EVENTS = [
  'mousemove',
  'mousedown',
  'keydown',
  'wheel',
  'touchstart',
  'afterplay:activity',
] as const;

export const useIdle = (
  thresholdSeconds: number,
  enabled: boolean,
  // Se consulta en CADA sondeo, no solo al montar: sirve para condiciones que
  // cambian por su cuenta mientras el hook vive (p. ej. abrir un modal).
  // Tiene que ser estable — declararla a nivel de módulo, no en el render.
  isBlocked?: () => boolean,
): boolean => {
  const [idle, setIdle] = useState(false);
  // 0 y no Date.now(): leer el reloj durante el render es impuro
  // (react-hooks/purity). El efecto lo pone en hora nada más montar, que es
  // el momento en que empieza a contar de verdad.
  const lastActivityRef = useRef(0);

  // RE-HABILITAR ARRANCA DESPIERTO — y tiene que ser SÍNCRONO. El estado
  // `idle` sobrevive mientras enabled está a false (el efecto de abajo ni
  // corre), y con solo el `enabled && idle` del return, al volver a true el
  // hook devolvía el `idle=true` RANCIO de antes de deshabilitarse durante
  // un render entero — hasta que el primer tick del intervalo (≤1s después)
  // lo corregía. Un render basta: minimizar con el modo ambiente puesto y
  // reabrir desde la bandeja enseñaba el salvapantallas entrando un segundo
  // antes de retirarse. Ajuste durante el render (patrón react.dev, como
  // AmbientMode.wasIdle), no en un efecto: un efecto pinta primero el
  // fotograma con el estado viejo, que es justo el fogonazo a matar.
  const [wasEnabled, setWasEnabled] = useState(enabled);
  if (wasEnabled !== enabled) {
    setWasEnabled(enabled);
    if (enabled && idle) setIdle(false);
  }

  // Lo que el sondeo dijo la última vez, para el listener de teclado (que no
  // puede leer el estado de React de este mismo instante).
  const idleRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    lastActivityRef.current = Date.now();
    idleRef.current = false;

    const bump = (): void => {
      lastActivityRef.current = Date.now();
      idleRef.current = false;
      setIdle(false);
    };

    // LA TECLA QUE DESPIERTA SE CONSUME (ARM-H9, BIG-PICTURE.md §5.5): con el
    // foco en «Add game» (o en un botón destructivo), el Intro que quita el
    // salvapantallas pulsaba además el botón. En captura sobre window, antes
    // que nadie: se cancela su acción por defecto y no sigue su camino, y su
    // keyup tampoco (el Espacio de un botón actúa al soltarse). El ratón ya lo
    // consume el velo (pointer-events), y el mando su propia puerta.
    let swallowedKey: string | null = null;
    const onKeyDownCapture = (event: KeyboardEvent): void => {
      if (!idleRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      swallowedKey = event.key;
      bump();
    };
    const onKeyUpCapture = (event: KeyboardEvent): void => {
      if (swallowedKey === null || event.key !== swallowedKey) return;
      swallowedKey = null;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDownCapture, { capture: true });
    window.addEventListener('keyup', onKeyUpCapture, { capture: true });

    for (const name of ACTIVITY_EVENTS) {
      window.addEventListener(name, bump, { passive: true });
    }
    // Volver a la ventana cuenta como tocarla: si vuelves de otra app, lo
    // primero que quieres ver es tu app, no el salvapantallas.
    window.addEventListener('focus', bump);

    const timer = setInterval(() => {
      if (isBlocked?.()) {
        lastActivityRef.current = Date.now();
        idleRef.current = false;
        setIdle(false);
        return;
      }
      const next = Date.now() - lastActivityRef.current >= thresholdSeconds * 1000;
      idleRef.current = next;
      setIdle(next);
    }, POLL_MS);

    return () => {
      window.removeEventListener('keydown', onKeyDownCapture, { capture: true });
      window.removeEventListener('keyup', onKeyUpCapture, { capture: true });
      idleRef.current = false;
      for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, bump);
      window.removeEventListener('focus', bump);
      clearInterval(timer);
    };
  }, [thresholdSeconds, enabled, isBlocked]);

  // Deshabilitado cuenta como "no inactivo" SIN tocar el estado: apagarlo con
  // un setIdle(false) dentro del efecto es una cascada de renders evitable
  // (react-hooks/set-state-in-effect), y aquí basta con derivarlo.
  return enabled && idle;
};

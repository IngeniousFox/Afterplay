// DEVOLVER UN SCROLL GUARDADO CUANDO EL CONTENIDO AÚN ESTÁ LLEGANDO (TRA-H3).
//
// La memoria de scroll (hooks/useScrollMemory) ponía el scrollTop UNA vez, al
// enganchar el contenedor. Si en ese instante la pantalla todavía no medía lo
// que mide al final (Stats monta sus capítulos y gráficas en varias pasadas;
// una rejilla o una cola que aún se está pintando), el navegador recortaba el
// valor al alto que había. Y el aviso de scroll de ese recorte se guardaba
// encima del bueno: al volver de la ficha, la lista quedaba arriba.
//
// Aquí: se vuelve a aplicar el objetivo cada vez que el contenido crece,
// hasta llegar, hasta que la persona mueva el scroll ella misma, o hasta un
// tope de tiempo. Los avisos de scroll que provoca la propia restauración no
// se guardan. Puro (un doble del elemento en los tests).

export type Scroller = {
  scrollTop: number;
  scrollTo?: (options: ScrollToOptions) => void;
};

export type ScrollRestore = {
  /** El contenido cambió de tamaño: probar otra vez. */
  grew: () => void;
  /**
   * Hubo un aviso de scroll en `top`. Devuelve la posición que hay que
   * recordar, o null si el aviso es de la propia restauración.
   */
  scrolled: (top: number) => number | null;
  /** La persona tomó el control, o se acabó el tiempo. */
  stop: () => void;
  readonly active: boolean;
};

// Un píxel de holgura: los scrollTop fraccionarios se redondean distinto según
// el zoom.
const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1;

export const createScrollRestore = (element: Scroller, target: number): ScrollRestore => {
  let active = target > 0;
  let applied = element.scrollTop;

  const apply = (): void => {
    if (!active) return;
    // `instant`: un contenedor con scroll-behavior: smooth (Stats) no debe
    // deslizarse hasta su sitio al volver.
    if (element.scrollTo) element.scrollTo({ top: target, behavior: 'instant' });
    else element.scrollTop = target;
    applied = element.scrollTop;
    if (near(applied, target)) active = false;
  };
  apply();

  return {
    grew: apply,
    scrolled: (top) => {
      if (!active) return top;
      // El recorte de la restauración: no se guarda.
      if (near(top, applied)) return null;
      // Alguien (la persona, o la pantalla yendo a otro sitio) movió el
      // scroll: manda eso y se deja de restaurar.
      active = false;
      return top;
    },
    stop: () => {
      active = false;
    },
    get active() {
      return active;
    },
  };
};

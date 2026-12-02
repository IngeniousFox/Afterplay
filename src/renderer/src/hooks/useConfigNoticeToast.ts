import { toast } from 'sonner';

// LOS AVISOS DEL FICHERO DE AJUSTES (RES-H6, RES-H7).
//
// Un config.json que no se dejaba leer (se apartó con fecha y la app arrancó con
// los ajustes de serie) o unos ajustes que no se pudieron guardar (fichero en
// solo lectura, disco lleno): el main guarda el aviso y lo entrega UNA vez.
// Mismo patrón que useKeysImportToast: se recoge cuando la ventana está de
// verdad a la vista (el de arranque llega antes de que haya ventana), y además
// cuando el main dice que hay uno nuevo (el de guardar llega en cualquier momento).
//
// Se carga con import() desde Afterplay.tsx, fuera del presupuesto de arranque:
// casi nunca tiene nada que decir. Vive lo que vive la ventana.
const TOAST_DURATION_MS = 12_000;

export const watchConfigNotices = (): void => {
  let visible = false;

  const collect = async (): Promise<void> => {
    if (!visible) return;
    const notices = await window.api.settings.takeConfigNotices();
    for (const notice of notices) {
      toast.error(notice.title, { description: notice.description, duration: TOAST_DURATION_MS });
    }
  };

  window.api.window.onVisibleChange((next) => {
    visible = next;
    if (next) void collect();
  });
  window.api.settings.onConfigNoticesPending(() => void collect());
  void window.api.window.isVisible().then((next) => {
    visible = next;
    if (next) void collect();
  });
};

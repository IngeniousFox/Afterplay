import { useEffect } from 'react';

// EL AVISO DEL CAMINO AUTOMATICO DE LAS CLAVES.
//
// Dejas afterplay-keys.json en la carpeta de datos, abres la app y ella lo
// importa sola (ver importDroppedKeysFile en main/config/credentials.ts); lo
// mismo el `.env` de la 1.x la primera vez. Eso pasa entero en el arranque,
// antes de que exista esta ventana, y el fichero se BORRA después (llevaba
// las claves en claro) — sin este aviso el gesto es completamente mudo: ni
// sabes si entró, ni si el fichero estaba mal escrito, ni adónde fue.
//
// No se pregunta al montar, sino cuando la ventana está DE VERDAD en
// pantalla: el splash la retiene hasta que la biblioteca tiene contenido
// (useStartupContentSignal), así que un toast disparado en el montaje se
// gastaría detrás del splash. Y si la app arrancó a la bandeja (login item),
// la noticia espera en el main hasta que abras la ventana. El main la
// entrega UNA vez, así que preguntar de más no puede duplicar el aviso.
// Las frases viven en lib/startupKeysNotice.ts y se cargan solo si hay algo
// que decir.
export const useKeysImportToast = (): void => {
  useEffect(() => {
    let announced = false;

    const announce = async (): Promise<void> => {
      if (announced) return;
      announced = true;
      const results = await window.api.settings.getStartupKeysImport();
      if (results.length === 0) return;
      const { announceStartupKeysImports } = await import('../lib/startupKeysNotice');
      announceStartupKeysImports(results);
    };

    const unsubscribe = window.api.window.onVisibleChange((visible) => {
      if (visible) void announce();
    });
    // Y la consulta en frío, por si la ventana ya estaba visible antes de que
    // este hook se montara — el aviso de cambio solo sale cuando algo CAMBIA
    // (misma lección que useWindowVisible).
    void window.api.window.isVisible().then((visible) => {
      if (visible) void announce();
    });

    return unsubscribe;
  }, []);
};

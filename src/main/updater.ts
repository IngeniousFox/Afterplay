import { app, dialog } from 'electron';
import { autoUpdater } from 'electron-updater';
import { updateRestartDetail } from '../shared/quitPrompt';
import { currentlyTimedTitles } from './lifecycle/requestQuit';
import { describeError } from './lib/safeLog';

// Auto-actualización vía GitHub Releases (electron-builder.yml, provider
// github). Flujo pensado para una app de bandeja que puede pasar días sin
// cerrarse: se comprueba al arrancar y cada pocas horas; cuando hay versión
// nueva se descarga sola en segundo plano (diferencial, vía blockmap) y al
// terminar se ofrece reiniciar YA — si se elige "Later", queda lista y se
// instala sola en el próximo cierre real (autoInstallOnAppQuit), sea el
// Quit del tray o un apagado de Windows.
//
// En Windows funciona sin firmar: electron-updater verifica el sha512 del
// manifiesto (latest.yml) de la release. SmartScreen solo molesta en la
// primera instalación manual, nunca en las actualizaciones.
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

let promptShown = false;

// checkForUpdates() avisa de un fallo DOS veces: emite 'error' (lo anota el oyente
// de startAutoUpdater) y además rechaza la promesa que devuelve. Con un `void` a secas ese
// rechazo quedaba sin dueño y Node lo sacaba como UnhandledPromiseRejection en
// cada arranque sin red o sin release publicada (H-001). Se recoge aquí y no se
// anota otra vez: el oyente de 'error' ya lo ha contado.
const checkForUpdates = (): void => {
  autoUpdater.checkForUpdates().catch(() => {});
};

export const startAutoUpdater = (): void => {
  // En dev no existe app-update.yml (lo genera electron-builder al
  // empaquetar) y electron-updater lanzaría al comprobar — no aplica.
  if (!app.isPackaged) return;
  // On Linux only an AppImage can replace itself. A .deb belongs to the
  // system's package manager: updating it from here would ask for the
  // administrator password in the middle of a game.
  if (process.platform === 'linux' && !process.env.APPIMAGE) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-downloaded', (info) => {
    // Solo un aviso por descarga — el diálogo puede salir con la ventana
    // oculta en la bandeja y no debe apilarse en cada comprobación.
    if (promptShown) return;
    promptShown = true;

    // Reiniciar es salir (TV-H16): con un juego cronometrándose, el mismo
    // aviso que el «Quit» de la bandeja va en el texto y el botón por defecto
    // pasa a «Later» — un Intro distraído no corta la sesión.
    const timed = currentlyTimedTitles();
    void dialog
      .showMessageBox({
        type: timed.length > 0 ? 'warning' : 'info',
        title: 'Afterplay',
        message: `Update ${info.version} is ready`,
        detail: updateRestartDetail(timed),
        buttons: ['Restart now', 'Later'],
        defaultId: timed.length > 0 ? 1 : 0,
        cancelId: 1,
      })
      .then((result) => {
        // before-quit ya marca isQuitting, así que el interceptor de la X
        // (minimizar a bandeja) deja pasar este cierre real.
        if (result.response === 0) autoUpdater.quitAndInstall();
        // "Later": autoInstallOnAppQuit la aplica en el próximo cierre.
      });
  });

  autoUpdater.on('error', (error) => {
    // Sin red, GitHub caído, release a medio subir... nunca debe molestar:
    // se reintenta en el próximo ciclo.
    console.warn(
      '[updater] fallo comprobando actualizaciones (reintento luego):',
      describeError(error),
    );
  });

  checkForUpdates();
  setInterval(checkForUpdates, CHECK_INTERVAL_MS);
};

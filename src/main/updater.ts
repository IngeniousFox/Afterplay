import { app, dialog } from 'electron';
import { existsSync } from 'node:fs';
import { join, sep } from 'node:path';
import { AppImageUpdater, autoUpdater as packageUpdater, type AppUpdater } from 'electron-updater';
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
//
// LINUX: both packages update themselves.
//   - AppImage: the file replaces itself, like the Windows installer.
//   - .deb: it belongs to the system, so installing it asks for the password
//     (polkit's own dialog). That may only follow a person's "Restart now":
//     never on quit, where it would come up over a shutdown or a game.
// electron-updater tells them apart by resources/package-type, but both packages
// are built from the same folder and the AppImage can carry the .deb's file, so
// a running AppImage is recognised by where it runs from.
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

type LinuxPackage = 'appimage' | 'deb' | null;

const linuxPackage = (): LinuxPackage => {
  // APPIMAGE alone is not enough: anything started from another AppImage (a
  // terminal, a launcher) inherits it.
  const { APPIMAGE, APPDIR } = process.env;
  if (APPIMAGE && APPDIR && process.execPath.startsWith(APPDIR + sep)) return 'appimage';
  return existsSync(join(process.resourcesPath, 'package-type')) ? 'deb' : null;
};

let autoUpdater: AppUpdater;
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
  const onLinux = process.platform === 'linux' ? linuxPackage() : null;
  if (process.platform === 'linux' && onLinux === null) return;

  autoUpdater = onLinux === 'appimage' ? new AppImageUpdater() : packageUpdater;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = onLinux !== 'deb';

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

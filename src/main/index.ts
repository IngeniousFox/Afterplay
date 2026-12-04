import { app } from 'electron';
import { restartOnRightDisplay } from './bootstrap/linuxDisplay';
import { configureBeforeReady } from './bootstrap/preReady';
import { mark } from './bootstrap/startupClock';
import { runStartup } from './bootstrap/startup';
import { registerStartupContentIpc } from './ipc/mainProcess';
import { registerQuitLifecycle } from './lifecycle/quit';
import { acquireSingleInstance } from './lifecycle/singleInstance';
import { installSafeConsole } from './lib/safeLog';
import { installNavigationGuard } from './windows/navigationGuard';

// El proceso principal solo compone módulos (AFTERPLAY-2.0.md §15.1):
//   bootstrap/  las fases del arranque, en orden
//   windows/    ventana principal, Big Picture, overlay, avisos
//   lifecycle/  instancia única, cierre ordenado, energía
//   ipc/        los handlers

// La primera sentencia del cuerpo del módulo corre cuando TODOS los imports
// (los de arriba y su árbol entero) ya están evaluados: esta marca separa el
// arranque de Electron/Chromium del coste de cargar nuestro propio código.
mark('imports del main evaluados');

// Nada que se escriba en la consola puede llevar una clave (ARM-H1): desde
// aquí cada argumento de console.* sale ya tapado, también los de Electron y
// los de las librerías.
installSafeConsole();

// Nombre de la app, perfil de desarrollo, carpeta de datos de los E2E, política
// de audio y esquema de imágenes: todo antes de whenReady() y de cualquier
// app.getPath('userData').
configureBeforeReady();

// Ninguna ventana navega fuera de la app: los enlaces web van al navegador
// del sistema y el resto se descarta (BIB-H16). Antes de crear ninguna.
installNavigationGuard();

// El aviso de "contenido pintable" del renderer (el tercer reloj de la
// ventana). Antes del candado de instancia única.
registerStartupContentIpc();

if (restartOnRightDisplay()) {
  // Linux on a Wayland desktop, started without the X11 switch: the app has
  // just asked to be started again with it (bootstrap/linuxDisplay.ts). This
  // process takes no lock, opens nothing and leaves by itself: at once, or
  // under `electron-vite dev` when the second start ends.
} else {
  // BIG-PICTURE.md §1 — instancia única, ANTES de tocar nada más.
  const isPrimaryInstance = acquireSingleInstance();

  // This method will be called when Electron has finished
  // initialization and is ready to create browser windows.
  // Some APIs can only be used after this event occurs.
  app.whenReady().then(() => runStartup(isPrimaryInstance));

  // Salir al cerrar todas las ventanas, el before-quit ordenado y el cierre de
  // la base (will-quit).
  registerQuitLifecycle();
}

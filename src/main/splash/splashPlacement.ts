// Where the splash goes. Windows keeps Electron's own `center: true`, as it
// always had. On Linux that one was seen landing in a corner: the window
// manager does its own placement there. So on Linux the splash says where it
// wants to be (the middle of the primary display's work area) and declares
// itself a splash screen, a type GNOME (mutter) and KDE (KWin) centre by
// themselves on X11 and XWayland. Under native Wayland a client cannot place
// its own windows at all: there the compositor decides, and both hints are
// simply ignored.

export interface Area {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type SplashPlacement =
  | { readonly center: true }
  | { readonly center: false; readonly x: number; readonly y: number; readonly type: 'splash' };

export const splashPlacement = (
  platform: NodeJS.Platform,
  size: { readonly width: number; readonly height: number },
  workArea: () => Area,
): SplashPlacement => {
  if (platform !== 'linux') return { center: true };
  const area = workArea();
  return {
    center: false,
    x: Math.round(area.x + Math.max(0, area.width - size.width) / 2),
    y: Math.round(area.y + Math.max(0, area.height - size.height) / 2),
    type: 'splash',
  };
};

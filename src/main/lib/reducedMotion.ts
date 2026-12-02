// «REDUCIR MOVIMIENTO» DEL SISTEMA, LEÍDO DESDE EL MAIN (OVL-H6).
//
// La app solo miraba `prefers-reduced-motion` en el renderer. En la máquina de
// pruebas, con «Animation effects» apagado (SPI_GETCLIENTAREAANIMATION falso)
// y la app reiniciada, la consulta seguía diciendo que no: Chromium decide ese
// valor por su cuenta y no siempre coincide con lo que dice Windows. Aquí se
// lee lo que Electron sabe del sistema (`systemPreferences
// .getAnimationSettings()`) y el renderer lo pone como clase `reduce-motion`
// en <html>; las variantes `motion-reduce:`/`motion-safe:` de Tailwind
// (main.css) y `prefersReducedMotion()` atienden a las dos fuentes, así que no
// hay que duplicar ninguna regla.
//
// `shouldRenderRichAnimation` falso es lo que dice Windows con las
// animaciones apagadas; pero Chromium lo pone también a falso en una sesión
// de escritorio remoto, que no es una preferencia de la persona: ahí solo
// cuenta `prefersReducedMotion`.

export type AnimationSettingsLike = {
  readonly shouldRenderRichAnimation: boolean;
  readonly prefersReducedMotion: boolean;
};

export function systemWantsReducedMotion(
  settings: AnimationSettingsLike | null,
  env: Readonly<Record<string, string | undefined>> = process.env,
  platform: string = process.platform,
): boolean {
  if (!settings) return false;
  if (settings.prefersReducedMotion) return true;
  const remote = /^RDP-/i.test(env.SESSIONNAME ?? '');
  return platform === 'win32' && !remote && !settings.shouldRenderRichAnimation;
}

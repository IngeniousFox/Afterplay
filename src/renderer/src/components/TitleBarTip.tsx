import { kbdClass } from './shell/controls';
import { Tip } from './ui/tip';
import { TooltipProvider } from './ui/tooltip';

// El tooltip del botón de Big Picture de la TitleBar, en su propio módulo para
// cargarlo PEREZOSO (React.lazy en TitleBar): la barra va en el chunk de
// entrada, que tiene presupuesto (electron.vite.config.ts), y base-ui no cabe
// en él. Además la TitleBar se monta FUERA de Afterplay (main.tsx), así que no
// hereda el TooltipProvider de la app: lleva el suyo, con los mismos tiempos.
const TitleBarTip = ({ children }: { children: React.ReactElement }): React.JSX.Element => (
  <TooltipProvider>
    <Tip
      label={
        <>
          Big Picture
          <kbd data-slot="kbd" className={kbdClass}>
            F11
          </kbd>
        </>
      }
      side="bottom"
      align="end"
    >
      {children}
    </Tip>
  </TooltipProvider>
);

export default TitleBarTip;

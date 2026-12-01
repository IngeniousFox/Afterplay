import { useLocation, useNavigate } from 'react-router-dom';
import { NightSky, Roof, Street } from '../components/sessions/tower/TowerParts';
import { towerVars } from '../components/sessions/tower/towerKit';
import { Button } from '../components/ui/button';
import { useHeadingFocus } from './useHeadingFocus';

/**
 * Una ruta que no existe (`#/lo-que-sea`), dentro del armazón. Con las piezas
 * de la noche de la app (el cielo y el edificio de Sessions): una dirección
 * sin edificio (un solar, con el cartel apagado) y la calle con el camino
 * de vuelta.
 */
const NotFoundStreet = (): React.JSX.Element => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const heading = useHeadingFocus();
  return (
    <div
      role="alert"
      data-testid="route-not-found"
      style={towerVars}
      className="relative isolate flex h-full flex-col overflow-y-auto"
    >
      {/* El cielo es más alto que la pantalla: recortado, no da scroll. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <NightSky />
      </div>
      <div className="mx-auto mt-auto w-full max-w-[880px] px-6 pt-10 pb-[14vh]">
        <Roof big="Empty lot" small="" unlit />
        <Street>
          <h1
            ref={heading}
            tabIndex={-1}
            className="font-display text-page leading-none font-bold text-bone outline-hidden"
          >
            This page doesn’t exist
          </h1>
          <p className="mt-2 max-w-[56ch] text-body text-dust">
            There’s nothing at “{pathname}”. It may be an old link.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <Button onClick={() => navigate('/home', { replace: true })}>Go to Home</Button>
            <Button variant="secondary" onClick={() => navigate('/games')}>
              Open Library
            </Button>
          </div>
        </Street>
      </div>
    </div>
  );
};

export default NotFoundStreet;

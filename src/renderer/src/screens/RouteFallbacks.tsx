import { lazy, Suspense, useEffect } from 'react';
import { isRouteErrorResponse, useNavigate, useRouteError } from 'react-router-dom';
import { describeError } from '../../../shared/safeError';
import { Button } from '../components/ui/button';
import { useHeadingFocus } from './useHeadingFocus';

// LO QUE SE PINTA CUANDO UNA RUTA NO EXISTE O UNA PANTALLA SE ROMPE (ARM-H2).
//
// Antes salía la página de desarrollador de React Router («Unexpected
// Application Error! 404»), sin barra superior y sin salida: Ctrl R volvía al
// mismo error porque la ruta persiste en el hash. Ahora las dos cosas se
// pintan DENTRO del armazón (la barra de arriba, Ctrl K y la barra de abajo
// siguen ahí) con un camino de vuelta a Home. La de error de pintado además
// registra el error, descrito sin datos sensibles.

const Panel = ({
  title,
  body,
  testId,
  children,
}: {
  title: string;
  body: string;
  testId: string;
  children: React.ReactNode;
}): React.JSX.Element => {
  const heading = useHeadingFocus();
  return (
    <div
      role="alert"
      data-testid={testId}
      className="flex h-full flex-col items-center justify-center gap-4 overflow-y-auto px-6 py-10 text-center"
    >
      <h1
        ref={heading}
        tabIndex={-1}
        className="font-display text-page font-bold text-bone outline-hidden"
      >
        {title}
      </h1>
      <p className="max-w-[46ch] text-body text-dust">{body}</p>
      <div className="flex flex-wrap items-center justify-center gap-2.5">{children}</div>
    </div>
  );
};

/**
 * Una ruta que no existe (`#/lo-que-sea`), dentro del armazón. Su calle de
 * noche (NotFoundStreet) se carga aparte: las piezas del edificio de Sessions
 * no tienen que viajar en el arranque de la app para una pantalla que casi
 * nunca se ve. Mientras llega, el armazón y nada más.
 */
const NotFoundStreet = lazy(() => import('./NotFoundStreet'));

export const NotFound = (): React.JSX.Element => (
  <Suspense fallback={null}>
    <NotFoundStreet />
  </Suspense>
);

const useLoggedRouteError = (): unknown => {
  const error = useRouteError();
  useEffect(() => {
    console.error('[route] la pantalla no se pudo pintar:', describeError(error));
  }, [error]);
  return error;
};

/**
 * Una pantalla que lanzó al pintarse. Cuelga de las rutas hijas del armazón,
 * así que la barra superior sigue y se puede ir a otra pantalla.
 */
export const RouteError = (): React.JSX.Element => {
  const error = useLoggedRouteError();
  const navigate = useNavigate();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;
  return (
    <Panel
      testId="route-error"
      title="This screen ran into a problem"
      body="Something went wrong while showing it. Your library is safe. Try again, or go somewhere else."
    >
      <Button onClick={() => navigate(0)}>Try again</Button>
      <Button variant="secondary" onClick={() => navigate('/home', { replace: true })}>
        Go to Home
      </Button>
    </Panel>
  );
};

/**
 * La red de debajo: si el propio armazón (o el puente de modos) se rompe, no
 * hay barra que conservar. Se ofrece volver a Home recargando la ventana.
 */
export const ShellError = (): React.JSX.Element => {
  useLoggedRouteError();
  const goHome = (): void => {
    window.location.hash = '#/home';
    window.location.reload();
  };
  return (
    <div className="h-full bg-cabinet text-bone">
      <Panel
        testId="shell-error"
        title="Afterplay ran into a problem"
        body="Something went wrong while showing this window. Your library is safe."
      >
        <Button onClick={goHome}>Go to Home</Button>
      </Panel>
    </div>
  );
};

import { lazy, Suspense } from 'react';

// LA BIENVENIDA DE UNA BIBLIOTECA VACÍA (LibraryOnboarding), cargada aparte:
// solo se ve la primera vez, así que no cuenta en el arranque de Home ni de
// Library, que la enseñan con la biblioteca vacía.

const Onboarding = lazy(() =>
  import('./LibraryOnboarding').then((module) => ({ default: module.LibraryOnboarding })),
);

export const LazyLibraryOnboarding = (): React.JSX.Element => (
  <Suspense fallback={null}>
    <Onboarding />
  </Suspense>
);

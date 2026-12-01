import { lazy, Suspense } from 'react';
import type { Components } from 'react-markdown';
import { LoadingNotice } from '../../ui/loading-notice';

const Markdown = lazy(() => import('react-markdown'));

// Un enlace de una nota se abre fuera, en el navegador del sistema (BIB-H16):
// target="_blank" lo manda al setWindowOpenHandler del proceso principal, que
// solo deja salir http/https (windows/navigationGuard.ts). La ventana de la app
// no navega nunca, ni aunque se pierda este atributo.
const markdownComponents: Components = {
  a: ({ href, title, children }) => (
    <a href={href} title={title} target="_blank" rel="noreferrer noopener">
      {children}
    </a>
  ),
};

// Desktop and TV share the same parser and loading boundary. Notes typography
// stays with each caller so the TV view keeps its existing em-based scale.
export const NotesMarkdown = ({ children }: { children: string }): React.JSX.Element => (
  <Suspense fallback={<LoadingNotice label="Loading notes…" className="min-h-8" />}>
    <Markdown components={markdownComponents}>{children}</Markdown>
  </Suspense>
);

import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { prefersReducedMotion } from '../fx/motion';
import { statsHrefOf, type StatsChapterLink } from '../../lib/personalInsights';

// «See it in Stats»: abre la pestaña de Stats y baja hasta el capítulo
// (`#stats-<capítulo>`, contrato de ChapterSection). Stats no lee un capítulo
// de la URL, y sus capítulos se montan cuando llegan sus datos: se espera a
// que el encabezado exista (hasta unos segundos) y se vuelve a alinear una
// vez por si lo de arriba creció entretanto.

const WAIT_MS = 4000;
const SETTLE_MS = 450;

export const useOpenStatsChapter = (): ((link: StatsChapterLink) => void) => {
  const navigate = useNavigate();
  return useCallback(
    (link: StatsChapterLink) => {
      navigate(statsHrefOf(link));
      if (link.chapter === null) return;
      const id = `stats-${link.chapter}`;
      const started = performance.now();
      const reduce = prefersReducedMotion();
      const align = (smooth: boolean): void =>
        document
          .getElementById(id)
          ?.scrollIntoView({ block: 'start', behavior: smooth && !reduce ? 'smooth' : 'auto' });
      const seek = (): void => {
        if (document.getElementById(id)) {
          align(false);
          window.setTimeout(() => align(true), SETTLE_MS);
          return;
        }
        if (performance.now() - started < WAIT_MS) window.requestAnimationFrame(seek);
      };
      window.requestAnimationFrame(seek);
    },
    [navigate],
  );
};

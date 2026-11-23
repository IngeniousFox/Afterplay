import { Fingerprint } from 'lucide-react';
import { useHomeFact } from '../../hooks/personalInsights';
import { useNow } from '../../hooks/useNow';
import { Emphasis, SeeInStatsLink } from '../insights/ForYouPanel';

// «About you» de Home: UNA franja fina con un dato sobre ti, sacado de lo que
// Stats ya calcula (los titulares del año y unos pocos rasgos de todo el
// historial). Cambia una vez al día, siempre el mismo ese día (rotación por
// fecha, `factOfTheDay`), y enlaza al capítulo de Stats de donde sale. Sin
// ningún dato con muestra no pinta nada: el contenedor de Home se pliega.
//
// `data-about-you` es contrato de los e2e.

export const AboutYouStrip = (): React.JSX.Element | null => {
  const now = useNow(true, 60_000);
  const fact = useHomeFact(now);
  if (!fact) return null;
  return (
    <section
      aria-label="About you"
      data-about-you={fact.id}
      className="relative flex flex-wrap items-center gap-x-5 gap-y-2 overflow-hidden rounded-md border border-line bg-panel/60 px-5 py-3.5"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-3 left-0 w-0.5 rounded-full bg-phosphor/70 shadow-[0_0_8px_rgb(255_179_71/0.5)]"
      />
      <span className="flex flex-none items-center gap-1.5 text-small font-semibold text-phosphor">
        <Fingerprint aria-hidden size={14} />
        About you
      </span>
      <p className="min-w-60 flex-1 text-lead text-bone">
        <Emphasis text={fact.text} />
      </p>
      <SeeInStatsLink link={fact.link} className="self-center" />
    </section>
  );
};

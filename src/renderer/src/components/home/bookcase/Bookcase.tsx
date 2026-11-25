import { cn } from '@/lib/utils';
import { buttonSize, ghostButtonClass } from '../../shell/controls';

// EL MUEBLE ENTERO («Step back» desde la estantería de Home). Se carga con
// import dinámico: ni su código ni sus datos cuentan en el arranque. Por ahora
// es el armazón (título, volver y una línea de espera); las baldas y las
// torres llegan en la fase C (docs/AFTERPLAY-2.0.md, Home).

export const Bookcase = ({
  onBack,
  backRef,
}: {
  onBack: () => void;
  backRef?: React.Ref<HTMLButtonElement>;
}): React.JSX.Element => (
  <section
    aria-label="The bookcase"
    data-bookcase
    className="relative isolate flex min-h-0 flex-[1_0_auto] flex-col bg-[linear-gradient(180deg,#131a1d,#0b0f11)]"
  >
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6.5 gap-y-3 px-6.5 pt-5 pb-4.5">
      <div>
        <h2 className="font-display text-[32px] leading-none font-bold text-bone">The bookcase</h2>
        <p className="mt-2 max-w-[92ch] text-[13.5px] leading-[1.45] text-dust">
          Everything you finished, in the order you finished it, is being put up on these shelves.
        </p>
      </div>
      <button
        ref={backRef}
        type="button"
        onClick={onBack}
        className={cn(ghostButtonClass, buttonSize.md, 'border border-dashed border-line-strong')}
      >
        Back to tonight
      </button>
    </div>
    <div className="h-3 bg-[linear-gradient(180deg,#303a40_0_5px,#232b30_5px,#1a2125_100%)]" />
    <p className="px-6.5 py-10 font-osd text-[19px] text-dust">Putting the boxes up…</p>
  </section>
);

export default Bookcase;

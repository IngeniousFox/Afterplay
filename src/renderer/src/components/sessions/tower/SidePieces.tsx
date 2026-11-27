import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
import type { SaysRow } from './towerSays';

// LO QUE DICEN LAS LUCES: frases que llevan a su piso (en el carril de números
// de Sesiones y al lado de la lista de un juego).

/** El título de cada bloque del lado. */
export const sideTitleClass =
  'mb-2.5 text-[14px] leading-tight font-semibold text-[rgb(217_228_255/0.78)]';

const sayRowClass =
  'grid min-h-9 w-full grid-cols-[minmax(0,118px)_minmax(0,1fr)] content-center items-baseline gap-3 py-0.5 text-left text-[14.5px] leading-5';

export const LightsSay = ({
  title,
  rows,
  onGo,
  onOnly,
}: {
  title: string;
  rows: readonly SaysRow[];
  onGo: (key: string) => void;
  onOnly?: (gameId: string) => void;
}): React.JSX.Element | null => {
  if (rows.length === 0) return null;
  return (
    <section aria-label={title}>
      <h3 className={sideTitleClass}>{title}</h3>
      <ul className="flex flex-col">
        {rows.map((row) => {
          const action = row.go
            ? () => onGo(row.go as string)
            : row.only && onOnly
              ? () => onOnly(row.only as string)
              : null;
          const content = (
            <>
              <span className="text-[13px] text-dust">{row.label}</span>
              <span className="text-bone group-hover/say:text-phosphor-hi">{row.value}</span>
            </>
          );
          return (
            <li key={row.label}>
              {action ? (
                <button
                  type="button"
                  data-say={row.label}
                  onClick={action}
                  className={cn(
                    sayRowClass,
                    'group/say min-h-9 cursor-pointer rounded-xs',
                    focusRing,
                  )}
                >
                  {content}
                </button>
              ) : (
                <p data-say={row.label} className={sayRowClass}>
                  {content}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};

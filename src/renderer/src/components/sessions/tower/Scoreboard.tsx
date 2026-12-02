import { Flame } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Ticker } from '../../fx';
import { Figure } from '../Figure';

// EL MARCADOR (pestaña Sessions y la de un juego): las cifras como cifras, en
// la letra de los números y con su etiqueta pequeña debajo, contando desde lo
// que se veía al cambiar de periodo o de juego (Ticker).

export type ScoreFigure = {
  label: string;
  /** Un número (se cuenta) o un texto ya hecho. */
  value: number;
  format: (value: number) => string;
  /** Lo que va bajo la etiqueta (el juego de la sentada más larga, la racha viva…). */
  detail?: React.ReactNode;
  /**
   * El detalle es una explicación de la cifra («incl. 150h logged by hand and
   * 45m not linked to a game yet»): se lee entera, en los renglones que pida.
   * Sin esto se corta a dos (un título de 300 letras, P2-H8).
   */
  explains?: boolean;
  /** La cifra principal, en Phosphor y más grande. */
  lead?: boolean;
};

export const Scoreboard = ({
  figures,
  className,
  label = 'Scoreboard',
}: {
  figures: readonly ScoreFigure[];
  className?: string;
  label?: string;
}): React.JSX.Element => (
  <dl aria-label={label} className={cn('flex flex-wrap items-end gap-x-10 gap-y-4', className)}>
    {figures.map((figure) => (
      <div key={figure.label} data-figure={figure.label} className="flex min-w-0 flex-col-reverse">
        <dt className="mt-1.5 text-small text-dust">
          {figure.label}
          {figure.detail && (
            // P2-H8: un título de 300 letras eran catorce renglones bajo la cifra.
            <span
              data-figure-detail
              className={cn(
                'text-micro wrap-break-word text-dust/85',
                figure.explains ? 'block max-w-[30ch]' : 'line-clamp-2 max-w-[22ch]',
              )}
            >
              {figure.detail}
            </span>
          )}
        </dt>
        <dd>
          <Ticker
            value={figure.value}
            format={figure.format}
            from="previous"
            render={(shown) => (
              <Figure
                value={figure.format(shown)}
                className={cn(
                  figure.lead
                    ? 'text-[46px] text-phosphor [text-shadow:0_0_18px_rgb(255_179_71/0.35)]'
                    : 'text-[34px] text-bone',
                )}
                unitClassName={figure.lead ? 'text-phosphor/60' : undefined}
              />
            )}
          />
        </dd>
      </div>
    ))}
  </dl>
);

/** «2 days running», con su llama: la racha que sigue viva. */
export const RunningNow = ({ days }: { days: number }): React.JSX.Element => (
  <span className="inline-flex items-center gap-1 text-phosphor">
    <Flame aria-hidden size={11} className="flex-none" />
    {days} {days === 1 ? 'day' : 'days'} running
  </span>
);

import { CalendarRange } from 'lucide-react';
import { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { sessionDayOf } from '../../../../../shared/playDay';
import type { EventDatePrecision } from '../../../../../shared/types';
import type { JourneyEntrySummary } from '../../../../../shared/domain/journeyEntries';
import { trailSessions } from '../../../../../shared/domain/journeyEntries';
import { useGameSessions } from '../../../hooks/sessions';
import { useImageSrc } from '../../../hooks/useImageSrc';
import {
  formatDayMonth,
  formatDayMonthYear,
  formatHours,
  formatMonthYear,
} from '../../../lib/format';
import { getGameStatusMeta } from '../../../lib/gameStatus';
import { cn } from '../../../lib/utils';

// La ficha flotante de un playthrough (banner, fechas, horas, sesiones, rastro
// y última nota), sacada de Journey.tsx tal cual: ahora se abre al pasar por
// una tesela del mosaico del mes en vez de por una carátula suelta.

// Las dos cifras del panel flotante (horas y sesiones), teñidas de su color.
const JourneyStatTile = ({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}): React.JSX.Element => (
  <div className="flex-1">
    <div
      className={cn(
        'font-display text-[30px] leading-none font-bold tabular-nums',
        accent ? 'text-phosphor' : 'text-bone',
      )}
    >
      {value}
    </div>
    <div className="mt-0.5 text-micro text-dust">{label}</div>
  </div>
);

// Sin año: se usa dentro del panel flotante, donde el año ya se ha dicho
// arriba en el rango completo y repetirlo solo mete ruido.
const shortDate = (date: Date, precision: EventDatePrecision): string => {
  if (precision === 'year') return String(date.getFullYear());
  if (precision === 'month') return formatMonthYear(date);
  return formatDayMonth(sessionDayOf({ startedAt: date, datePrecision: precision }));
};

// El titular del panel: "3 Mar 2024 - 18 Apr 2024". Con año SIEMPRE (aquí
// sí, es la primera vez que se dice), y colapsado a una sola fecha cuando los
// dos extremos caen igual — un playthrough de una tarde no debe leerse como
// "3 de marzo - 3 de marzo".
const dateRange = (entry: JourneyEntrySummary): string => {
  // Un extremo con hora (una sesión) se dice por su día de juego, de 06:00 a
  // 06:00 (`shared/playDay`), el mismo por el que la entrada cae en su mes.
  const formatJourneyDate = (date: Date, precision: EventDatePrecision): string => {
    if (precision === 'year') return String(date.getFullYear());
    if (precision === 'month') return formatMonthYear(date);
    return formatDayMonthYear(sessionDayOf({ startedAt: date, datePrecision: precision }));
  };
  const first = formatJourneyDate(entry.firstAt, entry.firstPrecision);
  const last = formatJourneyDate(entry.lastAt, entry.lastPrecision);
  return first === last ? first : `${first} - ${last}`;
};

// El rastro de puntitos del panel: una bolita por sesión sobre una línea (sin
// `title`: el panel no captura el puntero, así que nunca se leía). Cuenta de un vistazo si el playthrough fue
// una sentada larga o goteo de meses.
const SessionTrail = ({ entry }: { entry: JourneyEntrySummary }): React.JSX.Element => {
  // Las sesiones sueltas no viajan con la entrada: se piden las de su juego al
  // abrirse el panel (y quedan en caché para el siguiente). Entretanto sale la
  // línea con sus fechas, y los puntitos aparecen al llegar.
  const { data: gameSessions } = useGameSessions(entry.sessionCount > 0 ? entry.gameId : null);
  const trail = useMemo(() => trailSessions(entry, gameSessions ?? []), [entry, gameSessions]);

  if (entry.sessionCount === 0) {
    return (
      <div className="mt-3 flex items-center gap-2 text-micro text-dust">
        <span className="h-px flex-1 bg-bone/[0.08]" />
        Manually logged playthrough
        <span className="h-px flex-1 bg-bone/[0.08]" />
      </div>
    );
  }

  const first = trail[0]?.startedAt.getTime() ?? entry.firstAt.getTime();
  const last = trail.at(-1)?.startedAt.getTime() ?? first;
  const span = Math.max(1, last - first);
  // Las bolitas van en su sitio REAL del tramo (dos tardes seguidas salen
  // pegadas, un regreso seis meses después sale al otro extremo). Pero si
  // todas caen en el mismo instante — sesiones de un solo día, o manuales con
  // precisión de mes — se repartirían todas encima de la misma, así que ahí
  // se pasa a espaciarlas por igual: se pierde la escala temporal, que en ese
  // caso no dice nada, y se gana poder contarlas.

  return (
    <div className="mt-3">
      <div className="relative h-3">
        <div className="absolute top-1.25 right-0 left-0 h-px bg-bone/[0.1]" />
        {trail.map((session, index) => {
          const temporalPosition = ((session.startedAt.getTime() - first) / span) * 100;
          const evenPosition = trail.length === 1 ? 50 : (index / (trail.length - 1)) * 100;
          const left = first === last ? evenPosition : temporalPosition;
          return (
            <span
              key={session.id}
              className="absolute top-0.25 h-2.25 w-2.25 -translate-x-1/2 rounded-full border-2 border-overlay bg-phosphor"
              style={{ left: `${left}%` }}
            />
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-micro text-dust">
        <span>{shortDate(entry.firstAt, entry.firstPrecision)}</span>
        <span>{shortDate(entry.lastAt, entry.lastPrecision)}</span>
      </div>
    </div>
  );
};

// La ficha flotante al pasar el ratón por una carátula: banner, fechas, las
// dos cifras, el rastro de sesiones y la última nota.
//
// Va por portal a document.body y no dentro del botón porque la rejilla de
// meses recorta y apila (overflow + z-index), y ahí dentro el panel salía
// cortado por el mes de al lado.
export const HoverPanel = ({
  entry,
  anchor,
}: {
  entry: JourneyEntrySummary;
  anchor: DOMRect;
}): React.JSX.Element => {
  const heroSrc = useImageSrc(entry.heroUrl, 'heroes');
  const status = entry.state ? getGameStatusMeta(entry.state) : null;
  // Medidas a mano en vez de medir el panel ya montado: se necesitan ANTES de
  // pintarlo para decidir dónde ponerlo, y medir después significaría pintar
  // en un sitio y saltar al otro.
  const panelWidth = 360;
  const panelHeight = 310;
  const gap = 12;
  // Centrado sobre la carátula, pero sin salirse por ninguno de los dos lados
  // — las carátulas de los bordes de la rejilla lo empujarían fuera.
  const left = Math.min(
    window.innerWidth - panelWidth / 2 - 14,
    Math.max(panelWidth / 2 + 14, anchor.left + anchor.width / 2),
  );
  // Debajo por defecto; arriba solo si abajo no cabe Y arriba hay más sitio.
  const spaceAbove = anchor.top - gap;
  const spaceBelow = window.innerHeight - anchor.bottom - gap;
  const showAbove = spaceBelow < panelHeight && spaceAbove > spaceBelow;

  return createPortal(
    <div
      role="status"
      data-chart-tip
      className="pointer-events-none fixed z-100 w-90"
      style={{
        left,
        top: showAbove ? anchor.top - gap : anchor.bottom + gap,
        transform: showAbove ? 'translate(-50%, -100%)' : 'translateX(-50%)',
      }}
    >
      <div
        className={`overflow-hidden rounded-md border border-line-strong bg-overlay shadow-float animate-in fade-in-0 zoom-in-95 duration-200 motion-reduce:animate-none ${
          showAbove ? 'origin-bottom' : 'origin-top'
        }`}
      >
        <div className="relative h-26 overflow-hidden">
          {heroSrc ? (
            <img src={heroSrc} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full bg-bone/[0.025]" />
          )}
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(36_44_49/0.1),var(--color-overlay))]" />
          <div className="absolute right-4 bottom-3 left-4">
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-lead font-semibold text-bone">{entry.title}</div>
                <div className="mt-0.5 truncate text-micro text-dust">{entry.iterationLabel}</div>
              </div>
              {status && (
                <div className="flex flex-none items-center gap-1.5 text-micro font-semibold text-bone">
                  <span className="size-2 rounded-full" style={{ background: status.color }} />
                  {status.label}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="px-4 pb-3.5">
          <div className="py-3">
            <div className="text-micro text-dust">
              {entry.kind === 'endless' ? 'Activity dates' : 'Playthrough dates'}
            </div>
            <div className="mt-0.5 flex items-center gap-2">
              <CalendarRange size={15} className="text-dust" />
              <span className="text-body font-semibold text-bone tabular-nums">
                {dateRange(entry)}
              </span>
            </div>
          </div>

          <div className="flex gap-1.5">
            <JourneyStatTile accent label="played" value={formatHours(entry.hours)} />
            <JourneyStatTile label="sessions" value={String(entry.sessionCount)} />
          </div>

          <SessionTrail entry={entry} />

          {entry.note && (
            <div className="mt-2.5 line-clamp-2 border-t border-line pt-2 text-small text-bone">
              “{entry.note}”
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};

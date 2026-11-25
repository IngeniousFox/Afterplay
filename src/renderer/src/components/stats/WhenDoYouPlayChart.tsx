import { useMemo } from 'react';
import { formatHours } from '../../lib/format';
import { secondsByWeekdayOf, type SessionStats } from '../../../../shared/domain/sessionStats';
import { CategoryBarChart } from './CategoryBarChart';
import type { Year } from './YearPicker';

type WhenDoYouPlayChartProps = {
  // El resumen de sesiones (shared/domain/sessionStats): el de la biblioteca
  // viene del main (F-41) y el de un juego se arma con las sesiones de ese juego.
  stats: Pick<SessionStats, 'days'>;
  year: Year;
  // GameStats reusa esta card para UN juego ("When do you play it?") — el
  // título por defecto es el de la página global.
  title?: string;
  // Qué cubre la gráfica (solo en Stats global).
  coverage?: string;
};

// Lunes primero, como el heatmap (SPEC: etiquetas Mon/Wed/Fri) — getDay()
// de JS empieza en domingo, de ahí el (getDay()+6)%7 de abajo.
const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// ¿Qué días de la semana juegas? — 7 barras con las horas totales por día,
// mismas reglas de datos que el heatmap y Hours per month: solo sesiones
// medidas y cerradas (ver sessionStats.ts). "All Time" aquí es el
// histórico completo (es un perfil de costumbres, no una ventana de
// actividad reciente); un año concreto, solo ese año.
export const WhenDoYouPlayChart = ({
  stats,
  year,
  title = 'When do you play?',
  coverage,
}: WhenDoYouPlayChartProps): React.JSX.Element => {
  const bars = useMemo(() => {
    const secondsByDay = secondsByWeekdayOf(stats, year);

    return DAY_LABELS.map((label, index) => ({
      label,
      title: `${DAY_NAMES[index]}s`,
      value: secondsByDay[index],
    }));
  }, [stats, year]);

  return (
    <CategoryBarChart
      title={title}
      subtitle="The week in your playtime"
      coverage={coverage}
      headerRight={(peakIndex) =>
        peakIndex >= 0 ? (
          <>
            <strong>{DAY_LABELS[peakIndex]}</strong>
            <small>your busiest day</small>
          </>
        ) : null
      }
      bars={bars}
      formatValue={(seconds) => formatHours(seconds / 3600)}
      maxBarWidthClass="max-w-9"
    />
  );
};

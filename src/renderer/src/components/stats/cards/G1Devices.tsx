import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Laptop, Monitor } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  DAY_BANDS,
  deviceHabits,
  G1_MIN_SESSIONS,
  timedSessions,
  type DayBand,
  type G1Device,
} from '../../../../../shared/domain/insights/dh';
import { useStatsInsights } from '../../../hooks/stats';
import { chartGroup, growY, useInView } from '../../fx/chart';
import { focusRing } from '../../shell/controls';
import {
  formatHours,
  formatShare,
  InsightCard,
  plural,
  useDrilldown,
  type DrilldownItem,
} from '../kit';
import { gameIndexOf, toDhSessions } from './whatYouPlayedAdapter';
import { useAllSessionsList } from './whatYouPlayedData';

// G1 «TUS MÁQUINAS, TUS COSTUMBRES». Solo sesiones MEDIDAS en PCs de la 2.0:
// el dispositivo `legacy` agrupa lo que vino de la 1.x y no es un PC, así que
// queda fuera. Por PC: cuota de horas, mediana de sesión, franja y juego
// favoritos. Cálculo: shared/domain/insights/dh/devices.ts.
//
// La tarjeta no aparece hasta que algún PC de la 2.0 tiene sesiones en el
// periodo (decisión de la propuesta); hasta llegar a 10, es una línea.
// Year: sesiones que arrancaron ese año. Device: solo ese PC.

const BAND_LABEL: Record<DayBand, string> = {
  night: 'Night',
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
};
const BAND_PHRASE: Record<DayBand, string> = {
  night: 'late at night',
  morning: 'in the morning',
  afternoon: 'in the afternoon',
  evening: 'in the evening',
};

const BandBars = ({ device }: { device: G1Device }): React.JSX.Element => {
  const { observe, inView } = useInView();
  const max = Math.max(1, ...DAY_BANDS.map((band) => device.bandSeconds[band]));
  return (
    <div
      ref={observe}
      data-inview={inView || undefined}
      role="img"
      aria-label={DAY_BANDS.map(
        (band) => `${BAND_LABEL[band]} ${formatHours(device.bandSeconds[band] / 3600)}`,
      ).join(', ')}
      className={cn('grid grid-cols-4 gap-2', chartGroup)}
    >
      {DAY_BANDS.map((band, index) => {
        const favourite = band === device.favouriteBand;
        return (
          <div key={band} className="flex min-w-0 flex-col items-center gap-1">
            <div className="flex h-14 w-full items-end justify-center">
              <span
                className={cn(
                  'block w-full max-w-9 rounded-t-[2px]',
                  favourite ? 'bg-phosphor shadow-glow-bar' : 'bg-raised-hover',
                  growY,
                )}
                style={{
                  height: `${Math.max(4, (device.bandSeconds[band] / max) * 100)}%`,
                  animationDelay: `${index * 50}ms`,
                }}
              />
            </div>
            <span className={cn('text-micro', favourite ? 'text-bone' : 'text-dust')}>
              {BAND_LABEL[band]}
            </span>
          </div>
        );
      })}
    </div>
  );
};

export const G1Devices = ({
  year,
  deviceId,
}: {
  year: number | 'all';
  deviceId: string | null;
}): React.JSX.Element | null => {
  const { insights } = useStatsInsights();
  const sessions = useAllSessionsList();
  const drilldown = useDrilldown();

  const { result, scoped } = useMemo(() => {
    const all = toDhSessions(sessions, insights.devices).filter(
      (session) => deviceId === null || session.deviceId === deviceId,
    );
    const inPeriod = timedSessions(all).filter(
      (session) =>
        session.deviceKind !== 'legacy' &&
        (year === 'all' || session.startedAt.getFullYear() === year),
    );
    return {
      result: deviceHabits(all, { legacy: 'exclude', year: year === 'all' ? undefined : year }),
      scoped: inPeriod,
    };
  }, [sessions, insights.devices, deviceId, year]);
  const index = useMemo(() => gameIndexOf(insights), [insights]);
  const thisDevice = insights.devices.find((device) => device.isThisDevice)?.id ?? null;

  // Ningún PC de la 2.0 con sesiones en el periodo: la tarjeta no existe aún.
  if (result.devices.length === 0) return null;

  const ready = result.devices.filter((device) => device.enough);
  const lead = ready[0] ?? null;

  const openGames = (): void => {
    const byGame = new Map<string, { seconds: number; devices: Set<string> }>();
    for (const session of scoped) {
      const entry = byGame.get(session.gameId) ?? { seconds: 0, devices: new Set<string>() };
      entry.seconds += session.durationSec ?? 0;
      entry.devices.add(session.deviceName);
      byGame.set(session.gameId, entry);
    }
    const items: DrilldownItem[] = [...byGame.entries()]
      .sort((a, b) => b[1].seconds - a[1].seconds)
      .map(([gameId, entry]) => ({
        key: gameId,
        gameId,
        title: index.get(gameId)?.title ?? 'Unknown game',
        coverUrl: index.get(gameId)?.coverUrl ?? null,
        value: formatHours(entry.seconds / 3600),
        detail: [...entry.devices].join(' · '),
        sessions: true,
      }));
    drilldown.open({
      title: year === 'all' ? 'Measured play by PC' : `Measured play by PC in ${year}`,
      subtitle: 'Measured sessions on Afterplay 2.0 PCs',
      items,
    });
  };

  return (
    <InsightCard
      id="what-you-played.devices"
      title="Your machines, your habits"
      variant="bare"
      aside={year === 'all' ? 'All time' : String(year)}
      coverage="Measured sessions on Afterplay 2.0 PCs only"
      sample={{
        n: result.n,
        unit: 'measured session on a 2.0 PC',
        unitPlural: 'measured sessions on a 2.0 PC',
        min: result.min,
      }}
      conclusion={
        lead && (
          <>
            <b>{formatShare(lead.share)}</b> of your measured play is on <b>{lead.deviceName}</b>
            {lead.style && lead.favouriteBand
              ? `: ${lead.style} ${BAND_PHRASE[lead.favouriteBand]}.`
              : '.'}
          </>
        )
      }
      howCalculated={{
        formula:
          'Per PC: its share of measured time, the median session, the time band where most of its time starts (night 0–6, morning 6–12, afternoon 12–18, evening 18–24) and its most-played game.',
        sample: `Measured sessions per PC; a PC needs ${G1_MIN_SESSIONS} to describe its habits.`,
        exclusions: [
          'Sessions imported from Afterplay 1.x (the “legacy” device is not a PC)',
          'Hand-logged hours: they have no device and no clock',
          'Open sessions',
        ],
      }}
      onDrilldown={openGames}
    >
      <ul className="grid gap-3 min-[760px]:grid-cols-2 min-[1280px]:grid-cols-3">
        {result.devices.map((device) => (
          <li
            key={device.deviceId}
            className="afterplay-wyp-device flex min-w-0 flex-col gap-3 rounded-md border border-line bg-panel p-4"
          >
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="flex min-w-0 items-center gap-2 text-body font-semibold text-bone">
                {device.kind === 'web' ? (
                  <Laptop size={16} aria-hidden className="flex-none text-dust" />
                ) : (
                  <Monitor size={16} aria-hidden className="flex-none text-dust" />
                )}
                <span className="break-words">{device.deviceName}</span>
                {device.deviceId === thisDevice && (
                  <span className="text-small font-normal text-dust">this PC</span>
                )}
              </span>
              <span className="font-display text-[26px] leading-none font-bold text-phosphor tabular-nums">
                {formatShare(device.share)}
              </span>
            </div>
            <BandBars device={device} />
            {device.enough ? (
              <p className="text-small text-dust">
                <b className="font-semibold text-bone">
                  {device.style
                    ? device.style.charAt(0).toUpperCase() + device.style.slice(1)
                    : 'Sessions'}
                </b>
                {device.favouriteBand ? ` ${BAND_PHRASE[device.favouriteBand]}` : ''}
                {device.medianSessionSec !== null
                  ? ` · median ${formatHours(device.medianSessionSec / 3600)}`
                  : ''}
                {device.favouriteGame ? ` · favourite: ${device.favouriteGame.title}` : ''}
              </p>
            ) : (
              <p className="text-small text-dust">
                {plural(device.sessions, 'session')} so far: needs{' '}
                {G1_MIN_SESSIONS - device.sessions} more to read its habits.
              </p>
            )}
            <Link
              to={`/sessions?device=${encodeURIComponent(device.deviceId)}`}
              className={cn(
                'self-start rounded-sm text-small font-semibold text-tube transition-colors duration-150 hover:text-tube-hi',
                focusRing,
              )}
            >
              See its sessions
            </Link>
          </li>
        ))}
      </ul>
    </InsightCard>
  );
};

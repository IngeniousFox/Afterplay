import { cn } from '@/lib/utils';
import type { TimeFormat } from '../../../../../../shared/types';
import { FloorRow, HourScale, LightTipRoot } from '../../../sessions/tower/TowerParts';
import { onTowerKeyDown, towerGridClass, towerVars } from '../../../sessions/tower/towerKit';
import type { Spell, TowerLight, gameDays } from '../../../sessions/tower/towerModel';
import { floorKeyOf, type DayKey } from '../../../sessions/tower/towerTime';
import {
  daySpan,
  floorLabelWithMonth,
  lightWhen,
  longDay,
  longDuration,
  plural,
  roundHours,
  scaleLabel,
  shortDuration,
} from '../../../sessions/tower/towerWords';
import { useDeviceContext } from '../../../../hooks/devices';

import { latestSpellFloors } from './lightsSlot';
import { HOT } from './Scene';

// «WHEN YOU PLAYED IT» (Parte C): las luces del juego en su Overview. Su
// última temporada, el día más nuevo arriba y ocho pisos como mucho, con las
// mismas piezas que su pestaña Sessions (la regla de horas, las luces en su
// color, los puntos de los logros, la bandera de las notas y el tooltip de la
// app al pasar o al enfocar). Elegir un piso lleva a ese día en la pestaña.

type Day = ReturnType<typeof gameDays>[number];

export const GameLights = ({
  days,
  spells,
  color,
  today,
  timeFormat,
  finishedKeys,
  title,
  onPickDay,
  hot = null,
  onHot,
  now,
}: {
  /** La sesión encendida (la misma en el edificio y en la tabla). */
  hot?: string | null;
  onHot?: (id: string | null) => void;
  days: readonly Day[];
  spells: readonly Spell[];
  color: string;
  today: Date;
  timeFormat: TimeFormat;
  /** Los pisos en que se terminó (el cartel «Finished …»). */
  finishedKeys: ReadonlySet<DayKey>;
  title: string;
  onPickDay: (key: DayKey) => void;
  /** La hora de la ficha: con ella se sabe si una abierta de otro PC sigue con señal. */
  now: number;
}): React.JSX.Element | null => {
  const { nameOf } = useDeviceContext();
  const slot = latestSpellFloors(days, spells);
  if (!slot) return null;
  const { spell, floors } = slot;

  const tipOf = (light: TowerLight): { title: string; detail: string } => {
    // La de otro PC cuenta hasta su última señal y lo dice (P3-H2).
    const parts = [lightWhen(light, nameOf(light.deviceId), now, timeFormat)];
    if (light.unlocks.length > 0) parts.push(plural(light.unlocks.length, 'achievement'));
    if (light.note) parts.push('With a note');
    return { title: longDay(floorKeyOf(light.start), today), detail: parts.join('. ') };
  };

  return (
    <div data-overview-lights style={towerVars}>
      <LightTipRoot />
      <p
        data-overview-spell
        className={cn(
          towerGridClass,
          'items-baseline pb-0.5 text-[13.5px] leading-[18px] text-dust',
        )}
      >
        <span className="col-start-2 flex min-w-0 items-baseline justify-between gap-3 px-3">
          <b className="font-semibold text-bone">
            {daySpan(days[spell.from]?.key ?? '', days[spell.to]?.key ?? '', today)}
          </b>
          <span className="tabular-nums">
            {plural(spell.litDays, 'day')}, {roundHours(spell.seconds)}
          </span>
        </span>
      </p>
      <HourScale labelOf={(hour) => scaleLabel(hour, timeFormat)} className="relative" />
      <div onKeyDown={onTowerKeyDown}>
        {floors.map((day) => {
          const timed = day.lights.filter((light) => light.precision === 'datetime');
          const handSeconds = day.lights
            .filter((light) => light.precision !== 'datetime')
            .reduce((sum, light) => sum + light.seconds, 0);
          // La sesión del día que se enciende al señalarlo: la luz bajo el
          // puntero, o la más nueva del día.
          const own = timed.at(-1)?.id ?? null;
          const lit = timed.some((light) => light.id === hot);
          return (
            <div
              key={day.key}
              data-overview-day={day.key}
              data-hot={lit || undefined}
              onPointerOver={(event) => {
                const target = (event.target as HTMLElement).closest<HTMLElement>('[data-light]');
                onHot?.(target?.dataset.light ?? own);
              }}
              onPointerLeave={() => onHot?.(null)}
              onFocus={(event) => {
                const target = (event.target as HTMLElement).closest<HTMLElement>('[data-light]');
                onHot?.(target?.dataset.light ?? own);
              }}
              onBlur={() => onHot?.(null)}
            >
              <FloorRow
                dayKey={day.key}
                label={floorLabelWithMonth(day.key)}
                total={day.seconds > 0 ? shortDuration(day.seconds) : ''}
                marked={lit}
                lights={timed.map((light) => ({
                  light,
                  color: light.id === hot ? HOT : color,
                  on: true,
                  tip: tipOf(light),
                }))}
                hand={
                  handSeconds > 0
                    ? {
                        title: 'No time recorded',
                        detail: `${longDuration(handSeconds)} written down by hand`,
                      }
                    : null
                }
                finished={finishedKeys.has(day.key) ? [{ title, color }] : []}
                selected={false}
                dim={false}
                dark={day.seconds === 0}
                size="tab"
                ariaLabel={`${longDay(day.key, today)}: ${
                  day.seconds > 0
                    ? `${longDuration(day.seconds)} in ${plural(day.lights.length, 'session')}`
                    : 'no lights'
                }. Open it in Sessions`}
                onPick={onPickDay}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};

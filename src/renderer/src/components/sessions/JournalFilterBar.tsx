import { ChevronDown, Monitor } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { DeviceInfo } from '../../../../shared/devices';
import { floatingPanelClass } from '../../lib/styles';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { focusRing, focusRingInset } from '../shell/controls';

// EL FILTRO DE DISPOSITIVO del edificio de Sesiones (solo con más de un
// dispositivo con sesiones) y de la cabecera de Stats. Vive en la URL
// (journalFilters.ts).

const chipClass = cn(
  'flex h-8.5 flex-none items-center gap-2 rounded-sm border px-3 text-body font-semibold whitespace-nowrap',
  'transition-[background-color,border-color,color] duration-150 ease-out',
  focusRing,
);

const chipState = (active: boolean): string =>
  active
    ? 'border-phosphor/50 bg-phosphor-tint text-phosphor hover:border-phosphor/70'
    : 'border-line-strong bg-raised text-bone hover:border-line-hover hover:bg-raised-hover';

export const DevicePicker = ({
  devices,
  selected,
  onChange,
  quiet = false,
}: {
  devices: readonly DeviceInfo[];
  selected: string | null;
  onChange: (deviceId: string | null) => void;
  /** Sin relleno: el de Sesiones, sobre la noche. */
  quiet?: boolean;
}): React.JSX.Element => {
  const [open, setOpen] = useState(false);
  const current = devices.find((device) => device.id === selected) ?? null;
  const options: { id: string | null; name: string }[] = [
    { id: null, name: 'All devices' },
    ...devices.map((device) => ({
      id: device.id,
      name: device.isThisDevice ? `${device.name} (this PC)` : device.name,
    })),
  ];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        className={cn(
          chipClass,
          quiet
            ? 'h-9 border-line-strong bg-[rgb(12_16_18/0.6)] text-small text-bone hover:border-phosphor'
            : chipState(current !== null),
        )}
      >
        <Monitor aria-hidden size={15} className="flex-none" />
        {current ? current.name : 'All devices'}
        <ChevronDown aria-hidden size={14} className="flex-none opacity-70" />
      </PopoverTrigger>
      <PopoverContent align="start" className={cn('w-60 p-1.5', floatingPanelClass)}>
        <ul aria-label="Devices" className="flex flex-col">
          {options.map((option) => (
            <li key={option.id ?? 'all'}>
              <button
                type="button"
                onClick={() => {
                  onChange(option.id);
                  setOpen(false);
                }}
                className={cn(
                  'w-full rounded-sm px-2.5 py-1.5 text-left text-body hover:bg-bone/6',
                  option.id === selected ? 'text-phosphor' : 'text-bone',
                  focusRingInset,
                )}
              >
                {option.name}
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
};

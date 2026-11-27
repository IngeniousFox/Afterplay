import { CalendarDays, ChevronDown, Gamepad2, Monitor, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import type { DeviceInfo } from '../../../../shared/devices';
import type { GameId } from '../../../../shared/entityIds';
import type { GameListItem } from '../../../../shared/types';
import { pluralize } from '../../lib/format';
import { filterByTitle } from '../../lib/search';
import { floatingPanelClass } from '../../lib/styles';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Tip } from '../ui/tip';
import { GameCover } from '../GameCover';
import { focusRing, focusRingInset } from '../shell/controls';

// LOS FILTROS DE LA FILA DEL TÍTULO del edificio de Sesiones: el juego (con
// buscador), el dispositivo (solo con más de uno; también la cabecera de Stats)
// y el chip del día elegido con su ✕. Todo vive en la URL (journalFilters.ts).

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

/** El juego, con buscador: los jugados, el último jugado primero. */
export const GamePicker = ({
  games,
  selected,
  onChange,
}: {
  games: readonly GameListItem[];
  selected: GameListItem | null;
  onChange: (gameId: GameId | null) => void;
}): React.JSX.Element => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const matches = useMemo(
    () =>
      filterByTitle(
        games.filter((game) => game.sessionCount > 0),
        query,
      )
        .sort((a, b) => (b.lastPlayedAt?.getTime() ?? 0) - (a.lastPlayedAt?.getTime() ?? 0))
        .slice(0, 60),
    [games, query],
  );
  const pick = (gameId: GameId | null): void => {
    onChange(gameId);
    setOpen(false);
    setQuery('');
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={cn(chipClass, 'h-9', chipState(selected !== null))}>
        <Gamepad2 aria-hidden size={15} className="flex-none" />
        <span className="max-w-72 [overflow-wrap:anywhere]">
          {selected ? selected.title : 'All games'}
        </span>
        <ChevronDown aria-hidden size={14} className="flex-none opacity-70" />
      </PopoverTrigger>
      <PopoverContent align="start" className={cn('w-80 p-0', floatingPanelClass)}>
        <div className="flex items-center gap-2 border-b border-line px-3">
          <Search aria-hidden size={14} className="flex-none text-dust" />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && matches[0]) pick(matches[0].id);
            }}
            placeholder="Find a game"
            aria-label="Find a game"
            className="h-10 min-w-0 flex-1 bg-transparent text-body text-bone outline-hidden placeholder:text-dust"
          />
        </div>
        <ul className="flex max-h-80 flex-col overflow-y-auto p-1.5" aria-label="Games">
          {query.trim() === '' && (
            <li>
              <button
                type="button"
                onClick={() => pick(null)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-sm px-2 py-1.5 text-left text-body text-bone hover:bg-bone/6',
                  selected === null && 'text-phosphor',
                  focusRingInset,
                )}
              >
                <span className="flex h-8 w-6 flex-none items-center justify-center rounded-[3px] bg-raised">
                  <Gamepad2 aria-hidden size={13} className="text-dust" />
                </span>
                All games
              </button>
            </li>
          )}
          {matches.map((game) => (
            <li key={game.id}>
              <button
                type="button"
                onClick={() => pick(game.id)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-sm px-2 py-1.5 text-left text-body hover:bg-bone/6',
                  game.id === selected?.id ? 'text-phosphor' : 'text-bone',
                  focusRingInset,
                )}
              >
                <GameCover
                  url={game.coverUrl}
                  className="h-8 w-6 flex-none overflow-hidden rounded-[3px] bg-raised"
                  iconSize={11}
                />
                <span className="min-w-0 flex-1">{game.title}</span>
                <Tip label={pluralize(game.sessionCount, 'session')} side="left">
                  <span className="flex-none text-micro text-dust tabular-nums">
                    {game.sessionCount}
                  </span>
                </Tip>
              </button>
            </li>
          ))}
          {matches.length === 0 && (
            <li className="px-2 py-3 text-small text-dust">No played game matches.</li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  );
};

/** El día elegido como chip, con su ✕ para soltarlo. */
export const DayChip = ({
  label,
  onClear,
}: {
  label: string;
  onClear: () => void;
}): React.JSX.Element => (
  <Tip label="Show every day">
    <button
      type="button"
      data-day-chip
      onClick={onClear}
      aria-label={`${label}. Show every day`}
      className={cn(chipClass, 'h-9', chipState(true))}
    >
      <CalendarDays aria-hidden size={15} className="flex-none" />
      {label}
      <X aria-hidden size={14} className="flex-none" />
    </button>
  </Tip>
);

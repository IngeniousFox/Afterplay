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
import { SegmentedControl } from '../ui/segmented-control';
import { Tip } from '../ui/tip';
import { GameCover } from '../GameCover';
import { focusRing, focusRingInset } from '../shell/controls';
import { PERIODS, type JournalPeriod } from './journalFilters';

// LA BARRA DE FILTROS del diario: periodo (segmentado), juego (con buscador),
// dispositivo (solo con más de uno) y, si se eligió un día en el calendario,
// su chip para soltarlo. Todo vive en la URL (journalFilters.ts).

const chipClass = cn(
  'flex h-8.5 flex-none items-center gap-2 rounded-sm border px-3 text-body font-semibold whitespace-nowrap',
  'transition-[background-color,border-color,color] duration-150 ease-out',
  focusRing,
);

const chipState = (active: boolean): string =>
  active
    ? 'border-phosphor/50 bg-phosphor-tint text-phosphor hover:border-phosphor/70'
    : 'border-line-strong bg-raised text-bone hover:border-line-hover hover:bg-raised-hover';

const GamePicker = ({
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
  const matches = useMemo(() => {
    return filterByTitle(
      games.filter((game) => game.sessionCount > 0),
      query,
    )
      .sort((a, b) => (b.lastPlayedAt?.getTime() ?? 0) - (a.lastPlayedAt?.getTime() ?? 0))
      .slice(0, 60);
  }, [games, query]);

  const pick = (gameId: GameId | null): void => {
    onChange(gameId);
    setOpen(false);
    setQuery('');
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={cn(chipClass, chipState(selected !== null))}>
        <Gamepad2 aria-hidden size={15} className="flex-none" />
        {/* Un título larguísimo no puede ensanchar el chip sin límite: se corta
            y, entero, sale en el tooltip. */}
        <Tip label={selected?.title} side="bottom">
          <span className="max-w-64 truncate">{selected ? selected.title : 'All games'}</span>
        </Tip>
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

// También lo usa la cabecera de Stats (filtro Device).
export const DevicePicker = ({
  devices,
  selected,
  onChange,
}: {
  devices: readonly DeviceInfo[];
  selected: string | null;
  onChange: (deviceId: string | null) => void;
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
      <PopoverTrigger className={cn(chipClass, chipState(current !== null))}>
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

export const JournalFilterBar = ({
  period,
  onPeriodChange,
  games,
  selectedGame,
  onGameChange,
  devices,
  deviceId,
  onDeviceChange,
  day,
  onClearDay,
}: {
  period: JournalPeriod;
  onPeriodChange: (period: JournalPeriod) => void;
  games: readonly GameListItem[];
  selectedGame: GameListItem | null;
  onGameChange: (gameId: GameId | null) => void;
  /** Vacío = un solo dispositivo conocido: no hay selector. */
  devices: readonly DeviceInfo[];
  deviceId: string | null;
  onDeviceChange: (deviceId: string | null) => void;
  day: Date | null;
  onClearDay: () => void;
}): React.JSX.Element => (
  <div role="toolbar" aria-label="Session filters" className="flex flex-wrap items-center gap-2.5">
    <SegmentedControl
      aria-label="Period"
      value={period}
      options={PERIODS}
      onChange={onPeriodChange}
    />
    <GamePicker games={games} selected={selectedGame} onChange={onGameChange} />
    {devices.length > 1 && (
      <DevicePicker devices={devices} selected={deviceId} onChange={onDeviceChange} />
    )}
    {day && (
      <button
        type="button"
        onClick={onClearDay}
        aria-label="Show every day"
        className={cn(chipClass, chipState(true))}
      >
        <CalendarDays aria-hidden size={15} className="flex-none" />
        {day.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
        <X aria-hidden size={14} className="flex-none" />
      </button>
    )}
  </div>
);

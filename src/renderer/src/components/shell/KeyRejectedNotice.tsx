import { KeyRound, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import { keyRejectedMessage, type KeyService } from '../../../../shared/keyHealth';
import { buttonSize, secondaryButtonClass } from './controls';
import { useShell } from './shellContext';

// V19-7: where a key was used and the service turned it down, the place says
// so with the service's name, and offers the door to Integrations — instead of
// «No images found» or «0 of 0 achievements», which looked like answers.
export const KeyRejectedNotice = ({
  service,
  className,
}: {
  service: KeyService;
  className?: string;
}): React.JSX.Element => {
  const shell = useShell();
  return (
    <div
      data-key-rejected={service}
      role="status"
      className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 text-small text-bone', className)}
    >
      <TriangleAlert aria-hidden size={15} className="flex-none text-live" />
      <span className="min-w-48 flex-1">{keyRejectedMessage(service)}</span>
      <button
        type="button"
        onClick={() => shell.openSettings({ section: 'integrations' })}
        className={cn(secondaryButtonClass, buttonSize.sm, 'flex-none')}
      >
        <KeyRound aria-hidden size={14} />
        Open Integrations
      </button>
    </div>
  );
};

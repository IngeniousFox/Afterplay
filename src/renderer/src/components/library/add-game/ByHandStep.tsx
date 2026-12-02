import { ArrowRight, KeyRound, PenLine } from 'lucide-react';
import { useId } from 'react';
import { cn } from '@/lib/utils';
import { GAME_TITLE_MAX, titleLengthLine } from '../../../../../shared/gameTitle';
import { BY_HAND_TAB, byHandLine } from '../../../lib/addByHand';
import { primaryButtonClass, secondaryButtonClass } from '../../../lib/styles';
import { pressClass } from '../../fx/press';
import { AddModeSwitch } from './AddModeSwitch';
import { fieldLabelClass, textInputClass, textInputFocusClass } from './styles';

// ADD A GAME BY HAND (decision of 2026-12-02). Without the IGDB keys the
// catalog cannot be searched, and a game can still be added: its title here
// and, in the next step, everything else the form asks that needs no catalog
// (destination, executable, platform, status, dates, hours, spend). It comes
// without a cover or catalog details; once the keys are in, its page offers
// «Find it in the catalog» to fill them in without losing anything.
//
// The same step serves, with the keys, when the catalog does not have the
// game or cannot be reached (AddByHandOffer, under the search results).
export const ByHandStep = ({
  title,
  onTitleChange,
  onContinue,
  igdbReady,
  onBackToSearch,
  backLabel = 'Back to the catalog',
  onOpenIntegrations,
  onScanFolders,
}: {
  backLabel?: string;
  title: string;
  onTitleChange: (title: string) => void;
  onContinue: (title: string) => void;
  igdbReady: boolean;
  /** With the keys: back to the catalog search. */
  onBackToSearch?: () => void;
  /** Without the keys: the one door to them. */
  onOpenIntegrations?: () => void;
  /** Scanning folders works without the keys too (each folder by hand). */
  onScanFolders?: () => void;
}): React.JSX.Element => {
  const inputId = useId();
  const lineId = useId();
  const trimmed = title.trim();
  const tooLong = trimmed.length > GAME_TITLE_MAX;
  const ready = trimmed.length > 0 && !tooLong;
  const lengthLine = titleLengthLine(trimmed.length);
  return (
    <div data-by-hand-step>
      {onScanFolders && (
        <AddModeSwitch
          mode="search"
          onSearch={() => {}}
          onScan={onScanFolders}
          searchLabel={BY_HAND_TAB}
        />
      )}
      <h3 className="flex items-center gap-2 text-[13.5px] font-semibold text-foreground">
        <PenLine aria-hidden size={15} className="text-phosphor" />
        Add it by hand
      </h3>
      <p
        id={lineId}
        data-by-hand-line
        className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground"
      >
        {byHandLine(igdbReady)}
      </p>
      <form
        className="mt-3.5"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) onContinue(trimmed);
        }}
      >
        <label htmlFor={inputId} className={fieldLabelClass}>
          Title
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            autoFocus
            value={title}
            onChange={(event) => onTitleChange(event.target.value)}
            placeholder="The game’s title"
            aria-describedby={lineId}
            aria-invalid={tooLong || undefined}
            className={cn(textInputClass, textInputFocusClass, 'min-w-0 flex-1')}
          />
          <button
            type="submit"
            disabled={!ready}
            className={cn(primaryButtonClass, pressClass, 'flex-none')}
          >
            Continue
            <ArrowRight aria-hidden size={15} />
          </button>
        </div>
        {(lengthLine !== null || tooLong) && (
          <p
            className={cn(
              'mt-1.5 text-[12px]',
              tooLong ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            {tooLong ? `A title has at most ${GAME_TITLE_MAX} characters.` : lengthLine}
          </p>
        )}
      </form>
      {(onOpenIntegrations || onBackToSearch) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {onOpenIntegrations && (
            <button
              type="button"
              onClick={onOpenIntegrations}
              className={cn(secondaryButtonClass, pressClass)}
            >
              <KeyRound aria-hidden size={15} />
              Open Integrations
            </button>
          )}
          {onBackToSearch && (
            <button
              type="button"
              onClick={onBackToSearch}
              className={cn(secondaryButtonClass, pressClass)}
            >
              {backLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/** The offer under a search that found nothing or could not ask: one button. */
export const AddByHandOffer = ({
  title,
  onAddByHand,
}: {
  title: string;
  onAddByHand: (title: string) => void;
}): React.JSX.Element => (
  <button
    type="button"
    data-add-by-hand
    onClick={() => onAddByHand(title)}
    className={cn(secondaryButtonClass, pressClass, 'mt-1')}
  >
    <PenLine aria-hidden size={15} />
    Add it by hand
  </button>
);

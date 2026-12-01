import { Image, ImageMinus } from 'lucide-react';
import {
  LIBRARY_COVER_SIZE_DEFAULT,
  LIBRARY_COVER_SIZE_MAX,
  LIBRARY_COVER_SIZE_MIN,
  LIBRARY_COVER_SIZE_STEP,
} from '../../../../shared/libraryCoverSize';
import { Tip, TipBody } from '../ui/tip';

export const CoverSizeSlider = ({
  value,
  onChange,
}: {
  value: number;
  onChange: (next: number) => void;
}): React.JSX.Element => (
  <Tip label={<TipBody title="Cover size" detail="Double-click to reset" />}>
    <label className="flex items-center gap-2 text-dust">
      <ImageMinus aria-hidden size={15} />
      <input
        type="range"
        aria-label="Cover size"
        min={LIBRARY_COVER_SIZE_MIN}
        max={LIBRARY_COVER_SIZE_MAX}
        step={LIBRARY_COVER_SIZE_STEP}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        onDoubleClick={() => onChange(LIBRARY_COVER_SIZE_DEFAULT)}
        className="h-1.5 w-32 cursor-pointer appearance-none rounded-full bg-raised accent-phosphor outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-4 focus-visible:outline-phosphor [&::-webkit-slider-thumb]:size-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-phosphor [&::-webkit-slider-thumb]:shadow-glow-bar [&::-webkit-slider-thumb]:transition-[scale] [&::-webkit-slider-thumb]:hover:scale-125"
      />
      <Image aria-hidden size={17} />
    </label>
  </Tip>
);

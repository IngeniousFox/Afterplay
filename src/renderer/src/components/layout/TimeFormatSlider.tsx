import type { TimeFormat } from '../../../../shared/types';
import { formatTime } from '../../lib/format';
import { SegmentedControl } from '../ui/segmented-control';

type TimeFormatSliderProps = {
  value: TimeFormat;
  onChange: (value: TimeFormat) => void;
};

const OPTIONS = [
  { value: '12h', label: '12 h' },
  { value: '24h', label: '24 h' },
] as const;

// El formato de hora de Ajustes → General: control segmentado 12 h / 24 h y,
// al lado, un ejemplo de cómo quedará una hora. It used to be the time the
// section opened, frozen, and next to «12 h / 24 h» it read as a clock that
// was wrong (AJU-H6). Now it is a fixed time, labelled as an example.
const SAMPLE_TIME = new Date(2024, 3, 17, 21, 30);

export const TimeFormatSlider = ({ value, onChange }: TimeFormatSliderProps): React.JSX.Element => {
  const sample = `e.g. ${formatTime(SAMPLE_TIME, value)}`;

  return (
    <div className="flex items-center gap-3">
      <SegmentedControl
        aria-label="Time format"
        value={value}
        options={OPTIONS}
        onChange={onChange}
      />
      <span
        data-time-sample
        className="min-w-22 text-small whitespace-nowrap text-dust tabular-nums"
      >
        {sample}
      </span>
    </div>
  );
};

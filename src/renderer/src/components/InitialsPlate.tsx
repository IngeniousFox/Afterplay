import { cn } from '../lib/utils';
import { initialsOf } from '../lib/initials';

// THE COVER OF A GAME WITHOUT ONE (SCK-H1, V19-4): its initials in Big
// Shoulders on the faint diagonal hatching of Library's plate. Fills its box;
// the place drawing it sets the box and the type size (text-[…] in
// `className`), because a spine 20 px wide and a 300 px band need different
// letters.
export const INITIALS_PLATE_CLASS =
  'flex h-full w-full items-center justify-center bg-[repeating-linear-gradient(135deg,transparent_0_10px,rgb(233_228_216/0.03)_10px_11px)] text-center font-display leading-none font-bold text-dust';

export const InitialsPlate = ({
  title,
  className,
  style,
}: {
  title: string;
  className?: string;
  style?: React.CSSProperties;
}): React.JSX.Element => (
  <span
    aria-hidden
    data-initials-plate
    className={cn(INITIALS_PLATE_CLASS, className)}
    style={style}
  >
    {initialsOf(title)}
  </span>
);

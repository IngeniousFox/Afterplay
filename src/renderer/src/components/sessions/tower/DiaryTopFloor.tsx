import { FloorRow } from './TowerParts';
import { useIsDiaryTop } from './diaryTop';

// Un piso del edificio de Sessions que se marca solo cuando es el día de
// arriba del diario (V19-M2-B): lee el almacén `diaryTop`, así que al bajar el
// diario se repintan los dos pisos que cambian, no la pantalla entera.
export const DiaryTopFloor = (
  props: Omit<React.ComponentProps<typeof FloorRow>, 'marked'>,
): React.JSX.Element => {
  const top = useIsDiaryTop(props.dayKey);
  return <FloorRow {...props} marked={top && !props.selected} />;
};

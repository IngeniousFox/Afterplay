// Lo que está mal en un campo, dicho debajo de él en rojo (el mismo aviso que
// «“Finished / left” can’t be before “Started”»). Va FUERA de las filas
// alineadas por abajo (items-end), para no subir el campo respecto a su vecino.
// El campo lo enlaza con aria-describedby y lleva aria-invalid.
export const FieldProblem = ({
  id,
  problem,
}: {
  id: string;
  problem: string | null;
}): React.JSX.Element | null =>
  problem === null ? null : (
    <p id={id} role="alert" className="-mt-1 text-[12px] text-destructive">
      {problem}
    </p>
  );

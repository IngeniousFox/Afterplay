// La línea callada bajo el Status de Edit. Hay dos sitios para el estado con
// reglas distintas: el botón de estado de la ficha APUNTA algo que acaba de
// pasar (un evento nuevo, con su fecha de hoy); este desplegable CORRIGE lo que
// quedó mal apuntado. Sin decirlo, parecen el mismo control.
export const StatusCorrectsNote = (): React.JSX.Element => (
  <p data-status-corrects className="-mt-1.5 text-micro text-muted-foreground">
    This corrects the record. To log a change that just happened, use the status button on the
    game&apos;s page.
  </p>
);

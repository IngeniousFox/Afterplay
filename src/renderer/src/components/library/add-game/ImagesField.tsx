import { ChevronDown, ImageUp } from 'lucide-react';
import { useId, useState } from 'react';
import { expandClass } from '../../../lib/styles';
import { CoverThumb } from './CoverThumb';
import { parseSteamGridDbId } from './fieldChecks';
import { fieldLabelClass, textInputClass, textInputFocusClass } from './styles';
import type { CoverPickerTarget } from './CoverPicker';

type ImagesFieldProps = {
  coverUrl: string | null;
  heroUrl: string | null;
  onPick: (target: CoverPickerTarget) => void;
  // Editable a mano, TAL CUAL se escribe — vacío = el backend/CoverPicker lo
  // resuelven por nombre+año, como siempre. Quien lo usa lo comprueba con
  // parseSteamGridDbId antes de guardar; aquí se dice qué está mal (ALT-20).
  steamGridDbId: string;
  onSteamGridDbIdChange: (text: string) => void;
};

// Lo que hace pulsar la imagen, dicho SIEMPRE (ALT-16): una franja al pie de
// la miniatura, no un velo que solo salía al pasar el ratón — regla de la casa,
// nada existe solo al pasar el ratón. El ratón encima la oscurece un poco más.
const ImageActionLabel = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <span className="absolute inset-x-0 bottom-0 bg-inset/70 px-1 py-1 text-center text-micro font-semibold text-bone transition-colors duration-150 group-hover:bg-inset/85">
    {children}
  </span>
);

// Preview + disparador del CoverPicker (SPEC 4.6) — carátula vertical y hero
// horizontal, cada una con su propio "Change" siempre a la vista, más el id
// de SteamGridDB debajo (si el auto-match falla o se quiere forzar uno
// concreto, cambiarlo aquí hace que "Change cover/hero" busque fotos de ESE
// id). Puramente presentacional: quien lo usa (AddGameModal, ChangeCoverModal)
// decide de dónde sale cada valor.
export const ImagesField = ({
  coverUrl,
  heroUrl,
  onPick,
  steamGridDbId,
  onSteamGridDbIdChange,
}: ImagesFieldProps): React.JSX.Element => {
  // SIEMPRE plegado al abrir, tenga id o no: es un escape para cuando el
  // auto-match por nombre+año falla, no algo que se toque a diario. Un juego
  // ya añadido casi siempre trae id resuelto, así que abrirlo por tener valor
  // significaba en la práctica no plegarlo nunca en "Change cover". Y no se
  // esconde nada: con el grupo cerrado, la propia cabecera enseña el id.
  const [idOpen, setIdOpen] = useState(false);
  const parsedId = parseSteamGridDbId(steamGridDbId);
  const idProblem = parsedId.ok ? null : parsedId.problem;
  const idProblemId = useId();

  return (
    <div>
      <div className={fieldLabelClass}>Cover & hero image</div>
      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={() => onPick('cover')}
          // El nombre dice QUÉ cambia: «Change» a secas se confundía con el
          // «Change» del juego elegido, justo encima.
          aria-label="Change cover"
          className="group relative h-24 w-17.5 flex-none overflow-hidden rounded-lg border border-input bg-muted transition-colors duration-150 hover:border-primary/45"
        >
          <CoverThumb
            url={coverUrl}
            type="covers"
            alt=""
            className="h-full w-full scale-100 object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <ImageActionLabel>Change</ImageActionLabel>
        </button>

        <button
          type="button"
          onClick={() => onPick('hero')}
          aria-label={heroUrl ? 'Change hero image' : 'Choose hero image'}
          className="group relative h-24 flex-1 overflow-hidden rounded-lg border border-input bg-muted transition-colors duration-150 hover:border-primary/45"
        >
          {heroUrl ? (
            <CoverThumb
              url={heroUrl}
              type="heroes"
              alt=""
              className="h-full w-full scale-100 object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-1.5 text-muted-foreground">
              <ImageUp size={16} />
              <span className="text-micro">No hero image</span>
            </div>
          )}
          <ImageActionLabel>{heroUrl ? 'Change' : 'Choose hero'}</ImageActionLabel>
        </button>
      </div>

      <div className="mt-2.5">
        {/* Mismo lenguaje de grupo plegable que las cabeceras de la columna de
            biblioteca: chevron que gira, etiqueta y nada más. */}
        <button
          type="button"
          onClick={() => setIdOpen((current) => !current)}
          className="flex items-center gap-1.5 text-micro font-semibold text-muted-foreground transition-colors duration-150 select-none hover:text-foreground"
        >
          <ChevronDown
            size={12}
            className="transition-transform duration-150"
            style={idOpen ? undefined : { transform: 'rotate(-90deg)' }}
          />
          <span>SteamGridDB ID</span>
          {/* Con el grupo cerrado y un id puesto, el valor se ve igualmente —
              si no, parecería que no hay nada configurado ahí debajo. */}
          {!idOpen && steamGridDbId.trim() !== '' && (
            <span className="font-medium tracking-normal text-foreground">
              {steamGridDbId.trim()}
            </span>
          )}
        </button>

        {idOpen && (
          <div className={`mt-1.75 ${expandClass}`}>
            <div className={fieldLabelClass}>
              <span className="font-medium tracking-normal normal-case">
                Optional — overrides the automatic match by name and year.
              </span>
            </div>
            {/* Texto y no type="number": el navegador dejaba escribir «2.5»,
                «-3» o «1e3» sin decir nada; aquí se ve lo escrito y por qué no
                vale, como en el campo de Steam App ID. */}
            <input
              value={steamGridDbId}
              inputMode="numeric"
              placeholder="e.g. 5219 — from steamgriddb.com/game/5219"
              aria-label="SteamGridDB game ID"
              aria-invalid={idProblem !== null || undefined}
              aria-describedby={idProblem !== null ? idProblemId : undefined}
              onChange={(event) => onSteamGridDbIdChange(event.target.value)}
              className={`${textInputClass} ${textInputFocusClass} tabular-nums aria-invalid:border-destructive`}
            />
          </div>
        )}
        {/* Fuera del grupo plegable: con el grupo cerrado, el aviso sigue a la
            vista (y el guardado sigue apagado por él). */}
        {idProblem !== null && (
          <p id={idProblemId} role="alert" className="mt-1.5 text-[12px] text-destructive">
            {idProblem}
          </p>
        )}
      </div>
    </div>
  );
};

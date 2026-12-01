import { ChevronDown, ImageUp } from 'lucide-react';
import { useId, useState } from 'react';
import { expandClass } from '../../../lib/styles';
import { cn } from '../../../lib/utils';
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

// Lo que hace pulsar la imagen, dicho SIEMPRE (ALT-16): nada existe solo al
// pasar el ratón. DEBAJO de la miniatura y no encima (ALT-32): como franja al
// pie tapaba la cuarta parte inferior de la carátula, justo donde va el título
// dibujado. Se lee como un control (borde, icono y letra de cuerpo pequeño), y
// dice QUÉ cambia: «Change» a secas se confundía con el «Change game» del
// juego elegido, justo encima. El ratón encima lo aclara.
const ImageActionLabel = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <span
    className={cn(
      'mx-auto inline-flex min-h-7 items-center justify-center gap-1.5 rounded-sm border border-line-strong bg-inset/40 px-2.5 py-1',
      'text-[12.5px] leading-tight font-semibold text-bone transition-colors duration-150',
      'group-hover:border-line-hover group-hover:bg-raised',
    )}
  >
    <ImageUp aria-hidden size={13} className="flex-none text-dust" />
    {children}
  </span>
);

// El marco de la miniatura: el botón entero es miniatura + etiqueta debajo.
const thumbFrameClass =
  'relative block h-24 overflow-hidden rounded-lg border border-input bg-muted transition-colors duration-150 group-hover:border-primary/45';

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
  const [idOpenChosen, setIdOpen] = useState(false);
  const parsedId = parseSteamGridDbId(steamGridDbId);
  const idProblem = parsedId.ok ? null : parsedId.problem;
  const idProblemId = useId();
  // Con un id que no vale, el campo se abre solo: el aviso apaga el guardado y
  // hay que poder corregirlo o vaciarlo sin buscar dónde (PLN-H13).
  const idOpen = idOpenChosen || idProblem !== null;

  return (
    <div>
      <div className={fieldLabelClass}>Cover & hero image</div>
      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={() => onPick('cover')}
          className="group flex w-30 flex-none flex-col items-center gap-1.5 rounded-lg"
        >
          {/* La carátula conserva su ancho de siempre; el botón se ensancha
              para que «Change cover» quepa en una línea a su tamaño real. */}
          <span className={cn(thumbFrameClass, 'w-17.5')}>
            <CoverThumb
              url={coverUrl}
              type="covers"
              alt=""
              className="h-full w-full scale-100 object-cover transition-transform duration-300 group-hover:scale-105"
            />
          </span>
          <ImageActionLabel>Change cover</ImageActionLabel>
        </button>

        <button
          type="button"
          onClick={() => onPick('hero')}
          className="group flex min-w-0 flex-1 flex-col gap-1.5 rounded-lg"
        >
          <span className={thumbFrameClass}>
            {heroUrl ? (
              // La hero entera, a su proporción (unas 3:1): en una franja más
              // ancha que ella, object-cover le cortaba arriba y abajo y del
              // logo quedaba la mitad. Bandas oscuras a los lados, nada cortado.
              <CoverThumb
                url={heroUrl}
                type="heroes"
                alt=""
                className="h-full w-full scale-100 bg-inset object-contain transition-transform duration-300 group-hover:scale-105"
              />
            ) : (
              <span className="flex h-full flex-col items-center justify-center gap-1.5 text-muted-foreground">
                <ImageUp size={16} />
                <span className="text-micro">No hero image</span>
              </span>
            )}
          </span>
          <ImageActionLabel>{heroUrl ? 'Change hero image' : 'Choose hero image'}</ImageActionLabel>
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
            <div className="flex items-center gap-2">
              <input
                value={steamGridDbId}
                inputMode="numeric"
                placeholder="e.g. 5219 — from steamgriddb.com/game/5219"
                aria-label="SteamGridDB game ID"
                aria-invalid={idProblem !== null || undefined}
                aria-describedby={idProblem !== null ? idProblemId : undefined}
                onChange={(event) => onSteamGridDbIdChange(event.target.value)}
                className={`${textInputClass} ${textInputFocusClass} min-w-0 flex-1 tabular-nums aria-invalid:border-destructive`}
              />
              {/* Quitarlo vuelve al emparejado automático por nombre y año. */}
              {steamGridDbId.trim() !== '' && (
                <button
                  type="button"
                  onClick={() => onSteamGridDbIdChange('')}
                  className="flex-none rounded-sm px-2 py-1.5 text-micro font-semibold text-muted-foreground transition-colors duration-150 hover:text-foreground"
                >
                  Clear
                </button>
              )}
            </div>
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

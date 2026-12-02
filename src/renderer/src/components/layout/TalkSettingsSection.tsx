import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import {
  TALK_API_MODELS,
  TALK_LOCAL_MODELS,
  type TalkApiModel,
  type TalkEngine,
} from '../../../../shared/companion';
import { useTalkSettings } from '../../hooks/settings';
import { useCheckTalkAgain, useSetTalkSettings, useTalkStatus } from '../../hooks/talk';
import { buttonSize, focusRing, secondaryButtonClass, textLinkClass } from '../shell/controls';
import { SegmentedControl } from '../ui/segmented-control';
import { Switch } from '../ui/switch';
import { SettingsCard, SettingsRow } from './SettingsCard';
import { engineBadge, engineFallbackLine, localClaudeLine } from '../talk/words';

// AJUSTES → TALK (fase 3, maqueta «Entry», mitad derecha): el interruptor, con
// una frase honrada de lo que hace y lo que sale del PC; qué Claude habla, con
// su estado de verdad; el modelo del motor de API; y «Check again», que vuelve
// a buscar el Claude Code de este PC sin la caché de un minuto.

const MODEL_LABELS: Record<TalkApiModel, string> = {
  'claude-opus-5-5': 'Opus 5.5',
  'claude-fable-5-2': 'Fable 5.2',
  'claude-sonnet-5-5': 'Sonnet 5.5',
};

const MODEL_NOTES: Record<TalkApiModel, string> = {
  'claude-opus-5-5': 'Claude Opus 5.5: the default.',
  'claude-fable-5-2': 'Claude Fable 5.2: the most capable, and the most expensive per message.',
  'claude-sonnet-5-5': 'Claude Sonnet 5.5: about half the price of Opus.',
};

const EngineCard = ({
  engine,
  current,
  title,
  children,
  onChoose,
  chooseLabel,
  ready,
}: {
  engine: TalkEngine;
  current: TalkEngine;
  title: string;
  children: React.ReactNode;
  onChoose: () => void;
  chooseLabel: string;
  /** Si puede contestar ya (Claude Code encontrado, o la clave puesta). */
  ready: boolean;
}): React.JSX.Element => {
  const inUse = engine === current;
  return (
    <div
      data-engine={engine}
      className={cn(
        'flex min-w-0 flex-[1_1_320px] flex-col gap-2 rounded-md border px-4.5 py-4',
        inUse ? 'border-phosphor bg-selected' : 'border-line-strong bg-panel',
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h4 className="m-0 text-lead font-semibold text-bone">{title}</h4>
        {/* TLK-H19: «In use» solo si de verdad puede contestar; elegido sin poder, lo dice. */}
        {inUse && (
          <span data-engine-state className="text-small font-semibold text-phosphor">
            {engineBadge(ready)}
          </span>
        )}
      </div>
      {children}
      {!inUse && (
        <button
          type="button"
          onClick={onChoose}
          className={cn(secondaryButtonClass, buttonSize.md, 'mt-1 h-11 self-start')}
        >
          {chooseLabel}
        </button>
      )}
    </div>
  );
};

export const TalkSettingsSection = (): React.JSX.Element => {
  const { data: settings } = useTalkSettings();
  const setSettings = useSetTalkSettings();
  const { data: status } = useTalkStatus();
  const checkAgain = useCheckTalkAgain();
  const enabled = settings?.enabled === true;
  const chosen = settings?.engine ?? 'local-claude';
  // REC-H12: la tarjeta marcada es la del motor que contesta de verdad; si no
  // es el elegido (el elegido no está y el otro sí), se dice por qué.
  const engine = status?.engineInUse ?? chosen;
  const fallback = engineFallbackLine(chosen, engine);
  const model = settings?.apiModel ?? 'claude-opus-5-5';
  const localModel = settings?.localModel ?? 'default';
  // De serie, encendida: solo un `false` guardado la apaga.
  const webSearch = settings?.webSearch !== false;
  const actions = settings?.actions !== false;
  const local = localClaudeLine(status?.localClaude ?? null);

  return (
    <div data-testid="talk-settings" className="flex max-w-[1100px] flex-col gap-5">
      <SettingsCard title="Talk" flush>
        <SettingsRow
          labelId="settings-talk-enabled"
          label="Talk about games with Claude"
          description="Adds a Talk tab where Claude looks things up in your library before it answers and keeps notes about you. Nothing leaves this PC until you send a message; then that message, its notes and the parts of your library it looks up go to Anthropic, through your own API key or the Claude Code you signed in to on this PC."
          control={
            <Switch
              checked={enabled}
              onCheckedChange={(next) => setSettings.mutate({ enabled: next })}
              aria-labelledby="settings-talk-enabled"
            />
          }
        />
        <div className="border-t border-line px-5 py-3.5 text-small text-dust">
          Talks stay on this PC. Its notes and its calls sync to your other PCs, like the rest of
          your library.
        </div>
      </SettingsCard>

      {enabled && (
        <SettingsCard
          title="Which Claude does the talking"
          description="Same notes either way."
          action={
            <button
              type="button"
              onClick={() => checkAgain.mutate()}
              disabled={checkAgain.isPending}
              className={cn(secondaryButtonClass, buttonSize.md)}
            >
              {checkAgain.isPending ? 'Checking…' : 'Check again'}
            </button>
          }
        >
          {fallback && (
            <p data-engine-fallback className="m-0 mb-3 text-body text-phosphor">
              {fallback}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <EngineCard
              engine="local-claude"
              current={engine}
              title="With the Claude Code on this PC"
              chooseLabel="Use the Claude on this PC"
              onChoose={() => setSettings.mutate({ engine: 'local-claude' })}
              ready={status?.localClaude?.state === 'found'}
            >
              <p className="m-0 text-body text-soft">
                On your Claude subscription. Afterplay starts the Claude Code you installed and
                signed in to yourself, with only Afterplay&apos;s library tools (and the web, if you
                let it below). It never sees your login.
              </p>
              <p
                data-local-claude={status?.localClaude?.state ?? 'unknown'}
                className={cn(
                  'm-0 text-body',
                  local.tone === 'ok' ? 'text-success' : 'text-phosphor',
                )}
              >
                {local.text}
                {local.command && (
                  <>
                    {' '}
                    <code className="rounded-xs bg-inset px-1.5 py-0.5 text-bone">
                      {local.command}
                    </code>
                  </>
                )}
              </p>
              <div className="mt-1 flex flex-col gap-1.5">
                <span className="text-small font-semibold text-bone">Model</span>
                <SegmentedControl
                  aria-label="Model for Claude Code"
                  value={localModel}
                  options={TALK_LOCAL_MODELS.map((value) => ({
                    value,
                    label: value === 'default' ? 'Claude Code’s choice' : MODEL_LABELS[value],
                  }))}
                  onChange={(next) => setSettings.mutate({ localModel: next })}
                  className="self-start"
                />
                <span data-local-model-note className="text-small text-dust">
                  {localModel === 'default'
                    ? 'Whatever model your Claude Code is set to. '
                    : `Claude ${MODEL_LABELS[localModel]}, on your Claude subscription. `}
                  Which models you can use depends on your Claude plan.
                </span>
              </div>
            </EngineCard>

            <EngineCard
              engine="api-key"
              current={engine}
              title="Here, with your Anthropic API key"
              chooseLabel="Use the API key"
              onChoose={() => setSettings.mutate({ engine: 'api-key' })}
              ready={status?.apiKeyPresent === true}
            >
              <p className="m-0 text-body text-soft">
                You pay Anthropic per message, with the key Afterplay already uses for recaps.
              </p>
              <p
                data-api-key={status?.apiKeyPresent ? 'present' : 'missing'}
                className={cn(
                  'm-0 text-body',
                  status?.apiKeyPresent ? 'text-success' : 'text-phosphor',
                )}
              >
                {status?.apiKeyPresent ? 'API key set.' : 'No API key yet. '}
                {!status?.apiKeyPresent && (
                  <Link
                    to="/settings/integrations"
                    className={cn(textLinkClass, 'text-body', focusRing)}
                  >
                    Add it in Integrations
                  </Link>
                )}
              </p>
              <div className="mt-1 flex flex-col gap-1.5">
                <span id="settings-talk-model" className="text-small font-semibold text-bone">
                  Model
                </span>
                <SegmentedControl
                  aria-label="Model for the API key"
                  value={model}
                  options={TALK_API_MODELS.map((value) => ({ value, label: MODEL_LABELS[value] }))}
                  onChange={(next) => setSettings.mutate({ apiModel: next })}
                  className="self-start"
                />
                <span className="text-small text-dust">{MODEL_NOTES[model]}</span>
              </div>
            </EngineCard>
          </div>
        </SettingsCard>
      )}

      {enabled && (
        <SettingsCard title="The web" flush>
          <SettingsRow
            labelId="settings-talk-web"
            label="Let it look things up on the web"
            description={
              <>
                It can search the web and open the pages it finds, for facts Afterplay doesn&apos;t
                have, like how long a game and its DLC take. What leaves this PC is what it searches
                for and the addresses it opens, through Anthropic; it is told never to put your
                notes or your library in them.
                {engine === 'api-key' && webSearch && (
                  <span data-web-billing>
                    {' '}
                    With your API key, Anthropic bills each web search on top of the tokens, and the
                    pages it reads count as tokens.
                  </span>
                )}
              </>
            }
            control={
              <Switch
                checked={webSearch}
                onCheckedChange={(next) => setSettings.mutate({ webSearch: next })}
                aria-labelledby="settings-talk-web"
              />
            }
          />
        </SettingsCard>
      )}

      {enabled && (
        <SettingsCard title="In Afterplay" flush>
          <SettingsRow
            labelId="settings-talk-actions"
            label="Let it do things in Afterplay"
            description="It can add games to your Plan, pin them and add to your notes. Everything it does can be undone."
            control={
              <Switch
                checked={actions}
                onCheckedChange={(next) => setSettings.mutate({ actions: next })}
                aria-labelledby="settings-talk-actions"
              />
            }
          />
        </SettingsCard>
      )}
    </div>
  );
};

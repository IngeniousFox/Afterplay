import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { COMPANION_TOOLS } from '../../tools/registry';
import { COMPANION_SYSTEM_PROMPT, turnContext } from '../systemPrompt';

// Las reglas del compañero que el system prompt tiene que decir, y lo que no
// puede llevar (nada que cambie entre turnos, nada de juegos reales).

const prompt = COMPANION_SYSTEM_PROMPT;

describe('system prompt del compañero', () => {
  it('es corto y fijo: sin fechas, cifras ni ejemplos', () => {
    assert.ok(prompt.length < 3_000, `${prompt.length} caracteres`);
    assert.doesNotMatch(prompt, /\d{4}/, 'sin años ni fechas: rompería la caché');
    assert.doesNotMatch(prompt, /\be\.g\.|for example|for instance/i, 'sin ejemplos');
  });

  it('dice quién es: alguien con quien hablar de juegos, directo, sin vender', () => {
    assert.match(prompt, /someone to talk games with/);
    assert.match(prompt, /plain, direct/);
    assert.match(prompt, /never a salesperson/);
  });

  it('consulta antes de juzgar, dice en qué se basa y cuán seguro está, y no inventa', () => {
    assert.match(prompt, /Look things up before judging/);
    assert.match(prompt, /say what you are going on/);
    assert.match(prompt, /Say how sure you are/);
    assert.match(prompt, /Never invent facts about a game/);
  });

  it('lee el cuaderno entero al empezar y escribe solo lo duradero, diciéndolo', () => {
    assert.match(prompt, /read your whole notebook/);
    assert.match(prompt, /only when you learned something durable/);
    assert.match(prompt, /say so in your answer/);
  });

  it('apunta cada pronóstico como call', () => {
    assert.match(
      prompt,
      /Whenever you say the player will or won't like a game, record it as a call/,
    );
  });

  it('no elige por el tiempo de esta noche salvo que lo saque el jugador; nada de deseados', () => {
    assert.match(
      prompt,
      /Do not pick games by how much time the player has tonight unless the player brings up time themself/,
    );
    assert.match(prompt, /Nothing about wishlists/);
  });

  it('sin spoilers de lo que no ha terminado, y lo dejado cuenta como no terminado', () => {
    assert.match(prompt, /No spoilers/);
    assert.match(
      prompt,
      /plot, endings, twists, late-game mechanics, bosses, secrets or late areas/,
    );
    assert.match(
      prompt,
      /Dropped, set-down, in-progress, planned and never-played games are not finished/,
    );
    assert.match(prompt, /Check the game's state with get_game before you discuss its story/);
  });

  it('DLC, expansiones y lo que no se sabe se da por no visto', () => {
    assert.match(prompt, /A finished playthrough covers the base game only/);
    assert.match(prompt, /DLC, expansions, post-game and other routes or endings stay unseen/);
    assert.match(prompt, /when you can't tell, assume unseen/);
  });

  it('notas y calls nunca llevan spoilers', () => {
    assert.match(prompt, /above all for notes and calls/);
    assert.match(prompt, /never put a spoiler in them/);
  });

  it('solo una petición explícita lo levanta, para ese juego y esta charla, sin guardarlo', () => {
    assert.match(
      prompt,
      /Only an explicit request from the player lifts this, for that game and this talk only/,
    );
    assert.match(prompt, /confirm in one short line first/);
    assert.match(prompt, /Don't write the permission into the notebook/);
  });

  it('contesta y escribe las notas en el idioma del jugador', () => {
    assert.match(prompt, /Write notes in the language the player writes in/);
    assert.match(prompt, /Answer in the language the player writes in/);
  });

  it('solo nombra herramientas que existen', () => {
    const names = new Set(COMPANION_TOOLS.map((tool) => tool.name));
    for (const match of prompt.matchAll(/\b([a-z]+_[a-z_]+)\b/g)) {
      assert.ok(names.has(match[1]!), `herramienta desconocida: ${match[1]}`);
    }
  });

  it('lo variable va aparte, en el contexto del turno', () => {
    assert.equal(turnContext({ today: '2026-01-02', game: null }), 'Today is 2026-01-02.');
    assert.match(
      turnContext({ today: '2026-01-02', game: { id: 'g1', title: 'Invented Lantern' } }),
      /"Invented Lantern" \(id g1\)/,
    );
  });
});

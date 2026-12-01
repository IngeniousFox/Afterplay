import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { decideNavigation } from '../navigationPolicy';

// Una ventana de la app solo carga la app; las páginas web van fuera y lo
// demás no va a ninguna parte (BIB-H16).

const INSTALLED = [
  'file:///C:/Program%20Files/Afterplay/resources/app.asar/out/renderer/index.html',
];
const DEV = [...INSTALLED, 'http://localhost:5173'];

describe('decideNavigation', () => {
  it('deja cargar el index.html de la app, con cualquier ruta en el hash', () => {
    assert.equal(decideNavigation(INSTALLED[0], INSTALLED), 'allow');
    assert.equal(decideNavigation(`${INSTALLED[0]}#/game/42`, INSTALLED), 'allow');
    assert.equal(decideNavigation(`${INSTALLED[0]}?x=1#/overlay`, INSTALLED), 'allow');
    // Windows no distingue mayúsculas en la ruta.
    assert.equal(
      decideNavigation(INSTALLED[0].toUpperCase().replace('FILE:', 'file:'), INSTALLED),
      'allow',
    );
  });

  it('en desarrollo deja todo el origen del servidor de Vite', () => {
    assert.equal(decideNavigation('http://localhost:5173/#/library', DEV), 'allow');
    assert.equal(decideNavigation('http://localhost:5174/', DEV), 'external');
  });

  it('un enlace web de una nota sale al navegador del sistema', () => {
    assert.equal(decideNavigation('https://example.com/', INSTALLED), 'external');
    assert.equal(decideNavigation('http://example.com/page?q=1', INSTALLED), 'external');
    // Instalada, localhost no es la app.
    assert.equal(decideNavigation('http://localhost:5173/', INSTALLED), 'external');
  });

  it('otro fichero del disco no se carga ni se abre', () => {
    assert.equal(decideNavigation('file:///C:/Windows/System32/calc.exe', INSTALLED), 'block');
    assert.equal(
      decideNavigation(
        'file:///C:/Program%20Files/Afterplay/resources/app.asar/out/renderer/other.html',
        INSTALLED,
      ),
      'block',
    );
  });

  it('bloquea los esquemas que no son web y la basura', () => {
    for (const url of [
      'javascript:alert(1)',
      'data:text/html,<p>hi</p>',
      'ms-msdt:/id PCWDiagnostic',
      'steam://run/440',
      'mailto:someone@example.com',
      'https://user:pass@example.com',
      'not a url',
      '',
    ]) {
      assert.equal(decideNavigation(url, DEV), 'block', url);
    }
  });

  it('sin lista de la app (ventana abierta con window.open) nada es "allow"', () => {
    assert.equal(decideNavigation(INSTALLED[0], []), 'block');
    assert.equal(decideNavigation('https://example.com', []), 'external');
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { groupTotalHours } from '../lib/sessionGroups';

// Los tests corren con tsx desde la raíz, que compila el JSX con la
// transformación clásica (`React.createElement`): React tiene que ser global
// antes de cargar el componente.
(globalThis as { React?: typeof React }).React = React;
const { LoadingView } = await import('../components/States');
const { createElement } = React;

// Dos hallazgos de la prueba de sync (§27) en la web: el total de un grupo de
// Sessions no puede depender de la página (SYN-H1), y sin red una pantalla que
// no había cargado no puede quedarse en «Reading…» para siempre (SYN-H8).

describe('Sessions: el total de un grupo (SYN-H1)', () => {
  const page = {
    label: 'Today',
    sessions: [{ durationSec: 3600 }, { durationSec: 1800 }, { durationSec: null }],
  };

  it('es el del grupo entero que manda el hub, no la suma de las filas de la página', () => {
    const totals = [{ label: 'Today', totalSec: 9540 }];
    assert.equal(groupTotalHours(page, totals), 9540 / 3600);
  });

  it('sin total del hub para esa etiqueta, suma las filas visibles', () => {
    assert.equal(groupTotalHours(page, [{ label: 'Yesterday', totalSec: 60 }]), 1.5);
  });
});

describe('Carga sin red (SYN-H8)', () => {
  const render = (online: boolean): string =>
    renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(LoadingView, { label: 'Reading your library', rows: 2, online }),
      ),
    );

  it('con red, el spinner con su frase', () => {
    const html = render(true);
    assert.match(html, /Reading your library/);
    assert.doesNotMatch(html, /No connection/);
  });

  it('sin red, dice que no hay conexión y ofrece reintentar en vez de seguir «cargando»', () => {
    const html = render(false);
    assert.doesNotMatch(html, /Reading your library/);
    assert.match(html, /No connection/);
    assert.match(html, /Try again/);
  });
});

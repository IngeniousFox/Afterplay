import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BRAND_WORDMARK,
  BRAND_WORDMARK_TRACKING,
  BRAND_WORDMARK_WEIGHT,
} from '../../shared/branding';
import { buildSplashHtml, CABINET, SPLASH_WINDOW_LOOK } from './splashHtml';

const ICON = 'data:image/png;base64,iVBORw0KGgo=';

describe('startup branding', () => {
  it('keeps the icon separate from the live TV wordmark', () => {
    const html = buildSplashHtml(ICON);
    assert.ok(html.includes(`src="${ICON}" alt=""`));
    assert.ok(html.includes(`<h1 class="title">${BRAND_WORDMARK}</h1>`));
    assert.ok(html.includes('<title>Afterplay</title>'));
    assert.ok(html.includes('role="status" aria-label="Loading Afterplay"'));
  });

  it('uses the Fósforo cabinet, phosphor accent and the wordmark spacing', () => {
    const html = buildSplashHtml(ICON);
    for (const value of [
      '#101416',
      '#e9e4d8',
      '#ffb347',
      'Bahnschrift',
      BRAND_WORDMARK_TRACKING,
      `font-weight: ${BRAND_WORDMARK_WEIGHT}`,
    ])
      assert.ok(html.includes(value), value);
    // Nothing of the 1.x green is left.
    assert.doesNotMatch(html, /#2fdc7e|47,220,126/i);
  });

  it('INS-H2: the window is born hidden with the card colour, never white', () => {
    assert.equal(SPLASH_WINDOW_LOOK.show, false);
    assert.equal(SPLASH_WINDOW_LOOK.backgroundColor, CABINET);
    assert.ok(buildSplashHtml(ICON).includes(`background-color: ${CABINET}`));
  });

  it('is self-contained, never delays startup and supports reduced motion', () => {
    const html = buildSplashHtml(ICON);
    assert.ok(html.includes("default-src 'none'; img-src data:"));
    assert.ok(html.includes('@media (prefers-reduced-motion: reduce)'));
    assert.ok(html.includes('.logo, .title, .line, .dot { animation: none; }'));
    assert.ok(html.includes('1000ms cubic-bezier(.22,1,.36,1) both'));
    assert.doesNotMatch(html, /<script|file:\/\/|https?:\/\/|setTimeout/);
  });

  it('rejects external images and markup injection', () => {
    for (const source of [
      '',
      'file:///icon.png',
      'https://example.com/icon.png',
      'data:image/svg+xml;base64,PHN2Zz4=',
      `${ICON}" onerror="alert(1)`,
    ])
      assert.throws(() => buildSplashHtml(source), /embedded PNG/);
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isOpenableExternally, schemeOf } from '../externalUrl';

// Lo que se le da a shell.openExternal: solo páginas web, sin credenciales.

describe('isOpenableExternally', () => {
  it('deja pasar http y https', () => {
    assert.equal(isOpenableExternally('http://example.com/page'), true);
    assert.equal(isOpenableExternally('https://example.com/a?b=c#d'), true);
  });

  it('acepta el esquema en mayúsculas (URL lo normaliza)', () => {
    assert.equal(isOpenableExternally('HTTPS://example.com'), true);
    assert.equal(isOpenableExternally('HtTp://example.com'), true);
  });

  it('rechaza esquemas que no son web', () => {
    assert.equal(isOpenableExternally('file:///C:/Windows/System32/calc.exe'), false);
    assert.equal(isOpenableExternally('javascript:alert(1)'), false);
    assert.equal(isOpenableExternally('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isOpenableExternally('ms-msdt:/id PCWDiagnostic'), false);
    assert.equal(isOpenableExternally('steam://run/440'), false);
    assert.equal(isOpenableExternally('mailto:someone@example.com'), false);
  });

  it('rechaza URLs con credenciales', () => {
    assert.equal(isOpenableExternally('https://user:pass@example.com'), false);
    assert.equal(isOpenableExternally('https://user@example.com'), false);
  });

  it('rechaza basura y la cadena vacía', () => {
    assert.equal(isOpenableExternally(''), false);
    assert.equal(isOpenableExternally('not a url'), false);
    assert.equal(isOpenableExternally('//example.com'), false);
    assert.equal(isOpenableExternally('http://'), false);
  });
});

describe('schemeOf', () => {
  it('da solo el esquema, nunca la URL', () => {
    assert.equal(schemeOf('file:///C:/secreto.txt'), 'file:');
    assert.equal(schemeOf('garbage'), '(no válida)');
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEV_LAN_OPT_IN,
  devModeRefusal,
  isLoopbackAddress,
  isLoopbackRequest,
} from '../src/devGuard';

// SYN-H4: un hub en modo desarrollo daba códigos de emparejado y la lista de
// dispositivos a cualquiera de la red, sin sesión. Ahora solo atiende a la
// propia máquina, salvo DANGEROUSLY_OPEN_DEV_MODE_TO_LAN=1.

const DEV = { ENVIRONMENT: 'development' };

const req = (url: string, clientIp?: string): Request =>
  new Request(url, clientIp === undefined ? {} : { headers: { 'cf-connecting-ip': clientIp } });

describe('modo desarrollo: solo la propia máquina', () => {
  it('reconoce las direcciones de bucle local y nada más', () => {
    for (const ip of ['127.0.0.1', '127.1.2.3', '::1', '::ffff:127.0.0.1', ' 127.0.0.1 ']) {
      assert.equal(isLoopbackAddress(ip), true, ip);
    }
    for (const ip of ['192.168.1.31', '10.0.0.1', '0.0.0.0', '128.0.0.1', '::', 'localhost', '']) {
      assert.equal(isLoopbackAddress(ip), false, ip);
    }
  });

  it('una petición local pasa; desde la red, sin dirección de cliente o con otro nombre, no', () => {
    assert.equal(isLoopbackRequest(req('http://localhost:8787/api/v2/me', '127.0.0.1')), true);
    assert.equal(isLoopbackRequest(req('http://127.0.0.1:8787/sync/v1/status', '::1')), true);
    assert.equal(isLoopbackRequest(req('http://[::1]:8787/api/v2/me', '::1')), true);
    assert.equal(
      isLoopbackRequest(req('http://192.168.1.20:8787/api/v2/me', '192.168.1.31')),
      false,
    );
    assert.equal(isLoopbackRequest(req('http://localhost:8787/api/v2/me', '192.168.1.31')), false);
    assert.equal(isLoopbackRequest(req('http://192.168.1.20:8787/api/v2/me', '127.0.0.1')), false);
    assert.equal(isLoopbackRequest(req('http://localhost:8787/api/v2/me')), false);
  });

  it('en modo desarrollo, lo que no es local recibe un 403 en inglés que dice cómo abrirlo', async () => {
    const lan = req('http://192.168.1.20:8787/api/v2/devices/enroll-code', '192.168.1.31');
    const refusal = devModeRefusal(lan, DEV);
    assert.ok(refusal);
    assert.equal(refusal.status, 403);
    const body = (await refusal.json()) as { error: string; message: string };
    assert.equal(body.error, 'forbidden');
    assert.match(body.message, /development mode/);
    assert.match(body.message, new RegExp(`${DEV_LAN_OPT_IN}=1`));

    assert.equal(devModeRefusal(req('http://localhost:8787/api/v2/me', '127.0.0.1'), DEV), null);
  });

  it('la variable abre la red local solo con el valor exacto 1', () => {
    const lan = req('http://192.168.1.20:8787/api/v2/devices', '192.168.1.31');
    assert.equal(devModeRefusal(lan, { ...DEV, DANGEROUSLY_OPEN_DEV_MODE_TO_LAN: '1' }), null);
    for (const value of ['true', 'yes', '0', '']) {
      assert.ok(devModeRefusal(lan, { ...DEV, DANGEROUSLY_OPEN_DEV_MODE_TO_LAN: value }), value);
    }
  });

  it('fuera del modo desarrollo no cambia nada (lo protege Access o el token del dispositivo)', () => {
    const internet = req('https://hub.example.workers.dev/api/v2/devices', '203.0.113.9');
    assert.equal(devModeRefusal(internet, {}), null);
    assert.equal(devModeRefusal(internet, { ENVIRONMENT: 'production' }), null);
  });

  it('un hub DESPLEGADO que acabara en modo desarrollo por error no atiende a nadie de internet', () => {
    // En Cloudflare el borde pone CF-Connecting-IP con la dirección real.
    const internet = req('https://hub.example.workers.dev/api/v2/devices', '203.0.113.9');
    assert.ok(devModeRefusal(internet, DEV));
  });
});

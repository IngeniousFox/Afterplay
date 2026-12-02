import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEV_LAN_OPT_IN,
  devModeRefusal,
  isLoopbackAddress,
  isLoopbackRequest,
} from '../src/devGuard';
import { handleWorkerRequest } from '../src/entry';
import { HOST, makeWorld, statusPath } from './helpers';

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

// La comprobación desde fuera que faltaba (seguimiento de SYN-H4): la puerta
// ENTERA del Worker (`handleWorkerRequest`, lo que hace su `fetch`), con un
// backend de prueba. Desde la red local: 403 sin la variable, y con ella lo de
// siempre (401 sin credenciales, 200 con la sesión del anfitrión).
describe('la puerta del Worker en modo desarrollo, desde otra máquina', () => {
  const LAN_HOST = 'http://192.168.1.20:8787';
  const fromLan = (path: string, headers: Record<string, string> = {}): Request =>
    new Request(`${LAN_HOST}${path}`, {
      headers: { 'cf-connecting-ip': '192.168.1.31', ...headers },
    });

  it('sin DANGEROUSLY_OPEN_DEV_MODE_TO_LAN=1, un CF-Connecting-IP de la red recibe 403 y no toca nada', async () => {
    const world = makeWorld();
    let built = 0;
    const backend = (): typeof world.backend => {
      built += 1;
      return world.backend;
    };
    for (const path of [statusPath, '/api/v2/devices', '/api/v2/devices/enroll-code']) {
      const response = await handleWorkerRequest(
        fromLan(path, { 'x-test-email': HOST }),
        DEV,
        backend,
      );
      assert.equal(response.status, 403, path);
      assert.equal(((await response.json()) as { error: string }).error, 'forbidden');
    }
    assert.equal(built, 0, 'ni siquiera se construye el backend');
    assert.deepEqual(world.touched, []);
  });

  it('con la variable a 1, lo de siempre: 401 sin credenciales y 200 con la sesión', async () => {
    const world = makeWorld();
    const open = { ...DEV, DANGEROUSLY_OPEN_DEV_MODE_TO_LAN: '1' };
    const backend = (): typeof world.backend => world.backend;
    const noToken = await handleWorkerRequest(fromLan(statusPath), open, backend);
    assert.equal(noToken.status, 401);
    const noSession = await handleWorkerRequest(fromLan('/api/v2/devices'), open, backend);
    assert.equal(noSession.status, 401);
    const host = await handleWorkerRequest(
      fromLan('/api/v2/devices', { 'x-test-email': HOST }),
      open,
      backend,
    );
    assert.equal(host.status, 200);
  });

  it('desde la propia máquina, sin la variable, también lo de siempre', async () => {
    const world = makeWorld();
    const local = new Request(`http://127.0.0.1:8787${statusPath}`, {
      headers: { 'cf-connecting-ip': '127.0.0.1' },
    });
    const response = await handleWorkerRequest(local, DEV, () => world.backend);
    assert.equal(response.status, 401);
  });
});

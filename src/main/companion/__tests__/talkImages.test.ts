import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  TALK_IMAGE_MAX_EDGE,
  TALK_IMAGE_MAX_PATCHES,
  TALK_IMAGE_PATCH,
  talkImageTarget,
} from '../../../shared/companion';
import {
  checkImage,
  deleteImages,
  imagePath,
  readImageBase64,
  saveImage,
  sniffImage,
  sweepOrphanImages,
} from '../talkImages';
import { jpegHeader, makePng } from './pngFixture';
import { TALK_SETTINGS_DEFAULTS } from '../../../shared/companion';
import { openQueryDb, type QueryFixture } from '../../db/v2/queries/common/__tests__/fixtures';
import { createScriptedEngine } from '../engine/scriptedEngine';
import { createTalkService, type TalkService } from '../service';

// QUÉ BLINDA: las imágenes de Talk en disco (entrega 3). Se reconoce el tipo y
// el tamaño por los bytes (no por lo que diga quien llama); lo que no cabe en
// lo que procesa la API se rechaza; el tamaño al que se reduce respeta el
// lado largo y los parches; los ficheros se guardan con un nombre que no sale
// de su carpeta, se leen, se borran y los huérfanos viejos se barren.

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'afterplay-talk-images-test-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const patches = (w: number, h: number): number =>
  Math.ceil(w / TALK_IMAGE_PATCH) * Math.ceil(h / TALK_IMAGE_PATCH);

describe('el tamaño al que se manda', () => {
  it('lo que ya cabe se queda igual', () => {
    assert.deepEqual(talkImageTarget(1000, 1000), { width: 1000, height: 1000 });
    assert.deepEqual(talkImageTarget(1920, 1080), { width: 1920, height: 1080 });
  });

  it('lo grande baja a lo que procesa la API, sin deformarse', () => {
    for (const [w, h] of [
      [3840, 2160],
      [2000, 1500],
      [8000, 300],
      [300, 8000],
      [4000, 4000],
    ] as const) {
      const out = talkImageTarget(w, h);
      assert.ok(Math.max(out.width, out.height) <= TALK_IMAGE_MAX_EDGE, `${w}×${h}`);
      assert.ok(patches(out.width, out.height) <= TALK_IMAGE_MAX_PATCHES, `${w}×${h}`);
      assert.ok(Math.abs(out.width / out.height / (w / h) - 1) < 0.02, `${w}×${h} proporción`);
      // Y no se queda corto de más: lo que cabe, igual; lo reducido, casi en el límite.
      if (out.width === w && out.height === h) continue;
      assert.ok(
        patches(out.width, out.height) > TALK_IMAGE_MAX_PATCHES * 0.9 ||
          Math.max(out.width, out.height) > TALK_IMAGE_MAX_EDGE * 0.97,
        `${w}×${h} aprovecha`,
      );
    }
    // Lo que dice la guía de visión: 2000×1500 no se reduce; una captura 4K, sí.
    assert.deepEqual(talkImageTarget(2000, 1500), { width: 2000, height: 1500 });
    const uhd = talkImageTarget(3840, 2160);
    assert.ok(uhd.width <= 2576 && uhd.width >= 2500, JSON.stringify(uhd));
  });
});

describe('qué es una imagen', () => {
  it('reconoce PNG, JPEG, GIF y WebP por su cabecera', () => {
    assert.deepEqual(sniffImage(makePng(40, 30)), {
      mediaType: 'image/png',
      width: 40,
      height: 30,
    });
    assert.deepEqual(sniffImage(jpegHeader(640, 480)), {
      mediaType: 'image/jpeg',
      width: 640,
      height: 480,
    });
    const gif = Buffer.from('GIF89a\x10\x00\x08\x00\x00\x00\x00', 'latin1');
    assert.deepEqual(sniffImage(gif), { mediaType: 'image/gif', width: 16, height: 8 });
    const webp = Buffer.alloc(32);
    webp.write('RIFF', 0, 'ascii');
    webp.write('WEBP', 8, 'ascii');
    webp.write('VP8X', 12, 'ascii');
    webp.writeUIntLE(99, 24, 3);
    webp.writeUIntLE(49, 27, 3);
    assert.deepEqual(sniffImage(webp), { mediaType: 'image/webp', width: 100, height: 50 });
  });

  it('lo demás no lo es, diga lo que diga su nombre', () => {
    assert.equal(sniffImage(Buffer.from('%PDF-1.7 not a picture')), null);
    assert.equal(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')), null);
    assert.equal(sniffImage(new Uint8Array()), null);
    assert.deepEqual(checkImage(Buffer.from('hello')), { ok: false, reason: 'not_image' });
  });

  it('una imagen mayor de lo que procesa la API se rechaza (el renderer la manda ya reducida)', () => {
    assert.deepEqual(checkImage(makePng(TALK_IMAGE_MAX_EDGE + 1, 10)), {
      ok: false,
      reason: 'too_many_pixels',
    });
    assert.deepEqual(checkImage(makePng(2500, 2500)), { ok: false, reason: 'too_many_pixels' });
    assert.equal(checkImage(makePng(2576, 100)).ok, true);
  });
});

describe('en disco', () => {
  it('guarda, lee y borra; el nombre no sale de la carpeta', () => {
    const bytes = makePng(12, 8);
    const saved = saveImage(dir, bytes);
    assert.ok(typeof saved !== 'string');
    assert.equal(saved.mediaType, 'image/png');
    assert.equal(saved.width, 12);
    assert.equal(saved.bytes, bytes.byteLength);
    assert.match(saved.fileName, /^[0-9a-f-]{36}\.png$/);
    assert.equal(readImageBase64(dir, saved), Buffer.from(bytes).toString('base64'));
    assert.equal(imagePath(dir, { fileName: '../escape.png' }), null);
    assert.equal(imagePath(dir, { fileName: 'C:\\Windows\\x.png' }), null);
    deleteImages(dir, [saved]);
    assert.equal(existsSync(join(dir, saved.fileName)), false);
    assert.equal(readImageBase64(dir, saved), null, 'sin fichero, nada');
    assert.equal(saveImage(dir, Buffer.from('nope')), 'not_image');
  });

  it('barre los huérfanos viejos y deja los de un mensaje y los recientes', () => {
    const kept = saveImage(dir, makePng(4, 4));
    const orphanOld = saveImage(dir, makePng(4, 4));
    const orphanNew = saveImage(dir, makePng(4, 4));
    assert.ok(typeof kept !== 'string' && typeof orphanOld !== 'string');
    assert.ok(typeof orphanNew !== 'string');
    const now = Date.now();
    const old = (now - 3 * 24 * 60 * 60 * 1000) / 1000;
    utimesSync(join(dir, orphanOld.fileName), old, old);
    utimesSync(join(dir, kept.fileName), old, old);
    writeFileSync(join(dir, 'notes.txt'), 'not ours');
    assert.equal(sweepOrphanImages(dir, new Set([kept.fileName]), now), 1);
    assert.deepEqual(
      readdirSync(dir).sort(),
      [kept.fileName, orphanNew.fileName, 'notes.txt'].sort(),
    );
    assert.equal(sweepOrphanImages(join(dir, 'missing'), new Set(), now), 0);
  });
});

describe('en una charla', () => {
  let fx: QueryFixture;
  beforeEach(() => {
    fx = openQueryDb();
  });
  afterEach(() => fx.close());

  const talkService = (): TalkService => {
    const engine = createScriptedEngine(
      'api-key',
      () => fx.ctx,
      () => ({ turns: [[{ describeImages: true }]] }),
      () => 0,
    );
    return createTalkService({
      ctx: () => fx.ctx,
      settings: () => ({ ...TALK_SETTINGS_DEFAULTS, enabled: true, engine: 'api-key' }),
      emit: () => {},
      apiKeyPresent: () => true,
      localClaude: async () => ({ state: 'missing' }),
      images: { dir: () => dir, src: (path) => path },
      engines: { 'api-key': engine, 'local-claude': engine },
    });
  };

  it('el motor las recibe; quitar una pendiente y borrar la charla borran sus ficheros', async () => {
    const talk = talkService();
    const first = talk.addImage(makePng(10, 6));
    const second = talk.addImage(makePng(4, 4));
    const dropped = talk.addImage(makePng(3, 3));
    assert.ok(first.ok && second.ok && dropped.ok);
    assert.equal(talk.discardImage(dropped.image.id), true);
    assert.equal(existsSync(join(dir, dropped.image.fileName)), false);
    assert.equal(talk.discardImage(dropped.image.id), false);

    const started = talk.startTurn({
      conversationId: null,
      text: 'Two pictures',
      imageIds: [first.image.id, second.image.id],
    });
    assert.ok(started.ok);
    await talk.idle(started.conversationId);
    const detail = talk.getConversation(started.conversationId);
    assert.ok(detail && 'messages' in detail);
    assert.deepEqual(
      detail.messages[0]!.attachments?.map((image) => image.id),
      [first.image.id, second.image.id],
    );
    assert.match(detail.messages[1]!.text, /I can see 2 pictures \(10×6, 4×4\), 2 readable/);
    // Ya mandadas: no se pueden volver a usar como pendientes.
    const again = talk.startTurn({
      conversationId: started.conversationId,
      text: 'again',
      imageIds: [first.image.id],
    });
    assert.equal(again.ok ? null : again.reason, 'image_missing');
    // El barrido no toca lo que es de un mensaje.
    assert.equal(talk.sweepImages(Date.now() + 10 * 24 * 60 * 60 * 1000), 0);

    assert.equal(talk.deleteConversation(started.conversationId), true);
    assert.equal(existsSync(join(dir, first.image.fileName)), false);
    assert.equal(existsSync(join(dir, second.image.fileName)), false);
  });

  it('TLK-H12: un fichero que ya no está llega marcado, no como una imagen rota', async () => {
    const talk = talkService();
    const kept = talk.addImage(makePng(10, 6));
    const gone = talk.addImage(makePng(4, 4));
    assert.ok(kept.ok && gone.ok);
    assert.equal(kept.image.missing, undefined);
    const started = talk.startTurn({
      conversationId: null,
      text: 'Two pictures',
      imageIds: [kept.image.id, gone.image.id],
    });
    assert.ok(started.ok);
    await talk.idle(started.conversationId);
    rmSync(join(dir, gone.image.fileName));
    const detail = talk.getConversation(started.conversationId);
    assert.ok(detail && 'messages' in detail);
    assert.deepEqual(
      detail.messages[0]!.attachments?.map((image) => image.missing ?? false),
      [false, true],
    );
  });
});

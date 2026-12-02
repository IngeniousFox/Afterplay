import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CredentialsValues } from '../../../shared/types';
import {
  destinationChanged,
  effectiveAddressingMode,
  planStorageSave,
  storageFieldsProblem,
  storageIncompleteProblem,
  storageTargetFrom,
} from '../storageConfig';

const r2 = {
  r2AccountId: 'account123',
  r2Bucket: 'afterplay',
  r2AccessKeyId: 'key',
  r2SecretAccessKey: 'secret',
};

describe('local cloud save destinations', () => {
  it('keeps the existing Cloudflare endpoint, region, bucket and addressing', () => {
    const target = storageTargetFrom('cloudflare', r2);
    assert.equal(target?.endpoint, 'https://account123.r2.cloudflarestorage.com');
    assert.equal(target?.region, 'auto');
    assert.equal(target?.bucket, 'afterplay');
    assert.equal(target?.forcePathStyle, false);
  });

  it('detects a bucket or server change but ignores key rotation', () => {
    const current = storageTargetFrom('cloudflare', r2);
    const rotated = storageTargetFrom('cloudflare', { ...r2, r2SecretAccessKey: 'new-secret' });
    const bucket = storageTargetFrom('cloudflare', { ...r2, r2Bucket: 'new-bucket' });
    const server = storageTargetFrom('cloudflare', { ...r2, r2AccountId: 'other-account' });
    assert.equal(destinationChanged(current, rotated), false);
    assert.equal(destinationChanged(current, bucket), true);
    assert.equal(destinationChanged(current, server), true);
  });

  it('normalizes S3 endpoints and uses path style by default', () => {
    const target = storageTargetFrom('s3', {
      s3Endpoint: 'https://s3.example.com/',
      s3Region: 'us-east-1',
      s3Bucket: 'afterplay',
      s3AccessKeyId: 'key',
      s3SecretAccessKey: 'secret',
    });
    assert.equal(target?.endpoint, 'https://s3.example.com');
    assert.equal(target?.forcePathStyle, true);
    assert.equal(target?.identity, JSON.stringify(['s3', 'https://s3.example.com', 'afterplay']));
  });

  it('reads an addressing mode written with capitals (PAR-15)', () => {
    const target = storageTargetFrom('s3', {
      s3Endpoint: 'https://s3.example.com',
      s3Region: 'us-east-1',
      s3Bucket: 'afterplay',
      s3AccessKeyId: 'key',
      s3SecretAccessKey: 'secret',
      s3AddressingMode: 'Virtual',
    });
    assert.equal(target?.forcePathStyle, false);
  });

  it('rejects S3 endpoints with a path or embedded credentials', () => {
    const base = {
      s3Region: 'us-east-1',
      s3Bucket: 'afterplay',
      s3AccessKeyId: 'key',
      s3SecretAccessKey: 'secret',
    };
    assert.throws(() => storageTargetFrom('s3', { ...base, s3Endpoint: 'https://host/path' }));
    assert.throws(() => storageTargetFrom('s3', { ...base, s3Endpoint: 'https://user:pw@host' }));
  });
});

// CLV-H1 / CLV-H6: the one validation of the storage keys, shared by the
// form and both imports.
const none: CredentialsValues = {
  twitchClientId: null,
  twitchClientSecret: null,
  steamGridDbApiKey: null,
  databaseUrl: null,
  databaseAuthToken: null,
  r2AccountId: null,
  r2Bucket: null,
  r2AccessKeyId: null,
  r2SecretAccessKey: null,
  s3Endpoint: null,
  s3Region: null,
  s3Bucket: null,
  s3AccessKeyId: null,
  s3SecretAccessKey: null,
  s3AddressingMode: null,
  anthropicApiKey: null,
  steamApiKey: null,
  steamUserId64: null,
  raUsername: null,
  raApiKey: null,
};

describe('the storage keys validation', () => {
  it('finds a wrong endpoint or addressing even in an incomplete destination', () => {
    assert.match(
      storageFieldsProblem('s3', { s3Endpoint: 'https://h/x' }) ?? '',
      /without a path or query/,
    );
    assert.match(
      storageFieldsProblem('s3', { s3AddressingMode: 'sideways' }) ?? '',
      /path.*virtual/,
    );
    assert.equal(storageFieldsProblem('s3', { s3AddressingMode: 'Path' }), null);
    assert.match(
      storageFieldsProblem('cloudflare', { r2AccountId: 'abc/def' }) ?? '',
      /account ID/,
    );
    assert.equal(storageFieldsProblem('cloudflare', { r2AccountId: 'a1b2c3' }), null);
  });

  it('names the missing fields the way the form shows them', () => {
    assert.equal(
      storageIncompleteProblem('cloudflare', { r2AccountId: 'a1', r2Bucket: 'b' }),
      'Fill in Access key ID and Secret access key to use Cloudflare R2.',
    );
    assert.equal(storageIncompleteProblem('cloudflare', r2), null);
  });

  it('a half-filled R2 refuses only the storage keys; the rest are saved (CLV-H6)', () => {
    const input: CredentialsValues = {
      ...none,
      r2AccountId: 'account123',
      r2Bucket: 'half',
      twitchClientId: 'igdb-id',
      steamApiKey: 'steam-key',
    };
    const plan = planStorageSave(input, none, 'cloudflare', 's3');
    assert.equal(plan.changed, true);
    assert.equal(plan.problem, 'Fill in Access key ID and Secret access key to use Cloudflare R2.');
    assert.equal(plan.withoutStorage.twitchClientId, 'igdb-id');
    assert.equal(plan.withoutStorage.steamApiKey, 'steam-key');
    assert.equal(plan.withoutStorage.r2AccountId, null);
    assert.equal(plan.withoutStorage.r2Bucket, null);
  });

  it('unchanged storage keys are not judged again', () => {
    const current: CredentialsValues = { ...none, s3Endpoint: 'https://old/legacy-path' };
    const plan = planStorageSave(
      { ...current, anthropicApiKey: 'k' },
      current,
      'cloudflare',
      'cloudflare',
    );
    assert.deepEqual([plan.changed, plan.problem], [false, null]);
  });

  it('a wrong endpoint typed in the form is refused with its reason', () => {
    const plan = planStorageSave(
      { ...none, s3Endpoint: 'ftp://s3.invalid' },
      none,
      'cloudflare',
      'cloudflare',
    );
    assert.match(plan.problem ?? '', /HTTP\(S\) server URL/);
  });

  it('exports the addressing actually used: path once there is an endpoint (CLV-H8)', () => {
    assert.equal(effectiveAddressingMode({ s3Endpoint: 'https://s3.example.com' }), 'path');
    assert.equal(effectiveAddressingMode({ s3AddressingMode: 'Virtual' }), 'virtual');
    assert.equal(effectiveAddressingMode({}), null);
  });
});

import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { launchAfterplay } from './fixtures';
import type { CredentialsValues } from '../src/shared/types';

// Ajustes es una página (Fósforo): el engranaje de la barra superior es un
// enlace a /settings y las claves viven en la sección Integrations.
const openIntegrations = async (page: Page): Promise<Locator> => {
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  const settings = page.getByTestId('settings-page');
  await expect(settings).toBeVisible();
  await settings.getByRole('link', { name: 'Integrations', exact: true }).click();
  await expect(settings.getByRole('heading', { name: 'Integrations' })).toBeVisible();
  return settings;
};

const buckets = new Map<string, Map<string, Buffer>>();
const readBody = async (request: IncomingMessage): Promise<Buffer> => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
};
const respond = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const [, bucket, ...pieces] = decodeURIComponent(url.pathname).split('/');
  const key = pieces.join('/');
  const objects = buckets.get(bucket);
  if (!objects) {
    response.writeHead(404);
    response.end();
    return;
  }
  if (request.method === 'GET' && url.searchParams.get('list-type') === '2') {
    response.writeHead(200, { 'content-type': 'application/xml' });
    response.end(
      `<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Name>${bucket}</Name><IsTruncated>false</IsTruncated>${[...objects].map(([name, body]) => `<Contents><Key>${name}</Key><Size>${body.length}</Size></Contents>`).join('')}</ListBucketResult>`,
    );
    return;
  }
  if (request.method === 'GET') {
    const body = objects.get(key);
    if (!body) {
      response.writeHead(404);
      response.end();
      return;
    }
    response.writeHead(200, {
      'content-length': body.length,
      'content-type': 'application/octet-stream',
    });
    response.end(body);
    return;
  }
  if (request.method === 'PUT') {
    objects.set(key, await readBody(request));
    response.writeHead(200, { etag: '"test"' });
    response.end();
    return;
  }
  response.writeHead(405);
  response.end();
};

const server = createServer((request, response) => {
  void respond(request, response).catch((error) => {
    response.writeHead(500);
    response.end(String(error));
  });
});
let endpoint: string;
test.beforeAll(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

const fakeCredentials = (bucket: string): Partial<CredentialsValues> => ({
  r2AccountId: null,
  r2Bucket: null,
  r2AccessKeyId: null,
  r2SecretAccessKey: null,
  s3Endpoint: endpoint,
  s3Region: 'us-east-1',
  s3Bucket: bucket,
  s3AccessKeyId: 'test-key',
  s3SecretAccessKey: 'test-secret',
  s3AddressingMode: 'path',
});

test('existing Cloudflare credentials remain selected and unchanged', async () => {
  const {
    app,
    window: page,
    sandbox,
  } = await launchAfterplay({
    credentials: {
      r2AccountId: 'existing-account',
      r2Bucket: 'existing-bucket',
      r2AccessKeyId: 'existing-key',
      r2SecretAccessKey: 'existing-secret',
    },
  });
  try {
    const current = await page.evaluate(async () => ({
      provider: await globalThis.api.settings.getSaveStorageProvider(),
      credentials: await globalThis.api.settings.getCredentials(),
    }));
    expect(current.provider).toBe('cloudflare');
    expect(current.credentials.r2AccountId).toBe('existing-account');
    expect(current.credentials.r2Bucket).toBe('existing-bucket');
    expect(current.credentials.r2AccessKeyId).toBe('existing-key');
    expect(current.credentials.r2SecretAccessKey).toBe('existing-secret');

    const dialog = await openIntegrations(page);
    await expect(dialog.getByRole('button', { name: /Cloud saves.*Cloudflare R2/ })).toHaveCount(1);
    await expect(dialog.getByRole('radio', { name: 'S3 compatible', exact: true })).toHaveCount(0);
    await dialog.getByRole('button', { name: /Cloud saves/ }).click();
    await expect(dialog.getByRole('radio', { name: 'Cloudflare R2', exact: true })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(dialog.getByText('Account ID', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Endpoint URL', { exact: true })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Anthropic' }).click();
    await dialog.locator('input').fill('unrelated-setting');
    await dialog.getByRole('button', { name: 'Save keys' }).click();
    await expect(dialog.getByText('Saved — applied immediately, no restart needed.')).toBeVisible();
    const saved = await page.evaluate(async () => ({
      provider: await globalThis.api.settings.getSaveStorageProvider(),
      credentials: await globalThis.api.settings.getCredentials(),
    }));
    expect(saved.provider).toBe('cloudflare');
    expect(saved.credentials.r2AccountId).toBe('existing-account');
    expect(saved.credentials.r2Bucket).toBe('existing-bucket');
    expect(saved.credentials.r2AccessKeyId).toBe('existing-key');
    expect(saved.credentials.r2SecretAccessKey).toBe('existing-secret');
  } finally {
    await app.close();
    sandbox.cleanup();
  }
});

test('a new installation can choose S3 without a migration', async () => {
  buckets.clear();
  buckets.set('new', new Map());
  const {
    app,
    window: page,
    sandbox,
  } = await launchAfterplay({
    credentials: fakeCredentials('new'),
  });
  try {
    const dialog = await openIntegrations(page);
    await dialog.getByRole('button', { name: /Cloud saves/ }).click();
    await dialog.getByRole('radio', { name: 'S3 compatible', exact: true }).click();
    await expect(dialog.getByText('Endpoint URL', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Account ID', { exact: true })).toHaveCount(0);
    await expect(dialog.locator('select')).toHaveCount(0);
    const addressing = dialog.getByRole('combobox', { name: 'Addressing' });
    await expect(addressing).toContainText('Path style');
    await addressing.click();
    await expect(page.getByRole('option', { name: 'Virtual host style' })).toBeVisible();
    await page.getByRole('option', { name: 'Virtual host style' }).click();
    await expect(addressing).toContainText('Virtual host style');
    await dialog.getByRole('button', { name: 'Save keys' }).click();
    await expect(dialog.getByText('Saved — applied immediately, no restart needed.')).toBeVisible();
    await expect(dialog.getByText('Move cloud saves to the new destination?')).toHaveCount(0);
    await expect(
      dialog.getByRole('button', { name: /Cloud saves.*S3 compatible.*Configured/ }),
    ).toBeVisible();
    expect(await page.evaluate(() => globalThis.api.settings.getSaveStorageProvider())).toBe('s3');
    expect(
      (await page.evaluate(() => globalThis.api.settings.getCredentials())).s3AddressingMode,
    ).toBe('virtual');
  } finally {
    await app.close();
    sandbox.cleanup();
  }
});

test('changing an S3 bucket offers migration and activates it only after verified copy', async () => {
  buckets.clear();
  buckets.set('old', new Map([['machines/a.json', Buffer.from('{"machineId":"a"}')]]));
  buckets.set('new', new Map());
  const {
    app,
    window: page,
    sandbox,
  } = await launchAfterplay({
    saveStorageProvider: 's3',
    credentials: fakeCredentials('old'),
  });
  try {
    const dialog = await openIntegrations(page);
    await dialog.getByRole('button', { name: /Cloud saves/ }).click();
    await dialog
      .getByText('Bucket', { exact: true })
      .last()
      .locator('..')
      .locator('input')
      .fill('new');
    await dialog.getByRole('button', { name: 'Save keys' }).click();
    await expect(dialog.getByText('Move cloud saves to the new destination?')).toBeVisible();

    const before = await page.evaluate(async () => ({
      provider: await globalThis.api.settings.getSaveStorageProvider(),
      bucket: (await globalThis.api.settings.getCredentials()).s3Bucket,
    }));
    expect(before).toEqual({ provider: 's3', bucket: 'old' });
    expect(buckets.get('new')?.size).toBe(0);

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    expect((await page.evaluate(() => globalThis.api.settings.getCredentials())).s3Bucket).toBe(
      'old',
    );
    await dialog.getByRole('button', { name: 'Save keys' }).click();
    await expect(dialog.getByText('Move cloud saves to the new destination?')).toBeVisible();

    await dialog.getByRole('button', { name: 'Migrate backups and switch' }).click();
    await expect(dialog.getByText('Saved — applied immediately, no restart needed.')).toBeVisible();
    const after = await page.evaluate(async () => ({
      provider: await globalThis.api.settings.getSaveStorageProvider(),
      bucket: (await globalThis.api.settings.getCredentials()).s3Bucket,
    }));
    expect(after).toEqual({ provider: 's3', bucket: 'new' });
    assert.deepEqual(
      buckets.get('new')?.get('machines/a.json'),
      buckets.get('old')?.get('machines/a.json'),
    );
  } finally {
    await app.close();
    sandbox.cleanup();
  }
});

test('a conflicting object keeps the old bucket active and leaves both copies untouched', async () => {
  buckets.clear();
  buckets.set('old', new Map([['saves/1/a.zip', Buffer.from('original')]]));
  buckets.set('new', new Map([['saves/1/a.zip', Buffer.from('different')]]));
  const {
    app,
    window: page,
    sandbox,
  } = await launchAfterplay({
    saveStorageProvider: 's3',
    credentials: fakeCredentials('old'),
  });
  try {
    const dialog = await openIntegrations(page);
    await dialog.getByRole('button', { name: /Cloud saves/ }).click();
    await dialog
      .getByText('Bucket', { exact: true })
      .last()
      .locator('..')
      .locator('input')
      .fill('new');
    await dialog.getByRole('button', { name: 'Save keys' }).click();
    await dialog.getByRole('button', { name: 'Migrate backups and switch' }).click();
    // CLV-H6: the destination is refused next to its group; the rest saved.
    await expect(dialog.getByText(/Not saved.*different data/i)).toBeVisible();

    const saved = await page.evaluate(async () => ({
      provider: await globalThis.api.settings.getSaveStorageProvider(),
      bucket: (await globalThis.api.settings.getCredentials()).s3Bucket,
    }));
    expect(saved).toEqual({ provider: 's3', bucket: 'old' });
    assert.equal(buckets.get('old')?.get('saves/1/a.zip')?.toString(), 'original');
    assert.equal(buckets.get('new')?.get('saves/1/a.zip')?.toString(), 'different');
  } finally {
    await app.close();
    sandbox.cleanup();
  }
});

// CLV-H6, CLV-H4, CLV-H3: a half-filled destination is refused on its own,
// with its reason next to it and no IPC wrapping; every other key is saved.
// Invented values.
test('a half-filled R2 destination is refused alone; the other keys are saved', async () => {
  buckets.clear();
  buckets.set('current', new Map());
  const {
    app,
    window: page,
    sandbox,
  } = await launchAfterplay({
    saveStorageProvider: 's3',
    credentials: fakeCredentials('current'),
  });
  try {
    const dialog = await openIntegrations(page);
    await dialog.getByRole('button', { name: /Cloud saves/ }).click();
    // CLV-H3: the HTTP warning has no leftover product name.
    await expect(
      dialog.getByText('HTTP sends backup data without transport encryption. Use HTTPS.'),
    ).toBeVisible();
    await expect(dialog.getByText(/Plexy/)).toHaveCount(0);
    await dialog.getByRole('radio', { name: 'Cloudflare R2', exact: true }).click();
    await dialog
      .getByText('Account ID', { exact: true })
      .locator('..')
      .locator('input')
      .fill('a1b2c3');
    await dialog
      .getByText('Bucket', { exact: true })
      .first()
      .locator('..')
      .locator('input')
      .fill('half');
    await dialog.getByRole('button', { name: 'Anthropic' }).click();
    await dialog.locator('input').fill('e2e-anthropic-half-r2');
    await dialog.getByRole('button', { name: 'Save keys' }).click();

    await expect(
      dialog.getByText(
        'Not saved — Fill in Access key ID and Secret access key to use Cloudflare R2.',
      ),
    ).toBeVisible();
    await expect(dialog.getByText(/Saved every key except Cloud saves/)).toBeVisible();
    await expect(dialog.getByText(/Error invoking remote method/)).toHaveCount(0);
    const saved = await page.evaluate(async () => ({
      provider: await globalThis.api.settings.getSaveStorageProvider(),
      credentials: await globalThis.api.settings.getCredentials(),
    }));
    expect(saved.provider).toBe('s3');
    expect(saved.credentials.anthropicApiKey).toBe('e2e-anthropic-half-r2');
    expect(saved.credentials.r2AccountId).toBeNull();
    expect(saved.credentials.s3Bucket).toBe('current');
  } finally {
    await app.close();
    sandbox.cleanup();
  }
});

// CLV-H5: «Configured» means saved; reachability is asked for, once.
test('the destination reads «Not checked yet» until Check now, then the honest answer', async () => {
  buckets.clear();
  buckets.set('there', new Map());
  const {
    app,
    window: page,
    sandbox,
  } = await launchAfterplay({
    saveStorageProvider: 's3',
    credentials: fakeCredentials('there'),
  });
  try {
    const dialog = await openIntegrations(page);
    // V19-8: the same words for every key: «Saved, not checked yet», then «Working».
    const badge = dialog.locator('[data-key-badge="storage"]');
    await expect(badge).toHaveText('Saved, not checked yet');
    await dialog.getByRole('button', { name: /Cloud saves/ }).click();
    const check = dialog.locator('[data-storage-check]');
    await expect(check).toContainText('Saved, not checked yet');
    await check.getByRole('button', { name: 'Check now' }).click();
    await expect(check).toContainText('Reachable');
    await expect(badge).toHaveText('Working');

    // The bucket goes away on the server: the reason, in a sentence.
    buckets.delete('there');
    const result = await page.evaluate(() => globalThis.api.settings.checkStorage());
    expect(result).toEqual({
      reachable: false,
      message: "The server answered, but that bucket doesn't exist there. Check the bucket name.",
    });
  } finally {
    await app.close();
    sandbox.cleanup();
  }
});

// V19-8: «Ready» promised more than was known. A saved key never tried reads
// «Saved, not checked yet»; «Check now» is offered only where one free request
// can try it — never for Anthropic, whose key is tried by the features that use
// it. Invented keys; nothing is asked of any service here.
test('saved keys never tried read «Saved, not checked yet», and Anthropic has no Check now', async () => {
  const {
    app,
    window: page,
    sandbox,
  } = await launchAfterplay({
    credentials: {
      steamGridDbApiKey: 'invented-sgdb-key',
      anthropicApiKey: 'sk-ant-invented',
      steamApiKey: 'INVENTEDSTEAMKEY',
      raUsername: 'invented-user',
      raApiKey: 'invented-ra-key',
    },
  });
  try {
    const dialog = await openIntegrations(page);
    for (const service of ['sgdb', 'anthropic', 'steam', 'ra']) {
      await expect(dialog.locator(`[data-key-badge="${service}"]`)).toHaveText(
        'Saved, not checked yet',
      );
    }
    await expect(dialog.getByText('Ready', { exact: true })).toHaveCount(0);

    await dialog.getByRole('button', { name: /^Anthropic/ }).click();
    const anthropic = dialog.locator('[data-key-status="anthropic"]');
    await expect(anthropic).toContainText('it is tried the first time Talk');
    await expect(anthropic.getByRole('button', { name: 'Check now' })).toHaveCount(0);

    await dialog.getByRole('button', { name: /^SteamGridDB/ }).click();
    const sgdb = dialog.locator('[data-key-status="sgdb"]');
    await expect(sgdb).toContainText('Saved, not checked yet');
    await expect(sgdb.getByRole('button', { name: 'Check now' })).toBeVisible();
  } finally {
    await app.close();
    sandbox.cleanup();
  }
});

// AJU-H11 / PAR-H11: the bucket inventory survives leaving Settings, says when
// it was read, offers «Read again», and never labels a folder with a bare
// internal number. Invented bucket contents.
test('the bucket inventory stays while the app is open and names folders it can', async () => {
  buckets.clear();
  buckets.set(
    'inventory',
    new Map([
      [
        'saves/104857/0194c2f0-aaaa-7000-8000-0000000000aa/mapping.yaml',
        Buffer.from('name: Saltmarsh Tales\nbackups: []\n'),
      ],
      [
        'saves/104857/0194c2f0-aaaa-7000-8000-0000000000aa/backup-20260101T000000Z.zip',
        Buffer.from('zip-uno'),
      ],
      [
        'saves/999001/0194c2f0-bbbb-7000-8000-0000000000bb/backup-20260102T000000Z.zip',
        Buffer.from('zip-dos'),
      ],
    ]),
  );
  const {
    app,
    window: page,
    sandbox,
  } = await launchAfterplay({
    saveStorageProvider: 's3',
    credentials: fakeCredentials('inventory'),
  });
  try {
    await page.evaluate(() => {
      globalThis.location.hash = '#/settings/saves';
    });
    const settings = page.getByTestId('settings-page');
    // V13-4: the identity card (a new bucket) never says nobody has looked at
    // the bucket next to the inventory read from it.
    const identity = settings.getByTestId('identity-check');
    await expect(identity).toBeVisible();
    await settings.getByRole('button', { name: 'Read the bucket' }).click();
    await expect(settings.getByText('Saltmarsh Tales')).toBeVisible();
    await expect(identity).toContainText('Afterplay has read this bucket');
    await expect(settings.getByText(/hasn't looked at this bucket/)).toHaveCount(0);
    await expect(settings.getByText("A game this PC doesn't know")).toBeVisible();
    await expect(settings.getByTestId('cloud-read-at')).toContainText('Read ');
    await expect(settings.getByText(/104857|999001/)).toHaveCount(0);

    // Leave Settings and come back: the inventory is still there.
    await page.evaluate(() => {
      globalThis.location.hash = '#/';
    });
    await expect(page.getByTestId('settings-page')).toHaveCount(0);
    await page.evaluate(() => {
      globalThis.location.hash = '#/settings/saves';
    });
    await expect(settings.getByText('Saltmarsh Tales')).toBeVisible();
    await expect(settings.getByRole('button', { name: 'Read again' })).toBeVisible();
  } finally {
    await app.close();
    sandbox.cleanup();
  }
});

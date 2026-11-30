import assert from 'node:assert/strict';
import { connect } from 'node:net';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import {
  openQueryDb,
  seedGame,
  type QueryFixture,
} from '../../../db/v2/queries/common/__tests__/fixtures';
import { listCompanionTools } from '../../tools/registry';
import { connectorLaunchSpec } from '../bridge';
import { startCompanionConnector, type CompanionConnector } from '../pipe';
import { CONNECTOR_NAME, createCompanionMcpServer } from '../server';

// El conector MCP local: expone exactamente el registro y nada más. Primero
// en el mismo proceso (memoria); después de punta a punta, con el puente de
// stdio en un proceso aparte hablando con el pipe de la «app».

let fx: QueryFixture;
let enabled: boolean;
beforeEach(() => {
  fx = openQueryDb();
  enabled = true;
});
afterEach(() => fx.close());

type TextResult = { content: { type: string; text: string }[]; isError?: boolean };

const textOf = (result: unknown): string => (result as TextResult).content[0]?.text ?? '';

async function inMemoryClient(): Promise<Client> {
  const server = createCompanionMcpServer({ ctx: () => fx.ctx, isEnabled: () => enabled });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(clientSide);
  return client;
}

describe('conector MCP en el mismo proceso', () => {
  it('lista exactamente las herramientas del registro, con sus esquemas', async () => {
    const client = await inMemoryClient();
    try {
      const { tools } = await client.listTools();
      const expected = listCompanionTools();
      assert.deepEqual(
        tools.map((tool) => tool.name),
        expected.map((tool) => tool.name),
      );
      for (const tool of tools) {
        const own = expected.find((e) => e.name === tool.name);
        assert.equal(tool.description, own?.description);
        assert.deepEqual(tool.inputSchema, own?.inputSchema);
      }
      assert.deepEqual(client.getServerCapabilities()?.resources, undefined);
      assert.deepEqual(client.getServerCapabilities()?.prompts, undefined);
      assert.equal(client.getServerVersion()?.name, CONNECTOR_NAME);
    } finally {
      await client.close();
    }
  });

  it('ejecuta una herramienta del registro y escribe en el cuaderno', async () => {
    const client = await inMemoryClient();
    try {
      const gameId = seedGame(fx.ctx, { title: 'Invented Lantern' });
      const found = await client.callTool({
        name: 'search_library',
        arguments: { query: 'lantern' },
      });
      assert.notEqual((found as TextResult).isError, true);
      assert.equal((JSON.parse(textOf(found)) as { games: { id: string }[] }).games[0]?.id, gameId);
      const added = await client.callTool({
        name: 'add_note',
        arguments: { section: 'pulls_you_in', text: 'Likes lanterns.', origin: 'talk' },
      });
      assert.notEqual((added as TextResult).isError, true);
      const count = fx.local.db.$client
        .prepare('SELECT count(*) AS n FROM notebook_notes')
        .get()?.n;
      assert.equal(count, 1);
    } finally {
      await client.close();
    }
  });

  it('rechaza cualquier otra herramienta y las entradas inválidas', async () => {
    const client = await inMemoryClient();
    try {
      for (const name of ['Bash', 'read_file', 'delete_game', 'mcp__afterplay__search_library']) {
        const result = (await client.callTool({ name, arguments: {} })) as TextResult;
        assert.equal(result.isError, true, name);
        assert.match(result.content[0]?.text ?? '', /unknown_tool/);
      }
      const bad = (await client.callTool({
        name: 'search_library',
        arguments: { limit: 1000 },
      })) as TextResult;
      assert.equal(bad.isError, true);
      assert.match(bad.content[0]?.text ?? '', /invalid_input/);
    } finally {
      await client.close();
    }
  });

  it('las manos: respetan el ajuste en cada llamada y el freno del turno', async () => {
    let actions = true;
    const brake = { count: 0 };
    const server = createCompanionMcpServer({
      ctx: () => fx.ctx,
      isEnabled: () => enabled,
      actionsEnabled: () => actions,
      brake: () => brake,
    });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await server.connect(serverSide);
    const client = new Client({ name: 'test', version: '1.0.0' });
    await client.connect(clientSide);
    try {
      const gameId = seedGame(fx.ctx, { title: 'Invented Lantern' });
      const names = async (): Promise<string[]> =>
        (await client.listTools()).tools.map((tool) => tool.name);
      assert.ok((await names()).includes('add_game_note'));
      const done = (await client.callTool({
        name: 'add_game_note',
        arguments: { gameId, text: 'Up to the bell tower.' },
      })) as TextResult;
      assert.notEqual(done.isError, true);
      assert.equal(brake.count, 1, 'cuenta para el freno del turno');
      assert.match(textOf(done), /"undo|"appended"/);

      actions = false;
      assert.ok(!(await names()).includes('add_game_note'));
      assert.ok((await names()).includes('get_game'));
      const refused = (await client.callTool({
        name: 'add_game_note',
        arguments: { gameId, text: 'Again.' },
      })) as TextResult;
      assert.equal(refused.isError, true);
      assert.match(textOf(refused), /unknown_tool/);
      assert.equal(brake.count, 1);
    } finally {
      await client.close();
    }
  });

  it('con Talk apagado no ofrece nada y no ejecuta nada', async () => {
    const client = await inMemoryClient();
    try {
      enabled = false;
      assert.deepEqual((await client.listTools()).tools, []);
      const result = (await client.callTool({
        name: 'add_note',
        arguments: { section: 'pulls_you_in', text: 'x', origin: 'talk' },
      })) as TextResult;
      assert.equal(result.isError, true);
      assert.equal(
        fx.local.db.$client.prepare('SELECT count(*) AS n FROM notebook_notes').get()?.n,
        0,
      );
    } finally {
      await client.close();
    }
  });
});

describe('conector de punta a punta: puente de stdio y pipe', () => {
  let connector: CompanionConnector;
  beforeEach(async () => {
    connector = await startCompanionConnector({ ctx: () => fx.ctx, isEnabled: () => enabled });
  });
  afterEach(async () => {
    await connector.close();
  });

  it('un proceso aparte llega a las herramientas a través del puente', async () => {
    seedGame(fx.ctx, { title: 'Invented Furnace' });
    // `process.execPath` es node aquí; en la app será el ejecutable de Electron
    // con ELECTRON_RUN_AS_NODE=1 (lo pone el propio `connectorLaunchSpec`).
    const spec = connectorLaunchSpec(connector, process.execPath);
    const transport = new StdioClientTransport({
      command: spec.command,
      args: [...spec.args],
      env: { ...spec.env },
      stderr: 'pipe',
    });
    const client = new Client({ name: 'bridge-test', version: '1.0.0' });
    await client.connect(transport);
    try {
      const { tools } = await client.listTools();
      assert.deepEqual(
        tools.map((tool) => tool.name),
        listCompanionTools().map((tool) => tool.name),
      );
      const result = (await client.callTool({
        name: 'search_library',
        arguments: { query: 'furnace' },
      })) as TextResult;
      assert.notEqual(result.isError, true);
      assert.match(result.content[0]?.text ?? '', /Invented Furnace/);
    } finally {
      await client.close();
    }
  });

  it('sin el secreto la conexión se cierra sin llegar al MCP', async () => {
    const reply = await new Promise<string>((resolve) => {
      let received = '';
      const socket = connect(connector.address, () => {
        socket.write('AFTERPLAY-TALK wrong-token\n');
        socket.write(
          `${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })}\n`,
        );
      });
      socket.on('data', (chunk) => (received += chunk.toString('utf8')));
      socket.on('close', () => resolve(received));
      socket.on('error', () => resolve(received));
    });
    assert.equal(reply, '');
  });

  it('el puente sin configurar no arranca', async () => {
    const { spawnSync } = await import('node:child_process');
    const spec = connectorLaunchSpec(connector, process.execPath);
    const run = spawnSync(spec.command, [...spec.args], { env: {}, encoding: 'utf8' });
    assert.equal(run.status, 2);
    assert.match(run.stderr, /not configured/);
  });
});

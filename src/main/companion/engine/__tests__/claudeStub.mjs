// Un DOBLE del ejecutable de Claude Code para los tests del motor local. No
// habla con ningún modelo: apunta cómo lo lanzaron (argumentos, stdin, el
// directorio de trabajo, la configuración MCP que recibió y si heredó una clave
// de API) y repite, línea a línea, una salida stream-json con la forma que
// documenta https://code.claude.com/docs/en/headless.
//
// El guion llega en el fichero que nombra STUB_SCENARIO:
// { "record": "<fichero>", "lines": [...], "exitCode": 0, "hang": false }
import { readFileSync, writeFileSync } from 'node:fs';

const scenario = JSON.parse(readFileSync(process.env.STUB_SCENARIO, 'utf8'));
const args = process.argv.slice(2);
const mcpIndex = args.indexOf('--mcp-config');
const promptIndex = args.indexOf('--system-prompt-file');

let stdin = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => (stdin += chunk));
process.stdin.on('end', () => {
  writeFileSync(
    scenario.record,
    JSON.stringify({
      args,
      stdin,
      cwd: process.cwd(),
      pid: process.pid,
      inheritedApiKey: process.env.ANTHROPIC_API_KEY !== undefined,
      mcpConfig: mcpIndex === -1 ? null : JSON.parse(readFileSync(args[mcpIndex + 1], 'utf8')),
      systemPrompt: promptIndex === -1 ? null : readFileSync(args[promptIndex + 1], 'utf8'),
    }),
  );
  for (const line of scenario.lines) process.stdout.write(`${JSON.stringify(line)}\n`);
  if (scenario.hang) {
    setInterval(() => {}, 1_000);
    return;
  }
  process.exitCode = scenario.exitCode ?? 0;
});

// Outside MCP client for a Forge app's rovo:mcp tools.
// Usage: node client.mjs <appId> [toolName] [jsonArgs]
// Tokens stay in state-<appId>.json in this folder; they are never printed.
import fs from 'node:fs';
import http from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js';

const [appId, toolName, jsonArgs] = process.argv.slice(2);
const url = new URL(`https://mcp.atlassian.com/forge/${appId}`);
const PORT = 33418;
const redirect = `http://localhost:${PORT}/callback`;
const statePath = new URL(`./state-${appId}.json`, import.meta.url);
const load = () => (fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : {});
const save = (k, v) => { const s = load(); s[k] = v; fs.writeFileSync(statePath, JSON.stringify(s)); };

const provider = {
  get redirectUrl() { return redirect; },
  get clientMetadata() {
    return { client_name: 'Midknight MCP check', redirect_uris: [redirect], grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'], token_endpoint_auth_method: 'none' };
  },
  clientInformation: () => load().client,
  saveClientInformation: (c) => save('client', c),
  tokens: () => load().tokens,
  saveTokens: (t) => save('tokens', t),
  saveCodeVerifier: (v) => save('verifier', v),
  codeVerifier: () => load().verifier,
  redirectToAuthorization: (u) => {
    fs.writeFileSync(new URL('./auth_url.txt', import.meta.url), u.toString());
    console.log('AUTH_URL_WRITTEN');
  },
};

function waitForCode() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, `http://localhost:${PORT}`);
      if (u.pathname !== '/callback') { res.end(); return; }
      const code = u.searchParams.get('code');
      res.end(code ? 'Done. You can close this tab.' : 'No code: ' + (u.searchParams.get('error') || ''));
      srv.close();
      code ? resolve(code) : reject(new Error('no code: ' + u.searchParams.get('error')));
    }).listen(PORT);
    setTimeout(() => { srv.close(); reject(new Error('timeout waiting for consent')); }, 10 * 60 * 1000);
  });
}

async function connect() {
  const client = new Client({ name: 'midknight-mcp-check', version: '0.1.0' });
  const transport = new StreamableHTTPClientTransport(url, { authProvider: provider });
  try {
    await client.connect(transport);
    return client;
  } catch (e) {
    if (!(e instanceof UnauthorizedError)) throw e;
    const code = await waitForCode();
    await transport.finishAuth(code);
    const c2 = new Client({ name: 'midknight-mcp-check', version: '0.1.0' });
    await c2.connect(new StreamableHTTPClientTransport(url, { authProvider: provider }));
    return c2;
  }
}

const client = await connect();
const { tools } = await client.listTools();
console.log('TOOLS', JSON.stringify(tools.map((t) => ({ name: t.name, args: Object.keys(t.inputSchema?.properties || {}) }))));
if (toolName) {
  const r = await client.callTool({ name: toolName, arguments: jsonArgs ? JSON.parse(jsonArgs) : {} });
  console.log('RESULT', JSON.stringify(r).slice(0, 3000));
}
await client.close();
process.exit(0);

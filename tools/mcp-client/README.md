# Outside MCP client check

Calls a Forge app's `rovo:mcp` tools from outside Atlassian, the way a third party AI client does.

1. Site admin: Connected apps, the app, Details, Tools: "Expose tools to MCP-compatible apps", Enable tools.
2. `npm i @modelcontextprotocol/sdk` in this folder, then `node client.mjs <appId> [tool] [jsonArgs]`.
3. On the first run it writes `auth_url.txt`; open it, pick the site, Accept. The client waits on
   `http://localhost:33418/callback`, lists the tools and calls the one named.

Tokens are kept in `state-<appId>.json` next to the script. That file is ignored by git and never printed.

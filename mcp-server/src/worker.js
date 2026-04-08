/**
 * Cloudflare Workers entry point for pg-schema-explorer MCP.
 *
 * Architecture:
 *   - PgSchemaExplorerAgent  Durable Object — one instance per "session".
 *     Each DO instance owns its own pg.Pool, initialised from the Hyperdrive
 *     binding on first request.
 *   - Default export             Worker fetch handler — routes every request
 *     to the singleton DO instance.
 *
 * Required Cloudflare bindings (wrangler.toml):
 *   [[hyperdrive]]          HYPERDRIVE   — Hyperdrive config pointing at Postgres
 *   [durable_objects]       MCP_AGENT    — this class
 *
 * Optional vars / secrets:
 *   PG_SCHEMA, PG_MAX_ROWS, PG_QUERY_TIMEOUT, PG_READ_ONLY,
 *   PG_WRITE_ENABLED, ANTHROPIC_API_KEY
 */

import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';

import { getConfig, setConfig } from './config.js';
import { initPool } from './db/pool.js';
import { buildMcpServer } from './mcp-server.js';

export class PgSchemaExplorerAgent {
    constructor(state, env) {
        this.env = env;
        this._cfg = null;
    }

    // Idempotent — runs once per DO instance lifetime.
    _ensureInit() {
        if (this._cfg !== null) return;
        this._cfg = getConfig(this.env);
        // Update the shared config singleton so all tool modules (safety, query, etc.)
        // pick up values from Worker env bindings instead of process.env defaults.
        setConfig(this.env);
        // Initialise the pg pool with the Hyperdrive connection string.
        initPool(this._cfg);
    }

    async fetch(request) {
        this._ensureInit();

        const { method, url } = request;
        console.log(`[MCP worker] ${method} ${new URL(url).pathname}`);

        // Create a new MCP server + transport per request (stateless mode).
        // The pg pool is reused across requests via the module-level singleton.
        const server = buildMcpServer(this._cfg);
        const transport = new WebStandardStreamableHTTPServerTransport({
            sessionIdGenerator: undefined, // stateless — no session tracking
        });
        await server.connect(transport);
        const response = await transport.handleRequest(request);
        console.log(`[MCP worker] ${method} ${new URL(url).pathname} → ${response.status}`);
        return response;
    }
}

// Worker fetch handler — routes all traffic to a single named DO instance.
export default {
    async fetch(request, env) {
        const id = env.MCP_AGENT.idFromName('default');
        const stub = env.MCP_AGENT.get(id);
        return stub.fetch(request);
    },
};

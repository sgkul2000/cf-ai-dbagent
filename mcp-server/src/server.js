import 'dotenv/config';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { config } from './config.js';
import { closePool } from './db/pool.js';
import { buildMcpServer } from './mcp-server.js';

console.error(`pg-schema-explorer: write mode ${config.writeEnabled ? 'enabled (execute_write tool registered)' : 'disabled (PG_WRITE_ENABLED not set)'}`);

export async function main() {
    const server = buildMcpServer(config);
    const transport = new StdioServerTransport();
    await server.connect(transport);

    process.on('SIGINT', async () => {
        await closePool();
        process.exit(0);
    });
}

main().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});

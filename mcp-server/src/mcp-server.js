import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

import { getPool } from './db/pool.js';
import { getSchemas, getTables, getTableDdl } from './db/introspection.js';
import { exploreSchema, describeTable, findRelationships } from './tools/schema.js';
import { executeQuery, explainQuery, executeWrite } from './tools/query.js';
import { profileTable } from './tools/profiling.js';
import { suggestIndexes } from './tools/optimization.js';
import { generateSql } from './nlsql/generator.js';

// Creates and returns a fully configured McpServer with all tools and resources
// registered.  Pass the resolved config so the server picks up the right schema
// default and write-enabled flag for both local and Cloudflare deployments.
export function buildMcpServer(cfg) {
    const server = new McpServer({
        name: 'pg-schema-explorer',
        version: '0.1.0',
    });

    // Patch server.tool to automatically log every tool's input and output.
    const _originalTool = server.tool.bind(server);
    server.tool = function(name, ...rest) {
        // The last argument is always the handler function.
        const handler = rest[rest.length - 1];
        const otherArgs = rest.slice(0, -1);
        const wrappedHandler = async (args) => {
            console.log(`[MCP tool] ${name} → input:`, JSON.stringify(args));
            try {
                const result = await handler(args);
                console.log(`[MCP tool] ${name} ← output:`, JSON.stringify(result).slice(0, 400));
                return result;
            } catch (err) {
                console.error(`[MCP tool] ${name} ← ERROR:`, err.message);
                throw err;
            }
        };
        return _originalTool(name, ...otherArgs, wrappedHandler);
    };

    // --- tools ---

    server.tool(
        'list_schemas',
        'List all user-defined schemas in the database. Call this when the user asks "what schemas are there?", "how many schemas?", or wants a database overview.',
        {},
        async () => {
            const pool = getPool();
            const client = await pool.connect();
            try {
                const schemas = await getSchemas(client);
                return { content: [{ type: 'text', text: JSON.stringify({ schemas, count: schemas.length }) }] };
            } catch (err) {
                return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
            } finally {
                client.release();
            }
        }
    );

    server.tool(
        'explore_schema',
        'List all tables in a schema with their columns, primary keys, and foreign keys',
        {
            schema_name: z.string().default('public').describe('Schema name to explore'),
            table_filter: z.string().optional().describe('Optional substring to filter table names'),
        },
        async ({ schema_name, table_filter }) => {
            try {
                const result = await exploreSchema(schema_name, table_filter);
                return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
            } catch (err) {
                return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
            }
        }
    );

    server.tool(
        'describe_table',
        'Get detailed information about a single table including columns, indexes, and foreign keys',
        {
            table_name: z.string().describe('Table name to describe'),
            schema_name: z.string().default('public').describe('Schema name'),
        },
        async ({ table_name, schema_name }) => {
            try {
                const result = await describeTable({ tableName: table_name, schemaName: schema_name });
                return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
            } catch (err) {
                return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
            }
        }
    );

    server.tool(
        'find_relationships',
        'Traverse the foreign key graph to discover how tables are connected',
        {
            table_name: z.string().describe('Starting table name'),
            schema_name: z.string().default('public').describe('Schema name'),
            depth: z.number().default(1).describe('Number of hops to traverse'),
        },
        async ({ table_name, schema_name, depth }) => {
            try {
                const result = await findRelationships({ tableName: table_name, schemaName: schema_name, depth });
                return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
            } catch (err) {
                return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
            }
        }
    );

    server.tool(
        'generate_sql',
        'Generate a SQL query from a natural language question',
        {
            question: z.string().describe('Natural language question to convert to SQL'),
            schema_name: z.string().default('public').describe('Schema name to use for context'),
        },
        async ({ question, schema_name }) => {
            try {
                const result = await generateSql({ question, schemaName: schema_name, ai: cfg.ai });
                return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
            } catch (err) {
                return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
            }
        }
    );

    server.tool(
        'execute_query',
        'Execute a SQL query and return the results',
        {
            sql: z.string().describe('SQL query to execute'),
            row_limit: z.number().optional().describe('Maximum number of rows to return'),
        },
        async ({ sql, row_limit }) => {
            try {
                const result = await executeQuery({ sql, rowLimit: row_limit });
                return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
            } catch (err) {
                return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
            }
        }
    );

    server.tool(
        'explain_query',
        'Run EXPLAIN ANALYZE on a query and get a plain-English interpretation of the query plan',
        {
            sql: z.string().describe('SQL query to explain'),
        },
        async ({ sql }) => {
            try {
                const result = await explainQuery({ sql });
                return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
            } catch (err) {
                return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
            }
        }
    );

    server.tool(
        'profile_table',
        'Profile the data inside a table — null rates, distinct counts, min/max/avg, and top values',
        {
            table_name: z.string().describe('Table name to profile'),
            schema_name: z.string().default('public').describe('Schema name'),
        },
        async ({ table_name, schema_name }) => {
            try {
                const result = await profileTable({ tableName: table_name, schemaName: schema_name });
                return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
            } catch (err) {
                return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
            }
        }
    );

    server.tool(
        'suggest_indexes',
        'Analyse pg statistics to suggest missing indexes and identify unused ones',
        {
            schema_name: z.string().default('public').describe('Schema name to analyse'),
            table_name: z.string().optional().describe('Limit analysis to a specific table'),
        },
        async ({ schema_name, table_name }) => {
            try {
                const result = await suggestIndexes({ schemaName: schema_name, tableName: table_name });
                return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
            } catch (err) {
                return { content: [{ type: 'text', text: `Error: ${err.message}` }], isError: true };
            }
        }
    );

    // execute_write is opt-in — only registered when PG_WRITE_ENABLED=true
    if (cfg.writeEnabled) {
        server.tool(
            'execute_write',
            'Execute a SQL write or DDL operation on the database. This tool modifies data or schema. Use for INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, and other write operations. WARNING: The calling agent or client MUST obtain explicit human approval before invoking this tool. This tool does not enforce approval -- it trusts the caller to have done so.',
            {
                sql:    z.string().describe('The SQL statement to execute'),
                reason: z.string().describe('Brief explanation of why this write operation is needed'),
            },
            async ({ sql, reason }) => {
                try {
                    const result = await executeWrite({ sql, reason });
                    return { content: [{ type: 'text', text: JSON.stringify(result) }] };
                } catch (err) {
                    return {
                        content: [{ type: 'text', text: JSON.stringify({ success: false, error: err.message }) }],
                        isError: true,
                    };
                }
            }
        );
    }

    // --- resources ---

    server.resource(
        'list-schemas',
        'postgres://schemas',
        async () => {
            const pool = getPool();
            const client = await pool.connect();
            try {
                const schemas = await getSchemas(client);
                return { contents: [{ uri: 'postgres://schemas', text: schemas.join('\n') }] };
            } finally {
                client.release();
            }
        }
    );

    server.resource(
        'list-tables',
        'postgres://schemas/{schema}/tables',
        async (uri) => {
            const schema = uri.pathname.split('/')[2] || cfg.schema;
            const pool = getPool();
            const client = await pool.connect();
            try {
                const tables = await getTables(client, schema);
                const text = tables.map(t => `${t.table_name} (${t.table_type})`).join('\n');
                return { contents: [{ uri: uri.href, text }] };
            } finally {
                client.release();
            }
        }
    );

    server.resource(
        'table-ddl',
        'postgres://tables/{table}/ddl',
        async (uri) => {
            const tablePart = uri.pathname.split('/')[2];
            const [schema, table] = tablePart.includes('.') ? tablePart.split('.') : [cfg.schema, tablePart];
            const pool = getPool();
            const client = await pool.connect();
            try {
                const ddl = await getTableDdl(client, schema, table);
                return { contents: [{ uri: uri.href, text: ddl }] };
            } finally {
                client.release();
            }
        }
    );

    return server;
}

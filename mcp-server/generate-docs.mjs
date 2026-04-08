import puppeteer from 'puppeteer';

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    font-size: 13px;
    line-height: 1.7;
    color: #1a1a1a;
    padding: 48px 56px;
    max-width: 900px;
    margin: 0 auto;
  }
  h1 { font-size: 28px; font-weight: 700; margin-bottom: 6px; color: #111; }
  h2 { font-size: 20px; font-weight: 600; margin: 36px 0 12px; color: #111; border-bottom: 1px solid #e0e0e0; padding-bottom: 6px; }
  h3 { font-size: 15px; font-weight: 600; margin: 24px 0 8px; color: #222; }
  h4 { font-size: 13px; font-weight: 600; margin: 16px 0 6px; color: #333; }
  p  { margin-bottom: 12px; color: #333; }
  ul, ol { margin: 8px 0 12px 20px; }
  li { margin-bottom: 4px; color: #333; }
  code {
    font-family: 'SF Mono', 'Fira Code', monospace;
    font-size: 11.5px;
    background: #f4f4f4;
    border: 1px solid #e0e0e0;
    border-radius: 3px;
    padding: 1px 5px;
  }
  pre {
    background: #1e1e2e;
    color: #cdd6f4;
    border-radius: 6px;
    padding: 16px 20px;
    margin: 12px 0 16px;
    overflow: hidden;
    font-family: 'SF Mono', 'Fira Code', monospace;
    font-size: 11px;
    line-height: 1.6;
    white-space: pre-wrap;
    word-break: break-word;
  }
  pre code { background: none; border: none; padding: 0; color: inherit; font-size: inherit; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0 20px; font-size: 12px; }
  th { background: #f0f0f0; font-weight: 600; text-align: left; padding: 8px 12px; border: 1px solid #d0d0d0; }
  td { padding: 7px 12px; border: 1px solid #e0e0e0; vertical-align: top; }
  tr:nth-child(even) td { background: #fafafa; }
  .subtitle { color: #555; font-size: 15px; margin-bottom: 28px; }
  .badge {
    display: inline-block;
    background: #0070f3;
    color: white;
    font-size: 11px;
    font-weight: 600;
    padding: 2px 8px;
    border-radius: 12px;
    margin-right: 6px;
    margin-bottom: 4px;
  }
  .section-intro { color: #555; margin-bottom: 16px; font-size: 13px; }
  .tool-block { border: 1px solid #e0e0e0; border-radius: 6px; padding: 16px 20px; margin-bottom: 16px; break-inside: avoid; }
  .tool-name { font-size: 14px; font-weight: 700; font-family: 'SF Mono', monospace; color: #0070f3; margin-bottom: 6px; }
  .tool-desc { color: #444; margin-bottom: 10px; }
  .divider { border: none; border-top: 1px solid #e8e8e8; margin: 32px 0; }
  .cover { text-align: center; padding: 60px 0 40px; border-bottom: 2px solid #e0e0e0; margin-bottom: 40px; }
  .cover h1 { font-size: 36px; margin-bottom: 12px; }
  .cover .subtitle { font-size: 17px; }
  .toc li { margin-bottom: 6px; }
  .toc { list-style: none; margin-left: 0; }
  .toc li::before { content: "→ "; color: #0070f3; font-weight: bold; }
  .note { background: #fff8e1; border-left: 4px solid #f59e0b; padding: 10px 14px; border-radius: 0 4px 4px 0; margin: 12px 0; font-size: 12px; }
  .warning { background: #fef2f2; border-left: 4px solid #ef4444; padding: 10px 14px; border-radius: 0 4px 4px 0; margin: 12px 0; font-size: 12px; }
  .success { background: #f0fdf4; border-left: 4px solid #22c55e; padding: 10px 14px; border-radius: 0 4px 4px 0; margin: 12px 0; font-size: 12px; }
</style>
</head>
<body>

<!-- COVER -->
<div class="cover">
  <h1>pg-schema-explorer-mcp</h1>
  <p class="subtitle">Technical Documentation &amp; Implementation Reference</p>
  <p style="color:#888; margin-top:16px; font-size:12px;">Plain JavaScript · ESM · MCP Server · PostgreSQL · Anthropic API</p>
</div>

<!-- TABLE OF CONTENTS -->
<h2>Table of Contents</h2>
<ol class="toc">
  <li>Project Overview</li>
  <li>Tech Stack</li>
  <li>Architecture &amp; Directory Structure</li>
  <li>Environment Configuration</li>
  <li>Implementation Details — Core Modules</li>
  <li>Implementation Details — Tools</li>
  <li>Implementation Details — NL-to-SQL</li>
  <li>MCP Server &amp; Tool Registration</li>
  <li>Safety &amp; Security Design</li>
  <li>Tools Reference</li>
  <li>Resources Reference</li>
  <li>Setup &amp; Installation</li>
  <li>Key Design Decisions</li>
</ol>

<hr class="divider">

<!-- 1. PROJECT OVERVIEW -->
<h2>1. Project Overview</h2>
<p class="section-intro">
  <strong>pg-schema-explorer-mcp</strong> is a Model Context Protocol (MCP) server that turns any PostgreSQL database into a conversational interface for AI assistants. Once connected to Claude Desktop, it exposes a set of tools the AI can call to explore database schemas, execute queries, profile data quality, analyse index usage, and generate SQL from natural language.
</p>
<p>The server communicates exclusively over <strong>stdio</strong> using the MCP protocol, making it compatible with Claude Desktop out of the box. It is read-only by default and uses parameterized queries throughout to prevent SQL injection.</p>

<h3>Core Capabilities</h3>
<ul>
  <li><strong>Schema exploration</strong> — list tables, columns, types, primary keys, foreign keys</li>
  <li><strong>Table description</strong> — deep dive including indexes, incoming/outgoing FKs, DDL, row count estimate</li>
  <li><strong>Relationship traversal</strong> — BFS graph walk of the FK graph up to configurable depth</li>
  <li><strong>Safe query execution</strong> — enforced read-only transactions with automatic row limiting</li>
  <li><strong>Query explanation</strong> — EXPLAIN ANALYZE with plain-English interpretation</li>
  <li><strong>Data profiling</strong> — null rates, distinct counts, min/max/avg, top values per column</li>
  <li><strong>Index optimisation</strong> — detects missing indexes and flags unused ones via pg statistics</li>
  <li><strong>NL-to-SQL generation</strong> — uses Claude to write SQL from a plain English question</li>
</ul>

<hr class="divider">

<!-- 2. TECH STACK -->
<h2>2. Tech Stack</h2>
<table>
  <tr><th>Concern</th><th>Package</th><th>Notes</th></tr>
  <tr><td>MCP server</td><td><code>@modelcontextprotocol/sdk</code></td><td>Official JS SDK. Uses <code>McpServer</code> from the server/mcp module.</td></tr>
  <tr><td>MCP transport</td><td><code>StdioServerTransport</code></td><td>Communicates via stdin/stdout for Claude Desktop compatibility.</td></tr>
  <tr><td>PostgreSQL client</td><td><code>pg</code> (node-postgres)</td><td>Connection pooling via <code>pg.Pool</code>. All SQL is hand-written.</td></tr>
  <tr><td>Environment variables</td><td><code>dotenv</code></td><td>Loaded at entry point via <code>import 'dotenv/config'</code>.</td></tr>
  <tr><td>NL-to-SQL</td><td><code>@anthropic-ai/sdk</code></td><td>Calls <code>claude-sonnet-4-5</code> to generate SQL and <code>claude-haiku-4-5</code> to explain it.</td></tr>
  <tr><td>Schema validation</td><td><code>zod</code></td><td>Re-exported by the MCP SDK. Used for tool input schemas.</td></tr>
  <tr><td>Module system</td><td>ESM</td><td><code>"type": "module"</code> in package.json. All files use <code>import</code>/<code>export</code>.</td></tr>
</table>

<hr class="divider">

<!-- 3. ARCHITECTURE -->
<h2>3. Architecture &amp; Directory Structure</h2>
<pre><code>pg-schema-explorer-mcp/
├── src/
│   ├── config.js            # Reads process.env, exports a config object
│   ├── server.js            # Entry point — creates McpServer, registers tools + resources
│   ├── db/
│   │   ├── pool.js          # pg.Pool singleton with lazy initialisation
│   │   ├── introspection.js # All information_schema + pg_catalog query functions
│   │   └── safety.js        # isWriteQuery(), enforceReadOnly(), applyRowLimit()
│   ├── tools/
│   │   ├── schema.js        # exploreSchema(), describeTable(), findRelationships()
│   │   ├── query.js         # executeQuery(), explainQuery()
│   │   ├── profiling.js     # profileTable()
│   │   └── optimization.js  # suggestIndexes()
│   └── nlsql/
│       ├── prompts.js       # SYSTEM_PROMPT, buildSchemaContext(), buildUserPrompt()
│       └── generator.js     # generateSql() — Anthropic API calls
├── screenshots/             # Demo screenshots
├── .env                     # Local environment variables (gitignored)
├── .env.example             # Template for environment variables
├── .gitignore
├── package.json
└── README.md</code></pre>

<h3>Data flow</h3>
<pre><code>Claude Desktop
    │  MCP protocol over stdio
    ▼
src/server.js        ← registers tools, handles MCP lifecycle
    │
    ├── src/tools/   ← business logic per feature area
    │       │
    │       ├── src/db/pool.js          ← pg.Pool singleton
    │       ├── src/db/introspection.js ← raw SQL query functions
    │       └── src/db/safety.js        ← read-only enforcement
    │
    └── src/nlsql/   ← Anthropic API for generate_sql
            └── src/tools/schema.js     ← calls exploreSchema for context</code></pre>

<hr class="divider">

<!-- 4. ENVIRONMENT CONFIG -->
<h2>4. Environment Configuration</h2>
<p>All configuration is read from environment variables via <code>dotenv</code>. The <code>src/config.js</code> module exports a single plain object.</p>
<table>
  <tr><th>Variable</th><th>Default</th><th>Description</th></tr>
  <tr><td><code>PG_CONNECTION_STRING</code></td><td>—</td><td>Full URI. Takes priority over individual fields.</td></tr>
  <tr><td><code>PG_HOST</code></td><td>localhost</td><td>Database host</td></tr>
  <tr><td><code>PG_PORT</code></td><td>5432</td><td>Database port</td></tr>
  <tr><td><code>PG_DATABASE</code></td><td>postgres</td><td>Database name</td></tr>
  <tr><td><code>PG_USER</code></td><td>postgres</td><td>Database user</td></tr>
  <tr><td><code>PG_PASSWORD</code></td><td></td><td>Database password</td></tr>
  <tr><td><code>PG_SCHEMA</code></td><td>public</td><td>Default schema for all tools</td></tr>
  <tr><td><code>PG_READ_ONLY</code></td><td>true</td><td>Block write queries. Defaults to <strong>true</strong> — must explicitly set to "false" to allow writes.</td></tr>
  <tr><td><code>PG_MAX_ROWS</code></td><td>1000</td><td>Row cap applied to all queries</td></tr>
  <tr><td><code>PG_QUERY_TIMEOUT</code></td><td>30000</td><td>statement_timeout in ms</td></tr>
  <tr><td><code>PG_MIN_CONNECTIONS</code></td><td>1</td><td>Pool minimum connections</td></tr>
  <tr><td><code>PG_MAX_CONNECTIONS</code></td><td>10</td><td>Pool maximum connections</td></tr>
  <tr><td><code>ANTHROPIC_API_KEY</code></td><td>—</td><td>Required for <code>generate_sql</code> only</td></tr>
</table>

<hr class="divider">

<!-- 5. CORE MODULES -->
<h2>5. Implementation Details — Core Modules</h2>

<h3>src/db/pool.js — Connection Pool Singleton</h3>
<p>Implements lazy initialisation: the <code>pg.Pool</code> is created on the first call to <code>getPool()</code> and reused for the lifetime of the process. This avoids creating connections before they are needed and works correctly with ESM module caching (modules are evaluated once).</p>
<p>If <code>PG_CONNECTION_STRING</code> is set it is passed directly to the pool as <code>connectionString</code>, otherwise individual fields from config are used. The pool always applies <code>statement_timeout</code> from config regardless of which connection method is used.</p>
<pre><code>// Simplified logic
let pool = null;

export function getPool() {
  if (!pool) {
    const connConfig = config.connectionString
      ? { connectionString: config.connectionString }
      : { host, port, database, user, password };
    pool = new Pool({ ...connConfig, min, max, statement_timeout });
  }
  return pool;
}</code></pre>

<h3>src/db/safety.js — Read-only Enforcement</h3>
<p>Three pure functions with no database access:</p>

<h4>isWriteQuery(sql)</h4>
<p>Strips single-line (<code>--</code>) and block (<code>/* */</code>) comments from the SQL before checking, so a commented-out write keyword does not trigger a false positive. Then tests for write keywords as whole words using a regex with <code>\b</code> word boundaries.</p>
<p>Keywords checked: <code>INSERT UPDATE DELETE TRUNCATE DROP CREATE ALTER GRANT REVOKE COPY VACUUM ANALYZE REINDEX CLUSTER REFRESH</code></p>

<h4>enforceReadOnly(sql)</h4>
<p>Called before every query execution. If <code>config.readOnly</code> is true and <code>isWriteQuery</code> returns true, throws with a descriptive error message. Does nothing otherwise.</p>

<h4>applyRowLimit(sql, limit)</h4>
<p>Strips trailing semicolons, then wraps the query if no LIMIT is already present:</p>
<pre><code>SELECT * FROM (&lt;original sql&gt;) _limited LIMIT &lt;limit&gt;</code></pre>
<p>If LIMIT is already in the query it is returned unchanged to avoid double-wrapping.</p>

<h3>src/db/introspection.js — Database Inspection</h3>
<p>Eight functions that query <code>information_schema</code> and <code>pg_catalog</code>. Every function takes a <code>client</code> (a pg.PoolClient) as its first argument — the pool acquire/release lifecycle is handled by the calling tool, not here.</p>
<table>
  <tr><th>Function</th><th>Source</th><th>Returns</th></tr>
  <tr><td><code>getSchemas(client)</code></td><td>information_schema.schemata</td><td>String array of schema names (excludes pg_catalog etc.)</td></tr>
  <tr><td><code>getTables(client, schema)</code></td><td>information_schema.tables</td><td>Array of <code>{table_name, table_type, comment}</code></td></tr>
  <tr><td><code>getColumns(client, schema, table)</code></td><td>information_schema.columns + pg_description</td><td>Full column metadata including comments</td></tr>
  <tr><td><code>getPrimaryKeys(client, schema, table)</code></td><td>information_schema.table_constraints</td><td>String array of PK column names</td></tr>
  <tr><td><code>getForeignKeys(client, schema, table)</code></td><td>information_schema (4-table join)</td><td>Outgoing FK rows with referenced schema/table/column and rules</td></tr>
  <tr><td><code>getIncomingForeignKeys(client, schema, table)</code></td><td>Same join, reversed filter</td><td>Tables that reference this table</td></tr>
  <tr><td><code>getIndexes(client, schema, table)</code></td><td>pg_catalog.pg_index + pg_class</td><td>Index metadata including column list and definition</td></tr>
  <tr><td><code>getRowCountEstimate(client, schema, table)</code></td><td>pg_catalog.pg_class.reltuples</td><td>Integer estimate (fast, not exact)</td></tr>
  <tr><td><code>getTableDdl(client, schema, table)</code></td><td>Calls getColumns + getPrimaryKeys + getForeignKeys</td><td>Assembled CREATE TABLE string</td></tr>
</table>

<hr class="divider">

<!-- 6. TOOLS -->
<h2>6. Implementation Details — Tools</h2>
<p>All tool functions follow the same pattern: acquire a client from the pool, do work in a try block, release the client in a finally block.</p>

<h3>src/tools/schema.js</h3>

<h4>exploreSchema({ schemaName, tableFilter })</h4>
<p>Fetches all tables, optionally filters by name substring, then for each table runs <code>getColumns</code>, <code>getPrimaryKeys</code>, and <code>getForeignKeys</code> in parallel via <code>Promise.all</code>. Returns a summary object with table count and shaped column/FK data.</p>

<h4>describeTable({ tableName, schemaName })</h4>
<p>Runs all 7 introspection queries in parallel for a single table. Throws <code>"Table 'schema.table' not found."</code> if no columns are returned. Returns rich metadata including indexes, both FK directions, row count estimate, and DDL.</p>

<h4>findRelationships({ tableName, schemaName, depth })</h4>
<p>Implements a breadth-first search (BFS) of the FK graph. A <code>Set</code> tracks visited nodes as <code>"schema.table"</code> strings to prevent cycles. The outer loop controls depth; the inner loop processes all tables at the current level before advancing.</p>
<p>Both outgoing and incoming foreign keys are traversed, so the graph is undirected. Each edge records its direction (<code>"outgoing"</code> or <code>"incoming"</code>) for the caller to interpret.</p>

<h3>src/tools/query.js</h3>

<h4>executeQuery({ sql, rowLimit })</h4>
<p>Safety chain: <code>enforceReadOnly</code> → <code>applyRowLimit</code> → <code>BEGIN READ ONLY</code> → execute → <code>COMMIT</code>. On error, issues a ROLLBACK before re-throwing.</p>
<p>Row serialization converts <code>Date</code> objects to ISO strings and <code>Buffer</code> objects to hex strings. Column names come from <code>response.fields</code>, not inferred from rows.</p>
<p>The <code>truncated</code> flag is set to true when <code>rowCount >= rowLimit</code>, signalling to the caller that results were capped.</p>

<h4>explainQuery({ sql })</h4>
<p>Runs <code>EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)</code> inside a read-only transaction. Parses the plan text with regex to extract numeric metrics (costs, row counts, timing). Generates a plain-English interpretation by scanning the plan for known node types (Seq Scan, Index Scan, Hash Join, Nested Loop, Sort) and flagging slow queries by execution time.</p>

<h3>src/tools/profiling.js</h3>

<h4>profileTable({ tableName, schemaName })</h4>
<p>Gets an exact row count first, then iterates over columns sequentially (not in parallel, to avoid pool exhaustion on wide tables). For each column:</p>
<ul>
  <li>Always queries <code>null_count</code> and <code>distinct_count</code></li>
  <li>For numeric types: queries <code>MIN</code>, <code>MAX</code>, <code>AVG</code></li>
  <li>For date/timestamp types: queries <code>MIN</code>, <code>MAX</code></li>
  <li>For columns with 1–20 distinct values: queries top 5 by frequency</li>
</ul>
<p>Column names are double-quoted in SQL to handle reserved words safely.</p>

<h3>src/tools/optimization.js</h3>

<h4>suggestIndexes({ schemaName, tableName })</h4>
<p>Runs three queries against PostgreSQL runtime statistics:</p>
<ol>
  <li><strong>Sequential scan detection</strong> — tables where seq_scan &gt; 10, idx_scan &lt; seq_scan, and row count &gt; 1000</li>
  <li><strong>Unused index detection</strong> — non-primary, non-unique indexes with idx_scan = 0</li>
  <li><strong>Unindexed FK detection</strong> — FK columns with no corresponding index entry in pg_index</li>
</ol>
<p>The <code>tableName</code> filter is conditionally appended as a hardcoded SQL fragment (not user input) — the value itself is always a parameterized <code>$2</code>.</p>
<div class="note">⚠️ Statistics are reset when PostgreSQL restarts or when <code>pg_stat_reset()</code> is called. Results reflect usage since the last reset only.</div>

<hr class="divider">

<!-- 7. NL-TO-SQL -->
<h2>7. Implementation Details — NL-to-SQL</h2>

<h3>src/nlsql/prompts.js</h3>
<p>Contains the system prompt and two builder functions:</p>
<ul>
  <li><strong>SYSTEM_PROMPT</strong> — instructs Claude to write only SELECT statements, use exact column names, prefer explicit JOINs, and return SQL with no markdown or explanation</li>
  <li><strong>buildSchemaContext(schemaName, tables)</strong> — formats the tables array (from exploreSchema) into a readable text block showing each table's columns, types, nullable flags, PKs, and FKs</li>
  <li><strong>buildUserPrompt(schemaContext, question)</strong> — combines schema context and the user's question into the final user message</li>
</ul>

<h3>src/nlsql/generator.js</h3>

<h4>generateSql({ question, schemaName })</h4>
<p>Six-step pipeline:</p>
<ol>
  <li>Throw if <code>ANTHROPIC_API_KEY</code> is not set</li>
  <li>Call <code>exploreSchema</code> to get the full table list</li>
  <li>Filter tables to those whose names appear in the question (case-insensitive). Falls back to all tables if none match.</li>
  <li>Build schema context and user prompt</li>
  <li>Call <code>claude-sonnet-4-5</code> with <code>max_tokens: 1024</code> to generate SQL. Strip any markdown code fences from the response.</li>
  <li>Call <code>claude-haiku-4-5</code> with <code>max_tokens: 256</code> to generate a one-sentence plain-English explanation of the SQL.</li>
</ol>
<p>Two models are used deliberately: Sonnet for generation quality, Haiku for the cheap explanation step.</p>

<hr class="divider">

<!-- 8. MCP SERVER -->
<h2>8. MCP Server &amp; Tool Registration</h2>
<p><code>src/server.js</code> is the entry point. It imports <code>dotenv/config</code> first (before any other imports that might read env vars), creates the <code>McpServer</code>, registers all tools and resources, then connects via <code>StdioServerTransport</code>.</p>

<h3>Tool registration pattern</h3>
<pre><code>server.tool(
  'tool_name',
  'Description shown to the AI',
  { param: z.string().describe('...') },  // Zod input schema
  async ({ param }) => {
    try {
      const result = await myToolFunction({ param });
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (err) {
      return { content: [{ type: 'text', text: \`Error: \${err.message}\` }], isError: true };
    }
  }
);</code></pre>

<p>Every tool handler wraps its call in try/catch and returns a clean error response via <code>isError: true</code> so the MCP client sees a structured error, not a crash.</p>

<h3>SIGINT handler</h3>
<p>On <code>Ctrl+C</code> or process termination, the pool is drained cleanly via <code>closePool()</code> before <code>process.exit(0)</code>. This prevents connection leaks when the server is stopped.</p>

<hr class="divider">

<!-- 9. SAFETY -->
<h2>9. Safety &amp; Security Design</h2>

<table>
  <tr><th>Concern</th><th>Mechanism</th></tr>
  <tr><td>Write prevention</td><td><code>enforceReadOnly()</code> called before every SQL execution. Throws on any write keyword.</td></tr>
  <tr><td>SQL injection</td><td>All queries use <code>$1, $2</code> parameterized placeholders. No user input is interpolated into SQL strings.</td></tr>
  <tr><td>Row flooding</td><td><code>applyRowLimit()</code> wraps every query in a subquery with LIMIT unless LIMIT is already present.</td></tr>
  <tr><td>Read-only transactions</td><td><code>executeQuery</code> and <code>explainQuery</code> issue <code>BEGIN READ ONLY</code> at the database level — a second layer of protection even if the keyword check is bypassed.</td></tr>
  <tr><td>Query timeout</td><td><code>statement_timeout</code> is set on the pool, capping runaway queries at the PostgreSQL level.</td></tr>
  <tr><td>Credentials</td><td><code>.env</code> is gitignored. Connection string never appears in logs or tool output.</td></tr>
  <tr><td>Reserved word safety</td><td>Column names in profiling queries are double-quoted to handle columns named <code>order</code>, <code>user</code>, etc.</td></tr>
</table>

<div class="success">✓ Read-only mode defaults to ON — you must explicitly set <code>PG_READ_ONLY=false</code> to allow writes. This is a safety-first default: if the env var is missing, the server does not accidentally allow destructive operations.</div>

<hr class="divider">

<!-- 10. TOOLS REFERENCE -->
<h2>10. Tools Reference</h2>

<div class="tool-block">
  <div class="tool-name">explore_schema</div>
  <div class="tool-desc">Lists all tables in a schema with columns, primary keys, and foreign keys.</div>
  <table>
    <tr><th>Parameter</th><th>Type</th><th>Default</th><th>Description</th></tr>
    <tr><td><code>schema_name</code></td><td>string</td><td>public</td><td>Schema to explore</td></tr>
    <tr><td><code>table_filter</code></td><td>string</td><td>—</td><td>Optional substring filter on table names</td></tr>
  </table>
</div>

<div class="tool-block">
  <div class="tool-name">describe_table</div>
  <div class="tool-desc">Deep dive into a single table — columns, indexes, FK both directions, DDL, row count.</div>
  <table>
    <tr><th>Parameter</th><th>Type</th><th>Default</th><th>Description</th></tr>
    <tr><td><code>table_name</code></td><td>string</td><td>required</td><td>Table to describe</td></tr>
    <tr><td><code>schema_name</code></td><td>string</td><td>public</td><td>Schema name</td></tr>
  </table>
</div>

<div class="tool-block">
  <div class="tool-name">find_relationships</div>
  <div class="tool-desc">BFS traversal of the FK graph. Returns nodes (tables) and edges (FK connections).</div>
  <table>
    <tr><th>Parameter</th><th>Type</th><th>Default</th><th>Description</th></tr>
    <tr><td><code>table_name</code></td><td>string</td><td>required</td><td>Starting table</td></tr>
    <tr><td><code>schema_name</code></td><td>string</td><td>public</td><td>Schema name</td></tr>
    <tr><td><code>depth</code></td><td>number</td><td>1</td><td>Hops to traverse</td></tr>
  </table>
</div>

<div class="tool-block">
  <div class="tool-name">generate_sql</div>
  <div class="tool-desc">Generates a SQL SELECT from a natural language question using Claude Sonnet. Requires ANTHROPIC_API_KEY.</div>
  <table>
    <tr><th>Parameter</th><th>Type</th><th>Default</th><th>Description</th></tr>
    <tr><td><code>question</code></td><td>string</td><td>required</td><td>Natural language question</td></tr>
    <tr><td><code>schema_name</code></td><td>string</td><td>public</td><td>Schema for context</td></tr>
  </table>
</div>

<div class="tool-block">
  <div class="tool-name">execute_query</div>
  <div class="tool-desc">Executes SQL and returns rows. Enforces read-only mode and row limit.</div>
  <table>
    <tr><th>Parameter</th><th>Type</th><th>Default</th><th>Description</th></tr>
    <tr><td><code>sql</code></td><td>string</td><td>required</td><td>SQL to execute</td></tr>
    <tr><td><code>row_limit</code></td><td>number</td><td>1000</td><td>Maximum rows to return</td></tr>
  </table>
</div>

<div class="tool-block">
  <div class="tool-name">explain_query</div>
  <div class="tool-desc">Runs EXPLAIN ANALYZE and returns the plan, parsed metrics, and a plain-English interpretation.</div>
  <table>
    <tr><th>Parameter</th><th>Type</th><th>Default</th><th>Description</th></tr>
    <tr><td><code>sql</code></td><td>string</td><td>required</td><td>SQL to explain</td></tr>
  </table>
</div>

<div class="tool-block">
  <div class="tool-name">profile_table</div>
  <div class="tool-desc">Analyses actual data — null rates, distinct counts, min/max/avg, top values for low-cardinality columns.</div>
  <table>
    <tr><th>Parameter</th><th>Type</th><th>Default</th><th>Description</th></tr>
    <tr><td><code>table_name</code></td><td>string</td><td>required</td><td>Table to profile</td></tr>
    <tr><td><code>schema_name</code></td><td>string</td><td>public</td><td>Schema name</td></tr>
  </table>
</div>

<div class="tool-block">
  <div class="tool-name">suggest_indexes</div>
  <div class="tool-desc">Reads pg runtime statistics to find missing indexes and flag unused ones.</div>
  <table>
    <tr><th>Parameter</th><th>Type</th><th>Default</th><th>Description</th></tr>
    <tr><td><code>schema_name</code></td><td>string</td><td>public</td><td>Schema to analyse</td></tr>
    <tr><td><code>table_name</code></td><td>string</td><td>—</td><td>Limit to a specific table</td></tr>
  </table>
</div>

<hr class="divider">

<!-- 11. RESOURCES -->
<h2>11. Resources Reference</h2>
<table>
  <tr><th>Name</th><th>URI</th><th>Returns</th></tr>
  <tr><td>list-schemas</td><td><code>postgres://schemas</code></td><td>Newline-separated list of schema names</td></tr>
  <tr><td>list-tables</td><td><code>postgres://schemas/{schema}/tables</code></td><td>Newline-separated list of <code>tableName (TYPE)</code></td></tr>
  <tr><td>table-ddl</td><td><code>postgres://tables/{table}/ddl</code></td><td>CREATE TABLE DDL string. Supports <code>schema.table</code> format.</td></tr>
</table>

<hr class="divider">

<!-- 12. SETUP -->
<h2>12. Setup &amp; Installation</h2>

<h3>Requirements</h3>
<ul>
  <li>Node.js 18+</li>
  <li>A running PostgreSQL instance</li>
  <li>Claude Desktop</li>
  <li>Anthropic API key (only for <code>generate_sql</code>)</li>
</ul>

<h3>Install</h3>
<pre><code>git clone &lt;repo-url&gt;
cd pg-schema-explorer-mcp
npm install</code></pre>

<h3>Configure .env</h3>
<pre><code>PG_CONNECTION_STRING=postgresql://user:password@localhost:5432/mydb
PG_SCHEMA=public
PG_READ_ONLY=true
PG_MAX_ROWS=1000
ANTHROPIC_API_KEY=sk-ant-...</code></pre>

<h3>Add to Claude Desktop</h3>
<p>Edit <code>~/Library/Application Support/Claude/claude_desktop_config.json</code>:</p>
<pre><code>{
  "mcpServers": {
    "pg-schema-explorer": {
      "command": "node",
      "args": ["/absolute/path/to/src/server.js"],
      "env": {
        "PG_CONNECTION_STRING": "postgresql://user:password@localhost:5432/mydb",
        "PG_READ_ONLY": "true",
        "ANTHROPIC_API_KEY": "sk-ant-..."
      }
    }
  }
}</code></pre>

<h3>Test the server</h3>
<pre><code>echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | node src/server.js</code></pre>
<p>A JSON response listing all 8 tools confirms the server is working.</p>

<hr class="divider">

<!-- 13. DESIGN DECISIONS -->
<h2>13. Key Design Decisions</h2>

<h3>Plain JavaScript, no TypeScript</h3>
<p>The project deliberately avoids TypeScript to keep the runtime simple — no build step, no <code>tsc</code>, files run directly with <code>node</code>. ESM modules are used throughout for native top-level <code>await</code> and clean import syntax.</p>

<h3>No ORM</h3>
<p>All SQL is written by hand as parameterized template strings. ORMs add abstraction that makes it harder to write precise <code>pg_catalog</code> and <code>information_schema</code> queries, which are the core of this server.</p>

<h3>Pool singleton in a module</h3>
<p>The pool lives in <code>db/pool.js</code> as a module-level variable. ESM modules are singletons, so every file that imports <code>getPool()</code> gets the same instance. Tool functions never create their own pools or clients.</p>

<h3>Read-only defaults to true</h3>
<p>The boolean is derived from <code>process.env.PG_READ_ONLY !== 'false'</code>, not <code>=== 'true'</code>. This means the safest behaviour is the default — the user must opt out, not opt in.</p>

<h3>Two Anthropic models for generate_sql</h3>
<p>Sonnet is used for SQL generation where quality matters. Haiku is used for the one-sentence explanation — a much simpler task where the cheaper, faster model is sufficient.</p>

<h3>BFS for relationship traversal</h3>
<p>A Set-based BFS correctly handles cycles in the FK graph (e.g. self-referencing tables) and gives meaningful depth semantics. A simple recursive DFS could stack overflow on deeply connected schemas.</p>

</body>
</html>`;

const browser = await puppeteer.launch({ headless: true });
const page = await browser.newPage();
await page.setContent(html, { waitUntil: 'networkidle0' });

await page.pdf({
    path: 'pg-schema-explorer-mcp-documentation.pdf',
    format: 'A4',
    margin: { top: '20mm', bottom: '20mm', left: '15mm', right: '15mm' },
    printBackground: true,
});

await browser.close();
console.log('PDF generated: pg-schema-explorer-mcp-documentation.pdf');

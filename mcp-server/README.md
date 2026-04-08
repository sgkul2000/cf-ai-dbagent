# pg-schema-explorer-mcp

An MCP (Model Context Protocol) server that connects to any PostgreSQL database and exposes it as a set of tools an AI assistant can call. Point it at a database and ask Claude to explore schemas, describe tables, run queries, profile data quality, get index suggestions, and generate SQL from natural language.

![MCP server connected in Claude Desktop](screenshots/01-mcp-server-connected-claude-desktop.png)

---

## What it does

Once connected, Claude can:

- **Explore** the structure of any schema — tables, columns, types, keys
- **Describe** individual tables in depth — indexes, foreign keys, DDL
- **Traverse** the foreign key graph to understand how tables relate
- **Execute** read-only SQL queries safely
- **Explain** query plans in plain English
- **Profile** data quality — null rates, distinct counts, min/max/avg, top values
- **Suggest** missing indexes and flag unused ones
- **Generate SQL** from a natural language question using Claude

---

## Demo

### Exploring a schema
Ask Claude to explore your database and it will map out every table, column, and relationship.

![Schema exploration showing tables and views](screenshots/03-explore-schema-result-tables-and-views.png)

### Relationship graph
Claude can traverse the foreign key graph and render an ERD-style diagram showing how tables connect.

![ERD diagram generated from find_relationships](screenshots/04-find-relationships-erd-diagram.png)

### Natural language to SQL
Describe what you want in plain English — Claude generates the query, runs it, and shows the results.

![Generate SQL for customers who rented more than 40 films](screenshots/05-generate-sql-customers-rented-40-films.png)

### Data profiling
Profile any table to surface data quality issues — anomalous sequences, sparse columns, zero-value records.

![Payment table profiled showing anomalies](screenshots/08-profile-table-payment-full-analysis.png)

### Multi-step analysis
Claude can chain tools together — traverse relationships, generate a join query, execute it, and interpret the results.

![Multi-step query joining inventory, rental, payment](screenshots/09-find-relationships-inventory-depth2.png)
![Revenue query results by store](screenshots/11-multi-step-revenue-query-results.png)

---

## Prerequisites

- Node.js 18+
- A running PostgreSQL instance
- Claude Desktop (for MCP integration)
- An Anthropic API key (only required for the `generate_sql` tool)

---

## Installation

```bash
git clone <repo-url>
cd pg-schema-explorer-mcp
npm install
```

---

## Configuration

Create a `.env` file in the project root. You can use either a connection URI or individual fields.

**Option A — connection URI (recommended)**
```
PG_CONNECTION_STRING=postgresql://user:password@localhost:5432/mydb
```

**Option B — individual fields**
```
PG_HOST=localhost
PG_PORT=5432
PG_DATABASE=mydb
PG_USER=postgres
PG_PASSWORD=secret
```

**All environment variables**

| Variable | Default | Description |
|---|---|---|
| `PG_CONNECTION_STRING` | — | Full connection URI. Takes priority over individual fields. |
| `PG_HOST` | `localhost` | Database host |
| `PG_PORT` | `5432` | Database port |
| `PG_DATABASE` | `postgres` | Database name |
| `PG_USER` | `postgres` | Database user |
| `PG_PASSWORD` | `` | Database password |
| `PG_SCHEMA` | `public` | Default schema |
| `PG_READ_ONLY` | `true` | Block write queries on the `execute_query` tool. Set to `false` to allow writes through the read path. |
| `PG_WRITE_ENABLED` | — | Set to `true` to register the `execute_write` tool. Not set by default — the tool does not exist until explicitly enabled. |
| `PG_MAX_ROWS` | `1000` | Maximum rows returned per query |
| `PG_QUERY_TIMEOUT` | `30000` | Query timeout in milliseconds |
| `PG_MIN_CONNECTIONS` | `1` | Minimum pool connections |
| `PG_MAX_CONNECTIONS` | `10` | Maximum pool connections |
| `ANTHROPIC_API_KEY` | — | Required for `generate_sql` only |

---

## Claude Desktop setup

Add the following to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "pg-schema-explorer": {
      "command": "node",
      "args": ["/absolute/path/to/pg-schema-explorer-mcp/src/server.js"],
      "env": {
        "PG_CONNECTION_STRING": "postgresql://user:password@localhost:5432/mydb",
        "PG_READ_ONLY": "true",
        "ANTHROPIC_API_KEY": "sk-ant-..."
      }
    }
  }
}
```

![Tool permission prompt in Claude Desktop](screenshots/02-explore-schema-tool-permission.png)

---

## Tools reference

### `explore_schema`
Lists all tables in a schema with their columns, primary keys, and foreign keys.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `schema_name` | string | `public` | Schema to explore |
| `table_filter` | string | — | Optional substring to filter table names |

---

### `describe_table`
Deep dive into a single table — columns, types, indexes, foreign keys in both directions, row count estimate, and DDL.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `table_name` | string | required | Table to describe |
| `schema_name` | string | `public` | Schema name |

---

### `find_relationships`
Traverses the foreign key graph starting from a given table. Returns nodes (tables) and edges (FK connections) up to a specified depth.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `table_name` | string | required | Starting table |
| `schema_name` | string | `public` | Schema name |
| `depth` | number | `1` | Hops to traverse |

---

### `generate_sql`
Generates a SQL SELECT statement from a natural language question using Claude. Requires `ANTHROPIC_API_KEY`.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `question` | string | required | Natural language question |
| `schema_name` | string | `public` | Schema to use for context |

---

### `execute_query`
Executes a SQL query and returns the results. Enforces read-only mode by default.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `sql` | string | required | SQL to execute |
| `row_limit` | number | `1000` | Maximum rows to return |

---

### `explain_query`
Runs `EXPLAIN (ANALYZE, BUFFERS)` on a query and returns the plan, parsed metrics, and a plain-English interpretation.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `sql` | string | required | SQL to explain |

---

### `profile_table`
Analyses the actual data in a table — null rates, distinct counts, min/max/avg for numeric columns, and top values for low-cardinality columns.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `table_name` | string | required | Table to profile |
| `schema_name` | string | `public` | Schema name |

---

### `suggest_indexes`
Reads PostgreSQL runtime statistics to find tables with heavy sequential scans (missing indexes), foreign key columns without indexes, and existing indexes that are never used.

| Parameter | Type | Default | Description |
|---|---|---|---|
| `schema_name` | string | `public` | Schema to analyse |
| `table_name` | string | — | Limit to a specific table |

---

### `execute_write` ⚠️ requires `PG_WRITE_ENABLED=true`

Executes a SQL write or DDL statement and returns the result. This tool is **not registered** unless `PG_WRITE_ENABLED=true` is explicitly set — MCP clients cannot discover or call it otherwise.

| Parameter | Type | Description |
|---|---|---|
| `sql` | string | The SQL statement to execute (INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, etc.) |
| `reason` | string | Brief explanation of why this write is needed (metadata only — never executed) |

**On success:**
```json
{ "success": true, "command": "INSERT", "rowCount": 1, "message": "Statement executed successfully" }
```

**On error:**
```json
{ "success": false, "error": "relation \"nonexistent\" does not exist" }
```

> ⚠️ **This tool does not enforce human approval.** It trusts the calling agent or client to have obtained explicit approval before invoking it. The `reason` field exists to make the intent visible in logs and conversation history — it is never executed as SQL.

**Recommended production config** — safe reads and approved writes simultaneously:
```env
PG_READ_ONLY=true       # execute_query stays read-only (keyword blocklist + READ ONLY transaction)
PG_WRITE_ENABLED=true   # execute_write is registered as a separate, explicit write path
```
These two variables control independent paths and do not conflict. `PG_READ_ONLY` protects `execute_query`. `PG_WRITE_ENABLED` enables `execute_write`. Both can be `true` at the same time.

---

## Resources

Three MCP resources are also exposed:

| Resource | URI | Returns |
|---|---|---|
| List schemas | `postgres://schemas` | All non-system schema names |
| List tables | `postgres://schemas/{schema}/tables` | Tables in a schema with their type |
| Table DDL | `postgres://tables/{table}/ddl` | `CREATE TABLE` statement. Supports `schema.table` format. |

---

## Safety

- **Read-only by default** — `PG_READ_ONLY=true` (the default) blocks any `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, or other write keywords on the `execute_query` tool via two independent layers: (1) an application-level keyword blocklist and (2) a `BEGIN READ ONLY` PostgreSQL transaction.
- **Write tool is opt-in** — the `execute_write` tool does not exist unless `PG_WRITE_ENABLED=true` is explicitly set. MCP clients cannot discover, call, or even see the tool when it is disabled.
- **Row limit** — `execute_query` results are automatically capped at `PG_MAX_ROWS` (default 1000) unless a `LIMIT` is already present. `execute_write` has no row limit (DDL operations like `CREATE INDEX` have no result rows).
- **Parameterized queries** — all introspection queries use `$1, $2` placeholders. No user input is ever interpolated into SQL strings.
- **Read-only transactions** — `execute_query` and `explain_query` wrap every query in `BEGIN READ ONLY`. `execute_write` uses a standard `BEGIN` / `COMMIT` / `ROLLBACK` transaction.

---

## Project structure

```
src/
├── config.js            # Environment variable config
├── server.js            # MCP server entry point — registers all tools and resources
├── db/
│   ├── pool.js          # pg.Pool singleton
│   ├── introspection.js # information_schema + pg_catalog query functions
│   └── safety.js        # Read-only enforcement, row limiting, comment stripping
├── tools/
│   ├── schema.js        # exploreSchema, describeTable, findRelationships
│   ├── query.js         # executeQuery, explainQuery
│   ├── profiling.js     # profileTable
│   └── optimization.js  # suggestIndexes
└── nlsql/
    ├── prompts.js       # System prompt + schema context builder
    └── generator.js     # generateSql — Anthropic API calls
```

---

## Example prompts to try

```
Explore the public schema and give me an overview of what this database is for.

Describe the payment table in detail.

Find all tables related to film up to depth 2 and show me how they connect.

Show me the top 10 customers by total amount spent.

Which film categories generate the most revenue?

Find all films that have never been rented.

Generate SQL to find customers who rented more than 40 films.

Profile the payment table and tell me if there's anything unusual about the data.

Suggest indexes for the public schema — are there any missing or wasted indexes?

Find relationships between inventory, rental, and payment up to depth 2, then write a query that joins all of them to show which store makes the most money.
```

---

## Tech stack

| Concern | Package |
|---|---|
| MCP server | `@modelcontextprotocol/sdk` |
| PostgreSQL | `pg` (node-postgres) |
| Environment vars | `dotenv` |
| NL-to-SQL | `@anthropic-ai/sdk` |

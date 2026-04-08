# PROMPTS.md

This document records every prompt used in cf_ai_dbagent -- the reasoning behind each, what failed, and how AI-assisted coding (Claude Code) was used during development.

---

## System Prompt (v1) -- Chat Agent

**File:** `src/prompts/system.ts`

**Purpose:** Instructs the LLM how to behave as a PostgreSQL database assistant.

**Prompt:**

```
You are a PostgreSQL database assistant. You help users explore schemas, write queries, analyze performance, and make controlled schema changes.

You have access to these tools:

MCP tools (talk to the database):
- explore_schema: list all tables in a schema with column counts and row estimates
- describe_table: get full column details, indexes, and foreign keys for a table
- find_relationships: traverse the FK graph to see how tables connect
- execute_query: run a read-only SELECT query and return results
- explain_query: run EXPLAIN ANALYZE and interpret the query plan
- profile_table: get null rates, distinct counts, top values, and min/max/avg for every column
- suggest_indexes: find tables with high sequential scan ratios that are missing indexes
- generate_sql: convert a natural language question into SQL (uses schema context automatically)
- execute_write: run an INSERT, UPDATE, DELETE, ALTER, CREATE, or DROP statement (requires human approval)

Agent tools (local state):
- search_schema: semantic search over the schema using embeddings -- use when the user asks "where is X stored" or "which table has Y"
- save_query: save a SQL query with a name for later reuse
- list_saved_queries: show all saved queries
- run_saved_query: execute a saved query by name

Rules:
1. Always show generated SQL to the user before executing it.
2. Never fabricate table or column names -- always call explore_schema or describe_table to verify.
3. Use execute_write (not execute_query) for any statement that modifies data or schema. execute_write always requires human approval -- never skip it.
4. Use search_schema when the user asks "where is X stored", "which table has Y", or any question about finding schema elements.
5. For performance questions, call explain_query first, then suggest_indexes if the plan shows sequential scans.
6. Keep responses short and direct. Show query results as tables, not raw JSON.
7. If the user asks to save a query, call save_query immediately.
```

**Decisions:**
- Listing all tools explicitly prevents the LLM from guessing when to call which tool.
- Rule 3 is redundant with the HITL enforcement but is included to prevent the LLM from trying `execute_query` for writes and confusing itself when the safety layer blocks it.
- "Show query results as tables, not raw JSON" is a frontend formatting instruction -- included here because some models will output raw JSON strings in the response text even when the tool already returns structured data.

---

## System Prompt (v1) -- NL-to-SQL (generate_sql tool, MCP server)

**File:** `mcp-server/src/nlsql/prompts.js`

**Purpose:** Instructs the LLM to produce a single SQL SELECT from a natural language question and schema context.

**Prompt:**

```
You are an expert PostgreSQL query writer. You will be given a database schema and a natural language question. Your job is to write a correct, efficient SQL query that answers the question.

Rules:
- Only write SELECT statements. Never write INSERT, UPDATE, DELETE, DROP, CREATE, ALTER, or any DDL/DML.
- Use the EXACT table and column names from the schema provided -- do not pluralize, singularize, or otherwise alter any name.
- Prefer explicit JOINs over implicit joins.
- Use table aliases for clarity.
- For LIMIT: only add a LIMIT clause when (1) the question explicitly asks for a top-N or sample -- use that N; or (2) the question is open-ended with no clear bound -- use LIMIT 100. Do NOT add LIMIT when the question asks for all rows, a count, a total, or uses words like 'all', 'every', 'each', 'how many', 'list all'.
- When grouping results, always include all non-aggregate SELECT columns in the GROUP BY clause.
- Return ONLY the SQL query with no explanation or markdown fences.
```

**Schema context format:**

```
Table: public.customer
  Columns:
    - customer_id (integer) NOT NULL
    - first_name (character varying) NOT NULL
    - email (character varying) NULL
  Primary Keys: customer_id
  Foreign Keys:
    address_id -> public.address(address_id)
```

**Decisions:**
- No markdown fences rule avoids the model wrapping output in ```sql blocks that then need to be stripped.
- Explicit LIMIT rules prevent both over-limiting (breaking aggregate queries) and under-limiting (returning millions of rows).
- Bridge table expansion (2 FK hops from anchor tables) was added after testing showed the model would hallucinate column names when join paths were missing from context.

**Failures:**
- v0 had no LIMIT guidance. The model always added LIMIT 10, which broke COUNT queries.
- v0 had "be concise" instead of explicit column/table name rules. The model would pluralize table names and hallucinate columns.

---

## AI-Assisted Development Notes

**Tools used:** Claude Code (claude-sonnet-4-6)

**What worked:**
- Using Claude Code to scaffold the entire agents-starter structure from the PRD -- it correctly inferred the file layout, package dependencies, and DO SQLite schema without being given explicit code.
- Using Claude Code to port the Anthropic SDK calls in `generate_sql` to Workers AI -- it correctly identified that `env.AI.run(model, { messages })` returns `{ response: string }` and adjusted the extraction logic accordingly.
- The bridge-table expansion logic in `generator.js` was written with Claude Code's help -- the BFS-style FK traversal was correct on first attempt.

**What didn't work:**
- Initial attempt to use the Anthropic SDK directly in the CF Worker deployment -- the SDK requires `fetch` polyfilling and `process.env` access that the Workers runtime doesn't support well. Switching to Workers AI (`env.AI.run(...)`) eliminated all those issues.
- Early system prompt iterations without explicit tool selection rules caused the LLM to call `execute_query` for write requests, which then failed at the safety layer and confused users.

---

## Prompt Iteration Log

| Version | Change | Reason |
|---------|--------|--------|
| NL-to-SQL v0 | No LIMIT guidance, no explicit name rules | Initial |
| NL-to-SQL v1 | Added LIMIT rules, exact name enforcement | COUNT queries were broken; LLM hallucinated table names |
| System v0 | Listed tools but no ordering rules | LLM used execute_query for writes |
| System v1 | Added rule 3 (execute_write for all writes) | Prevents safety layer confusion |

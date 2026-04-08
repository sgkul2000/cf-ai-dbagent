import { tool } from "ai";
import type { DatabaseAgent } from "../server.js";
import { safeSchema } from "../util/sanitize-schema.js";

/**
 * Agent-side tools for managing saved queries and query history.
 * These run in the Durable Object and read/write DO SQLite directly.
 */
export function makeQueryTools(agent: DatabaseAgent) {
  return {
    save_query: tool({
      description:
        "Save a SQL query with a name so it can be reused later. Call this when the user says 'save this query as X' or 'remember this as X'.",
      parameters: safeSchema<{ name: string; sql_text: string; description?: string }>({
        type: "object",
        properties: {
          name:        { type: "string", description: "Short memorable name for the query" },
          sql_text:    { type: "string", description: "The SQL query to save" },
          description: { type: "string", description: "Optional description of what the query does" },
        },
        required: ["name", "sql_text"],
      }),
      execute: async ({ name, sql_text, description }) => {
        try {
          agent.sql`
            INSERT INTO saved_queries (name, sql_text, description)
            VALUES (${name}, ${sql_text}, ${description ?? null})
            ON CONFLICT (name) DO UPDATE SET
              sql_text = excluded.sql_text,
              description = excluded.description
          `;
          return { success: true, name };
        } catch (err: unknown) {
          return {
            success: false,
            error: err instanceof Error ? err.message : String(err),
          };
        }
      },
    }),

    list_saved_queries: tool({
      description:
        "List all saved queries. Call this when the user asks 'what queries do I have saved?' or 'show my saved queries'.",
      parameters: safeSchema({ type: "object", properties: {} }),
      execute: async () => {
        const rows = [
          ...agent.sql`
            SELECT name, description, use_count, created_at
            FROM saved_queries
            ORDER BY use_count DESC, created_at DESC
          `,
        ];
        if (rows.length === 0) return { queries: [], message: "No saved queries yet." };
        return { queries: rows };
      },
    }),

    run_saved_query: tool({
      description:
        "Execute a previously saved query by name. Call this when the user says 'run my X query' or 'execute the X query'.",
      parameters: safeSchema<{ name: string }>({
        type: "object",
        properties: {
          name: { type: "string", description: "Name of the saved query to run" },
        },
        required: ["name"],
      }),
      execute: async ({ name }) => {
        const rows = [
          ...agent.sql`
            SELECT sql_text FROM saved_queries WHERE name = ${name} LIMIT 1
          `,
        ];
        if (rows.length === 0) {
          return { success: false, error: `No saved query named '${name}'.` };
        }
        const { sql_text } = rows[0] as { sql_text: string };

        // Update usage stats.
        agent.sql`
          UPDATE saved_queries
          SET use_count = use_count + 1, last_used_at = datetime('now')
          WHERE name = ${name}
        `;

        // Delegate actual execution to the MCP execute_query tool via the MCP client.
        // This keeps the read-only enforcement on the MCP server.
        const result = await agent.mcpManager.callTool("execute_query", { sql: sql_text });

        // Log to history.
        try {
          agent.sql`
            INSERT INTO query_history (sql_text, label, approval_status)
            VALUES (${sql_text}, ${name}, 'auto')
          `;
        } catch {
          // Non-fatal -- history logging should not break the response.
        }

        return result;
      },
    }),
  };
}

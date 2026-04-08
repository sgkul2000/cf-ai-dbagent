import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { tool } from "ai";
import { safeSchema } from "../util/sanitize-schema.js";

function extractText(content: unknown): string {
  if (Array.isArray(content)) {
    const textPart = content.find(
      (c): c is { type: "text"; text: string } =>
        typeof c === "object" && c !== null && (c as { type: string }).type === "text"
    );
    if (textPart) return textPart.text;
  }
  return JSON.stringify(content);
}

// ---------------------------------------------------------------------------
// McpClientManager -- wraps @modelcontextprotocol/sdk Client,
// converts tools to ai@4 format, adds HITL gate for execute_write.
// ---------------------------------------------------------------------------
export class McpClientManager {
  private client: Client | null = null;
  // Raw MCP tool schemas, keyed by name -- used to rebuild execute_write execute fn
  private _rawTools: Array<{ name: string; description?: string; inputSchema: Record<string, unknown> }> = [];

  async connect(url: string): Promise<void> {
    this.client = new Client(
      { name: "cf-ai-dbagent", version: "0.1.0" },
      { capabilities: {} }
    );
    const transport = new StreamableHTTPClientTransport(new URL(url));
    await this.client.connect(transport);
    const { tools } = await this.client.listTools();
    this._rawTools = tools as typeof this._rawTools;
  }

  isConnected(): boolean {
    return this.client !== null;
  }

  /**
   * Call an MCP tool directly (used by agent-side tools like health checks
   * and run_saved_query that need to call MCP tools outside of streamText).
   */
  async callTool(name: string, args: Record<string, unknown>): Promise<string> {
    if (!this.client) throw new Error("MCP client not connected");
    const result = await this.client.callTool({ name, arguments: args });
    return extractText(result.content);
  }

  /**
   * Returns tools ready for streamText.
   *
   * - All read-only tools: server-side (have execute function, call MCP directly).
   * - execute_write: client-side (no execute) -- HITL approval required.
   *   The frontend calls addToolResult({ result: "approved" | "rejected" }).
   *   When approved, the LLM is instructed by the system prompt to call
   *   run_approved_write with the same SQL.
   * - run_approved_write: server-side -- only called after user approves.
   */
  getAITools(): Record<string, ReturnType<typeof tool>> {
    const tools: Record<string, ReturnType<typeof tool>> = {};
    let hasExecuteWrite = false;

    for (const mcpTool of this._rawTools) {
      if (mcpTool.name === "execute_write") {
        hasExecuteWrite = true;
        continue; // handled separately below
      }

      const captured = mcpTool;
      tools[mcpTool.name] = tool({
        description: mcpTool.description ?? mcpTool.name,
        // safeSchema passes the raw JSON schema directly to the ai SDK,
        // bypassing zod-to-json-schema which adds $schema / additionalProperties
        // fields that cause InferenceUpstreamError on Cloudflare Workers AI.
        parameters: safeSchema(mcpTool.inputSchema),
        execute: async (args: unknown) => {
          return this.callTool(captured.name, args as Record<string, unknown>);
        },
      });
    }

    if (hasExecuteWrite) {
      const writeParams = safeSchema<{ sql: string; reason: string }>({
        type: "object",
        properties: {
          sql:    { type: "string", description: "The SQL statement to execute" },
          reason: { type: "string", description: "Brief explanation of why this operation is needed" },
        },
        required: ["sql", "reason"],
      });

      // Client-side gate -- NO execute function.
      // Streams the tool call to the frontend so it can render approval UI.
      tools["execute_write"] = tool({
        description:
          "Propose a SQL write or DDL operation for human approval. This tool does NOT execute anything -- it shows the SQL to the user and waits for them to approve or reject. After the user approves, call run_approved_write with the exact same SQL and reason.",
        parameters: writeParams,
        // No execute -- frontend handles this via addToolResult
      });

      // Server-side executor -- called by LLM after frontend returns "approved".
      tools["run_approved_write"] = tool({
        description:
          "Execute a SQL write that the user has already approved via execute_write. Only call this when the execute_write tool returned an approved result.",
        parameters: writeParams,
        execute: async ({ sql, reason }) => {
          return this.callTool("execute_write", { sql, reason });
        },
      });
    }

    return tools;
  }
}

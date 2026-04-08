import type { DatabaseAgent } from "../server.js";

interface HealthFinding {
  table: string;
  issue: string;
  severity: "info" | "warning" | "critical";
  detail?: string;
}

/**
 * Runs periodic database health checks via MCP tools and stores findings
 * in the DO SQLite health_checks table.
 *
 * Called by the DatabaseAgent alarm handler every 24 hours.
 */
export async function runHealthCheck(agent: DatabaseAgent): Promise<void> {
  const findings: HealthFinding[] = [];

  try {
    // 1. Check for missing indexes (high sequential scan ratio).
    const indexResult = await agent.mcpManager.callTool("suggest_indexes", {
      schema_name: "public",
    });
    const indexData =
      typeof indexResult === "string" ? JSON.parse(indexResult) : indexResult;
    if (Array.isArray(indexData?.suggestions)) {
      for (const s of indexData.suggestions) {
        findings.push({
          table: s.table_name ?? "unknown",
          issue: "High sequential scan ratio -- consider adding an index",
          severity: "warning",
          detail: `seq_scan: ${s.seq_scan}, idx_scan: ${s.idx_scan}`,
        });
      }
    }

    // 2. Check for tables without primary keys via explore_schema.
    const schemaResult = await agent.mcpManager.callTool("explore_schema", {
      schema_name: "public",
    });
    const schemaData =
      typeof schemaResult === "string"
        ? JSON.parse(schemaResult)
        : schemaResult;
    if (Array.isArray(schemaData?.tables)) {
      for (const t of schemaData.tables) {
        if (
          Array.isArray(t.primaryKeys) &&
          t.primaryKeys.length === 0 &&
          t.type !== "VIEW"
        ) {
          findings.push({
            table: t.name,
            issue: "Table has no primary key",
            severity: "warning",
          });
        }
      }
    }
  } catch (err: unknown) {
    findings.push({
      table: "__health_check__",
      issue: "Health check failed to complete",
      severity: "critical",
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  const severity =
    findings.some((f) => f.severity === "critical")
      ? "critical"
      : findings.some((f) => f.severity === "warning")
      ? "warning"
      : "info";

  // Persist findings.
  agent.sql`
    INSERT INTO health_checks (check_type, findings_json, severity)
    VALUES ('scheduled', ${JSON.stringify(findings)}, ${severity})
  `;

  // Broadcast to any connected WebSocket clients so the UI can show a badge.
  if (findings.length > 0) {
    agent.broadcast(
      JSON.stringify({
        type: "health_check",
        severity,
        count: findings.length,
      })
    );
  }
}

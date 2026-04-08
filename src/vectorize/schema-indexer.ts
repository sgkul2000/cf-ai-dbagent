import type { DatabaseAgent } from "../server.js";

interface TableInfo {
  name: string;
  columns: Array<{
    name: string;
    type: string;
    nullable: boolean;
  }>;
  primaryKeys: string[];
}

interface SchemaResult {
  tables: TableInfo[];
}

/**
 * Pulls all tables from the MCP server, generates embeddings via Workers AI,
 * and upserts them into Vectorize.
 *
 * Called on first cold start (when schema_cache is empty) and can be triggered
 * manually by the user ("reindex schema").
 *
 * Each vector represents one table -- the text embedded is a description of
 * the table name, column names, and types. Metadata stored alongside each
 * vector enables search_schema to return actionable results without a DB round-trip.
 */
export async function indexSchema(agent: DatabaseAgent): Promise<{ indexed: number }> {
  if (!agent.env.VECTORIZE) {
    console.warn("indexSchema: VECTORIZE binding not available, skipping");
    return { indexed: 0 };
  }
  // Fetch all tables from the MCP server.
  const rawResult = await agent.mcpManager.callTool("explore_schema", {
    schema_name: "public",
  });
  const schemaResult: SchemaResult =
    typeof rawResult === "string" ? JSON.parse(rawResult) : rawResult;

  if (!schemaResult?.tables?.length) {
    console.warn("indexSchema: explore_schema returned no tables");
    return { indexed: 0 };
  }

  const tables = schemaResult.tables;
  const BATCH_SIZE = 100; // Vectorize upsert limit per batch
  let indexed = 0;

  for (let i = 0; i < tables.length; i += BATCH_SIZE) {
    const batch = tables.slice(i, i + BATCH_SIZE);

    // Build text representations for embedding.
    const texts = batch.map((t) => {
      const cols = t.columns
        .map((c) => `${c.name} (${c.type})`)
        .join(", ");
      return `Table: ${t.name}. Columns: ${cols}.`;
    });

    // Generate embeddings -- one per table.
    const embeddingResult = await agent.env.AI.run(
      "@cf/baai/bge-base-en-v1.5" as BaseAiTextEmbeddingsModels,
      { text: texts }
    );

    const vectors: VectorizeVector[] = batch.map((t, idx) => ({
      id: `table:public:${t.name}`,
      values: embeddingResult.data[idx],
      metadata: {
        table_name: t.name,
        schema_name: "public",
        column_names: t.columns.map((c) => c.name).join(", "),
        primary_keys: t.primaryKeys.join(", "),
        column_count: t.columns.length,
      },
    }));

    await agent.env.VECTORIZE.upsert(vectors);

    // Update schema_cache in DO SQLite.
    for (const t of batch) {
      agent.sql`
        INSERT INTO schema_cache (table_name, schema_name, embedding_id, updated_at)
        VALUES (${t.name}, 'public', ${"table:public:" + t.name}, datetime('now'))
        ON CONFLICT (table_name) DO UPDATE SET
          embedding_id = excluded.embedding_id,
          updated_at = excluded.updated_at
      `;
    }

    indexed += batch.length;
  }

  console.log(`indexSchema: indexed ${indexed} tables into Vectorize`);
  return { indexed };
}

import { tool } from "ai";
import type { DatabaseAgent } from "../server.js";
import { safeSchema } from "../util/sanitize-schema.js";

/**
 * Agent-side tool for semantic schema search via Vectorize.
 * Embeddings are populated by the schema indexer on first cold start.
 */
export function makeSchemaTools(agent: DatabaseAgent) {
  return {
    search_schema: tool({
      description:
        "Semantic search over the database schema using embeddings. Call this when the user asks 'where is X stored?', 'which table has Y?', or any question about finding schema elements by concept rather than name.",
      parameters: safeSchema<{ query: string; top_k?: number }>({
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "The concept or field to search for, e.g. 'customer email address', 'product inventory count'",
          },
          top_k: {
            type: "number",
            description: "Number of top matches to return (1-20, default 5)",
          },
        },
        required: ["query"],
      }),
      execute: async ({ query, top_k }) => {
        const k = top_k ?? 5;
        if (!agent.env.VECTORIZE) {
          return { results: [], message: "Schema search is not available in local dev -- deploy to use Vectorize." };
        }
        try {
          // Embed the query with the same model used during indexing.
          const embeddingResult = await agent.env.AI.run(
            "@cf/baai/bge-base-en-v1.5" as BaseAiTextEmbeddingsModels,
            { text: [query] }
          );
          const queryVector = embeddingResult.data[0];

          // Query Vectorize.
          const matches = await agent.env.VECTORIZE.query(queryVector, {
            topK: k,
            returnMetadata: "all",
          });

          if (matches.matches.length === 0) {
            return {
              results: [],
              message:
                "No schema matches found. The schema index may be empty -- try asking me to reindex first.",
            };
          }

          return {
            results: matches.matches.map((m) => ({
              score: m.score,
              ...m.metadata,
            })),
          };
        } catch (err: unknown) {
          return {
            error: err instanceof Error ? err.message : String(err),
            results: [],
          };
        }
      },
    }),
  };
}

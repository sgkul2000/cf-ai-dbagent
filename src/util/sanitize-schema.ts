import { jsonSchema } from "ai";

/**
 * Strips fields from JSON schemas that cause Cloudflare Workers AI
 * (llama-3.3-70b-instruct-fp8-fast and friends) to return internal errors:
 *
 *  - $schema        — draft-07 URL added by zod-to-json-schema; models don't expect it
 *  - additionalProperties — zod adds this as `false`; some models reject it
 *  - integer type   — convert to "number"; fp8-fast model doesn't support "integer"
 *  - default        — inline defaults confuse tool-call parsing
 *
 * Works recursively so nested objects are sanitized too.
 */
export function sanitizeJsonSchemaObj(
  raw: Record<string, unknown>
): Record<string, unknown> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { $schema, additionalProperties, default: _default, ...rest } =
    raw as Record<string, unknown>;

  // Normalise integer → number at any level
  if (rest.type === "integer") rest.type = "number";

  // Recurse into properties
  if (rest.properties && typeof rest.properties === "object") {
    const sanitizedProps: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(
      rest.properties as Record<string, unknown>
    )) {
      sanitizedProps[key] = sanitizeJsonSchemaObj(val as Record<string, unknown>);
    }
    rest.properties = sanitizedProps;
  }

  // Recurse into items (array schemas)
  if (rest.items && typeof rest.items === "object") {
    rest.items = sanitizeJsonSchemaObj(rest.items as Record<string, unknown>);
  }

  return rest;
}

/**
 * Wraps a raw JSON schema object in the ai-SDK's `jsonSchema()` helper after
 * sanitising it.  Pass the result directly as a tool's `parameters` field —
 * it bypasses the Zod → zod-to-json-schema pipeline entirely.
 */
// The type parameter T lets callers specify the expected args shape so that
// `tool({ parameters: safeSchema<MyArgs>(...), execute: async (args) => { ... } })`
// has properly typed execute callbacks.
export function safeSchema<T = Record<string, unknown>>(raw: Record<string, unknown>) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return jsonSchema<T>(sanitizeJsonSchemaObj(raw) as any);
}

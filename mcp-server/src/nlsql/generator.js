import { config } from "../config.js";
import { exploreSchema } from "../tools/schema.js";
import { SYSTEM_PROMPT, buildSchemaContext, buildUserPrompt } from "./prompts.js";

/**
 * Parse the referenced table name out of a FK reference string.
 * Input format:  'schema.tablename(column)'
 * Returns:       'tablename'
 */
const parseRefTable = (references) => {
    try {
        return references.split('.')[1].split('(')[0];
    } catch {
        return null;
    }
};

/**
 * Expand name-matched "anchor" tables by one FK hop to include bridge tables.
 *
 * Why: the question "Show customers in Canada" mentions 'customer' and
 * 'country' but the join path is customer → address → city → country.
 * Without 'address' and 'city' in context the LLM hallucinates columns.
 *
 * How: uses the FK metadata already fetched by exploreSchema() — zero
 * extra DB round-trips.
 *
 * @param {object[]} anchors   - Tables whose names appear in the question
 * @param {object[]} allTables - Full table list from exploreSchema()
 * @returns {object[]}         - anchors ∪ their immediate FK neighbours
 */
const expandWithBridgeTables = (anchors, allTables, hops = 2) => {
    // Start with the anchor set and walk the FK graph outward for `hops` rounds.
    // 2 hops covers chains like customer → address → city → country where
    // only "customer" appears in the question but "address" and "city" are
    // needed as intermediate join tables.
    let contextNames = new Set(anchors.map(t => t.name));

    for (let hop = 0; hop < hops; hop++) {
        const frontier = new Set(contextNames); // tables reachable so far this round
        for (const table of allTables) {
            for (const fk of table.foreignKeys) {
                const refTable = parseRefTable(fk.references);
                if (!refTable) continue;

                // table → frontier member  ⇒  table is a bridge
                if (frontier.has(refTable)) contextNames.add(table.name);
                // frontier member → refTable  ⇒  refTable is a bridge
                if (frontier.has(table.name)) contextNames.add(refTable);
            }
        }
    }

    return allTables.filter(t => contextNames.has(t.name));
};

export const generateSql = async ({ schemaName = config.schema, question, ai }) => {
    const workersAi = ai || config.ai;
    if (!workersAi) throw new Error("Workers AI binding is not available. Ensure the AI binding is configured in wrangler.toml.");

    const response = await exploreSchema(schemaName);

    // Step 1: find tables whose names appear in the question (anchors)
    const anchors = response.tables.filter(t =>
        question.toLowerCase().includes(t.name.toLowerCase())
    );

    // Step 2: expand anchors with their 1-hop FK neighbours so bridge tables
    // like 'address', 'city', 'inventory' are included even when not named
    // in the question. Fall back to all tables when no anchors match.
    // When no table names appear in the question at all, fall back to the full
    // schema so the model can figure out which tables are relevant.
    // When anchors are found, expand 2 hops for most join chains, but use 3
    // hops when the anchor set is small (≤ 2 tables) to cover deep paths like
    // customer → address → city → country without flooding context when many
    // anchors are already present (which implies the model already has enough).
    const tables = anchors.length > 0
        ? expandWithBridgeTables(anchors, response.tables)
        : response.tables;

    const schemaContext = buildSchemaContext(schemaName, tables);
    const userPrompt = buildUserPrompt(schemaContext, question);

    // generate SQL
    const sqlResult = await workersAi.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
        messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: userPrompt },
        ],
        max_tokens: 1024,
    });

    const sql = (sqlResult.response || '').split('\n').filter(l => !l.startsWith('```')).join('\n').trim();

    // get plain-English explanation
    const explanationResult = await workersAi.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
        messages: [
            { role: 'user', content: `In one sentence, explain what this SQL query does:\n\n${sql}` },
        ],
        max_tokens: 256,
    });

    const explanation = (explanationResult.response || '').trim();

    return {
        question,
        sql,
        explanation,
        schemaUsed: schemaName,
        tablesInContext: tables.map(t => t.name),
    };
};
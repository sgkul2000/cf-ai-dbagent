export const SYSTEM_PROMPT = "You are an expert PostgreSQL query writer. You will be given a database schema and a natural language question. Your job is to write a correct, efficient SQL query that answers the question. Rules: Only write SELECT statements. Never write INSERT, UPDATE, DELETE, DROP, CREATE, ALTER, or any DDL/DML. Use the EXACT table and column names from the schema provided — do not pluralize, singularize, or otherwise alter any name. Prefer explicit JOINs over implicit joins. Use table aliases for clarity. For LIMIT: only add a LIMIT clause when (1) the question explicitly asks for a top-N or sample (e.g. 'top 5', 'top 10', 'a few examples') — use that N; or (2) the question is open-ended with no clear bound (e.g. 'show me some rentals') — use LIMIT 100. Do NOT add LIMIT when the question asks for all rows, a complete count, a total, an average, or uses words like 'all', 'every', 'each', 'how many', 'list all', or 'which'. When grouping results, always include all non-aggregate SELECT columns in the GROUP BY clause. Return ONLY the SQL query with no explanation or markdown fences.";

export const buildSchemaContext = (schemaName, tables) => {
    const tableBlocks = tables.map(table => {
        const colLines = table.columns.map(col =>
            `    - ${col.name} (${col.type}) ${col.nullable ? 'NULL' : 'NOT NULL'}`
        );
        const fkLines = table.foreignKeys.map(fk =>
            `    ${fk.column} -> ${fk.references}`
        );

        let block = `Table: ${schemaName}.${table.name}\n  Columns:\n${colLines.join('\n')}`;
        if (table.primaryKeys.length > 0) {
            block += `\n  Primary Keys: ${table.primaryKeys.join(', ')}`;
        }
        if (fkLines.length > 0) {
            block += `\n  Foreign Keys:\n${fkLines.join('\n')}`;
        }
        return block;
    });

    return tableBlocks.join('\n\n');
};

export const buildUserPrompt = (schemaContext, question) => {
    return `Schema:\n${schemaContext}\n\nQuestion: ${question}`;
};

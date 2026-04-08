import { config } from "../config.js";
import { getPool } from "../db/pool.js";
import { getColumns } from "../db/introspection.js";

const NUMERIC_TYPES = new Set([
  'integer', 'bigint', 'smallint', 'numeric', 'decimal',
  'real', 'double precision', 'float4', 'float8'
]);

const DATE_TYPES = new Set([
  'date', 'timestamp', 'timestamp without time zone', 'timestamp with time zone'
]);

export const profileTable = async ({ tableName, schemaName = config.schema }) => {
    const pool = getPool();
    const client = await pool.connect();
    try {
        const columns = await getColumns(client, schemaName, tableName);
        if (columns.length === 0) {
            throw new Error(`Table '${schemaName}.${tableName}' not found.`);
        }

        // exact row count
        const countResult = await client.query(
            `SELECT COUNT(*) AS count FROM ${schemaName}."${tableName}"`
        );
        const rowCount = parseInt(countResult.rows[0].count);

        const profiledColumns = [];

        for (const col of columns) {
            const colName = `"${col.column_name}"`;
            const dataType = col.data_type;

            // null count and distinct count for every column
            const statsResult = await client.query(
                `SELECT
                    COUNT(*) FILTER (WHERE ${colName} IS NULL) AS null_count,
                    COUNT(DISTINCT ${colName}) AS distinct_count
                FROM ${schemaName}."${tableName}"`
            );
            const nullCount = parseInt(statsResult.rows[0].null_count);
            const distinctCount = parseInt(statsResult.rows[0].distinct_count);
            const nullPct = rowCount > 0 ? parseFloat(((nullCount / rowCount) * 100).toFixed(2)) : 0;

            const entry = { column: col.column_name, type: dataType, nullCount, nullPct, distinctCount };

            // min, max, avg for numeric types
            if (NUMERIC_TYPES.has(dataType)) {
                const numResult = await client.query(
                    `SELECT MIN(${colName}) AS min, MAX(${colName}) AS max, AVG(${colName}) AS avg
                    FROM ${schemaName}."${tableName}"`
                );
                entry.min = numResult.rows[0].min;
                entry.max = numResult.rows[0].max;
                entry.avg = numResult.rows[0].avg !== null ? parseFloat(parseFloat(numResult.rows[0].avg).toFixed(4)) : null;
            }

            // min, max for date/timestamp types
            if (DATE_TYPES.has(dataType)) {
                const dateResult = await client.query(
                    `SELECT MIN(${colName}) AS min, MAX(${colName}) AS max
                    FROM ${schemaName}."${tableName}"`
                );
                entry.min = dateResult.rows[0].min;
                entry.max = dateResult.rows[0].max;
            }

            // top 5 values for low-cardinality columns
            if (distinctCount > 0 && distinctCount <= 20) {
                const topResult = await client.query(
                    `SELECT ${colName} AS value, COUNT(*) AS frequency
                    FROM ${schemaName}."${tableName}"
                    GROUP BY ${colName}
                    ORDER BY frequency DESC
                    LIMIT 5`
                );
                entry.topValues = topResult.rows.map(r => ({
                    value: r.value,
                    frequency: parseInt(r.frequency),
                }));
            }

            profiledColumns.push(entry);
        }

        return {
            schema: schemaName,
            table: tableName,
            rowCount,
            columnCount: columns.length,
            columns: profiledColumns,
        };
    } finally {
        client.release();
    }
};

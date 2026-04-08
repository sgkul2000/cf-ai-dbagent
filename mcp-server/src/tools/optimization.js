import { config } from "../config.js";
import { getPool } from "../db/pool.js";

export const suggestIndexes = async ({ schemaName = config.schema, tableName } = {}) => {
    const pool = getPool();
    const client = await pool.connect();
    try {
        const params = tableName ? [schemaName, tableName] : [schemaName];
        const tableFilter = tableName ? `AND t.relname = $2` : '';

        // query 1 — tables with heavy sequential scans (missing indexes)
        const seqScanResult = await client.query(`
            SELECT
                n.nspname AS schema_name, t.relname AS table_name,
                s.seq_scan, s.idx_scan, s.n_live_tup AS row_count,
                s.seq_tup_read,
                CASE WHEN s.seq_scan > 0 THEN round(s.seq_tup_read::numeric / s.seq_scan, 0) ELSE 0 END AS avg_seq_tup_read
            FROM pg_catalog.pg_stat_user_tables s
            JOIN pg_catalog.pg_class t ON t.oid = s.relid
            JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace
            WHERE s.seq_scan > 10
                AND (s.idx_scan IS NULL OR s.idx_scan < s.seq_scan)
                AND s.n_live_tup > 1000
                AND n.nspname = $1
                ${tableFilter}
            ORDER BY s.seq_scan DESC LIMIT 20
        `, params);

        // query 2 — unused indexes
        const unusedIndexResult = await client.query(`
            SELECT
                n.nspname AS schema_name, t.relname AS table_name,
                i.relname AS index_name, s.idx_scan AS times_used,
                pg_size_pretty(pg_relation_size(ix.indexrelid)) AS index_size,
                pg_get_indexdef(ix.indexrelid) AS index_def
            FROM pg_catalog.pg_stat_user_indexes s
            JOIN pg_catalog.pg_index ix ON ix.indexrelid = s.indexrelid
            JOIN pg_catalog.pg_class t ON t.oid = ix.indrelid
            JOIN pg_catalog.pg_class i ON i.oid = ix.indexrelid
            JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace
            WHERE s.idx_scan = 0
                AND NOT ix.indisprimary AND NOT ix.indisunique
                AND n.nspname = $1
                ${tableFilter}
            ORDER BY pg_relation_size(ix.indexrelid) DESC LIMIT 20
        `, params);

        // query 3 — FK columns without an index
        const fkNoIndexResult = await client.query(`
            SELECT
                n.nspname AS schema_name, t.relname AS table_name,
                a.attname AS column_name, c2.relname AS referenced_table
            FROM pg_catalog.pg_constraint con
            JOIN pg_catalog.pg_class t ON t.oid = con.conrelid
            JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace
            JOIN pg_catalog.pg_class c2 ON c2.oid = con.confrelid
            JOIN pg_catalog.pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(con.conkey)
            WHERE con.contype = 'f'
                AND n.nspname = $1
                ${tableFilter}
                AND NOT EXISTS (
                    SELECT 1 FROM pg_catalog.pg_index ix
                    WHERE ix.indrelid = t.oid AND a.attnum = ANY(ix.indkey)
                )
            ORDER BY t.relname, a.attname
        `, params);

        // build suggestions from seq scans + unindexed FKs
        const suggestions = [];

        for (const row of seqScanResult.rows) {
            suggestions.push({
                type: 'missing_index',
                severity: 'high',
                table: `${row.schema_name}.${row.table_name}`,
                reason: `${row.seq_scan} sequential scans averaging ${row.avg_seq_tup_read} rows read per scan on a table with ${row.row_count} rows.`,
                suggestion: `Identify the most common WHERE clause columns on ${row.table_name} and add an index.`,
            });
        }

        for (const row of fkNoIndexResult.rows) {
            suggestions.push({
                type: 'unindexed_fk',
                severity: 'medium',
                table: `${row.schema_name}.${row.table_name}`,
                reason: `Foreign key column ${row.column_name} (references ${row.referenced_table}) has no index.`,
                suggestion: `CREATE INDEX ON ${row.schema_name}.${row.table_name} (${row.column_name});`,
            });
        }

        // build warnings from unused indexes
        const warnings = [];

        for (const row of unusedIndexResult.rows) {
            warnings.push({
                type: 'unused_index',
                severity: 'low',
                table: `${row.schema_name}.${row.table_name}`,
                index: row.index_name,
                size: row.index_size,
                timesUsed: row.times_used,
                definition: row.index_def,
                suggestion: `Consider dropping this index to reclaim ${row.index_size} of space: DROP INDEX ${row.index_name};`,
            });
        }

        return {
            schema: schemaName,
            table: tableName || null,
            suggestionCount: suggestions.length,
            warningCount: warnings.length,
            suggestions,
            warnings,
            note: 'Statistics are based on pg_stat_user_tables/pg_stat_user_indexes since last stats reset.',
        };
    } finally {
        client.release();
    }
};

import { config } from "../config.js";
import { getPool } from "../db/pool.js";
import { enforceReadOnly, applyRowLimit } from "../db/safety.js";

export const executeQuery = async ({ sql, rowLimit = config.maxRows }) => {
    enforceReadOnly(sql);
    const limitedSql = applyRowLimit(sql, rowLimit);

    const pool = getPool();
    const client = await pool.connect();
    try {
        await client.query('BEGIN READ ONLY');
        const response = await client.query(limitedSql);
        await client.query('COMMIT');

        const rows = response.rows.map(row => {
            const serialized = {};
            for (const [key, value] of Object.entries(row)) {
                if (value instanceof Date) {
                    serialized[key] = value.toISOString();
                } else if (Buffer.isBuffer(value)) {
                    serialized[key] = value.toString('hex');
                } else {
                    serialized[key] = value;
                }
            }
            return serialized;
        });

        return {
            columns: response.fields.map(f => f.name),
            rows,
            rowCount: rows.length,
            truncated: rows.length >= rowLimit,
        };
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}


export const executeWrite = async ({ sql, reason }) => {
    const trimmed = (sql ?? '').trim();
    if (!trimmed) {
        throw new Error('SQL statement is required and cannot be empty.');
    }

    const pool = getPool();
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const response = await client.query(trimmed);
        await client.query('COMMIT');

        return {
            success: true,
            command: response.command,
            rowCount: response.rowCount ?? 0,
            message: 'Statement executed successfully',
        };
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
};


export const explainQuery = async ({ sql }) => {
    enforceReadOnly(sql);

    const pool = getPool();
    const client = await pool.connect();
    try {
        await client.query('BEGIN READ ONLY');
        const response = await client.query(`EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) ${sql}`);
        await client.query('COMMIT');

        const plan = response.rows.map(r => r['QUERY PLAN']).join('\n');

        const metrics = {
            startup_cost:       parseFloat(plan.match(/cost=(\d+\.\d+)\.\./)?.[1]) || null,
            total_cost:         parseFloat(plan.match(/\.\.(\d+\.\d+)\s/)?.[1]) || null,
            estimated_rows:     parseInt(plan.match(/rows=(\d+)/)?.[1]) || null,
            actual_startup_ms:  parseFloat(plan.match(/actual time=(\d+\.\d+)\.\./)?.[1]) || null,
            actual_total_ms:    parseFloat(plan.match(/actual time=\d+\.\d+\.\.(\d+\.\d+)/)?.[1]) || null,
            actual_rows:        parseInt(plan.match(/actual time=.*rows=(\d+)/)?.[1]) || null,
            planning_time_ms:   parseFloat(plan.match(/Planning Time: (\d+\.\d+)/)?.[1]) || null,
            execution_time_ms:  parseFloat(plan.match(/Execution Time: (\d+\.\d+)/)?.[1]) || null,
        };

        const parts = [];
        if (plan.includes('Seq Scan'))                          parts.push('Uses a sequential scan — consider adding an index if this table is large.');
        if (plan.includes('Index Scan') ||
            plan.includes('Index Only Scan'))                   parts.push('Uses an index — good.');
        if (plan.includes('Hash Join'))                         parts.push('Uses a hash join — efficient for larger data sets.');
        if (plan.includes('Nested Loop'))                       parts.push('Uses a nested loop — efficient when the inner relation is small.');
        if (plan.includes('Sort'))                              parts.push('Performs a sort — an index on the ORDER BY columns could help.');
        if (metrics.execution_time_ms > 1000)                   parts.push(`Slow query: ${metrics.execution_time_ms}ms execution time.`);
        else if (metrics.execution_time_ms > 100)               parts.push(`Moderate query: ${metrics.execution_time_ms}ms — worth reviewing.`);
        else if (metrics.execution_time_ms !== null)            parts.push(`Fast query: ${metrics.execution_time_ms}ms.`);

        return {
            plan,
            metrics,
            interpretation: parts.join(' '),
        };
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}
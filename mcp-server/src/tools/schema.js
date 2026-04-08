import { config } from "../config.js"
import { getTables, getColumns, getPrimaryKeys, getForeignKeys, getIncomingForeignKeys, getIndexes, getRowCountEstimate, getTableDdl } from "../db/introspection.js"
import { getPool } from "../db/pool.js"

export const exploreSchema = async (schema = config.schema, tableFilter) => {
    const pool = getPool();
    const client = await pool.connect();
    try {
        let tables = await getTables(client, schema)

        // filter tables if filter exists
        if (tableFilter) tables = tables.filter((el) => el.table_name.includes(tableFilter))

        let tablesOutput = []
        for (const table of tables) {
            const [columns, PKs, FKs] = await Promise.all([
                getColumns(client, schema, table.table_name), 
                getPrimaryKeys(client, schema, table.table_name), 
                getForeignKeys(client, schema, table.table_name)
            ])
            tablesOutput.push({
                name: table.table_name,
                type: table.table_type,
                comment: table.comment,
                primaryKeys: PKs,
                columns: columns.map((el) => ({
                    name: el.column_name,
                    type: el.data_type,
                    nullable: el.is_nullable,
                    default: el.column_default,
                    comment: el.comment
                })),
                foreignKeys: FKs.map((el) => ({
                    column: el.column_name,
                    references: `${el.foreign_schema}.${el.foreign_table}(${el.foreign_column})`
                }))
            })
        }

        return {
            schema,
            tableCount: tables.length,
            tables: tablesOutput
        }
    } finally {
        client.release();
    }
}

export const describeTable = async ({ tableName, schemaName = config.schema }) => {
    const pool = getPool();
    const client = await pool.connect();
    try {
        const [columns, primaryKeys, foreignKeys, incomingForeignKeys, indexes, rowCountEstimate, ddl] = await Promise.all([
            getColumns(client, schemaName, tableName),
            getPrimaryKeys(client, schemaName, tableName),
            getForeignKeys(client, schemaName, tableName),
            getIncomingForeignKeys(client, schemaName, tableName),
            getIndexes(client, schemaName, tableName),
            getRowCountEstimate(client, schemaName, tableName),
            getTableDdl(client, schemaName, tableName),
        ]);

        if (columns.length === 0) {
            throw new Error(`Table '${schemaName}.${tableName}' not found.`);
        }

        return {
            schema: schemaName,
            table: tableName,
            rowCountEstimate,
            ddl,
            columns: columns.map(col => ({
                name: col.column_name,
                ordinal: col.ordinal_position,
                type: col.data_type,
                maxLength: col.character_maximum_length,
                numericPrecision: col.numeric_precision,
                numericScale: col.numeric_scale,
                nullable: col.is_nullable === 'YES',
                default: col.column_default,
                isPrimaryKey: primaryKeys.includes(col.column_name),
                comment: col.comment,
            })),
            indexes: indexes.map(idx => ({
                name: idx.index_name,
                unique: idx.is_unique,
                primary: idx.is_primary,
                columns: idx.columns,
                definition: idx.index_def,
            })),
            outgoingForeignKeys: foreignKeys.map(fk => ({
                column: fk.column_name,
                referencesSchema: fk.foreign_schema,
                referencesTable: fk.foreign_table,
                referencesColumn: fk.foreign_column,
                onUpdate: fk.update_rule,
                onDelete: fk.delete_rule,
            })),
            incomingForeignKeys: incomingForeignKeys.map(fk => ({
                fromSchema: fk.referencing_schema,
                fromTable: fk.referencing_table,
                fromColumn: fk.referencing_column,
                onColumn: fk.referenced_column,
            })),
        };
    } finally {
        client.release();
    }
}


export const findRelationships = async ({ tableName, schemaName = config.schema, depth = 1 }) => {
    const pool = getPool();
    const client = await pool.connect();
    try {
        const visited = new Set();
        const nodes = [];
        const edges = [];

        let currentLevel = [{ schema: schemaName, table: tableName }];

        for (let hop = 0; hop <= depth; hop++) {
            const nextLevel = [];

            for (const { schema, table } of currentLevel) {
                const key = `${schema}.${table}`;
                if (visited.has(key)) continue;
                visited.add(key);

                const rowCountEstimate = await getRowCountEstimate(client, schema, table);
                nodes.push({ schema, table, rowCountEstimate });

                const [outgoing, incoming] = await Promise.all([
                    getForeignKeys(client, schema, table),
                    getIncomingForeignKeys(client, schema, table),
                ]);

                for (const fk of outgoing) {
                    edges.push({
                        from: key,
                        to: `${fk.foreign_schema}.${fk.foreign_table}`,
                        fromColumn: fk.column_name,
                        toColumn: fk.foreign_column,
                        direction: 'outgoing',
                    });
                    nextLevel.push({ schema: fk.foreign_schema, table: fk.foreign_table });
                }

                for (const fk of incoming) {
                    edges.push({
                        from: `${fk.referencing_schema}.${fk.referencing_table}`,
                        to: key,
                        fromColumn: fk.referencing_column,
                        toColumn: fk.referenced_column,
                        direction: 'incoming',
                    });
                    nextLevel.push({ schema: fk.referencing_schema, table: fk.referencing_table });
                }
            }

            currentLevel = nextLevel;
        }

        return {
            root: `${schemaName}.${tableName}`,
            depth,
            nodeCount: nodes.length,
            nodes,
            edges,
        };
    } finally {
        client.release();
    }
}


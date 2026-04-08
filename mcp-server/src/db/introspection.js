


export async function getSchemas(client) {
  const result = await client.query(`
    SELECT schema_name 
    FROM information_schema.schemata 
    WHERE schema_name NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
    AND schema_name NOT LIKE 'pg_temp_%'
    AND schema_name NOT LIKE 'pg_toast_temp_%'
    ORDER BY schema_name;`);
  return result.rows.map(r => r.schema_name);
}



export async function getTables(client, schema) {
  const result = await client.query(`
    SELECT
        table_name,
        table_type,
        obj_description((quote_ident(table_schema) || '.' || quote_ident(table_name))::regclass, 'pg_class') AS comment
    FROM
        information_schema.tables
    WHERE
        table_schema = $1
    ORDER BY
        table_type, table_name;`, [schema]);
  return result.rows.map(r => {
    return {
        "table_name": r.table_name,
        "table_type": r.table_type,
        "comment": r.comment
    }
  });
}

export async function getColumns(client, schema, table) {
  const result = await client.query(`
    SELECT
      c.column_name,
      c.data_type,
      c.udt_name,
      c.character_maximum_length,
      c.numeric_precision,
      c.numeric_scale,
      c.is_nullable,
      c.column_default,
      c.ordinal_position,
      pgd.description AS comment
    FROM information_schema.columns c
    LEFT JOIN pg_catalog.pg_statio_all_tables st
      ON st.schemaname = c.table_schema AND st.relname = c.table_name
    LEFT JOIN pg_catalog.pg_description pgd
      ON pgd.objoid = st.relid AND pgd.objsubid = c.ordinal_position
    WHERE c.table_schema = $1 AND c.table_name = $2
    ORDER BY c.ordinal_position
  `, [schema, table]);
  return result.rows;
}

export async function getPrimaryKeys(client, schema, table) {
  const result = await client.query(`
    SELECT kcu.column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
      AND tc.table_schema = kcu.table_schema
    WHERE tc.constraint_type = 'PRIMARY KEY'
      AND tc.table_schema = $1 AND tc.table_name = $2
    ORDER BY kcu.ordinal_position
  `, [schema, table]);
  return result.rows.map(r => r.column_name);
}

export async function getForeignKeys(client, schema, table) {
  const result = await client.query(`
    SELECT
      kcu.column_name,
      ccu.table_schema AS foreign_schema,
      ccu.table_name AS foreign_table,
      ccu.column_name AS foreign_column,
      rc.update_rule,
      rc.delete_rule
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    JOIN information_schema.referential_constraints rc
      ON tc.constraint_name = rc.constraint_name AND tc.table_schema = rc.constraint_schema
    JOIN information_schema.constraint_column_usage ccu
      ON rc.unique_constraint_name = ccu.constraint_name
      AND rc.unique_constraint_schema = ccu.constraint_schema
    WHERE tc.constraint_type = 'FOREIGN KEY'
      AND tc.table_schema = $1 AND tc.table_name = $2
    ORDER BY kcu.column_name
  `, [schema, table]);
  return result.rows;
}

export async function getIncomingForeignKeys(client, schema, table) {
  const result = await client.query(`
    SELECT
      kcu.table_schema AS referencing_schema,
      kcu.table_name AS referencing_table,
      kcu.column_name AS referencing_column,
      ccu.column_name AS referenced_column
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    JOIN information_schema.referential_constraints rc
      ON tc.constraint_name = rc.constraint_name AND tc.table_schema = rc.constraint_schema
    JOIN information_schema.constraint_column_usage ccu
      ON rc.unique_constraint_name = ccu.constraint_name
      AND rc.unique_constraint_schema = ccu.constraint_schema
    WHERE tc.constraint_type = 'FOREIGN KEY'
      AND ccu.table_schema = $1 AND ccu.table_name = $2
    ORDER BY kcu.table_name, kcu.column_name
  `, [schema, table]);
  return result.rows;
}

export async function getIndexes(client, schema, table) {
  const result = await client.query(`
    SELECT
      i.relname AS index_name,
      ix.indisunique AS is_unique,
      ix.indisprimary AS is_primary,
      array_agg(a.attname ORDER BY array_position(ix.indkey, a.attnum)) AS columns,
      pg_get_indexdef(ix.indexrelid) AS index_def
    FROM pg_catalog.pg_class t
    JOIN pg_catalog.pg_namespace n ON n.oid = t.relnamespace
    JOIN pg_catalog.pg_index ix ON t.oid = ix.indrelid
    JOIN pg_catalog.pg_class i ON i.oid = ix.indexrelid
    JOIN pg_catalog.pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(ix.indkey)
    WHERE n.nspname = $1 AND t.relname = $2
    GROUP BY i.relname, ix.indisunique, ix.indisprimary, ix.indexrelid
    ORDER BY i.relname
  `, [schema, table]);
  return result.rows;
}

export async function getRowCountEstimate(client, schema, table) {
  const result = await client.query(`
    SELECT reltuples::bigint AS estimate
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = $1 AND c.relname = $2
  `, [schema, table]);
  return result.rows.length > 0 ? Number(result.rows[0].estimate) : -1;
}


export async function getTableDdl(client, schema, table) {
  const [columns, primaryKeys, foreignKeys] = await Promise.all([
    getColumns(client, schema, table),
    getPrimaryKeys(client, schema, table),
    getForeignKeys(client, schema, table),
  ]);

  const lines = [];

  // column lines
  for (const col of columns) {
    let line = `  ${col.column_name} ${col.data_type}`;
    if (col.is_nullable === 'NO') line += ' NOT NULL';
    if (col.column_default !== null) line += ` DEFAULT ${col.column_default}`;
    lines.push(line);
  }

  // primary key constraint
  if (primaryKeys.length > 0) {
    lines.push(`  PRIMARY KEY (${primaryKeys.join(', ')})`);
  }

  // foreign key constraints
  for (const fk of foreignKeys) {
    lines.push(`  FOREIGN KEY (${fk.column_name}) REFERENCES ${fk.foreign_schema}.${fk.foreign_table}(${fk.foreign_column})`);
  }

  return `CREATE TABLE ${schema}.${table} (\n${lines.join(',\n')}\n);`;
}

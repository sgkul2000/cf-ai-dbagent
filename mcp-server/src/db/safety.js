import { config } from "../config.js"

const isWriteQuery = (sql) => {
    
    // strip comments
    const commentRegex = /('(?:''|[^'])*')|\/\*[\s\S]*?\*\/|--.*$/g;
    const cleanSql = sql.replace(commentRegex, '').trim();
    
    
    // sensitive keywords to look for
    const keywordsToFind = ["INSERT", "UPDATE", "DELETE", "TRUNCATE", "DROP", "CREATE", "ALTER", "GRANT", "REVOKE", "COPY", "VACUUM", "ANALYZE", "REINDEX", "CLUSTER", "REFRESH"];
    
    // regex to test for keywords
    const keywordRegex = new RegExp(`\\b(${keywordsToFind.join('|')})\\b`, 'gi');

    // const matches = [...sql.matchAll(regex)].map(match => match[0].toUpperCase());
    return keywordRegex.test(cleanSql);
}


const enforceReadOnly = (sql) => {
    if (config.readOnly && isWriteQuery(sql)) {
        throw new Error("Write queries are not allowed in read-only mode. Set PG_READ_ONLY=false to enable write operations.")
    }
}

const applyRowLimit = (sql, limit = config.maxRows) => {
    // trim white spaces from the end
    sql = sql.trimEnd();

    // trim trailing semi colons
    if (sql.endsWith(';')) {
        sql = sql.slice(0, -1);
    }

    // check if limit exists
    if (/\bLIMIT\b/i.test(sql)) {
        return sql; // return original sql
    }

    return `SELECT * FROM (${sql}) _limited LIMIT ${limit}`;
}


export {
    isWriteQuery,
    enforceReadOnly,
    applyRowLimit    
}
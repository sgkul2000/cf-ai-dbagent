import pg from 'pg'
import { config } from '../config.js'

const { Pool } = pg

let pool = null

// Explicitly initialise the pool with a given config object.
// Call this in Cloudflare Workers (before the first getPool()) so the pool
// is created with the Hyperdrive connection string from env bindings.
// Idempotent — if the pool already exists this is a no-op.
export const initPool = (cfg) => {
    if (pool !== null) return;

    const connectionConfig = cfg.connectionString
        ? { connectionString: cfg.connectionString }
        : {
            user:     cfg.user,
            host:     cfg.host,
            database: cfg.database,
            password: cfg.password,
            port:     cfg.port,
        };

    pool = new Pool({
        ...connectionConfig,
        min:               cfg.minConnections,
        max:               cfg.maxConnections,
        idleTimeoutMillis: 30000,
        statement_timeout: cfg.queryTimeout,
    });
}

// Returns the pool, lazily initialising from the current config singleton when
// needed.  For local/stdio use this just works.  For Cloudflare Workers, call
// initPool(cfg) with the Hyperdrive config first so the correct connection
// string is used.
const getPool = () => {
    if (pool === null) {
        initPool(config);
    }
    return pool
}

const closePool = async () => {
    if (pool) {
        await pool.end()
        pool = null
    }
    return
}

export { getPool, closePool };
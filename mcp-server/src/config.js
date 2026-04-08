// Factory: builds a config object from any env-like object.
// Works with process.env (local/stdio), Cloudflare Worker env bindings, or plain objects.
export function getConfig(env = {}) {
  return {
    host:            env.PG_HOST     || 'localhost',
    port:            parseInt(env.PG_PORT || '5432'),
    database:        env.PG_DATABASE || 'postgres',
    user:            env.PG_USER     || 'postgres',
    password:        env.PG_PASSWORD || '',
    schema:          env.PG_SCHEMA   || 'public',
    maxRows:         parseInt(env.PG_MAX_ROWS        || '1000'),
    queryTimeout:    parseInt(env.PG_QUERY_TIMEOUT   || '30000'),
    readOnly:        env.PG_READ_ONLY !== 'false',
    minConnections:  parseInt(env.PG_MIN_CONNECTIONS || '1'),
    maxConnections:  parseInt(env.PG_MAX_CONNECTIONS || '10'),
    // ai is the Workers AI binding (Cloudflare Workers only); null in local/stdio mode
    ai:              env.AI || null,
    // Cloudflare Hyperdrive takes priority; falls back to PG_CONNECTION_STRING; then individual params
    connectionString: env.HYPERDRIVE?.connectionString || env.PG_CONNECTION_STRING || '',
    writeEnabled:    env.PG_WRITE_ENABLED === 'true',
  };
}

// Mutable singleton — initialised from process.env for local/stdio use.
// In Cloudflare Workers, call setConfig(env) with the Worker env bindings
// before any tool is invoked so all modules see the correct values.
const _baseEnv = typeof process !== 'undefined' ? (process.env ?? {}) : {};
export const config = getConfig(_baseEnv);

// Mutates the shared config object in-place.  All modules that imported `config`
// see the updated values immediately because they hold the same object reference.
export function setConfig(env) {
  Object.assign(config, getConfig(env));
}

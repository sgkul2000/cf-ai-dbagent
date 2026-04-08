export interface Env {
  DATABASE_AGENT: DurableObjectNamespace;
  AI: Ai;
  VECTORIZE: VectorizeIndex;
  ASSETS: Fetcher;
  MCP_SERVER_URL: string;
  // Auth -- set AUTH_SECRET + GITHUB_CLIENT_ID + GITHUB_CLIENT_SECRET to enable
  // GitHub OAuth login.  Leave all three unset to run open (no auth).
  AUTH_SECRET?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  // Optional comma-separated list of allowed GitHub usernames.
  // If unset, any successfully authenticated GitHub user is allowed.
  GITHUB_ALLOWED_LOGINS?: string;
}

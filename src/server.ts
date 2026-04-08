import { AIChatAgent } from "agents/ai-chat-agent";
import { createWorkersAI } from "workers-ai-provider";
import { streamText } from "ai";
import { routeAgentRequest } from "agents";

import type { Env } from "./types.js";
import { SYSTEM_PROMPT } from "./prompts/system.js";
import { McpClientManager } from "./mcp/client.js";
import { makeQueryTools } from "./tools/query-tools.js";
import { makeSchemaTools } from "./tools/schema-tools.js";
import { indexSchema } from "./vectorize/schema-indexer.js";
import { runHealthCheck } from "./tools/health-tools.js";

const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

export class DatabaseAgent extends AIChatAgent<Env> {
  // MCP client -- initialized in onStart(), used in onChatMessage() and tools.
  mcpManager: McpClientManager = new McpClientManager();

  // ---------------------------------------------------------------------------
  // DB init -- called by both onStart() and alarm() so tables always exist
  // regardless of which lifecycle path wakes the DO first.
  // ---------------------------------------------------------------------------

  initDb() {
    this.sql`
      CREATE TABLE IF NOT EXISTS query_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sql_text TEXT NOT NULL,
        label TEXT,
        natural_language_request TEXT,
        executed_at TEXT NOT NULL DEFAULT (datetime('now')),
        execution_time_ms INTEGER,
        row_count INTEGER,
        was_approved INTEGER DEFAULT 0,
        approval_status TEXT
      )
    `;
    this.sql`
      CREATE TABLE IF NOT EXISTS saved_queries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        sql_text TEXT NOT NULL,
        description TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        last_used_at TEXT,
        use_count INTEGER DEFAULT 0
      )
    `;
    this.sql`
      CREATE TABLE IF NOT EXISTS schema_cache (
        table_name TEXT PRIMARY KEY,
        schema_name TEXT NOT NULL DEFAULT 'public',
        embedding_id TEXT,
        ddl TEXT,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `;
    this.sql`
      CREATE TABLE IF NOT EXISTS health_checks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        checked_at TEXT NOT NULL DEFAULT (datetime('now')),
        check_type TEXT NOT NULL,
        findings_json TEXT NOT NULL,
        severity TEXT NOT NULL,
        acknowledged INTEGER DEFAULT 0
      )
    `;
    this.sql`
      CREATE TABLE IF NOT EXISTS preferences (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `;
  }

  // ---------------------------------------------------------------------------
  // Lifecycle
  // ---------------------------------------------------------------------------

  async onStart() {
    this.initDb();

    // NOTE: Do NOT await mcpManager.connect() here.
    // partyserver calls onStart() inside blockConcurrencyWhile() during the
    // WebSocket upgrade fetch(). Awaiting a network call here would block the
    // 101 response from being sent, keeping the client stuck in "Connecting…".
    // We connect lazily on the first chat message instead (see onChatMessage).

    // Schedule 24-hour health check alarm.
    const existing = await this.ctx.storage.getAlarm();
    if (!existing) {
      await this.ctx.storage.setAlarm(Date.now() + 24 * 60 * 60 * 1000);
    }
  }

  // ---------------------------------------------------------------------------
  // Schema indexing -- runs lazily on first message, skipped if Vectorize
  // is unavailable (local dev) or already populated.
  // ---------------------------------------------------------------------------

  private maybeIndexSchema() {
    // Vectorize is not supported in local wrangler dev -- skip silently.
    if (!this.env.VECTORIZE) return;

    const rows = [...this.sql`SELECT COUNT(*) as cnt FROM schema_cache`];
    const count = (rows[0] as { cnt: number }).cnt;
    if (count > 0) return; // already indexed

    indexSchema(this).catch((err: Error) => {
      console.warn("Schema indexing skipped:", err.message);
    });
  }

  // ---------------------------------------------------------------------------
  // Message handling
  // ---------------------------------------------------------------------------

  // Ensure MCP is connected before any operation that needs it.
  // Safe to call multiple times -- no-ops if already connected.
  private async ensureMcpConnected() {
    if (!this.mcpManager.isConnected()) {
      await this.mcpManager.connect(this.env.MCP_SERVER_URL);
    }
  }

  async onChatMessage(
    onFinish: Parameters<AIChatAgent<Env>["onChatMessage"]>[0]
  ) {
    console.log("[onChatMessage] called — history length:", this.messages.length);

    // Connect to MCP lazily. If the MCP server is unavailable we still respond
    // to the user -- just without database tools.  This is important because if
    // this method throws, AIChatAgent's tryCatch_fn swallows the error silently
    // and never sends `done:true` over the WebSocket, leaving the client in a
    // permanent loading state.
    let mcpError: string | null = null;
    try {
      console.log("[onChatMessage] connecting to MCP at", this.env.MCP_SERVER_URL);
      await this.ensureMcpConnected();
      console.log("[onChatMessage] MCP connected — tools:", Object.keys(this.mcpManager.getAITools()).join(", "));
    } catch (err) {
      mcpError = err instanceof Error ? err.message : String(err);
      console.error("[onChatMessage] MCP connection FAILED:", mcpError);
    }

    // Index schema on first message (fire-and-forget, skips if unavailable).
    this.maybeIndexSchema();

    const workersai = createWorkersAI({ binding: this.env.AI });
    const allTools = this.mcpManager.isConnected()
      ? { ...this.mcpManager.getAITools(), ...makeQueryTools(this), ...makeSchemaTools(this) }
      : {};

    console.log("[onChatMessage] calling streamText — model:", MODEL, "— tools:", Object.keys(allTools).join(", ") || "(none)");

    const result = streamText({
      model: workersai(MODEL),
      system: mcpError
        ? `${SYSTEM_PROMPT}\n\nNOTE: The database connection (MCP server) is currently unavailable: ${mcpError}. You cannot use any database tools right now. Let the user know and suggest they check that the MCP server is running.`
        : SYSTEM_PROMPT,
      messages: this.messages,
      tools: allTools,
      maxSteps: this.mcpManager.isConnected() ? 10 : 1,
      onFinish: async (event) => {
        console.log("[onChatMessage] streamText finished — finishReason:", event.finishReason,
          "| text len:", event.text?.length ?? 0,
          "| toolCalls:", event.toolCalls?.length ?? 0,
          "| usage:", JSON.stringify(event.usage));
        await onFinish(event);
      },
    });

    console.log("[onChatMessage] returning data stream response");
    return result.toDataStreamResponse();
  }

  // ---------------------------------------------------------------------------
  // DO alarm -- 24-hour health check
  // ---------------------------------------------------------------------------

  async alarm() {
    this.initDb();
    await this.ensureMcpConnected();
    await runHealthCheck(this);
    await this.ctx.storage.setAlarm(Date.now() + 24 * 60 * 60 * 1000);
  }
}

// ---------------------------------------------------------------------------
// Worker fetch handler
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// GitHub OAuth auth
// Set AUTH_SECRET + GITHUB_CLIENT_ID + GITHUB_CLIENT_SECRET to enable.
// Leave all three unset to run open (useful in local dev).
//
// Setup:
//   1. Create a GitHub OAuth App at github.com/settings/developers
//   2. Set callback URL to https://<your-worker>.workers.dev/auth/callback
//      (add http://localhost:8787/auth/callback for local dev too)
//   3. wrangler secret put AUTH_SECRET        (any random string, used to sign sessions)
//   4. wrangler secret put GITHUB_CLIENT_SECRET
//   5. Add GITHUB_CLIENT_ID to wrangler.jsonc vars
// ---------------------------------------------------------------------------

// --- Session helpers (HMAC-SHA256 via Web Crypto) ---

async function hmacHex(secret: string, data: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const buf = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

// Cookie value: "<hmac_hex>.<b64_login>.<timestamp_ms>"
async function createSession(secret: string, login: string): Promise<string> {
  const ts = Date.now().toString();
  const sig = await hmacHex(secret, `${login}:${ts}`);
  return `${sig}.${btoa(login)}.${ts}`;
}

async function verifySession(secret: string, token: string): Promise<string | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [sig, loginB64, ts] = parts;
  try {
    const login = atob(loginB64);
    if (Date.now() - parseInt(ts) > 7 * 24 * 60 * 60 * 1000) return null; // 7-day expiry
    const expected = await hmacHex(secret, `${login}:${ts}`);
    return sig === expected ? login : null;
  } catch {
    return null;
  }
}

function getSessionToken(request: Request): string | null {
  const cookies = request.headers.get("Cookie") ?? "";
  return cookies.split(";").map(c => c.trim())
    .find(c => c.startsWith("__session="))?.slice("__session=".length) ?? null;
}

function getStateCookie(request: Request): string | null {
  const cookies = request.headers.get("Cookie") ?? "";
  return cookies.split(";").map(c => c.trim())
    .find(c => c.startsWith("__oauth_state="))?.slice("__oauth_state=".length) ?? null;
}

// --- Auth check ---

async function checkAuth(request: Request, env: Env): Promise<Response | null> {
  if (!env.AUTH_SECRET) return null; // auth disabled

  const { pathname } = new URL(request.url);
  if (
    pathname === "/login" ||
    pathname === "/favicon.ico" ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/assets/")
  ) {
    return null; // public paths
  }

  const token = getSessionToken(request);
  if (token && await verifySession(env.AUTH_SECRET, token)) return null; // valid session

  // Browser navigations (URL bar, link clicks) → redirect to login page.
  // API/fetch/WebSocket calls can't usefully follow an HTML redirect, so
  // return 401 JSON instead — the frontend handles this by navigating to /login.
  const isNavigation = request.headers.get("Sec-Fetch-Mode") === "navigate";
  if (isNavigation) {
    return Response.redirect(new URL("/login", request.url).toString(), 302);
  }
  return new Response(JSON.stringify({ error: "unauthorized" }), {
    status: 401,
    headers: { "Content-Type": "application/json" },
  });
}

// --- Login page ---

function loginPage(error?: string): Response {
  const errorHtml = error
    ? `<p class="error">${error}</p>`
    : "";
  return new Response(
    `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>cf_ai_dbagent — Sign in</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #09090b; color: #f4f4f5; font-family: system-ui, sans-serif;
           display: flex; align-items: center; justify-content: center; min-height: 100dvh; }
    .card { background: #18181b; border: 1px solid #27272a; border-radius: 16px;
            padding: 2rem; width: 100%; max-width: 360px; text-align: center; }
    .icon { width: 40px; height: 40px; background: #2563eb; border-radius: 10px;
            display: flex; align-items: center; justify-content: center; margin: 0 auto 1rem; }
    h1 { font-size: 1.125rem; font-weight: 600; margin-bottom: 0.25rem; }
    p.sub { font-size: 0.8rem; color: #71717a; margin-bottom: 1.75rem; }
    a.github {
      display: flex; align-items: center; justify-content: center; gap: 0.6rem;
      width: 100%; padding: 0.65rem 1rem; background: #f4f4f5; border-radius: 10px;
      color: #09090b; font-size: 0.875rem; font-weight: 500; text-decoration: none;
      transition: background 0.15s;
    }
    a.github:hover { background: #e4e4e7; }
    a.github svg { flex-shrink: 0; }
    p.error { margin-top: 1rem; font-size: 0.8rem; color: #f87171; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5"/>
        <path d="M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3"/>
      </svg>
    </div>
    <h1>cf_ai_dbagent</h1>
    <p class="sub">Sign in to access your database assistant.</p>
    <a href="/auth/github" class="github">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.44 9.8 8.21 11.39.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.54-1.38-1.33-1.75-1.33-1.75-1.09-.74.08-.73.08-.73 1.2.08 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.49 1 .11-.78.42-1.3.76-1.6-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.17 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 3-.4c1.02 0 2.04.13 3 .4 2.28-1.55 3.29-1.23 3.29-1.23.66 1.65.24 2.87.12 3.17.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.63-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.7.83.58C20.57 21.8 24 17.3 24 12c0-6.63-5.37-12-12-12z"/>
      </svg>
      Continue with GitHub
    </a>
    ${errorHtml}
  </div>
</body>
</html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}

// --- GitHub OAuth handlers ---

function handleGitHubStart(request: Request, env: Env): Response {
  if (!env.GITHUB_CLIENT_ID) {
    return loginPage("GitHub OAuth is not configured (GITHUB_CLIENT_ID missing).");
  }
  const state = crypto.randomUUID().replace(/-/g, "");
  const params = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: new URL("/auth/callback", request.url).toString(),
    scope: "read:user",
    state,
  });
  const headers = new Headers({
    Location: `https://github.com/login/oauth/authorize?${params}`,
  });
  headers.append("Set-Cookie", `__oauth_state=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600`);
  return new Response(null, { status: 302, headers });
}

async function handleGitHubCallback(request: Request, env: Env): Promise<Response> {
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET || !env.AUTH_SECRET) {
    return loginPage("GitHub OAuth is not fully configured.");
  }

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const storedState = getStateCookie(request);

  if (!code || !state || state !== storedState) {
    return loginPage("OAuth error: invalid state. Please try again.");
  }

  // Exchange code for access token
  const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: new URL("/auth/callback", request.url).toString(),
    }),
  });
  const tokenData = await tokenRes.json() as { access_token?: string; error?: string };
  if (!tokenData.access_token) {
    return loginPage(`OAuth error: ${tokenData.error ?? "no access token returned"}.`);
  }

  // Get GitHub user
  const userRes = await fetch("https://api.github.com/user", {
    headers: {
      Authorization: `Bearer ${tokenData.access_token}`,
      "User-Agent": "cf-ai-dbagent",
      Accept: "application/json",
    },
  });
  const user = await userRes.json() as { login?: string };
  if (!user.login) {
    return loginPage("OAuth error: could not retrieve GitHub user info.");
  }

  // Optional allowlist check
  if (env.GITHUB_ALLOWED_LOGINS) {
    const allowed = env.GITHUB_ALLOWED_LOGINS.split(",").map(s => s.trim());
    if (!allowed.includes(user.login)) {
      return loginPage(`Access denied: GitHub user "${user.login}" is not on the allowed list.`);
    }
  }

  // Create signed session and redirect home
  const session = await createSession(env.AUTH_SECRET, user.login);
  const isHttps = new URL(request.url).protocol === "https:";
  const secureSuffix = isHttps ? "; Secure" : "";

  const headers = new Headers({ Location: "/" });
  headers.append("Set-Cookie", `__session=${session}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${secureSuffix}`);
  headers.append("Set-Cookie", `__oauth_state=; Path=/; HttpOnly; Max-Age=0`); // clear state
  return new Response(null, { status: 302, headers });
}

export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);

    // Auth gate (no-op when AUTH_SECRET is unset)
    const authResponse = await checkAuth(request, env);
    if (authResponse) return authResponse;

    // Lightweight auth status check — frontend calls this on mount to detect
    // unauthenticated state before the agents SDK tries to fetch messages.
    if (url.pathname === "/api/auth-check") {
      return new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    // GitHub OAuth routes
    if (url.pathname === "/auth/github") return handleGitHubStart(request, env);
    if (url.pathname === "/auth/callback") return handleGitHubCallback(request, env);
    if (url.pathname === "/login") return loginPage();

    // Route WebSocket + agent requests
    const agentResponse = await routeAgentRequest(request, env, {
      agent: "DATABASE_AGENT",
    });
    if (agentResponse) return agentResponse;

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

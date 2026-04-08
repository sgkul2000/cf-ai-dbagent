import { useRef, useState, useEffect } from "react";
import { useAgent } from "agents/react";
import { useAgentChat } from "agents/ai-react";
import type { Message } from "ai";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

// ---------------------------------------------------------------------------
// SQL syntax highlighting
// ---------------------------------------------------------------------------
const SQL_KEYWORDS =
  /\b(SELECT|FROM|WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|CROSS|ON|GROUP\s+BY|ORDER\s+BY|HAVING|LIMIT|OFFSET|INSERT|INTO|VALUES|UPDATE|SET|DELETE|ALTER|CREATE|DROP|TABLE|INDEX|VIEW|DISTINCT|AS|AND|OR|NOT|IN|IS|NULL|LIKE|ILIKE|BETWEEN|CASE|WHEN|THEN|ELSE|END|COUNT|SUM|AVG|MIN|MAX|COALESCE|CAST|WITH|UNION|ALL|EXISTS|BEGIN|COMMIT|ROLLBACK|RETURNING|PRIMARY|KEY|FOREIGN|REFERENCES|UNIQUE|DEFAULT|NOT\s+NULL)\b/gi;

function highlightSql(sql: string): string {
  return sql
    .replace(/(&|<|>)/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[m] ?? m))
    .replace(/--.*$/gm, (m) => `<span class="sql-comment">${m}</span>`)
    .replace(/'[^']*'/g, (m) => `<span class="sql-string">${m}</span>`)
    .replace(/\b\d+(\.\d+)?\b/g, (m) => `<span class="sql-number">${m}</span>`)
    .replace(SQL_KEYWORDS, (m) => `<span class="sql-keyword">${m.toUpperCase()}</span>`);
}

function SqlBlock({ sql }: { sql: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(sql);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="relative group my-2">
      <button
        onClick={copy}
        className="absolute top-2 right-2 text-xs px-2 py-0.5 rounded bg-zinc-700 text-zinc-400 hover:text-zinc-200 opacity-0 group-hover:opacity-100 transition-opacity"
      >
        {copied ? "copied" : "copy"}
      </button>
      <pre
        className="sql-block text-xs leading-relaxed overflow-x-auto"
        dangerouslySetInnerHTML={{ __html: highlightSql(sql) }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Query result table
// ---------------------------------------------------------------------------
function ResultTable({ data }: { data: unknown }) {
  let rows: Record<string, unknown>[] = [];
  try {
    const parsed = typeof data === "string" ? JSON.parse(data) : data;
    if (Array.isArray(parsed?.rows)) rows = parsed.rows;
    else if (Array.isArray(parsed)) rows = parsed;
  } catch {
    return <p className="text-zinc-500 text-xs mt-1">{String(data)}</p>;
  }
  if (rows.length === 0)
    return <p className="text-zinc-500 text-xs italic mt-1">No rows returned.</p>;

  const cols = Object.keys(rows[0]);
  return (
    <div className="overflow-x-auto rounded-lg border border-zinc-700/60 mt-2 text-xs">
      <table className="result-table w-full">
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c} className="px-3 py-2 bg-zinc-800/80 text-zinc-400 font-medium text-left whitespace-nowrap border-b border-zinc-700/60">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-zinc-800/40 hover:bg-zinc-800/30 transition-colors">
              {cols.map((c) => (
                <td key={c} className="px-3 py-1.5 font-mono text-zinc-300">
                  {row[c] == null
                    ? <span className="text-zinc-600">NULL</span>
                    : String(row[c])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="px-3 py-1.5 bg-zinc-800/40 text-zinc-600 text-xs border-t border-zinc-700/60">
        {rows.length} row{rows.length !== 1 ? "s" : ""}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// HITL approval card
// ---------------------------------------------------------------------------
interface WriteToolCall {
  toolInvocationId: string;
  toolName: string;
  args: { sql?: string; reason?: string };
  state: string;
}

function ApprovalCard({
  inv,
  onApprove,
  onReject,
}: {
  inv: WriteToolCall;
  onApprove: () => void;
  onReject: () => void;
}) {
  return (
    <div className="mt-2 rounded-xl border border-amber-500/30 bg-amber-950/20 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-amber-400 text-sm">⚠</span>
        <p className="text-amber-300 text-sm font-medium">Write operation -- approval required</p>
      </div>
      {inv.args.sql && <SqlBlock sql={inv.args.sql} />}
      {inv.args.reason && (
        <p className="text-zinc-400 text-xs">
          <span className="text-zinc-500">Reason: </span>{inv.args.reason}
        </p>
      )}
      <div className="flex gap-2 pt-1">
        <button
          onClick={onApprove}
          className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-medium transition-colors"
        >
          Approve
        </button>
        <button
          onClick={onReject}
          className="px-4 py-1.5 rounded-lg bg-zinc-700 hover:bg-zinc-600 text-zinc-300 text-sm font-medium transition-colors"
        >
          Reject
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fix AI responses that omit newlines between list items.
// The model sometimes generates "tables:1. actor2. address3. category..."
// with zero whitespace between items.  We insert a newline before each
// numbered marker that is not already at the start of a line.
//
// Strategy: capture the single character before the marker as $1 so we
// can put it back, then inject \n before the marker.
// Lookahead (?=[a-zA-Z_]) avoids matching decimal numbers like "v2.0 is".
// ---------------------------------------------------------------------------
function fixListNewlines(text: string): string {
  return text.replace(/([^\n])(\d{1,3}\. )(?=[a-zA-Z_])/g, "$1\n$2");
}

// ---------------------------------------------------------------------------
// Markdown renderer — wraps ReactMarkdown with .md CSS class (styles.css).
// Only overrides code blocks to use SqlBlock / inline styling; everything
// else (lists, headings, tables, etc.) is handled by plain CSS so we don't
// fight Tailwind Preflight's list resets.
// ---------------------------------------------------------------------------
function MarkdownBlock({ text }: { text: string }) {
  const fixed = fixListNewlines(text);
  return (
    <div className="md text-sm text-zinc-100">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className, children }: { className?: string; children?: React.ReactNode }) {
            const lang = (className ?? "").replace("language-", "");
            const raw = String(children).replace(/\n$/, "");
            // Block code (has a language- class)
            if (className) {
              if (lang === "sql" || lang === "SQL") return <SqlBlock sql={raw} />;
              return (
                <pre className="sql-block text-xs leading-relaxed overflow-x-auto">
                  <code>{raw}</code>
                </pre>
              );
            }
            // Inline code
            return (
              <code className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-200 text-xs font-mono">
                {raw}
              </code>
            );
          },
          // Open links in new tab without leaving the app
          a({ href, children }) {
            return (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
        }}
      >
        {fixed}
      </ReactMarkdown>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Render a single message content part
// ---------------------------------------------------------------------------
function MessageContent({
  message,
  onApprove,
  onReject,
}: {
  message: Message;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}) {
  if (typeof message.content === "string") {
    return <MarkdownBlock text={message.content} />;
  }

  if (Array.isArray(message.content)) {
    return (
      <>
        {(message.content as unknown[]).map((part, i) => {
          const p = part as Record<string, unknown>;
          if (p.type === "text") return <MarkdownBlock key={i} text={String(p.text)} />;
          if (p.type === "tool-invocation") {
            const inv = p as unknown as WriteToolCall;
            if (inv.toolName === "execute_write" && inv.state === "call") {
              return (
                <ApprovalCard
                  key={i}
                  inv={inv}
                  onApprove={() => onApprove(inv.toolInvocationId)}
                  onReject={() => onReject(inv.toolInvocationId)}
                />
              );
            }
            if (inv.state === "result" && (p as Record<string, unknown>).result) {
              return <ResultTable key={i} data={(p as Record<string, unknown>).result} />;
            }
          }
          return null;
        })}
      </>
    );
  }

  return null;
}

// ---------------------------------------------------------------------------
// Empty state suggestions
// ---------------------------------------------------------------------------
const SUGGESTIONS = [
  "What tables exist in the public schema?",
  "Where is customer email stored?",
  "Show me the top 10 customers by spend",
  "What indexes should I add?",
  "Why is this query slow? SELECT * FROM orders",
];

function EmptyState({ onSuggest }: { onSuggest: (s: string) => void }) {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-6 px-4 select-none">
      <div className="text-center space-y-1">
        <p className="text-2xl font-semibold text-zinc-200 tracking-tight">Ask your database anything</p>
        <p className="text-zinc-500 text-sm">Schema exploration, query generation, performance analysis</p>
      </div>
      <div className="flex flex-col gap-2 w-full max-w-md">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            onClick={() => onSuggest(s)}
            className="text-left px-4 py-2.5 rounded-xl border border-zinc-800 hover:border-zinc-600 bg-zinc-900/60 hover:bg-zinc-800/60 text-zinc-400 hover:text-zinc-200 text-sm transition-all"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Typing indicator
// ---------------------------------------------------------------------------
function TypingDots() {
  return (
    <div className="flex items-center gap-1 px-4 py-3">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-1.5 h-1.5 rounded-full bg-zinc-500 animate-bounce"
          style={{ animationDelay: `${i * 120}ms` }}
        />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Auth gate — checks /api/auth-check before mounting the chat.
// This prevents the agents SDK from firing GET /agents/.../get-messages
// while unauthenticated (which crashes with "t.map is not a function").
// If AUTH_SECRET is not set the endpoint returns 200 immediately.
// ---------------------------------------------------------------------------
export function App() {
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    fetch("/api/auth-check")
      .then((r) => {
        if (r.status === 401) {
          window.location.href = "/login";
        } else {
          setAuthReady(true);
        }
      })
      .catch(() => setAuthReady(true)); // auth disabled / endpoint not found
  }, []);

  if (!authReady) {
    return (
      <div className="flex items-center justify-center h-screen bg-zinc-950">
        <div className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="w-1.5 h-1.5 rounded-full bg-zinc-600 animate-bounce"
              style={{ animationDelay: `${i * 120}ms` }}
            />
          ))}
        </div>
      </div>
    );
  }

  return <ChatApp />;
}

// ---------------------------------------------------------------------------
// Main chat UI — only rendered after auth is confirmed
// ---------------------------------------------------------------------------
function ChatApp() {
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [inputValue, setInputValue] = useState("");

  const [connected, setConnected] = useState(false);

  // If the session expires mid-session, redirect back to login.
  const handleAuthError = (err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("401") || msg.includes("unauthorized")) {
      window.location.href = "/login";
    }
  };

  const agent = useAgent({
    agent: "database-agent",
    onOpen: () => { console.log("[agent] WebSocket OPEN"); setConnected(true); },
    onClose: (e) => { console.warn("[agent] WebSocket CLOSED", e.code, e.reason); setConnected(false); },
    onError: (e) => { console.error("[agent] WebSocket ERROR", e); handleAuthError(e); },
    onMessage: (e) => console.debug("[agent] raw WS message", e.data?.slice?.(0, 200)),
  });

  const { messages, isLoading, addToolResult, append } = useAgentChat({
    agent,
    onError: (err) => { console.error("[chat] stream error", err); handleAuthError(err); },
    onFinish: (msg) => console.log("[chat] stream finished, role:", msg.role, "content:", String(msg.content).slice(0, 200)),
  });

  useEffect(() => {
    console.log("[chat] messages updated, count:", messages.length, "isLoading:", isLoading);
    if (messages.length > 0) {
      const last = messages[messages.length - 1];
      console.log("[chat] last message role:", last.role, "content:", String(last.content).slice(0, 300));
    }
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const submit = (text: string) => {
    if (!text.trim() || isLoading) return;
    console.log("[chat] sending message:", text);
    setInputValue("");
    append({ role: "user", content: text });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit(inputValue);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-zinc-950 text-zinc-100 font-sans antialiased">
      {/* Header */}
      <header className="flex items-center justify-between px-5 py-3 border-b border-zinc-800/80 shrink-0 backdrop-blur-sm bg-zinc-950/90 sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
            db
          </div>
          <div>
            <p className="text-sm font-semibold text-zinc-100 leading-none">cf_ai_dbagent</p>
            <p className="text-xs text-zinc-500 leading-none mt-0.5">PostgreSQL assistant</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span className={`w-1.5 h-1.5 rounded-full ${connected ? "bg-emerald-500" : "bg-red-500"}`} />
          <span className="text-xs text-zinc-500">{connected ? "Connected" : "Connecting..."}</span>
        </div>
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="max-w-3xl mx-auto space-y-6">
          {messages.length === 0 ? (
            <EmptyState onSuggest={(s) => { setInputValue(s); inputRef.current?.focus(); }} />
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex gap-3 ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {m.role === "assistant" && (
                  <div className="w-7 h-7 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-xs text-zinc-400 shrink-0 mt-0.5">
                    ai
                  </div>
                )}
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm ${
                    m.role === "user"
                      ? "bg-blue-600 text-white rounded-br-sm"
                      : "bg-zinc-900 border border-zinc-800 text-zinc-100 rounded-bl-sm"
                  }`}
                >
                  <MessageContent
                    message={m}
                    onApprove={(id) => addToolResult({ toolCallId: id, result: "approved" })}
                    onReject={(id) => addToolResult({ toolCallId: id, result: "rejected" })}
                  />
                </div>
                {m.role === "user" && (
                  <div className="w-7 h-7 rounded-full bg-zinc-700 flex items-center justify-center text-xs text-zinc-300 shrink-0 mt-0.5">
                    you
                  </div>
                )}
              </div>
            ))
          )}

          {isLoading && (
            <div className="flex gap-3 justify-start">
              <div className="w-7 h-7 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-xs text-zinc-400 shrink-0 mt-0.5">
                ai
              </div>
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl rounded-bl-sm">
                <TypingDots />
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Input */}
      <div className="shrink-0 px-4 pb-5 pt-3 border-t border-zinc-800/80 bg-zinc-950/90 backdrop-blur-sm">
        <div className="max-w-3xl mx-auto">
          <div className="flex gap-2 items-center bg-zinc-900 border border-zinc-700/80 rounded-2xl px-4 py-2.5 focus-within:border-zinc-500 transition-colors">
            <input
              ref={inputRef}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask about your database..."
              disabled={isLoading}
              className="flex-1 bg-transparent text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none disabled:opacity-50"
            />
            <button
              onClick={() => submit(inputValue)}
              disabled={isLoading || !inputValue.trim()}
              className="shrink-0 w-7 h-7 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </div>
          <p className="text-center text-zinc-700 text-xs mt-2">
            Enter to send -- write ops require approval
          </p>
        </div>
      </div>
    </div>
  );
}

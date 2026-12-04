// MCP over stateless Streamable HTTP, JSON responses only (no SSE): the Cloudflare twin of ../bankdemo/mcp_server.py.
// Pure: no domain or Cloudflare imports, so `node --experimental-strip-types test/worker.test.mjs` can load it with a
// fake executor. Every tools/call goes through the same execute() path as the chat and /api/tools (the caller wires it).

export type ToolDef = { name: string; description: string; input_schema: Record<string, unknown> };
/** Runs one tool for a session; returns {output, gateway, approval_id} (never the confirm code). */
export type Executor = (sid: string, name: string, args: Record<string, unknown>) => Promise<unknown>;

type RpcMsg = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
type RpcOut = Record<string, unknown>;

export const SUPPORTED_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
export const SERVER_INFO = { name: "formosa-demo-bank", version: "1.0.0" };
const INSTRUCTIONS =
  "Formosa Demo Bank (fictional). Every tool takes a session_id: use one per phone call; identity verification " +
  "(verify_identity, then confirm_otp) sticks to it. Every action passes the bank's Trust Gateway. Payments never " +
  "execute from a tool call: a confirmation card goes to the customer's app and the confirm code is never returned here.";

/** mcp_server.py _schema(): the tool's schema plus a required session_id. */
export function mcpSchema(def: ToolDef): Record<string, unknown> {
  const s = JSON.parse(JSON.stringify(def.input_schema)) as Record<string, unknown>;
  const props = (s.properties as Record<string, unknown> | undefined) ?? {};
  props.session_id = { type: "string", description: "Stable id for this call/conversation; keeps identity verification." };
  s.properties = props;
  s.required = ["session_id", ...((s.required as string[] | undefined) ?? []).filter((r) => r !== "session_id")];
  return s;
}

const err = (id: unknown, code: number, message: string): RpcOut => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
const ok = (id: unknown, result: unknown): RpcOut => ({ jsonrpc: "2.0", id, result });

async function one(msg: RpcMsg, tools: ToolDef[], exec: Executor): Promise<RpcOut | null> {
  // A client's JSON-RPC response (to a server request we never send) is acknowledged like a notification.
  if (msg && typeof msg === "object" && !("method" in msg) && ("result" in msg || "error" in msg)) return null;
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return err(msg && typeof msg === "object" ? msg.id : null, -32600, "Invalid Request");
  }
  const isNotification = !("id" in msg) || msg.id === undefined;
  if (isNotification) return null; // notifications/initialized, notifications/cancelled, …: nothing to answer
  const { id, method } = msg;
  const params = msg.params ?? {};
  switch (method) {
    case "initialize": {
      const asked = String(params.protocolVersion ?? "");
      return ok(id, {
        protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return ok(id, {});
    case "tools/list":
      return ok(id, { tools: tools.map((d) => ({ name: d.name, description: d.description, inputSchema: mcpSchema(d) })) });
    case "tools/call": {
      const name = String(params.name ?? "");
      if (!tools.some((t) => t.name === name)) return err(id, -32602, `Unknown tool: ${name}`);
      const args = { ...((params.arguments as Record<string, unknown> | undefined) ?? {}) };
      const sid = String(args.session_id ?? "mcp-default");
      delete args.session_id;
      try {
        const payload = await exec(sid, name, args);
        return ok(id, { content: [{ type: "text", text: JSON.stringify(payload) }], isError: false });
      } catch (e) {
        if (e instanceof RateLimited) return err(id, -32000, e.message);
        return ok(id, { content: [{ type: "text", text: JSON.stringify({ error: String((e as Error)?.message ?? e) }) }], isError: true });
      }
    }
    default:
      return err(id, -32601, `Method not found: ${method}`);
  }
}

/** Thrown by the executor when the caller's tool-call budget is spent; becomes a JSON-RPC error. */
export class RateLimited extends Error {}

/**
 * Handle one POST body. Returns the HTTP status and JSON body (null body = 202 Accepted, for notifications/responses).
 * Accepts a single message or a batch (2025-03-26 clients still send batches).
 */
export async function handleMcpBody(raw: string, tools: ToolDef[], exec: Executor): Promise<{ status: number; body: unknown }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: 400, body: err(null, -32700, "Parse error") };
  }
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) return { status: 400, body: err(null, -32600, "Invalid Request") };
    const outs = (await Promise.all(parsed.map((m) => one(m as RpcMsg, tools, exec)))).filter((o) => o !== null);
    return outs.length ? { status: 200, body: outs } : { status: 202, body: null };
  }
  const out = await one(parsed as RpcMsg, tools, exec);
  return out ? { status: 200, body: out } : { status: 202, body: null };
}

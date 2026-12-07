// End-to-end through the real /api/mcp route handler.
import { describe, it, expect, beforeAll } from "vitest";
import { freshDb, insertTrade } from "./helpers";
import { createApiKey } from "@/lib/auth";
import type { Query } from "@/lib/db";
import { POST } from "@/app/api/mcp/route";

let q: Query;
const keys: Record<string, string> = {};

beforeAll(async () => {
  const r = await freshDb();
  q = r.q;
  for (const role of ["owner", "mirror", "viewer"] as const) keys[role] = await createApiKey(q, r.users[role].id, role);
  await insertTrade(q, "main", 5, { pnl: 2 });
  await insertTrade(q, "mirror", 1.5, { pnl: 0.5 });
});

let nextId = 1;
async function rpc(method: string, params: object, key?: string) {
  const res = await POST(
    new Request("http://localhost/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-06-18",
        ...(key ? { authorization: `Bearer ${key}` } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params }),
    }),
  );
  const text = await res.text();
  const json = text.startsWith("{") ? JSON.parse(text) : JSON.parse(text.split("\n").find((l) => l.startsWith("data:"))!.slice(5));
  return { status: res.status, json };
}
const call = (name: string, args: object, key?: string) => rpc("tools/call", { name, arguments: args }, key);
const text = (r: { json: any }) => r.json.result.content[0].text as string;

describe("MCP server", () => {
  it("refuses requests with no key", async () => {
    const res = await POST(new Request("http://localhost/api/mcp", { method: "POST", body: "{}" }));
    expect(res.status).toBe(401);
  });

  it("refuses a made-up key", async () => {
    const res = await POST(
      new Request("http://localhost/api/mcp", { method: "POST", headers: { authorization: "Bearer pbp_fake" }, body: "{}" }),
    );
    expect(res.status).toBe(401);
  });

  it("lists the four tools", async () => {
    const r = await rpc("tools/list", {}, keys.viewer);
    expect(r.json.result.tools.map((t: any) => t.name).sort()).toEqual(["get_status", "list_trades", "pause_trading", "set_bet_size"]);
  });

  it("get_status is scoped by role", async () => {
    const viewer = JSON.parse(text(await call("get_status", {}, keys.viewer)));
    expect(viewer.accounts.map((a: any) => a.account)).toEqual(["main"]);
    const owner = JSON.parse(text(await call("get_status", {}, keys.owner)));
    expect(owner.accounts).toHaveLength(2);
  });

  it("a viewer asking to pause is refused, whatever it claims", async () => {
    const r = await call("pause_trading", { account: "main", paused: true }, keys.viewer);
    expect(r.json.result.isError).toBe(true);
    expect(text(r)).toMatch(/Refused: Viewers are read-only/);
    expect((await q(`select paused from settings where account_id = 'main'`))[0].paused).toBe(false);
  });

  it("a mirror can't touch the main account", async () => {
    const r = await call("set_bet_size", { account: "main", bet_usd: 1 }, keys.mirror);
    expect(text(r)).toMatch(/Refused/);
  });

  it("the owner's $50 bet is refused by the database", async () => {
    const r = await call("set_bet_size", { account: "main", bet_usd: 50 }, keys.owner);
    expect(r.json.result.isError).toBe(true);
    expect(text(r)).toMatch(/Refused by the database/);
  });

  it("the owner can pause the mirror account", async () => {
    const r = await call("pause_trading", { account: "mirror", paused: true }, keys.owner);
    expect(JSON.parse(text(r))).toEqual({ account: "mirror", paused: true });
    const log = await q(`select via, action from audit_log where account_id = 'mirror'`);
    expect(log).toContainEqual({ via: "mcp", action: "pause" });
  });

  it("a revoked key stops working right away", async () => {
    await q(`update api_keys set revoked_at = now() where label = 'viewer'`);
    const r = await rpc("tools/list", {}, keys.viewer);
    expect(r.status).toBe(401);
  });
});

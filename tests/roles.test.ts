import { describe, it, expect, beforeEach } from "vitest";
import { freshDb, insertTrade } from "./helpers";
import { getStatus, listTrades, setBetSize, setPaused, Forbidden } from "@/lib/core";
import type { Query } from "@/lib/db";
import type { User } from "@/lib/auth";

let q: Query;
let users: Record<"owner" | "mirror" | "viewer", User>;
beforeEach(async () => {
  ({ q, users } = await freshDb());
  await insertTrade(q, "main", 5, { pnl: 1.2 });
  await insertTrade(q, "mirror", 1.5, { pnl: -0.4 });
});

describe("who can see what", () => {
  it("owner sees both accounts", async () => {
    const s = await getStatus(q, users.owner);
    expect(s.accounts.map((a) => a.account)).toEqual(["main", "mirror"]);
    expect((await listTrades(q, users.owner)).length).toBe(2);
  });

  it("mirror sees only its own account", async () => {
    const s = await getStatus(q, users.mirror);
    expect(s.accounts.map((a) => a.account)).toEqual(["mirror"]);
    const t = await listTrades(q, users.mirror);
    expect(t.every((x) => x.account === "mirror")).toBe(true);
    await expect(listTrades(q, users.mirror, { account: "main" })).rejects.toBeInstanceOf(Forbidden);
  });

  it("viewer sees only its assigned account", async () => {
    const s = await getStatus(q, users.viewer);
    expect(s.accounts.map((a) => a.account)).toEqual(["main"]);
    expect(s.accounts[0].pnl_today_usd).toBeCloseTo(1.2);
  });
});

describe("who can change what", () => {
  it("viewer cannot pause or change bets", async () => {
    await expect(setPaused(q, users.viewer, "main", true, "mcp")).rejects.toBeInstanceOf(Forbidden);
    await expect(setBetSize(q, users.viewer, "main", 1, "mcp")).rejects.toBeInstanceOf(Forbidden);
  });

  it("mirror can pause its own account but not the main one", async () => {
    await expect(setPaused(q, users.mirror, "mirror", true, "mcp")).resolves.toEqual({ account: "mirror", paused: true });
    await expect(setPaused(q, users.mirror, "main", true, "mcp")).rejects.toBeInstanceOf(Forbidden);
  });

  it("owner can pause the mirror (the one-setting off switch)", async () => {
    await setPaused(q, users.owner, "mirror", true, "web");
    await expect(insertTrade(q, "mirror", 1)).rejects.toThrow(/paused/);
  });

  it("owner can change bets, but not past the database cap", async () => {
    await setBetSize(q, users.owner, "main", 7, "mcp");
    await expect(insertTrade(q, "main", 7)).resolves.toBeUndefined();
    await expect(setBetSize(q, users.owner, "main", 25, "mcp")).rejects.toThrow(/check/i);
    expect((await getStatus(q, users.owner)).accounts[0].bet_usd).toBe(7);
  });

  it("every change is written to the audit log with who and how", async () => {
    await setBetSize(q, users.owner, "mirror", 1, "mcp");
    const rows = await q(`select via, action, account_id, user_id, detail from audit_log where action = 'set_bet_size'`);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ via: "mcp", account_id: "mirror", user_id: users.owner.id });
    expect(rows[0].detail).toMatchObject({ from: 1.5, to: 1 });
  });

  it("unknown account gives a clear error", async () => {
    await expect(setPaused(q, users.owner, "nope", true, "web")).rejects.toThrow(/No account/);
  });
});

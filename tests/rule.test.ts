// SPEC section 4: no account risks more than its own bet size per trade or
// its daily loss limit. These tests try to break the rule on purpose.
import { describe, it, expect, beforeEach } from "vitest";
import { freshDb, insertTrade } from "./helpers";
import type { Query } from "@/lib/db";

let q: Query;
beforeEach(async () => ({ q } = await freshDb()));

describe("the rule, enforced by the database", () => {
  it("accepts a trade at exactly the bet size", async () => {
    await expect(insertTrade(q, "main", 5)).resolves.toBeUndefined();
  });

  it("refuses a trade one cent over the bet size", async () => {
    await expect(insertTrade(q, "main", 5.01)).rejects.toThrow(/above the \$5.00 bet size/);
  });

  it("uses each account's own bet size (mirror is $1.50)", async () => {
    await expect(insertTrade(q, "mirror", 1.5)).resolves.toBeUndefined();
    await expect(insertTrade(q, "mirror", 2)).rejects.toThrow(/RULE/);
  });

  it("refuses new trades once today's loss reaches the daily limit", async () => {
    for (let i = 0; i < 10; i++) await insertTrade(q, "main", 5, { pnl: -5 });
    await expect(insertTrade(q, "main", 5)).rejects.toThrow(/lost \$50.00 today/);
  });

  it("allows trading below the limit, counting wins against losses", async () => {
    for (let i = 0; i < 9; i++) await insertTrade(q, "main", 5, { pnl: -5 });
    await insertTrade(q, "main", 5, { pnl: 3 });
    await expect(insertTrade(q, "main", 5)).resolves.toBeUndefined();
  });

  it("only counts losses from the same New York trading day", async () => {
    const yesterday = new Date(Date.now() - 36 * 3600_000).toISOString();
    for (let i = 0; i < 10; i++) await insertTrade(q, "main", 5, { pnl: -5, at: yesterday });
    await expect(insertTrade(q, "main", 5)).resolves.toBeUndefined();
  });

  it("one account's losses don't stop the other account", async () => {
    for (let i = 0; i < 10; i++) await insertTrade(q, "main", 5, { pnl: -5 });
    await expect(insertTrade(q, "mirror", 1.5)).resolves.toBeUndefined();
  });

  it("refuses trades on a paused account", async () => {
    await q(`update settings set paused = true where account_id = 'main'`);
    await expect(insertTrade(q, "main", 1)).rejects.toThrow(/paused/);
  });

  it("refuses trades for an account with no settings", async () => {
    await q(`insert into accounts (id, name) values ('ghost', 'No settings')`);
    await expect(insertTrade(q, "ghost", 1)).rejects.toThrow(/no settings/);
  });

  it("won't let a trade's size be raised after it is written", async () => {
    await insertTrade(q, "main", 5);
    await expect(q(`update trades set cost_usd = 50`)).rejects.toThrow(/cannot be edited/);
    await expect(q(`update trades set pnl_usd = 1, exit_reason = 'settled'`)).resolves.toBeDefined();
  });

  it("won't store a bet size above $10 or a loss limit above $100, even by direct SQL", async () => {
    await expect(q(`update settings set bet_usd = 10.01 where account_id = 'main'`)).rejects.toThrow(/check/i);
    await expect(q(`update settings set bet_usd = 0 where account_id = 'main'`)).rejects.toThrow(/check/i);
    await expect(q(`update settings set daily_loss_limit_usd = 500 where account_id = 'main'`)).rejects.toThrow(/check/i);
  });

  it("schema can be applied twice without errors", async () => {
    const { SCHEMA } = await import("@/db/schema");
    for (const s of SCHEMA) await q(s);
    await expect(insertTrade(q, "main", 6)).rejects.toThrow(/RULE/);
  });
});

import { describe, it, expect, beforeEach } from "vitest";
import { freshDb } from "./helpers";
import { createApiKey, hashPassword, login, makeSession, readSession, userForApiKey, verifyPassword } from "@/lib/auth";
import type { Query } from "@/lib/db";

describe("passwords", () => {
  it("verifies the right password and rejects the wrong one", () => {
    const h = hashPassword("correct horse battery");
    expect(h).not.toContain("correct");
    expect(verifyPassword("correct horse battery", h)).toBe(true);
    expect(verifyPassword("correct horse batterY", h)).toBe(false);
  });
  it("refuses short passwords", () => {
    expect(() => hashPassword("short")).toThrow(/10 characters/);
  });
});

describe("sessions", () => {
  it("round-trips a user id", () => {
    expect(readSession(makeSession(42))).toBe(42);
  });
  it("rejects a tampered cookie (someone edits the user id)", () => {
    const [payload, mac] = makeSession(42).split(".");
    const forged = Buffer.from(JSON.stringify({ uid: 1, exp: Date.now() + 1e9 })).toString("base64url");
    expect(readSession(`${forged}.${mac}`)).toBeNull();
    expect(readSession(`${payload}.x${mac.slice(1)}`)).toBeNull();
  });
  it("rejects an expired cookie", () => {
    const old = makeSession(42, Date.now() - 13 * 3600_000);
    expect(readSession(old)).toBeNull();
  });
});

describe("login and MCP keys", () => {
  let q: Query;
  let ids: { owner: number; viewer: number };
  beforeEach(async () => {
    const r = await freshDb();
    q = r.q;
    ids = { owner: r.users.owner.id, viewer: r.users.viewer.id };
  });

  it("logs in with the right password only", async () => {
    expect((await login(q, "OWNER@example.com", "owner-password-1"))?.role).toBe("owner");
    expect(await login(q, "owner@example.com", "wrong-password")).toBeNull();
    expect(await login(q, "nobody@example.com", "owner-password-1")).toBeNull();
  });

  it("stores only a hash of the key", async () => {
    const key = await createApiKey(q, ids.viewer, "test");
    const rows = await q(`select key_hash, key_prefix from api_keys`);
    expect(JSON.stringify(rows)).not.toContain(key);
    expect((await userForApiKey(q, key))?.role).toBe("viewer");
  });

  it("rejects unknown, malformed and revoked keys", async () => {
    const key = await createApiKey(q, ids.viewer, "test");
    expect(await userForApiKey(q, undefined)).toBeNull();
    expect(await userForApiKey(q, "pbp_notarealkey")).toBeNull();
    expect(await userForApiKey(q, "owner")).toBeNull();
    await q(`update api_keys set revoked_at = now()`);
    expect(await userForApiKey(q, key)).toBeNull();
  });

  it("reads the role from the database at call time", async () => {
    const key = await createApiKey(q, ids.viewer, "test");
    await q(`update users set role = 'mirror', account_id = 'mirror' where id = $1`, [ids.viewer]);
    expect(await userForApiKey(q, key)).toMatchObject({ role: "mirror", account_id: "mirror" });
  });
});

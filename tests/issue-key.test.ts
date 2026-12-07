// Owner can hand a role-scoped MCP key to another person; nobody else can.
import { describe, it, expect, beforeEach } from "vitest";
import { freshDb } from "./helpers";
import { userForApiKey, type User } from "@/lib/auth";
import { issueKeyFor, Forbidden } from "@/lib/core";
import type { Query } from "@/lib/db";

let q: Query;
let users: Record<"owner" | "mirror" | "viewer", User>;
beforeEach(async () => ({ q, users } = await freshDb()));

describe("issuing MCP keys for someone else", () => {
  it("owner can issue a key for the viewer, and it acts as the viewer", async () => {
    const key = await issueKeyFor(q, users.owner, users.viewer.id, "viewer demo");
    expect(await userForApiKey(q, key)).toMatchObject({ id: users.viewer.id, role: "viewer" });
    const log = await q(`select action, user_id, detail from audit_log where action = 'issue_key'`);
    expect(log[0]).toMatchObject({ user_id: users.owner.id });
    expect(log[0].detail).toMatchObject({ for_user: users.viewer.id });
  });

  it("a mirror cannot issue a key for the owner", async () => {
    await expect(issueKeyFor(q, users.mirror, users.owner.id, "x")).rejects.toBeInstanceOf(Forbidden);
  });

  it("a viewer cannot issue a key for anyone, even itself through this path", async () => {
    await expect(issueKeyFor(q, users.viewer, users.viewer.id, "x")).rejects.toBeInstanceOf(Forbidden);
  });

  it("unknown user gives a clear error", async () => {
    await expect(issueKeyFor(q, users.owner, 9999, "x")).rejects.toThrow(/No such person/);
  });
});

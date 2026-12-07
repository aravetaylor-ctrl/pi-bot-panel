import { PGlite } from "@electric-sql/pglite";
import { db, setQuery, type Query } from "@/lib/db";
import { addUser, initialSetup } from "@/lib/setup";
import { userById, type User } from "@/lib/auth";

process.env.SESSION_SECRET ??= "test-secret-test-secret-test-secret-123";

/** Fresh in-memory Postgres with the real schema, two accounts and one user per role. */
export async function freshDb() {
  const pg = new PGlite();
  setQuery(async (text, params = []) => (await pg.query(text, params)).rows as Record<string, any>[]);
  const q: Query = await db();
  const ownerId = await initialSetup(q, { email: "owner@example.com", name: "Owner", password: "owner-password-1" }, false);
  const mirrorId = await addUser(q, { email: "mirror@example.com", name: "Mirror", role: "mirror", account_id: "mirror", password: "mirror-password-1" });
  const viewerId = await addUser(q, { email: "viewer@example.com", name: "Viewer", role: "viewer", account_id: "main", password: "viewer-password-1" });
  const users = {
    owner: (await userById(q, ownerId)) as User,
    mirror: (await userById(q, mirrorId)) as User,
    viewer: (await userById(q, viewerId)) as User,
  };
  return { pg, q, users };
}

export async function insertTrade(q: Query, account: string, cost: number, opts: { pnl?: number | null; at?: string } = {}) {
  await q(
    `insert into trades (account_id, side, entry_price, cost_usd, pnl_usd, opened_at, source)
     values ($1, 'UP', 0.7, $2, $3, coalesce($4::timestamptz, now()), 'manual')`,
    [account, cost, opts.pnl ?? null, opts.at ?? null],
  );
}

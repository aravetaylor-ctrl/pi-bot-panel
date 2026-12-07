import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Public health check: is the app up and can it reach the database? No trade data is exposed. */
export async function GET() {
  const started = Date.now();
  try {
    const q = await db();
    const [row] = await q(
      `select (select version from schema_meta where id = 1) as schema_version,
              (select max(opened_at) from trades) as last_trade_at`,
    );
    return Response.json(
      {
        ok: true,
        db_ms: Date.now() - started,
        schema_version: row.schema_version,
        last_trade_at: row.last_trade_at ? new Date(row.last_trade_at).toISOString() : null,
        commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
        time: new Date().toISOString(),
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    console.error("health check failed", e);
    return Response.json(
      { ok: false, error: "database unreachable", time: new Date().toISOString() },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}

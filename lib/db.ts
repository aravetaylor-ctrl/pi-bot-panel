import { neon } from "@neondatabase/serverless";
import { SCHEMA, SCHEMA_VERSION } from "../db/schema";

export type Row = Record<string, any>;
export type Query = (text: string, params?: unknown[]) => Promise<Row[]>;

let override: Query | null = null;
let neonQuery: Query | null = null;
let ready: Promise<void> | null = null;

/** Tests swap in an in-memory Postgres (PGlite) here. */
export function setQuery(q: Query | null) {
  override = q;
  ready = null;
}

function base(): Query {
  if (override) return override;
  if (!neonQuery) {
    const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    const sql = neon(url);
    neonQuery = async (text, params = []) => (await sql.query(text, params)) as Row[];
  }
  return neonQuery;
}

async function migrate(q: Query) {
  try {
    const rows = await q("select version from schema_meta where id = 1");
    if (rows[0]?.version === SCHEMA_VERSION) return;
  } catch {
    // first run: schema_meta doesn't exist yet
  }
  for (const stmt of SCHEMA) await q(stmt);
}

/** Returns a query function once the schema is in place. */
export async function db(): Promise<Query> {
  const q = base();
  if (!ready) {
    ready = migrate(q).catch((e) => {
      ready = null;
      throw e;
    });
  }
  await ready;
  return q;
}

/** Postgres error from a CHECK constraint or the rule trigger. */
export function ruleMessage(e: unknown): string | null {
  const err = e as { code?: string; message?: string };
  if (err?.code === "23514" || /^RULE:/.test(err?.message ?? "")) {
    return err.message ?? "Blocked by a database rule";
  }
  return null;
}

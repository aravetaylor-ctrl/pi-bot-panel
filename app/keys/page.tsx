import { headers } from "next/headers";
import { ActionForm } from "@/components/ActionForm";
import { createKeyAction, revokeKeyAction } from "../actions";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function KeysPage() {
  const user = await requireUser();
  const keys = await (await db())(
    `select id, label, key_prefix, created_at, last_used_at, revoked_at from api_keys where user_id = $1 order by created_at desc`,
    [user.id],
  );
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  return (
    <>
      <h1>MCP keys</h1>
      <p className="sub">
        A key lets an AI assistant use this panel&apos;s tools as you, with your role ({user.role}). The server checks
        your role in the database on every call; it never takes the assistant&apos;s word for it.
      </p>

      <section className="card">
        <ActionForm action={createKeyAction} className="inline">
          <label style={{ display: "flex", gap: 8, alignItems: "center" }}>Label <input name="label" placeholder="Claude on laptop" /></label>
          <button>Create key</button>
        </ActionForm>
      </section>

      <h2>Your keys</h2>
      <table>
        <thead><tr><th>Label</th><th>Starts with</th><th>Created</th><th>Last used</th><th></th></tr></thead>
        <tbody>
          {keys.map((k) => (
            <tr key={k.id}>
              <td>{k.label}</td>
              <td><code>{k.key_prefix}…</code></td>
              <td>{new Date(k.created_at).toLocaleDateString()}</td>
              <td>{k.last_used_at ? new Date(k.last_used_at).toLocaleString() : "never"}</td>
              <td>
                {k.revoked_at ? <span className="muted">revoked</span> : (
                  <ActionForm action={revokeKeyAction}>
                    <input type="hidden" name="id" value={k.id} />
                    <button className="danger">Revoke</button>
                  </ActionForm>
                )}
              </td>
            </tr>
          ))}
          {!keys.length && <tr><td colSpan={5} className="muted">No keys yet.</td></tr>}
        </tbody>
      </table>

      <h2>Connect an assistant</h2>
      <p className="muted">Server URL and header (put your key in an environment variable, not in the file):</p>
      <pre>{`{
  "mcpServers": {
    "pi-bot-panel": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "${origin}/api/mcp",
               "--header", "Authorization: Bearer \${PI_PANEL_KEY}"],
      "env": { "PI_PANEL_KEY": "<your key>" }
    }
  }
}`}</pre>
      <p className="muted">Tools: get_status, list_trades, pause_trading, set_bet_size.</p>
    </>
  );
}

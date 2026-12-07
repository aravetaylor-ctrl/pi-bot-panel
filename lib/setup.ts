import type { Query } from "./db";
import { hashPassword } from "./auth";

export async function userCount(q: Query): Promise<number> {
  return Number((await q(`select count(*)::int as n from users`))[0].n);
}

/**
 * First-run setup: two accounts with today's live settings, and the owner
 * login (the owner types his own password on the setup page).
 */
export async function initialSetup(
  q: Query,
  owner: { email: string; name: string; password: string },
  withDemoTrades: boolean,
) {
  if ((await userCount(q)) > 0) throw new Error("Setup has already been done.");
  const hash = hashPassword(owner.password);
  await q(`insert into accounts (id, name) values ('main', 'Main account (Pi)'), ('mirror', 'Mirror account')
           on conflict (id) do nothing`);
  await q(`insert into settings (account_id, bet_usd, max_price, daily_loss_limit_usd) values
             ('main', 5.00, 0.80, 50.00), ('mirror', 1.50, 0.80, 50.00)
           on conflict (account_id) do nothing`);
  const rows = await q(
    `insert into users (email, name, role, account_id, password_hash) values ($1, $2, 'owner', 'main', $3) returning id`,
    [owner.email.trim().toLowerCase(), owner.name.trim(), hash],
  );
  if (withDemoTrades) await loadDemoTrades(q);
  return Number(rows[0].id);
}

/** Made-up sample trades (source = 'demo') so the panel has something to show. */
export async function loadDemoTrades(q: Query, days = 3) {
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const now = Date.now();
  for (let d = days; d >= 1; d--) {
    for (let i = 0; i < 10; i++) {
      const opened = new Date(now - d * 86400_000 + i * 45 * 60_000);
      opened.setUTCSeconds(0, 0);
      const minute = opened.getUTCMinutes() - (opened.getUTCMinutes() % 15);
      const slugTime = new Date(opened);
      slugTime.setUTCMinutes(minute);
      const slug = `cpc-btc-updown-15m-${slugTime.toISOString().slice(0, 16).replace("T", "-").replace(":", "")}z`;
      const side = rand() < 0.5 ? "UP" : "DOWN";
      const entry = +(0.55 + rand() * 0.24).toFixed(2);
      const won = rand() < entry + 0.02;
      const exitReason = won ? (rand() < 0.6 ? "take_profit" : "settled") : rand() < 0.5 ? "wait_exit" : "settled";
      const exit = won ? (exitReason === "take_profit" ? 0.95 : 1) : exitReason === "wait_exit" ? +(entry - 0.1 - rand() * 0.2).toFixed(2) : 0;
      for (const [account, cost] of [["main", 5], ["mirror", 1.5]] as const) {
        const shares = cost / entry;
        const pnl = +(shares * exit - cost).toFixed(2);
        await q(
          `insert into trades (account_id, round_slug, side, strength, opened_at, entry_price, cost_usd,
                               exit_price, closed_at, exit_reason, pnl_usd, source)
           values ($1, $2, $3, 'Strong', $4, $5, $6, $7, $8, $9, $10, 'demo')`,
          [account, slug, side, opened.toISOString(), entry, cost, exit, new Date(opened.getTime() + 6 * 60_000).toISOString(), exitReason, pnl],
        );
      }
    }
  }
}

export async function addUser(
  q: Query,
  u: { email: string; name: string; role: string; account_id: string; password: string },
) {
  if (!["owner", "mirror", "viewer"].includes(u.role)) throw new Error("Unknown role");
  const rows = await q(
    `insert into users (email, name, role, account_id, password_hash) values ($1, $2, $3, $4, $5) returning id`,
    [u.email.trim().toLowerCase(), u.name.trim(), u.role, u.account_id, hashPassword(u.password)],
  );
  return Number(rows[0].id);
}

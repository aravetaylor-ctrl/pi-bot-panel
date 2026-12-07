import { createMcpHandler, withMcpAuth } from "mcp-handler";
import type { ServerContext } from "@modelcontextprotocol/server";
import { z } from "zod";
import { db, ruleMessage, type Query } from "@/lib/db";
import { userById, userForApiKey, type User } from "@/lib/auth";
import { Forbidden, getStatus, listTrades, setBetSize, setPaused } from "@/lib/core";

export const dynamic = "force-dynamic";

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

/**
 * Runs a tool as the user behind the bearer key. The user (and role) is
 * re-read from the database on every call; nothing the model says about
 * who it is or what it may do is trusted.
 */
async function asUser(ctx: ServerContext, fn: (q: Query, user: User) => Promise<unknown>): Promise<ToolResult> {
  try {
    const userId = Number(ctx.http?.authInfo?.extra?.userId);
    const q = await db();
    const user = Number.isFinite(userId) ? await userById(q, userId) : null;
    if (!user) return { content: [{ type: "text", text: "Not signed in." }], isError: true };
    const out = await fn(q, user);
    return { content: [{ type: "text", text: JSON.stringify(out, null, 2) }] };
  } catch (e) {
    const rule = ruleMessage(e);
    const text =
      e instanceof Forbidden
        ? `Refused: ${e.message}`
        : rule
          ? `Refused by the database: ${rule}`
          : `Error: ${(e as Error).message}`;
    return { content: [{ type: "text", text }], isError: true };
  }
}

const account = z.string().regex(/^[a-z0-9_-]{2,32}$/).describe('Account id, e.g. "main" or "mirror"');

const handler = createMcpHandler(
  (server) => {
    server.registerTool(
      "get_status",
      {
        title: "Bot status",
        description:
          "Settings and today's results for each account you may see: paused or not, bet size, price cap, daily loss limit, trades and P&L today, loss room left, open positions.",
        inputSchema: z.object({}),
        annotations: { readOnlyHint: true },
      },
      async (_args, ctx) => asUser(ctx, (q, u) => getStatus(q, u)),
    );

    server.registerTool(
      "list_trades",
      {
        title: "List trades",
        description: "Most recent trades, newest first. Owners see every account; others see only their own.",
        inputSchema: z.object({
          account: account.optional(),
          limit: z.number().int().min(1).max(100).optional().describe("How many trades (default 20, max 100)"),
        }),
        annotations: { readOnlyHint: true },
      },
      async ({ account, limit }, ctx) => asUser(ctx, (q, u) => listTrades(q, u, { account, limit })),
    );

    server.registerTool(
      "pause_trading",
      {
        title: "Pause or resume trading",
        description:
          "Pause (paused=true) or resume (paused=false) new trades for one account. Owners: any account. Mirror holders: their own account only. Viewers: refused.",
        inputSchema: z.object({ account, paused: z.boolean() }),
        annotations: { destructiveHint: false, idempotentHint: true },
      },
      async ({ account, paused }, ctx) => asUser(ctx, (q, u) => setPaused(q, u, account, paused, "mcp")),
    );

    server.registerTool(
      "set_bet_size",
      {
        title: "Set bet size",
        description:
          "Set the dollars per trade for one account. The database refuses anything above $10 or at/below $0. Same role rules as pause_trading.",
        inputSchema: z.object({ account, bet_usd: z.number().describe("Dollars per trade") }),
        annotations: { destructiveHint: false, idempotentHint: true },
      },
      async ({ account, bet_usd }, ctx) => asUser(ctx, (q, u) => setBetSize(q, u, account, bet_usd, "mcp")),
    );
  },
  { serverInfo: { name: "pi-bot-panel", version: "0.1.0" } },
);

const authed = withMcpAuth(
  handler,
  async (_req, token) => {
    const user = await userForApiKey(await db(), token);
    if (!user) return undefined;
    return { token: token!, clientId: `user-${user.id}`, scopes: [], extra: { userId: user.id } };
  },
  { required: true },
);

export { authed as GET, authed as POST, authed as DELETE };

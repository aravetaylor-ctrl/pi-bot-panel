# Notes for AI assistants working in this repo

- Next.js 16 app router + `mcp-handler` 2.x (MCP SDK v2, zod 4) + Neon Postgres via `@neondatabase/serverless`.
- All schema lives in `db/schema.ts` as single, re-runnable statements; bump `SCHEMA_VERSION` when changing it.
- The trade rule lives in the database (triggers + CHECK constraints). Never move it into app code only.
- Role checks live in `lib/core.ts`; both the web actions and the MCP tools go through it. Never accept a role from tool input.
- Tests: `npm test` (PGlite, no network). Add a failing test before changing a rule or permission.
- Never commit secrets; `.env*` is ignored.

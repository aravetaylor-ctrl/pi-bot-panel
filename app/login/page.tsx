import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { loginAction } from "../actions";
import { currentUser } from "@/lib/session";
import { db } from "@/lib/db";
import { userCount } from "@/lib/setup";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await currentUser()) redirect("/");
  const firstRun = (await userCount(await db())) === 0;
  return (
    <div className="narrow card">
      <h1>Sign in</h1>
      <p className="sub">Every page with trade records needs a login.</p>
      <ActionForm action={loginAction} className="stack">
        <label>Email<input name="email" type="email" autoComplete="username" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        <button>Sign in</button>
      </ActionForm>
      {firstRun && <p className="muted">No accounts yet. <Link href="/setup">Run first-time setup</Link>.</p>}
    </div>
  );
}

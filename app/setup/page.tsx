import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { setupAction } from "../actions";
import { db } from "@/lib/db";
import { userCount } from "@/lib/setup";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if ((await userCount(await db())) > 0) redirect("/login");
  return (
    <div className="narrow card">
      <h1>First-time setup</h1>
      <p className="sub">
        Creates the main and mirror accounts with today&apos;s live settings ($5 and $1.50 bets, 80¢ cap, $50 daily
        loss limit) and your owner login. This page stops working once an owner exists.
      </p>
      <ActionForm action={setupAction} className="stack">
        <label>Setup token (SETUP_TOKEN in Vercel)<input name="setup_token" type="password" required /></label>
        <label>Your name<input name="name" required /></label>
        <label>Email<input name="email" type="email" autoComplete="username" required /></label>
        <label>Password (10+ characters)<input name="password" type="password" autoComplete="new-password" minLength={10} required /></label>
        <label>Password again<input name="password2" type="password" autoComplete="new-password" minLength={10} required /></label>
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input type="checkbox" name="demo" defaultChecked /> Load made-up demo trades (marked “demo”)
        </label>
        <button>Create owner</button>
      </ActionForm>
    </div>
  );
}

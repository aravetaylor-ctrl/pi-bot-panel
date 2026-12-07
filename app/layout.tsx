import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";
import { currentUser } from "@/lib/session";
import { logoutAction } from "./actions";

export const metadata = { title: "Pi Bot Panel", description: "Control panel and MCP server for the Polymarket signal bot" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await currentUser().catch(() => null);
  return (
    <html lang="en">
      <body>
        <header>
          <strong>Pi Bot Panel</strong>
          {user && (
            <nav>
              <Link href="/">Status</Link>
              <Link href="/keys">MCP keys</Link>
              {user.role === "owner" && <Link href="/users">People</Link>}
            </nav>
          )}
          {user && (
            <form action={logoutAction} style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <span className="muted">{user.email} · {user.role}</span>
              <button className="ghost">Sign out</button>
            </form>
          )}
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}

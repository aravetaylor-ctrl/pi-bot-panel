import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { readSession, SESSION_COOKIE, userById, type User } from "./auth";

export async function currentUser(): Promise<User | null> {
  const jar = await cookies();
  const id = readSession(jar.get(SESSION_COOKIE)?.value);
  if (!id) return null;
  return userById(await db(), id);
}

/** Every page that shows records calls this first. */
export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

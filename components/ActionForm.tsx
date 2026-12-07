"use client";
import { useActionState, type ReactNode } from "react";
import type { FormState } from "@/app/actions";

export function ActionForm({
  action,
  children,
  className,
}: {
  action: (prev: FormState, data: FormData) => Promise<FormState>;
  children: ReactNode;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className={className} aria-busy={pending}>
      {children}
      {state?.error && <p className="msg err" role="alert">{state.error}</p>}
      {state?.ok && <p className="msg ok">{state.ok}</p>}
      {state?.secret && (
        <div className="secret">
          <p>Copy this key now. It will not be shown again.</p>
          <code>{state.secret}</code>
        </div>
      )}
    </form>
  );
}

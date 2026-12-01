"use client";

import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/app/actions";
import { btn } from "./ui";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/** Form bound to a server action that shows its pending state and result inline. */
export function ActionForm({
  action,
  children,
  className = "",
  hidden,
  confirm,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  hidden?: Record<string, string>;
  confirm?: string;
}) {
  const [state, formAction] = useActionState(action, {} as ActionState);
  return (
    <form
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      {(state.error || state.ok) && (
        <p role={state.error ? "alert" : "status"} className={`mt-2 text-sm ${state.error ? "text-red-700 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}>
          {state.error ?? state.ok}
        </p>
      )}
    </form>
  );
}

export function Submit({ children, variant = "primary", className = "", pendingLabel = "Working…", ...rest }: { children: ReactNode; variant?: keyof typeof btn; className?: string; pendingLabel?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending} className={`${btn[variant]} ${className}`} {...rest}>
      {pending && <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" />}
      {pending ? pendingLabel : children}
    </button>
  );
}

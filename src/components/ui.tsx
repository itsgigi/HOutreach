"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/app/actions";
import { runDiscovery } from "@/app/actions";

export function SubmitButton({
  children, className = "btn-primary", name, value, pendingText,
}: { children: React.ReactNode; className?: string; name?: string; value?: string; pendingText?: string }) {
  const { pending, data } = useFormStatus();
  const mine = pending && (!name || data?.get(name) === value);
  return (
    <button type="submit" name={name} value={value} disabled={pending} className={className}>
      {mine ? pendingText ?? "…" : children}
    </button>
  );
}

export function Flash({ state }: { state: ActionState }) {
  if (!state) return null;
  return (
    <p role="status" className={`rounded-lg px-3 py-2 text-sm ${state.ok ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>
      {state.msg}
    </p>
  );
}

const LINKS = [
  { href: "/", label: "Da approvare" },
  { href: "/lead", label: "Lead" },
  { href: "/fonti", label: "Fonti" },
  { href: "/scarti", label: "Scarti" },
  { href: "/impostazioni", label: "Impostazioni" },
];

export function Nav({ counts }: { counts: Record<string, number> }) {
  const path = usePathname();
  return (
    <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {LINKS.map((l) => {
        const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
        const n = counts[l.href];
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm transition ${
              active ? "bg-navy text-white" : "text-ink/75 hover:bg-white"
            }`}
          >
            {l.label}
            {n ? (
              <span className={`rounded-full px-1.5 text-xs font-semibold ${active ? "bg-white/20" : "bg-amber-soft text-amber"}`}>{n}</span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

export function DiscoveryButton() {
  const [state, action, pending] = useActionState(runDiscovery, null);
  return (
    <form action={action} className="flex flex-col items-end gap-2">
      <button className="btn-primary whitespace-nowrap" disabled={pending}>
        {pending ? "Avvio…" : "Cerca eventi ora"}
      </button>
      {state && (
        <span className={`max-w-xs text-right text-xs ${state.ok ? "text-ok" : "text-bad"}`}>{state.msg}</span>
      )}
    </form>
  );
}

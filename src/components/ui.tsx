"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/app/actions";
import { listActiveSources, refreshAll, tidyAction } from "@/app/actions";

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

type Risultato = { fonte: string; eventi?: number; lead?: number; bozze?: number; errore?: string };

/** Analizza le fonti attive una alla volta (ogni chiamata resta sotto il limite di 5 minuti di Vercel). */
export function DiscoveryButton() {
  const router = useRouter();
  const [stato, setStato] = useState<{ corrente?: string; fatte: number; totale: number; lead: number; errori: number } | null>(null);
  const [fine, setFine] = useState<string | null>(null);
  const [annulla, setAnnulla] = useState(false);
  const inCorso = stato !== null && !fine;

  async function avvia() {
    setFine(null);
    setAnnulla(false);
    const fonti = await listActiveSources();
    let lead = 0, errori = 0;
    for (let i = 0; i < fonti.length; i++) {
      if ((window as unknown as { __olimpiaStop?: boolean }).__olimpiaStop) break;
      setStato({ corrente: fonti[i].id, fatte: i, totale: fonti.length, lead, errori });
      try {
        const res = await fetch("/api/run/discovery", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fonte: fonti[i].id }),
        });
        const r = (await res.json()) as Risultato;
        lead += r.lead ?? 0;
        if (r.errore) errori++;
      } catch {
        errori++;
      }
    }
    (window as unknown as { __olimpiaStop?: boolean }).__olimpiaStop = false;
    await refreshAll();
    router.refresh();
    setStato((s) => (s ? { ...s, corrente: undefined, fatte: s.totale, lead, errori } : s));
    setFine(`${lead} nuovi lead${errori ? ` · ${errori} fonti con errori (vedi Fonti)` : ""}.`);
  }

  return (
    <div className="flex flex-col items-end gap-2">
      {inCorso ? (
        <button
          className="btn-ghost whitespace-nowrap"
          disabled={annulla}
          onClick={() => {
            (window as unknown as { __olimpiaStop?: boolean }).__olimpiaStop = true;
            setAnnulla(true);
          }}
        >
          {annulla ? "Mi fermo dopo questa fonte…" : "Interrompi"}
        </button>
      ) : (
        <button className="btn-primary whitespace-nowrap" onClick={avvia}>Cerca eventi ora</button>
      )}
      {stato && (
        <div className="w-56 text-right text-xs text-muted">
          <div className="mb-1 h-1.5 overflow-hidden rounded-full bg-line">
            <div className="h-full bg-navy transition-all" style={{ width: `${(stato.fatte / Math.max(stato.totale, 1)) * 100}%` }} />
          </div>
          {fine ? <span className="text-ok">Fatto: {fine}</span> : (
            <span>Fonte {stato.fatte + 1}/{stato.totale}: {stato.corrente} · {stato.lead} lead finora</span>
          )}
        </div>
      )}
    </div>
  );
}

export function RepliesButton() {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex items-center gap-3">
      <button
        className="btn-ghost"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setMsg(null);
          const r = await fetch("/api/run/risposte", { method: "POST" }).then((x) => x.json()).catch(() => ({ errore: "Rete" }));
          setBusy(false);
          setMsg(r.errore ? `Errore: ${r.errore}` : [
            r.aggiornati ? `${r.aggiornati} lead aggiornati` : "Nessuna nuova risposta",
            r.copiate ? `${r.copiate} mail copiate in Inviati` : "",
          ].filter(Boolean).join(" · ") + ".");
          await refreshAll();
          router.refresh();
        }}
      >
        {busy ? "Controllo…" : "Controlla risposte"}
      </button>
      {msg && <span className="text-sm text-muted">{msg}</span>}
    </div>
  );
}

export function TidyButton() {
  const [state, action, pending] = useActionState(tidyAction, null);
  return (
    <form action={action} className="flex flex-col items-start gap-1 sm:items-end">
      <button className="btn-primary whitespace-nowrap" disabled={pending}>{pending ? "Riscrivo le mail…" : "Accorpa e pulisci"}</button>
      {state && <span className={`text-xs ${state.ok ? "text-ok" : "text-bad"}`}>{state.msg}</span>}
    </form>
  );
}

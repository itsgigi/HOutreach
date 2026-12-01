"use client";

import { useActionState } from "react";
import { leadAction } from "@/app/actions";
import { Flash, SubmitButton } from "./ui";
import { fmtDate, fmtRange } from "@/lib/format";

type Lead = Record<string, string>;

const TIPO_ICON: Record<string, string> = {
  sport: "⛷", spettacolo: "🎭", congresso: "🎤", fiera: "🏛", raduno: "🚗", formazione: "📚",
};

function Meta({ l }: { l: Lead }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
      <span className="font-medium text-ink">{fmtRange(l.data_inizio, l.data_fine)}</span>
      {l.comune && <span>📍 {l.comune}{l.distanza_km !== "" && ` · ${l.distanza_km} km`}</span>}
      {l.partecipanti_stimati && <span>👥 ~{l.partecipanti_stimati}</span>}
      {l.punteggio && <span title="Probabilità di pernottamento">★ {l.punteggio}/10</span>}
    </div>
  );
}

function Header({ l }: { l: Lead }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-serif text-lg leading-snug text-ink">
          <span className="mr-1.5" aria-hidden>{TIPO_ICON[l.tipo] ?? "📌"}</span>
          {l.evento}
        </h3>
        {l.fonte_id && <span className="shrink-0 rounded bg-paper px-1.5 py-0.5 text-xs text-muted">{l.fonte_id}</span>}
      </div>
      <Meta l={l} />
      <p className="text-sm text-ink/80">
        <span className="text-muted">Organizzatore:</span> {l.organizzatore || "—"}
        {l.url_evento && (
          <> · <a className="text-navy underline underline-offset-2" href={l.url_evento} target="_blank" rel="noreferrer">pagina evento</a></>
        )}
      </p>
      {l.motivazione && <p className="text-sm italic text-muted">{l.motivazione}</p>}
    </div>
  );
}

/** Card principale: bozza modificabile + azioni. */
export function ApprovalCard({ l, altri = [] }: { l: Lead; altri?: Lead[] }) {
  const [state, action] = useActionState(leadAction, null);
  const tutti = [l, ...altri].sort((a, b) => String(a.data_inizio).localeCompare(String(b.data_inizio)));
  return (
    <article className="rounded-2xl border border-line bg-card p-4 shadow-sm sm:p-5">
      {altri.length === 0 ? <Header l={l} /> : (
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-serif text-lg leading-snug text-ink">{l.organizzatore || l.email_contatto}</h3>
            <span className="shrink-0 rounded-full bg-navy-soft px-2 py-0.5 text-xs font-medium text-navy">{tutti.length} eventi · 1 mail</span>
          </div>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {tutti.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span aria-hidden>{TIPO_ICON[e.tipo] ?? "📌"}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{e.evento}</p>
                  <p className="text-xs text-muted">{fmtRange(e.data_inizio, e.data_fine)} · {e.comune}{e.distanza_km !== "" && ` · ${e.distanza_km} km`}{e.partecipanti_stimati && ` · ~${e.partecipanti_stimati}`}</p>
                </div>
                <button form={`f-${l.id}`} name="intent" value={`togli:${e.id}`} className="shrink-0 text-xs text-muted underline underline-offset-2 hover:text-bad">
                  togli
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <form id={`f-${l.id}`} action={action} className="mt-4 space-y-3">
        <input type="hidden" name="id" value={l.id} />
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <div>
            <label className="label" htmlFor={`e-${l.id}`}>A</label>
            <input id={`e-${l.id}`} name="email_contatto" type="email" defaultValue={l.email_contatto} className="field" />
          </div>
          <div>
            <span className="label">Codice</span>
            <code className="block rounded-lg bg-amber-soft px-3 py-2 text-sm font-semibold text-amber">{l.codice_sconto || "—"}</code>
          </div>
        </div>
        <div>
          <label className="label" htmlFor={`o-${l.id}`}>Oggetto</label>
          <input id={`o-${l.id}`} name="oggetto" defaultValue={l.oggetto} className="field font-medium" />
        </div>
        <div>
          <label className="label" htmlFor={`c-${l.id}`}>Messaggio</label>
          <textarea id={`c-${l.id}`} name="corpo" defaultValue={l.corpo} rows={10} className="field leading-relaxed" />
        </div>
        <Flash state={state} />
        <div className="flex flex-wrap gap-2 pt-1">
          <SubmitButton name="intent" value="approva" pendingText="Invio…">✓ Approva e invia</SubmitButton>
          <SubmitButton name="intent" value="salva" className="btn-ghost" pendingText="Salvo…">Salva modifiche</SubmitButton>
          <SubmitButton name="intent" value="rigenera" className="btn-ghost" pendingText="Scrivo…">↻ Rigenera</SubmitButton>
          <SubmitButton name="intent" value="scarta" className="btn-danger ml-auto" pendingText="…">{altri.length ? "Scarta tutti" : "Scarta"}</SubmitButton>
        </div>
      </form>
    </article>
  );
}

/** Lead senza email: campo per inserirla a mano. */
export function MissingEmailCard({ l }: { l: Lead }) {
  const [state, action] = useActionState(leadAction, null);
  return (
    <article className="rounded-2xl border border-dashed border-line bg-card p-4">
      <Header l={l} />
      {l.url_contatto && (
        <a href={l.url_contatto} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm text-navy underline underline-offset-2">
          Apri pagina contatti ↗
        </a>
      )}
      <form action={action} className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input type="hidden" name="id" value={l.id} />
        <input name="email_contatto" type="email" required placeholder="email dell'organizzatore" className="field" />
        <div className="flex gap-2">
          <SubmitButton name="intent" value="aggiungi_email" pendingText="Scrivo la bozza…">Aggiungi</SubmitButton>
          <SubmitButton name="intent" value="scarta" className="btn-danger" pendingText="…">Scarta</SubmitButton>
        </div>
      </form>
      <div className="mt-2"><Flash state={state} /></div>
    </article>
  );
}

const BADGE: Record<string, string> = {
  da_approvare: "bg-amber-soft text-amber",
  nuovo: "bg-navy-soft text-navy",
  senza_email: "bg-paper text-muted",
  inviato: "bg-navy-soft text-navy",
  risposto: "bg-ok-soft text-ok",
  opt_out: "bg-bad-soft text-bad",
  scartato: "bg-paper text-muted",
  errore_bozza: "bg-bad-soft text-bad",
  errore_invio: "bg-bad-soft text-bad",
};

export function StatoBadge({ stato, label }: { stato: string; label: string }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[stato] ?? "bg-paper text-muted"}`}>{label}</span>;
}

/** Riga compatta per la pipeline, espandibile. */
export function LeadRow({ l, label }: { l: Lead; label: string }) {
  const [state, action] = useActionState(leadAction, null);
  return (
    <details className="group rounded-xl border border-line bg-card open:shadow-sm">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{l.evento}</p>
          <p className="truncate text-sm text-muted">
            {fmtRange(l.data_inizio, l.data_fine)} · {l.comune}{l.distanza_km !== "" && ` (${l.distanza_km} km)`} · {l.organizzatore || "—"}
          </p>
        </div>
        <StatoBadge stato={l.stato} label={label} />
        <span className="text-muted transition group-open:rotate-90" aria-hidden>›</span>
      </summary>
      <div className="space-y-3 border-t border-line px-4 py-4 text-sm">
        <Header l={l} />
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-muted">Email</dt><dd className="break-all">{l.email_contatto || "—"}</dd>
          <dt className="text-muted">Codice</dt><dd>{l.codice_sconto || "—"}</dd>
          {l.data_invio && (<><dt className="text-muted">Inviata</dt><dd>{fmtDate(l.data_invio)}{l.followup_inviato && ` · follow-up ${fmtDate(l.followup_inviato)}`}</dd></>)}
          {l.data_risposta && (<><dt className="text-muted">Risposta</dt><dd>{fmtDate(l.data_risposta)}</dd></>)}
        </dl>
        {l.gruppo && l.gruppo !== l.id && (
          <p className="text-xs text-muted">Accorpato nella stessa mail degli altri eventi di questo organizzatore.</p>
        )}
        {l.ultima_risposta && <blockquote className="border-l-2 border-ok pl-3 text-ink/80">“{l.ultima_risposta}”</blockquote>}
        {l.oggetto && (
          <div className="rounded-lg bg-paper p-3">
            <p className="font-medium">{l.oggetto}</p>
            <p className="mt-1 line-clamp-4 whitespace-pre-line text-muted">{l.corpo}</p>
          </div>
        )}
        <form action={action} className="space-y-2">
          <input type="hidden" name="id" value={l.id} />
          <label className="label" htmlFor={`n-${l.id}`}>Note</label>
          <textarea id={`n-${l.id}`} name="note" defaultValue={l.note} rows={2} className="field" placeholder="Es. chiamato, preventivo mandato…" />
          <div className="flex flex-wrap gap-2">
            <SubmitButton name="intent" value="salva" className="btn-ghost" pendingText="…">Salva note</SubmitButton>
            {(["scartato", "errore_invio", "errore_bozza"].includes(l.stato) || (l.stato === "da_approvare" && l.approvato === "SI")) && (
              <SubmitButton name="intent" value="riapri" className="btn-ghost" pendingText="…">
                {l.approvato === "SI" && l.stato === "da_approvare" ? "Annulla approvazione" : "Riporta in approvazione"}
              </SubmitButton>
            )}
            {l.stato === "inviato" && (
              <SubmitButton name="intent" value="risposto" className="btn-ghost" pendingText="…">Ha risposto</SubmitButton>
            )}
            {l.stato === "errore_bozza" && (
              <SubmitButton name="intent" value="rigenera" className="btn-ghost" pendingText="…">↻ Rigenera bozza</SubmitButton>
            )}
          </div>
          <Flash state={state} />
        </form>
      </div>
    </details>
  );
}

import { getLeads } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { ApprovalCard, MissingEmailCard, LeadRow } from "@/components/lead-card";
import { labelStato } from "@/lib/data";
import { hasClaude } from "@/lib/claude";
import { hasSmtp } from "@/lib/mail";
import { isDemo } from "@/lib/sheets";

export default async function DaApprovare() {
  await requireUser();
  const leads = await getLeads();
  const daApprovare = leads.filter((l) => l.stato === "da_approvare");
  const errori = leads.filter((l) => ["errore_invio", "errore_bozza"].includes(l.stato));
  const senzaEmail = leads.filter((l) => l.stato === "senza_email");
  const inBozza = leads.filter((l) => l.stato === "nuovo").length;

  const stat = [
    { n: daApprovare.length, t: "da approvare" },
    { n: inBozza, t: "bozze in preparazione" },
    { n: leads.filter((l) => l.stato === "inviato").length, t: "inviate" },
    { n: leads.filter((l) => l.stato === "risposto").length, t: "risposte" },
  ];

  const mancanti = isDemo() ? [] : [
    !hasClaude() && "ANTHROPIC_API_KEY (ricerca eventi e bozze)",
    !hasSmtp() && "SMTP_USER e SMTP_PASS (invio mail e lettura risposte)",
  ].filter(Boolean);

  return (
    <div className="space-y-8">
      {mancanti.length > 0 && (
        <p className="rounded-xl border border-amber/30 bg-amber-soft px-4 py-3 text-sm text-amber">
          Da configurare su Vercel: {mancanti.join(" · ")}.
        </p>
      )}
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stat.map((s) => (
          <div key={s.t} className="rounded-xl border border-line bg-card px-4 py-3">
            <p className="font-serif text-3xl text-navy">{s.n}</p>
            <p className="text-xs text-muted">{s.t}</p>
          </div>
        ))}
      </section>

      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-serif text-xl">Bozze da approvare</h2>
          {inBozza > 0 && <span className="text-sm text-muted">{inBozza} in preparazione…</span>}
        </div>
        {daApprovare.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-muted">
            Nessuna bozza in attesa. Le nuove arrivano dopo ogni ricerca.
          </p>
        ) : (
          daApprovare.map((l) => <ApprovalCard key={l.id} l={l} />)
        )}
      </section>

      {senzaEmail.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="font-serif text-xl">Eventi buoni senza email</h2>
            <p className="text-sm text-muted">Trova il contatto e aggiungilo: la bozza viene scritta in automatico.</p>
          </div>
          {senzaEmail.map((l) => <MissingEmailCard key={l.id} l={l} />)}
        </section>
      )}

      {errori.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-serif text-xl">Da sistemare</h2>
          {errori.map((l) => <LeadRow key={l.id} l={l} label={labelStato(l.stato)} />)}
        </section>
      )}
    </div>
  );
}

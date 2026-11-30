import { getLeads } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { ApprovalCard, MissingEmailCard, LeadRow } from "@/components/lead-card";
import { labelStato } from "@/lib/data";
import { hasClaude } from "@/lib/claude";
import { hasSmtp } from "@/lib/mail";
import { isDemo } from "@/lib/sheets";
import { emailsToRegroup } from "@/lib/jobs";
import { findStoredDuplicates } from "@/lib/discovery-core";
import { TidyButton } from "@/components/ui";

export default async function DaApprovare() {
  await requireUser();
  const leads = await getLeads();
  const capofila = (l: (typeof leads)[number]) => !l.gruppo || l.gruppo === l.id;
  const daApprovare = leads.filter((l) => l.stato === "da_approvare" && capofila(l));
  const membri = (id: string) => leads.filter((l) => l.gruppo === id && l.id !== id && l.stato === "da_approvare");
  const errori = leads.filter((l) => ["errore_invio", "errore_bozza"].includes(l.stato));
  const senzaEmail = leads.filter((l) => l.stato === "senza_email");
  const inBozza = leads.filter((l) => l.stato === "nuovo").length;

  const stat = [
    { n: daApprovare.length, t: "mail da approvare" },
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

      {(() => {
        const nGruppi = emailsToRegroup(leads).length, nDoppi = findStoredDuplicates(leads).length;
        return nGruppi + nDoppi > 0 ? (
          <div className="flex flex-col gap-3 rounded-xl border border-navy/20 bg-navy-soft px-4 py-3 text-sm text-navy sm:flex-row sm:items-center">
            <p className="flex-1">
              {nGruppi > 0 && <>{nGruppi} organizzator{nGruppi === 1 ? "e ha" : "i hanno"} più eventi in bozze separate. </>}
              {nDoppi > 0 && <>{nDoppi} eventi sembrano doppioni. </>}
              Accorpali in una mail per organizzatore.
            </p>
            <TidyButton />
          </div>
        ) : null;
      })()}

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
          daApprovare.map((l) => <ApprovalCard key={`${l.id}:${l.oggetto}:${l.corpo?.length}:${membri(l.id).length}`} l={l} altri={membri(l.id)} />)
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

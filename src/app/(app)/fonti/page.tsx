import { getFonti, getSuggerite } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { toggleFonte, gestisciSuggerita } from "@/app/actions";
import { SubmitButton } from "@/components/ui";
import { EditFonteForm, NewFonteForm } from "@/components/fonti-forms";
import { fmtDate } from "@/lib/format";

export default async function FontiPage() {
  await requireUser();
  const [fonti, suggerite] = await Promise.all([getFonti(), getSuggerite()]);
  const attive = fonti.filter((x) => x.attivaBool).length;

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-serif text-xl">Fonti</h2>
          <span className="text-sm text-muted">{attive} attive su {fonti.length}</span>
        </div>
        <p className="text-sm text-muted">
          Ogni notte Claude legge a turno le fonti attive non analizzate da almeno 6 giorni; con «Cerca eventi ora» le analizzi tutte subito. Spegni quelle che dopo qualche settimana non portano lead approvati o risposte.
        </p>
        <div className="space-y-2">
          {fonti.map(({ f, attivaBool, tot, approvati, risposte }) => (
            <details key={f.id} className={`group rounded-xl border border-line bg-card ${attivaBool ? "" : "opacity-60"}`}>
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3">
                <span className="w-9 shrink-0 font-mono text-xs text-muted">{f.id}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{f.valore}</p>
                  <p className="text-xs text-muted">
                    {f.tipo === "url" ? "pagina" : "ricerca"}{f.categoria && ` · ${f.categoria}`}
                    {f.ultimo_run && ` · ultimo run ${fmtDate(f.ultimo_run)}: ${f.eventi_ultimo_run || 0} eventi, ${f.lead_ultimo_run || 0} lead`}
                  </p>
                  {f.errore_ultimo_run && <p className="truncate text-xs text-bad">⚠ {f.errore_ultimo_run}</p>}
                </div>
                <div className="hidden shrink-0 gap-3 text-center text-xs sm:flex">
                  <Stat n={tot} t="lead" />
                  <Stat n={approvati} t="approv." />
                  <Stat n={risposte} t="risp." />
                </div>
                <form action={toggleFonte} className="shrink-0">
                  <input type="hidden" name="id" value={f.id} />
                  <input type="hidden" name="attiva" value={attivaBool ? "TRUE" : "FALSE"} />
                  <button
                    aria-label={attivaBool ? "Disattiva" : "Attiva"}
                    className={`relative h-6 w-11 rounded-full transition ${attivaBool ? "bg-ok" : "bg-line"}`}
                  >
                    <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${attivaBool ? "left-[22px]" : "left-0.5"}`} />
                  </button>
                </form>
              </summary>
              <div className="border-t border-line px-4 pb-4">
                <div className="flex gap-4 pt-3 text-xs sm:hidden">
                  <Stat n={tot} t="lead" /><Stat n={approvati} t="approvati" /><Stat n={risposte} t="risposte" />
                </div>
                <EditFonteForm f={f} />
              </div>
            </details>
          ))}
        </div>
      </section>

      {suggerite.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-serif text-xl">Suggerite da Claude</h2>
          {suggerite.map((s) => (
            <div key={s.url} className="flex flex-col gap-3 rounded-xl border border-amber/30 bg-amber-soft/50 p-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <a href={s.url} target="_blank" rel="noreferrer" className="block truncate text-sm font-medium text-navy underline underline-offset-2">{s.url}</a>
                <p className="text-xs text-muted">{s.motivo} · trovata da {s.da_fonte}</p>
              </div>
              <form action={gestisciSuggerita} className="flex shrink-0 gap-2">
                <input type="hidden" name="url" value={s.url} />
                <SubmitButton name="intent" value="aggiungi" pendingText="…">Aggiungi</SubmitButton>
                <SubmitButton name="intent" value="ignora" className="btn-ghost" pendingText="…">Ignora</SubmitButton>
              </form>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-serif text-xl">Nuova fonte</h2>
        <NewFonteForm />
      </section>
    </div>
  );
}

function Stat({ n, t }: { n: number; t: string }) {
  return (
    <div>
      <p className={`font-semibold ${n ? "text-ink" : "text-muted"}`}>{n}</p>
      <p className="text-muted">{t}</p>
    </div>
  );
}

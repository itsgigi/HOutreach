import { getConfig } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { ConfigForm } from "@/components/fonti-forms";

export default async function ImpostazioniPage() {
  await requireUser();
  const rows = (await getConfig()).map((r) => ({ chiave: r.chiave, valore: r.valore ?? "", descrizione: r.descrizione ?? "" }));
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-serif text-xl">Impostazioni</h2>
        <p className="text-sm text-muted">
          Valgono dal prossimo run dei workflow. Le due voci <code>istruzioni_extra_…</code> sono il modo più rapido per correggere Claude.
        </p>
      </div>
      <ConfigForm rows={rows} />
    </div>
  );
}

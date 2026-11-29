import { getScarti } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { fmtDate } from "@/lib/format";

export default async function ScartiPage() {
  await requireUser();
  const scarti = await getScarti();
  const motivi = Object.entries(
    scarti.reduce<Record<string, number>>((acc, s) => {
      const k = s.motivo.replace(/\s*\(.*\)$/, "");
      acc[k] = (acc[k] ?? 0) + 1;
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-serif text-xl">Eventi scartati</h2>
        <p className="text-sm text-muted">
          Se qui finiscono eventi buoni, abbassa <code>punteggio_minimo</code> o spiega a Claude cosa cerchi in Impostazioni.
        </p>
      </div>
      {motivi.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {motivi.map(([m, n]) => (
            <span key={m} className="rounded-full border border-line bg-card px-3 py-1 text-sm">{m} <span className="text-muted">{n}</span></span>
          ))}
        </div>
      )}
      <div className="overflow-hidden rounded-xl border border-line bg-card">
        {scarti.length === 0 && <p className="p-6 text-center text-muted">Ancora nessuno scarto.</p>}
        <ul className="divide-y divide-line">
          {scarti.map((s, i) => (
            <li key={i} className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{s.evento}</p>
                <p className="text-xs text-muted">{fmtDate(s.data_inizio)} · {s.comune}{s.distanza_km && ` · ${s.distanza_km} km`} · {s.fonte_id}</p>
              </div>
              <span className="text-xs text-bad sm:text-right">{s.motivo}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

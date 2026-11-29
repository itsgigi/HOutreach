import Link from "next/link";
import { getLeads, STATI, labelStato } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { LeadRow } from "@/components/lead-card";
import { RepliesButton } from "@/components/ui";

export default async function LeadPage({ searchParams }: { searchParams: Promise<{ stato?: string; q?: string }> }) {
  await requireUser();
  const { stato, q } = await searchParams;
  const all = await getLeads();
  const counts = Object.fromEntries(STATI.map((s) => [s.key, all.filter((l) => l.stato === s.key).length]));
  const term = (q ?? "").toLowerCase();
  const leads = all
    .filter((l) => !stato || l.stato === stato)
    .filter((l) => !term || `${l.evento} ${l.organizzatore} ${l.comune} ${l.email_contatto}`.toLowerCase().includes(term));

  const chip = (key: string | undefined, label: string, n: number) => {
    const active = (stato ?? "") === (key ?? "");
    const href = key ? `/lead?stato=${key}` : "/lead";
    return (
      <Link key={label} href={href} className={`shrink-0 rounded-full border px-3 py-1 text-sm ${active ? "border-navy bg-navy text-white" : "border-line bg-card hover:bg-white"}`}>
        {label} <span className="opacity-60">{n}</span>
      </Link>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-serif text-xl">Tutti i lead</h2>
          <RepliesButton />
        </div>
        <form className="sm:w-64">
          {stato && <input type="hidden" name="stato" value={stato} />}
          <input name="q" defaultValue={q} placeholder="Cerca evento, organizzatore…" className="field" />
        </form>
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {chip(undefined, "Tutti", all.length)}
        {STATI.filter((s) => counts[s.key] > 0).map((s) => chip(s.key, s.label, counts[s.key]))}
      </div>
      <div className="space-y-2">
        {leads.length === 0 && <p className="py-8 text-center text-muted">Nessun lead.</p>}
        {leads.map((l) => <LeadRow key={l.id} l={l} label={labelStato(l.stato)} />)}
      </div>
    </div>
  );
}

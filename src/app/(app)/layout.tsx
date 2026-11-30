import { requireUser } from "@/lib/session";
import { getLeads } from "@/lib/data";
import { isDemo } from "@/lib/sheets";
import { DiscoveryButton, Nav } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const leads = await getLeads();
  const counts = {
    "/": leads.filter((l) => l.stato === "da_approvare" && (!l.gruppo || l.gruppo === l.id)).length +
      leads.filter((l) => l.stato === "senza_email").length,
    "/lead": leads.filter((l) => l.stato === "risposto").length,
  };

  return (
    <div className="mx-auto max-w-4xl px-4 pb-16">
      {isDemo() && (
        <div className="-mx-4 mb-2 bg-amber-soft px-4 py-1.5 text-center text-xs text-amber">
          Modalità demo: dati finti in memoria, nessun collegamento a Google Sheets, Claude o email.
        </div>
      )}
      <header className="flex items-start justify-between gap-4 pb-4 pt-5">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-amber">Hotel Olimpia · Avezzano</p>
          <h1 className="font-serif text-2xl text-navy">Outreach eventi</h1>
        </div>
        <DiscoveryButton />
      </header>
      <Nav counts={counts} />
      <main className="pt-5">{children}</main>
      <footer className="mt-12 flex items-center justify-between border-t border-line pt-4 text-xs text-muted">
        <span>{user.email}</span>
        <form action="/api/auth/logout" method="post">
          <button className="underline underline-offset-2 hover:text-ink">Esci</button>
        </form>
      </footer>
    </div>
  );
}

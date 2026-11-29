import { redirect } from "next/navigation";
import { isDemo } from "@/lib/sheets";

export const dynamic = "force-dynamic";

const ERRORI: Record<string, string> = {
  non_autorizzato: "Questo account Google non è autorizzato. Chiedi di essere aggiunto alla lista.",
  stato: "Sessione di accesso scaduta, riprova.",
  email: "Email Google non verificata.",
  google: "Accesso con Google non riuscito, riprova.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ errore?: string }> }) {
  if (isDemo()) redirect("/");
  const { errore } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-card p-8 text-center shadow-sm">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-amber">Hotel Olimpia · Avezzano</p>
        <h1 className="mt-1 font-serif text-2xl text-navy">Outreach eventi</h1>
        {errore && <p className="mt-4 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad">{ERRORI[errore] ?? "Errore di accesso."}</p>}
        <a href="/api/auth/login" className="btn-primary mt-6 w-full">Accedi con Google</a>
      </div>
    </main>
  );
}

"use client";

export default function Error({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-line bg-card p-8 text-center shadow-sm">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-amber">Hotel Olimpia · Avezzano</p>
        <h1 className="mt-1 font-serif text-2xl text-navy">Qualcosa non va</h1>
        <p className="mt-3 text-sm text-muted">
          Non riesco a leggere il Google Sheet. Di solito dipende dalle variabili d&apos;ambiente su Vercel
          (<code>GOOGLE_PRIVATE_KEY</code>, <code>GOOGLE_SERVICE_ACCOUNT_EMAIL</code>, <code>SHEET_ID</code>) o dal foglio non
          condiviso con il service account. I dettagli sono nei log di Vercel.
        </p>
        {error.digest && <p className="mt-3 font-mono text-xs text-muted">Codice: {error.digest}</p>}
        <button onClick={() => retry()} className="btn-primary mt-6">Riprova</button>
      </div>
    </main>
  );
}

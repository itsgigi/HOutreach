"use client";

import { useActionState } from "react";
import { newFonte, saveFonte, saveConfig } from "@/app/actions";
import { Flash, SubmitButton } from "./ui";

export function NewFonteForm() {
  const [state, action] = useActionState(newFonte, null);
  return (
    <form action={action} className="space-y-3 rounded-2xl border border-line bg-card p-4">
      <div>
        <label className="label" htmlFor="nf-v">URL da leggere oppure query di ricerca</label>
        <input id="nf-v" name="valore" required className="field" placeholder="https://… oppure: torneo pallavolo Avezzano {anno_prossimo}" />
        <p className="mt-1 text-xs text-muted">
          Se inizia con http è una pagina da leggere ogni settimana, altrimenti è una ricerca web. Segnaposto:{" "}
          <code>{"{anno}"}</code> <code>{"{anno_prossimo}"}</code> <code>{"{mese}"}</code> <code>{"{mese_prossimo}"}</code>
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="nf-c">Categoria</label>
          <input id="nf-c" name="categoria" className="field" placeholder="sport, congresso…" />
        </div>
        <div>
          <label className="label" htmlFor="nf-n">Note per Claude</label>
          <input id="nf-n" name="note" className="field" placeholder="Es. contatta la segreteria, non il comune" />
        </div>
      </div>
      <Flash state={state} />
      <SubmitButton pendingText="Aggiungo…">+ Aggiungi fonte</SubmitButton>
    </form>
  );
}

export function EditFonteForm({ f }: { f: Record<string, string> }) {
  const [state, action] = useActionState(saveFonte, null);
  return (
    <form action={action} className="space-y-2 pt-3">
      <input type="hidden" name="id" value={f.id} />
      <textarea name="valore" defaultValue={f.valore} rows={2} className="field font-mono text-sm" />
      <div className="grid gap-2 sm:grid-cols-2">
        <input name="categoria" defaultValue={f.categoria} className="field" placeholder="categoria" />
        <input name="note" defaultValue={f.note} className="field" placeholder="note per Claude" />
      </div>
      <Flash state={state} />
      <SubmitButton className="btn-ghost" pendingText="Salvo…">Salva</SubmitButton>
    </form>
  );
}

export function ConfigForm({ rows }: { rows: { chiave: string; valore: string; descrizione: string }[] }) {
  const [state, action] = useActionState(saveConfig, null);
  const original = Object.fromEntries(rows.map((r) => [r.chiave, r.valore]));
  const long = (r: { chiave: string; valore: string }) =>
    r.valore.length > 60 || r.valore.includes("\n") || /istruzioni|info|firma|testo|optout/.test(r.chiave);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="__original" value={JSON.stringify(original)} />
      <div className="divide-y divide-line rounded-2xl border border-line bg-card">
        {rows.map((r) => (
          <div key={r.chiave} className="grid gap-1 p-4 sm:grid-cols-[220px_1fr] sm:gap-4">
            <div>
              <label htmlFor={`cfg-${r.chiave}`} className="font-mono text-sm font-medium">{r.chiave}</label>
              {r.descrizione && <p className="text-xs text-muted">{r.descrizione}</p>}
            </div>
            {long(r) ? (
              <textarea id={`cfg-${r.chiave}`} name={`cfg:${r.chiave}`} defaultValue={r.valore} rows={4} className="field" />
            ) : (
              <input id={`cfg-${r.chiave}`} name={`cfg:${r.chiave}`} defaultValue={r.valore} className="field" />
            )}
          </div>
        ))}
      </div>
      <div className="sticky bottom-3 flex items-center gap-3 rounded-xl border border-line bg-card/95 p-3 shadow-sm backdrop-blur">
        <SubmitButton pendingText="Salvo…">Salva impostazioni</SubmitButton>
        <div className="flex-1"><Flash state={state} /></div>
      </div>
    </form>
  );
}

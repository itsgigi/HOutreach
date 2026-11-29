"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import {
  updateLead, updateFonte, updateConfig, addFonte, markSuggerita, getSuggerite,
} from "@/lib/data";
import { triggerN8n } from "@/lib/n8n";

export type ActionState = { ok: boolean; msg: string } | null;

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const done = (msg: string, ...paths: string[]): ActionState => {
  for (const p of paths.length ? paths : ["/", "/lead"]) revalidatePath(p);
  return { ok: true, msg };
};
const guard = async (fn: () => Promise<ActionState>): Promise<ActionState> => {
  await requireUser();
  try {
    return await fn();
  } catch (e) {
    return { ok: false, msg: (e as Error).message };
  }
};

export async function leadAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = str(fd, "id");
    const intent = str(fd, "intent");
    const edit: Record<string, string> = {};
    for (const k of ["oggetto", "corpo", "email_contatto", "note"]) if (fd.has(k)) edit[k] = String(fd.get(k));

    switch (intent) {
      case "salva":
        await updateLead(id, edit);
        return done("Modifiche salvate.");
      case "approva":
        if (fd.has("email_contatto") && !edit.email_contatto.trim()) throw new Error("Manca l'email del destinatario.");
        if (fd.has("corpo") && !edit.corpo.trim()) throw new Error("La mail è vuota.");
        await updateLead(id, { ...edit, approvato: "SI", stato: "da_approvare" });
        return done("Approvata: partirà al prossimo giro di invio (feriali, ogni 30 minuti).");
      case "scarta":
        await updateLead(id, { ...edit, approvato: "NO", stato: "scartato" });
        return done("Lead scartato.");
      case "rigenera":
        await updateLead(id, { ...edit, approvato: "", stato: "nuovo", oggetto: "", corpo: "" });
        await triggerN8n("bozze");
        return done("Bozza in rigenerazione.");
      case "aggiungi_email": {
        const email = (edit.email_contatto ?? "").toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) throw new Error("Email non valida.");
        await updateLead(id, { email_contatto: email, stato: "nuovo" });
        await triggerN8n("bozze");
        return done("Email aggiunta: la bozza arriva a breve.");
      }
      case "riapri":
        await updateLead(id, { stato: "da_approvare", approvato: "" });
        return done("Lead riportato tra quelli da approvare.");
      default:
        throw new Error("Azione sconosciuta.");
    }
  });
}

export async function runDiscovery(): Promise<ActionState> {
  return guard(async () => triggerN8n("discovery"));
}

export async function toggleFonte(fd: FormData) {
  await requireUser();
  await updateFonte(str(fd, "id"), { attiva: str(fd, "attiva") === "TRUE" ? "FALSE" : "TRUE" });
  revalidatePath("/fonti");
}

export async function saveFonte(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    await updateFonte(str(fd, "id"), { valore: str(fd, "valore"), categoria: str(fd, "categoria"), note: str(fd, "note") });
    return done("Fonte aggiornata.", "/fonti");
  });
}

export async function newFonte(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const valore = str(fd, "valore");
    if (!valore) throw new Error("Scrivi un URL o una query.");
    const tipo = /^https?:\/\//i.test(valore) ? "url" : "ricerca";
    const id = await addFonte({ tipo, valore, categoria: str(fd, "categoria"), note: str(fd, "note") });
    return done(`Fonte ${id} aggiunta (${tipo}). Verrà usata dal prossimo run.`, "/fonti");
  });
}

export async function gestisciSuggerita(fd: FormData) {
  await requireUser();
  const url = str(fd, "url");
  if (str(fd, "intent") === "aggiungi") {
    const s = (await getSuggerite()).find((x) => x.url === url);
    await addFonte({ tipo: "url", valore: url, categoria: "suggerita", note: s?.motivo ?? "" });
    await markSuggerita(url, "aggiunta");
  } else {
    await markSuggerita(url, "ignorata");
  }
  revalidatePath("/fonti");
}

export async function saveConfig(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const original = JSON.parse(str(fd, "__original") || "{}") as Record<string, string>;
    let n = 0;
    for (const [k, v] of fd.entries()) {
      if (k.startsWith("cfg:")) {
        const chiave = k.slice(4);
        if (original[chiave] !== String(v)) {
          await updateConfig(chiave, String(v));
          n++;
        }
      }
    }
    return done(n ? `${n} impostazion${n === 1 ? "e salvata" : "i salvate"}.` : "Nessuna modifica.", "/impostazioni");
  });
}

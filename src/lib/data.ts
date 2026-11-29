import "server-only";
import { readTab, updateRow, appendRow, type Row } from "./sheets";

export type Lead = Row;
export type Fonte = Row;

export const STATI = [
  { key: "da_approvare", label: "Da approvare" },
  { key: "nuovo", label: "In bozza" },
  { key: "senza_email", label: "Senza email" },
  { key: "inviato", label: "Inviati" },
  { key: "risposto", label: "Risposte" },
  { key: "opt_out", label: "Opt-out" },
  { key: "scartato", label: "Scartati" },
  { key: "errore_bozza", label: "Errore bozza" },
  { key: "errore_invio", label: "Errore invio" },
] as const;

export const labelStato = (k: string) => STATI.find((s) => s.key === k)?.label ?? k;

const byDate = (a: Lead, b: Lead) => (a.data_inizio || "").localeCompare(b.data_inizio || "");

export async function getLeads() {
  const { rows } = await readTab("Lead");
  return rows.filter((r) => r.id).sort(byDate);
}

export async function getFonti() {
  const [{ rows: fonti }, leads] = await Promise.all([readTab("Fonti"), getLeads()]);
  return fonti
    .filter((f) => f.id)
    .map((f) => {
      const mie = leads.filter((l) => l.fonte_id === f.id);
      return {
        f,
        attivaBool: ["true", "vero", "si", "sì", "1"].includes(String(f.attiva).toLowerCase()),
        tot: mie.length,
        approvati: mie.filter((l) => l.approvato === "SI").length,
        risposte: mie.filter((l) => l.stato === "risposto").length,
      };
    });
}

export async function getConfig() {
  const { rows } = await readTab("Config");
  return rows.filter((r) => r.chiave);
}

export async function getSuggerite() {
  const { rows } = await readTab("Fonti_suggerite");
  return rows.filter((r) => r.url && !r.gestita);
}

export async function getScarti(limit = 150) {
  const { rows } = await readTab("Scarti");
  return rows.filter((r) => r.evento).reverse().slice(0, limit);
}

export const updateLead = (id: string, patch: Record<string, string>) => updateRow("Lead", "id", id, patch);
export const updateFonte = (id: string, patch: Record<string, string>) => updateRow("Fonti", "id", id, patch);
export const updateConfig = (chiave: string, valore: string) => updateRow("Config", "chiave", chiave, { valore });
export const markSuggerita = (url: string, gestita: string) => updateRow("Fonti_suggerite", "url", url, { gestita });

export async function addFonte(f: { tipo: string; valore: string; categoria: string; note: string }) {
  const { rows } = await readTab("Fonti");
  const max = rows.reduce((m, r) => Math.max(m, parseInt(String(r.id).replace(/\D/g, "")) || 0), 0);
  const id = `F${String(max + 1).padStart(2, "0")}`;
  await appendRow("Fonti", { id, attiva: "TRUE", ...f });
  return id;
}

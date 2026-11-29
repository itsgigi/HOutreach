import "server-only";
import { readTab, appendRows, updateRow } from "./sheets";
import { loadCfg, parseData, isOn, type Cfg } from "./config";
import { callClaude, extractJson, textOf } from "./claude";
import { buildDiscoveryRequest, classify, type Estratto } from "./discovery-core";
import { buildDraftRequest, codiceSconto, finalizeBody, followupText, dueFollowups, matchReplies } from "./email-core";
import { sendMail, fetchInbound } from "./mail";

type Row = Record<string, string>;
const rows = async (tab: string) => (await readTab(tab)).rows as Row[];

// ---------------- Discovery ----------------

export async function activeSources(): Promise<{ id: string; valore: string; ultimo_run: string }[]> {
  return (await rows("Fonti")).filter((f) => f.id && isOn(f.attiva)).map((f) => ({ id: f.id, valore: f.valore, ultimo_run: f.ultimo_run }));
}

export type DiscoveryResult = { fonte: string; eventi: number; lead: number; bozze: number; scarti: number; errore?: string };

/** Analizza una fonte: Claude legge/cerca, poi filtri e doppioni, scrittura sul foglio e bozze dei nuovi lead. */
export async function discoverSource(fonteId: string, deadline = Date.now() + 270_000): Promise<DiscoveryResult> {
  const cfg = await loadCfg();
  const fonte = (await rows("Fonti")).find((f) => f.id === fonteId);
  if (!fonte) throw new Error(`Fonte ${fonteId} non trovata`);

  let dati: Estratto = { eventi: [], nuove_fonti: [] };
  let errore = "";
  try {
    const res = await callClaude(buildDiscoveryRequest(cfg, fonte), { beta: "web-fetch-2025-09-10" });
    dati = extractJson<Estratto>(textOf(res));
  } catch (e) {
    errore = (e as Error).message.slice(0, 300);
  }

  const [leadEsistenti, fonti, suggerite] = await Promise.all([rows("Lead"), rows("Fonti"), rows("Fonti_suggerite")]);
  const c = classify(cfg, [{ fonte_id: fonteId, dati }], leadEsistenti, [...fonti.map((f) => f.valore), ...suggerite.map((s) => s.url)]);
  await appendRows("Lead", c.lead);
  await appendRows("Scarti", c.scarti);
  await appendRows("Fonti_suggerite", c.suggerite);
  await updateRow("Fonti", "id", fonteId, {
    ultimo_run: new Date().toISOString(),
    eventi_ultimo_run: String(c.eventiTrovati),
    lead_ultimo_run: String(c.lead.length),
    errore_ultimo_run: errore,
  });

  let bozze = 0;
  for (const l of c.lead.filter((x) => x.stato === "nuovo")) {
    if (Date.now() > deadline - 25_000) break;
    try {
      await draftLead(l as unknown as Row, cfg);
      bozze++;
    } catch {}
  }
  return { fonte: fonteId, eventi: c.eventiTrovati, lead: c.lead.length, bozze, scarti: c.scarti.length, ...(errore ? { errore } : {}) };
}

/** Cron: analizza a turno le fonti attive non lette da almeno `giorni` giorni, finché c'è tempo. */
export async function discoveryRound(deadline: number, giorni = 6) {
  const soglia = Date.now() - giorni * 86400000;
  const fonti = (await activeSources())
    .filter((f) => !f.ultimo_run || (parseData(f.ultimo_run)?.getTime() ?? 0) < soglia)
    .sort((a, b) => (parseData(a.ultimo_run)?.getTime() ?? 0) - (parseData(b.ultimo_run)?.getTime() ?? 0));
  const fatti: DiscoveryResult[] = [];
  for (const f of fonti) {
    if (Date.now() > deadline - 120_000) break; // una fonte può durare fino a ~2 minuti
    fatti.push(await discoverSource(f.id, deadline));
  }
  return fatti;
}

// ---------------- Bozze ----------------

export async function draftLead(l: Row, cfg?: Cfg) {
  cfg ??= await loadCfg();
  const codice = l.codice_sconto || codiceSconto(cfg, l);
  try {
    const res = await callClaude(buildDraftRequest(cfg, l, codice));
    const d = extractJson<{ oggetto: string; corpo: string }>(textOf(res));
    await updateRow("Lead", "id", l.id, {
      stato: "da_approvare", approvato: "", codice_sconto: codice,
      oggetto: String(d.oggetto).trim(), corpo: finalizeBody(cfg, d.corpo),
    });
  } catch (e) {
    await updateRow("Lead", "id", l.id, { stato: "errore_bozza", note: "Bozza non generata: " + (e as Error).message.slice(0, 200) });
    throw e;
  }
}

export async function draftPending(deadline: number) {
  const cfg = await loadCfg();
  const daFare = (await rows("Lead")).filter((l) => l.id && l.stato === "nuovo" && l.email_contatto).slice(0, cfg.max_bozze_per_run);
  let n = 0;
  for (const l of daFare) {
    if (Date.now() > deadline - 25_000) break;
    try {
      await draftLead(l, cfg);
      n++;
    } catch {}
  }
  return n;
}

// ---------------- Invio ----------------

export async function sendLead(id: string, edits: Record<string, string> = {}) {
  const cfg = await loadCfg();
  const l = { ...(await rows("Lead")).find((x) => x.id === id), ...edits } as Row;
  if (!l.id) throw new Error("Lead non trovato.");
  if (!l.email_contatto) throw new Error("Manca l'email del destinatario.");
  if (!l.oggetto?.trim() || !l.corpo?.trim()) throw new Error("Oggetto o messaggio vuoti.");
  if (l.stato === "opt_out") throw new Error("Questo contatto ha chiesto di non essere contattato.");
  await updateRow("Lead", "id", id, { ...edits, approvato: "SI" });
  const { messageId } = await sendMail({ fromName: cfg.hotel_nome, from: cfg.hotel_email, to: l.email_contatto, subject: l.oggetto, text: l.corpo });
  await updateRow("Lead", "id", id, { stato: "inviato", data_invio: new Date().toISOString(), message_id: messageId, thread_id: "" });
}

export async function sendFollowups(deadline: number) {
  const cfg = await loadCfg();
  const due = dueFollowups(cfg, await rows("Lead"), parseData).slice(0, cfg.max_invii_per_run);
  let n = 0;
  for (const l of due) {
    if (Date.now() > deadline - 15_000) break;
    try {
      await sendMail({
        fromName: cfg.hotel_nome, from: cfg.hotel_email, to: l.email_contatto,
        subject: l.oggetto?.startsWith("Re:") ? l.oggetto : `Re: ${l.oggetto}`, text: followupText(cfg, l), inReplyTo: l.message_id,
      });
      await updateRow("Lead", "id", l.id, { followup_inviato: new Date().toISOString() });
      n++;
    } catch (e) {
      await updateRow("Lead", "id", l.id, { note: "Follow-up fallito: " + (e as Error).message.slice(0, 200) });
    }
  }
  return n;
}

// ---------------- Risposte ----------------

export async function checkReplies() {
  const cfg = await loadCfg();
  const leads = await rows("Lead");
  const inviati = leads.filter((l) => ["inviato", "risposto"].includes(l.stato) && l.data_invio);
  if (!inviati.length) return 0;
  const primo = new Date(Math.min(...inviati.map((l) => parseData(l.data_invio)?.getTime() ?? Date.now())));
  primo.setDate(primo.getDate() - 1);
  const msgs = await fetchInbound(primo);
  const updates = matchReplies(msgs, leads, cfg.hotel_email).filter((u) => {
    const l = leads.find((x) => x.id === u.id);
    return l && (l.stato !== u.stato || l.ultima_risposta !== u.ultima_risposta);
  });
  for (const u of updates) {
    const { id, ...patch } = u;
    await updateRow("Lead", "id", id, patch);
  }
  return updates.length;
}

import "server-only";
import { readTab, appendRows, updateRow, updateRows } from "./sheets";
import { loadCfg, parseData, isOn, type Cfg } from "./config";
import { callClaude, extractJson, textOf } from "./claude";
import { buildDiscoveryRequest, classify, findStoredDuplicates, type Estratto } from "./discovery-core";
import { buildGroupDraftRequest, codiceGruppo, finalizeBody, followupText, dueFollowups, matchReplies } from "./email-core";
import { sendMail, fetchInbound, rawMessage, appendToSent } from "./mail";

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
  await updateRows("Lead", "id", c.aggiornamenti);
  await appendRows("Scarti", c.scarti);
  await appendRows("Fonti_suggerite", c.suggerite);
  await updateRow("Fonti", "id", fonteId, {
    ultimo_run: new Date().toISOString(),
    eventi_ultimo_run: String(c.eventiTrovati),
    lead_ultimo_run: String(c.lead.length),
    errore_ultimo_run: errore,
  });

  // una bozza per organizzatore (email) toccato da questo giro
  const emails = new Set<string>();
  for (const l of c.lead) if (l.stato === "nuovo" && l.email_contatto) emails.add(String(l.email_contatto));
  for (const a of c.aggiornamenti) if (a.patch.email_contatto) emails.add(a.patch.email_contatto);
  let bozze = 0;
  for (const e of emails) {
    if (Date.now() > deadline - 25_000) break;
    try {
      await draftGroup(e, cfg);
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

// ---------------- Bozze (una per organizzatore) ----------------

const DA_SCRIVERE = ["nuovo", "da_approvare", "errore_bozza"];
const sameEmail = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Eventi non ancora inviati dello stesso organizzatore (stessa email), dal più vicino nel tempo. */
async function pendingGroup(email: string) {
  return (await rows("Lead"))
    .filter((l) => l.id && l.email_contatto && sameEmail(l.email_contatto, email) && DA_SCRIVERE.includes(l.stato))
    .sort((a, b) => String(a.data_inizio).localeCompare(String(b.data_inizio)));
}

/** Scrive UNA mail per tutti gli eventi non inviati di un organizzatore; la salva sul primo evento (capofila). */
export async function draftGroup(email: string, cfg?: Cfg) {
  cfg ??= await loadCfg();
  const gruppo = await pendingGroup(email);
  if (!gruppo.length) return;
  const capo = gruppo[0];
  const codice = codiceGruppo(cfg, gruppo);
  try {
    const res = await callClaude(buildGroupDraftRequest(cfg, gruppo, codice));
    const d = extractJson<{ oggetto: string; corpo: string }>(textOf(res));
    await updateRows("Lead", "id", gruppo.map((l) => ({
      key: l.id,
      patch: l.id === capo.id
        ? { stato: "da_approvare", approvato: "", gruppo: capo.id, codice_sconto: codice, oggetto: String(d.oggetto).trim(), corpo: finalizeBody(cfg, d.corpo) }
        : { stato: "da_approvare", approvato: "", gruppo: capo.id, codice_sconto: codice, oggetto: "", corpo: "" },
    })));
  } catch (e) {
    await updateRow("Lead", "id", capo.id, { note: "Bozza non generata: " + (e as Error).message.slice(0, 200) }).catch(() => {});
    throw e;
  }
}

export async function draftPending(deadline: number) {
  const cfg = await loadCfg();
  const emails = [...new Set((await rows("Lead"))
    .filter((l) => l.id && ["nuovo", "errore_bozza"].includes(l.stato) && l.email_contatto)
    .map((l) => l.email_contatto.trim().toLowerCase()))].slice(0, cfg.max_bozze_per_run);
  let n = 0;
  for (const e of emails) {
    if (Date.now() > deadline - 25_000) break;
    try {
      await draftGroup(e, cfg);
      n++;
    } catch {}
  }
  return n;
}

/** Organizzatori con più eventi non inviati che non sono ancora in un'unica bozza. */
export function emailsToRegroup(leads: Row[]) {
  const per = new Map<string, Row[]>();
  for (const l of leads) {
    if (!l.id || !l.email_contatto || !DA_SCRIVERE.includes(l.stato)) continue;
    const k = l.email_contatto.trim().toLowerCase();
    per.set(k, [...(per.get(k) ?? []), l]);
  }
  return [...per.entries()].filter(([, g]) => g.length > 1 && new Set(g.map((l) => l.gruppo || l.id)).size > 1).map(([e]) => e);
}

/** Pulizia: chiude i doppioni già salvati e riscrive una sola bozza per organizzatore. */
export async function tidyUp(deadline: number) {
  const doppioni = findStoredDuplicates(await rows("Lead"));
  await updateRows("Lead", "id", doppioni);
  const cfg = await loadCfg();
  const emails = emailsToRegroup(await rows("Lead"));
  let accorpati = 0;
  const errori: string[] = [];
  for (const e of emails) {
    if (Date.now() > deadline - 25_000) break;
    try {
      await draftGroup(e, cfg);
      accorpati++;
    } catch (err) {
      errori.push(`${e}: ${(err as Error).message}`);
      console.error("[olimpia] accorpamento fallito", e, (err as Error).message);
    }
  }
  return { doppioni: doppioni.length, accorpati, restanti: emails.length - accorpati, errori };
}

/** Membri del gruppo di un capofila (o il lead da solo). */
export async function groupOf(headId: string) {
  const all = await rows("Lead");
  const head = all.find((l) => l.id === headId);
  if (!head) throw new Error("Lead non trovato.");
  const membri = all.filter((l) => l.id === headId || (head.gruppo && l.gruppo === head.gruppo && l.stato === head.stato));
  return { head, membri };
}

// ---------------- Invio ----------------

export async function sendLead(id: string, edits: Record<string, string> = {}) {
  const cfg = await loadCfg();
  const { head, membri } = await groupOf(id);
  const l = { ...head, ...edits } as Row;
  if (!l.email_contatto) throw new Error("Manca l'email del destinatario.");
  if (!l.oggetto?.trim() || !l.corpo?.trim()) throw new Error("Oggetto o messaggio vuoti.");
  if (membri.some((m) => m.stato === "opt_out")) throw new Error("Questo contatto ha chiesto di non essere contattato.");
  await updateRow("Lead", "id", id, { ...edits, approvato: "SI" });
  const { messageId, salvataInInviati } = await sendMail({ fromName: cfg.hotel_nome, from: cfg.hotel_email, to: l.email_contatto, subject: l.oggetto, text: l.corpo });
  const quando = new Date().toISOString();
  await updateRows("Lead", "id", membri.map((m) => ({
    key: m.id,
    patch: {
      stato: "inviato", approvato: "SI", data_invio: quando, message_id: messageId, thread_id: "",
      ...(salvataInInviati ? { in_posta_inviata: quando } : {}),
      ...(m.id === id ? {} : { email_contatto: l.email_contatto }),
    },
  })));
  return membri.length;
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
      const quando = new Date().toISOString();
      const membri = (await rows("Lead")).filter((x) => x.id === l.id || (l.gruppo && x.gruppo === l.gruppo && x.message_id === l.message_id));
      await updateRows("Lead", "id", membri.map((m) => ({ key: m.id, patch: { followup_inviato: quando } })));
      n++;
    } catch (e) {
      await updateRow("Lead", "id", l.id, { note: "Follow-up fallito: " + (e as Error).message.slice(0, 200) });
    }
  }
  return n;
}

/** Copia in "Inviati" le mail già spedite che non ci sono ancora (es. quelle inviate prima di questa funzione). */
export async function syncSent() {
  const cfg = await loadCfg();
  const leads = (await rows("Lead")).filter((l) =>
    l.message_id && ["inviato", "risposto", "opt_out"].includes(l.stato) && !String(l.in_posta_inviata ?? "").trim());
  const perMsg = new Map<string, Row[]>();
  for (const l of leads) perMsg.set(l.message_id, [...(perMsg.get(l.message_id) ?? []), l]);
  const raws: Buffer[] = [];
  const date: Date[] = [];
  const fatti: string[] = [];
  for (const [mid, gruppo] of perMsg) {
    const capo = gruppo.find((l) => l.corpo?.trim()) ?? gruppo[0];
    if (!capo.corpo?.trim()) continue;
    const d = parseData(capo.data_invio) ?? new Date();
    raws.push(await rawMessage({ fromName: cfg.hotel_nome, from: cfg.hotel_email, to: capo.email_contatto, subject: capo.oggetto, text: capo.corpo }, mid, d));
    date.push(d);
    fatti.push(...gruppo.map((l) => l.id));
  }
  if (!raws.length) return 0;
  await appendToSent(raws, date);
  const quando = new Date().toISOString();
  await updateRows("Lead", "id", fatti.map((id) => ({ key: id, patch: { in_posta_inviata: quando } })));
  return raws.length;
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
  await updateRows("Lead", "id", updates.map(({ id, ...patch }) => ({ key: id, patch })));
  return updates.length;
}

// Logica pura per bozze, follow-up e abbinamento risposte (nessun I/O).

type Row = Record<string, string>;
export type DraftCfg = {
  hotel_nome: string;
  hotel_citta: string;
  sconto_percentuale: number;
  prefisso_codice: string;
  modello_bozze: string;
  giorni_followup: number;
  hotel_info?: string;
  firma_email?: string;
  riga_optout?: string;
  testo_followup?: string;
  istruzioni_extra_bozze?: string;
};

export function codiceSconto(cfg: DraftCfg, l: Row) {
  const pezzo = String(l.evento ?? "").toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/\b(\d+\S*|TROFEO|GARA|EDIZIONE|DI|DEL|DELLA|DEI|IL|LA|LE|E)\b/g, " ")
    .replace(/[^A-Z]/g, "").slice(0, 6);
  return `${cfg.prefisso_codice}-${pezzo || "EVENTO"}${String(l.data_inizio ?? "").slice(2, 4)}`;
}

/** Codice unico per un organizzatore con più eventi (es. OLIMPIA-HARMON26). */
export function codiceGruppo(cfg: DraftCfg, leads: Row[]) {
  if (leads.length === 1) return codiceSconto(cfg, leads[0]);
  const org = leads.find((l) => l.organizzatore)?.organizzatore ?? leads[0].email_contatto?.split("@")[0] ?? "";
  const anno = [...leads].sort((a, b) => String(a.data_inizio).localeCompare(String(b.data_inizio)))[0]?.data_inizio ?? "";
  return codiceSconto(cfg, { evento: org, data_inizio: anno });
}

/** Una sola mail per organizzatore: se ha più eventi, li cita tutti e propone una convenzione unica. */
export function buildGroupDraftRequest(cfg: DraftCfg, leads: Row[], codice: string) {
  if (leads.length === 1) return buildDraftRequest(cfg, leads[0], codice);
  const base = buildDraftRequest(cfg, leads[0], codice);
  const ordinati = [...leads].sort((a, b) => String(a.data_inizio).localeCompare(String(b.data_inizio)));
  const elenco = ordinati.map((l) => `- ${l.evento} · ${l.data_inizio}${l.data_fine && l.data_fine !== l.data_inizio ? "→" + l.data_fine : ""} · ${l.comune || "-"}${l.distanza_km !== "" && l.distanza_km !== undefined ? ` (${l.distanza_km} km)` : ""}${l.partecipanti_stimati ? ` · ~${l.partecipanti_stimati} persone` : ""}`).join("\n");
  const system = String(base.system).replace(
    "- Massimo 130 parole nel corpo.\n- Cita l'evento per nome e le date, e la distanza in km dall'hotel se fornita.",
    "- Massimo 180 parole nel corpo.\n- L'organizzatore ha PIÙ eventi: scrivi UNA sola mail che proponga una convenzione valida per tutta la stagione/calendario. Cita gli eventi in un elenco puntato breve (nome e data), non descriverli uno per uno.",
  );
  const dati = [
    `Organizzatore: ${ordinati.find((l) => l.organizzatore)?.organizzatore || "-"}`,
    `Eventi (${ordinati.length}):\n${elenco}`,
    `Codice sconto unico per tutti gli eventi: ${codice}`,
  ].join("\n");
  return { ...base, system, messages: [{ role: "user", content: dati }] };
}

export function buildDraftRequest(cfg: DraftCfg, l: Row, codice: string) {
  const system = `Scrivi email commerciali brevi e cortesi per conto dell'${cfg.hotel_nome} di ${cfg.hotel_citta}.
Destinatario: l'organizzatore di un evento (non i partecipanti). Obiettivo: proporre una convenzione per partecipanti, atleti, staff, tecnici o relatori dell'evento.

Informazioni sull'hotel (usa SOLO queste, non inventare servizi, prezzi o distanze in minuti):
${cfg.hotel_info || "-"}

Regole:
- Italiano, tono professionale e caldo; con associazioni e società dai del "voi".
- Massimo 130 parole nel corpo.
- Cita l'evento per nome e le date, e la distanza in km dall'hotel se fornita.
- Offri il ${cfg.sconto_percentuale}% di sconto con il codice indicato, valido per le notti dell'evento, e la disponibilità a preparare un preventivo per gruppi.
- Chiedi di girare la proposta a partecipanti/staff o di inserirla tra gli alloggi consigliati.
- Niente firma, niente saluti finali con nome: li aggiungo io. Niente oggetto nel corpo.
- Oggetto breve, specifico, senza punti esclamativi.
${cfg.istruzioni_extra_bozze ? `\nIstruzioni aggiuntive:\n${cfg.istruzioni_extra_bozze}\n` : ""}
Rispondi SOLO con <json>{"oggetto":"","corpo":""}</json>`;
  const dati = [
    `Evento: ${l.evento}`,
    `Tipo: ${l.tipo || "-"}`,
    `Date: ${l.data_inizio}${l.data_fine && l.data_fine !== l.data_inizio ? " - " + l.data_fine : ""}`,
    `Luogo: ${l.comune || "-"} (${l.distanza_km !== "" && l.distanza_km !== undefined ? l.distanza_km + " km dall'hotel" : "distanza non nota"})`,
    `Organizzatore: ${l.organizzatore || "-"}`,
    `Persone che potrebbero dormire fuori (stima): ${l.partecipanti_stimati || "non nota"}`,
    `Perché è rilevante: ${l.motivazione || "-"}`,
    `Codice sconto: ${codice}`,
  ].join("\n");
  return { model: cfg.modello_bozze, max_tokens: 1500, system, messages: [{ role: "user", content: dati }] };
}

export function finalizeBody(cfg: DraftCfg, corpo: string) {
  return [String(corpo).trim(), "", String(cfg.firma_email ?? "").trim(), "", String(cfg.riga_optout ?? "").trim()]
    .join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function followupText(cfg: DraftCfg, l: Row) {
  const t = String(cfg.testo_followup || "Buongiorno, riprendo la mia mail di qualche giorno fa sulla convenzione per {evento} del {data}: lo sconto del {sconto}% con codice {codice} è ancora valido.")
    .replaceAll("{evento}", l.evento ?? "")
    .replaceAll("{data}", l.data_inizio ?? "")
    .replaceAll("{codice}", l.codice_sconto ?? "")
    .replaceAll("{sconto}", String(cfg.sconto_percentuale))
    .replaceAll("{hotel}", cfg.hotel_nome);
  return finalizeBody(cfg, t);
}

const giorni = (a: Date, b: Date) => (+a - +b) / 86400000;

/** Lead a cui mandare l'unico promemoria: inviati da N giorni, senza risposta, evento non imminente. */
export function dueFollowups(cfg: DraftCfg, leads: Row[], parse: (v: unknown) => Date | null, ora = new Date()) {
  return leads.filter((l) => {
    if (!l.id || l.stato !== "inviato" || !l.message_id || String(l.followup_inviato ?? "").trim()) return false;
    if (l.gruppo && l.gruppo !== l.id) return false; // nei gruppi il promemoria parte solo dal capofila
    const inv = parse(l.data_invio), ev = parse(l.data_inizio);
    return !!inv && giorni(ora, inv) >= cfg.giorni_followup && (!ev || giorni(ev, ora) >= 3);
  });
}

export type InboundMsg = { from: string; inReplyTo?: string; references?: string; date?: Date; text: string };

const OPTOUT = /(rimuov|cancellate|cancellami|non (ci |mi )?(scriv|contatt)|disiscriv|unsubscribe)/i;
const ids = (s?: string) => (String(s ?? "").match(/<[^>]+>/g) ?? []).map((x) => x.toLowerCase());

/** Abbina le mail in arrivo ai lead: prima per Message-ID (In-Reply-To/References), poi per mittente. */
export function matchReplies(msgs: InboundMsg[], leads: Row[], hotelEmail: string) {
  const attivi = leads.filter((l) => l.id && ["inviato", "risposto"].includes(l.stato));
  const perMsgId = new Map(attivi.filter((l) => l.message_id).map((l) => [l.message_id.toLowerCase(), l]));
  const mio = hotelEmail.trim().toLowerCase();
  const out = new Map<string, Record<string, string>>();
  const fratelli = (l: Row) => attivi.filter((x) => x.id === l.id || (l.gruppo && x.gruppo === l.gruppo) || (l.message_id && x.message_id === l.message_id));
  for (const m of msgs) {
    const da = m.from.toLowerCase();
    if (mio && da.includes(mio)) continue;
    let l = [...ids(m.inReplyTo), ...ids(m.references)].map((i) => perMsgId.get(i)).find(Boolean);
    if (!l) {
      l = attivi.find((x) => x.email_contatto && da.includes(x.email_contatto.toLowerCase()) &&
        (!x.data_invio || !m.date || +m.date >= +new Date(x.data_invio)));
    }
    if (!l || l.stato === "opt_out") continue;
    const testo = m.text.replace(/\s+/g, " ").trim();
    for (const f of fratelli(l)) {
      out.set(f.id, {
        id: f.id,
        stato: OPTOUT.test(testo.slice(0, 400)) ? "opt_out" : "risposto",
        data_risposta: (m.date ?? new Date()).toISOString(),
        ultima_risposta: testo.slice(0, 300),
      });
    }
  }
  return [...out.values()];
}

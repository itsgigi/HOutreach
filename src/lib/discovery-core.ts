// Logica pura della discovery (nessun I/O): costruzione del prompt e classificazione degli eventi.
// Tenuta separata per poterla testare senza Google Sheets né API.

export type CoreCfg = {
  hotel_nome: string;
  hotel_citta: string;
  hotel_lat: number;
  hotel_lon: number;
  raggio_km: number;
  mesi_orizzonte: number;
  punteggio_minimo: number;
  giorni_blocco_contatto: number;
  modello_estrazione: string;
  istruzioni_extra_estrazione?: string;
};

export type Evento = {
  nome?: string; tipo?: string; data_inizio?: string; data_fine?: string; comune?: string;
  lat?: number | string; lon?: number | string; organizzatore?: string; email_contatto?: string;
  url_contatto?: string; url_evento?: string; partecipanti_stimati?: number | string | null;
  pernottamento_probabile?: number | string; motivazione?: string;
};
export type Estratto = { eventi?: Evento[]; nuove_fonti?: { url: string; motivo?: string }[] };
type Row = Record<string, string>;

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Sostituisce i segnaposto delle query: {anno} {anno_prossimo} {mese} {mese_prossimo} {mese_dopo}. */
export function placeholders(s: string, oggi = new Date()) {
  return String(s ?? "")
    .replaceAll("{anno}", String(oggi.getFullYear()))
    .replaceAll("{anno_prossimo}", String(oggi.getFullYear() + 1))
    .replaceAll("{mese}", MESI[oggi.getMonth()])
    .replaceAll("{mese_prossimo}", MESI[(oggi.getMonth() + 1) % 12])
    .replaceAll("{mese_dopo}", MESI[(oggi.getMonth() + 2) % 12]);
}

export function buildDiscoveryRequest(cfg: CoreCfg, fonte: Row, oggi = new Date()) {
  const fine = new Date(oggi);
  fine.setMonth(fine.getMonth() + cfg.mesi_orizzonte);
  const sistema = `Sei un assistente commerciale dell'${cfg.hotel_nome} di ${cfg.hotel_citta} (Abruzzo).
Il tuo compito: trovare eventi che porteranno persone da fuori zona e che quindi avranno bisogno di dormire vicino a ${cfg.hotel_citta}, e il contatto dell'ORGANIZZATORE (associazione, società sportiva, sci club, produzione dello spettacolo, segreteria del congresso, ente, azienda).

Oggi è ${iso(oggi)}. Considera solo eventi tra ${iso(oggi)} e ${iso(fine)}, entro circa ${cfg.raggio_km} km da ${cfg.hotel_citta}.

Regole:
- Non inventare nulla. Se un dato non c'è, lascia "" o null.
- Email: solo indirizzi pubblicati dall'organizzatore per l'evento o per l'organizzazione. Mai email di partecipanti o privati non legati all'organizzazione. Se l'email non c'è ma c'è una pagina contatti, mettila in url_contatto.
- Date in formato YYYY-MM-DD. Se è un evento ricorrente (es. stagione teatrale), crea un elemento per ogni data rilevante.
- lat/lon: coordinate approssimative del comune o della località dell'evento.
- pernottamento_probabile (0-10): alto per eventi su più giorni, gare con atleti/squadre da altre regioni, troupe e tecnici di spettacoli in tournée, congressi con relatori da fuori, raduni, fiere con espositori; basso per sagre, feste patronali, eventi con pubblico solo locale.
- partecipanti_stimati: numero di persone che potrebbero dormire fuori (atleti+staff, troupe, relatori, espositori), non il pubblico.
- In nuove_fonti segnala URL di calendari/elenchi ricorrenti che hai incontrato e che varrebbe la pena monitorare ogni settimana (massimo 3).
${cfg.istruzioni_extra_estrazione ? `\nIstruzioni aggiuntive:\n${cfg.istruzioni_extra_estrazione}\n` : ""}
Alla fine rispondi SOLO con un blocco <json>...</json> in questo formato:
<json>{"eventi":[{"nome":"","tipo":"sport|spettacolo|congresso|fiera|raduno|formazione|altro","data_inizio":"YYYY-MM-DD","data_fine":"YYYY-MM-DD","comune":"","lat":0,"lon":0,"organizzatore":"","email_contatto":"","url_contatto":"","url_evento":"","partecipanti_stimati":null,"pernottamento_probabile":0,"motivazione":"una frase"}],"nuove_fonti":[{"url":"","motivo":""}]}</json>
Se non trovi nulla: <json>{"eventi":[],"nuove_fonti":[]}</json>`;

  const tipo = String(fonte.tipo ?? "").trim().toLowerCase();
  const valore = placeholders(fonte.valore, oggi);
  const compito = tipo === "ricerca"
    ? `Fai ricerche web partendo da questa query (puoi riformularla e fare più ricerche): "${valore}". Apri le pagine più promettenti, anche PDF di regolamenti o programmi, per trovare date e contatti degli organizzatori.`
    : `Apri e leggi questa pagina: ${valore}\nSe contiene link a dettagli, regolamenti o PDF di eventi pertinenti, aprine al massimo 3 per trovare date e contatti.`;

  return {
    model: cfg.modello_estrazione,
    max_tokens: 8000,
    system: sistema,
    tools: [
      { type: "web_search_20250305", name: "web_search", max_uses: 4 },
      { type: "web_fetch_20250910", name: "web_fetch", max_uses: 5, max_content_tokens: 30000 },
    ],
    messages: [{ role: "user", content: `${compito}\n\nCategoria fonte: ${fonte.categoria || "-"}\nNote: ${placeholders(fonte.note || "-", oggi)}` }],
  };
}

// ---------- classificazione ----------

export function parseData(v: unknown): Date | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return new Date(Date.UTC(1899, 11, 30) + v * 86400000);
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  const d = new Date(s);
  return isNaN(+d) ? null : d;
}
export const norm = (s: unknown) => String(s ?? "").toLowerCase()
  .normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/\b(\d+\s*[°ªa]?\s*(edizione|ed\.)?|edizione|trofeo|gara|20\d\d)\b/g, " ")
  .replace(/[^a-z0-9]+/g, " ").trim();
export const slug = (s: unknown) => norm(s).replace(/\s+/g, "-");
const emailOk = (e: string) => /^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(e);
const normUrl = (u: unknown) => String(u ?? "").trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "");

const STOP = new Set(["di", "del", "della", "dei", "delle", "la", "il", "lo", "le", "i", "gli", "e", "ed", "a", "in", "con", "per", "da", "the", "and", "of",
  "stagione", "musicale", "prosa", "teatro", "marsi", "xx", "concerto", "spettacolo", "omaggio", "regia", "compagnia", "sci", "alpino", "calendario", "regionale"]);
const tokens = (s: unknown) => new Set(norm(s).split(" ").filter((t) => t.length > 1 && !STOP.has(t)));

/** Stesso evento scritto in modo diverso? Stesso giorno, luogo vicino e nomi che si sovrappongono. */
export function sameEvent(a: { nome: unknown; data: string; km: number | null }, b: { nome: unknown; data: string; km: number | null }) {
  if (!a.data || a.data !== b.data) return false;
  if (a.km !== null && b.km !== null && Math.abs(a.km - b.km) > 12) return false;
  const ta = tokens(a.nome), tb = tokens(b.nome);
  if (!ta.size || !tb.size) return false;
  const inter = [...ta].filter((t) => tb.has(t)).length;
  const min = Math.min(ta.size, tb.size);
  return inter / (ta.size + tb.size - inter) >= 0.5 || (min >= 2 && inter >= min) || (min === 1 && inter === 1 && Math.max(ta.size, tb.size) <= 2);
}

export type Classified = {
  /** aggiornamenti a lead già salvati (es. un doppione che porta l'email mancante) */
  aggiornamenti: { key: string; patch: Record<string, string> }[];
  lead: Record<string, string | number>[];
  scarti: Record<string, string | number>[];
  suggerite: Record<string, string>[];
  eventiTrovati: number;
};

/**
 * Filtra per date, raggio e punteggio; toglie i doppioni rispetto allo storico;
 * rispetta opt-out e blocco di ricontatto. `estratti` è una lista per fonte.
 */
export function classify(
  cfg: CoreCfg,
  estratti: { fonte_id: string; dati: Estratto }[],
  leadEsistenti: Row[],
  urlNote: string[],
  ora = new Date(),
): Classified {
  leadEsistenti = leadEsistenti.map((l) => ({ ...l })); // non modificare i dati del chiamante
  const oggi = new Date(ora.getFullYear(), ora.getMonth(), ora.getDate());
  const limite = new Date(oggi);
  limite.setMonth(limite.getMonth() + cfg.mesi_orizzonte);
  const adesso = ora.toISOString();
  const kmDa = (lat: number, lon: number) => {
    const R = 6371, rad = (x: number) => (x * Math.PI) / 180;
    const dLat = rad(lat - cfg.hotel_lat), dLon = rad(lon - cfg.hotel_lon);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(cfg.hotel_lat)) * Math.cos(rad(lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  };

  const idVisti = new Set(leadEsistenti.filter((l) => l.id).map((l) => String(l.id)));
  const chiaviViste = new Set(
    leadEsistenti.filter((l) => l.id).map((l) => {
      const d = parseData(l.data_inizio);
      return `${norm(l.evento)}|${d ? iso(d) : ""}`;
    }),
  );
  const perEmail: Record<string, { optout: boolean; ultimoInvio: Date | null }> = {};
  for (const l of leadEsistenti) {
    const e = String(l.email_contatto ?? "").trim().toLowerCase();
    if (!e) continue;
    const p = perEmail[e] ?? { optout: false, ultimoInvio: null };
    if (l.stato === "opt_out") p.optout = true;
    const di = parseData(l.data_invio);
    if (di && (!p.ultimoInvio || di > p.ultimoInvio)) p.ultimoInvio = di;
    perEmail[e] = p;
  }
  const urlVisti = new Set(urlNote.map(normUrl));

  const out: Classified = { aggiornamenti: [], lead: [], scarti: [], suggerite: [], eventiTrovati: 0 };
  // eventi già noti (salvati o visti in questo giro) per riconoscere i doppioni scritti diversamente
  type Noto = { nome: string; data: string; km: number | null; lead?: Record<string, string | number>; esistente?: Row };
  const noti: Noto[] = leadEsistenti.filter((l) => l.id).map((l) => {
    const d = parseData(l.data_inizio);
    const km = parseFloat(String(l.distanza_km));
    return { nome: l.evento, data: d ? iso(d) : "", km: Number.isFinite(km) ? km : null, esistente: l };
  });

  for (const { fonte_id, dati } of estratti) {
    for (const ev of dati.eventi ?? []) {
      out.eventiTrovati++;
      const di = parseData(ev.data_inizio);
      const df = parseData(ev.data_fine) ?? di;
      const lat = parseFloat(String(ev.lat)), lon = parseFloat(String(ev.lon));
      const dist = Number.isFinite(lat) && Number.isFinite(lon) && (lat !== 0 || lon !== 0) ? Math.round(kmDa(lat, lon)) : null;
      const punteggio = parseFloat(String(ev.pernottamento_probabile)) || 0;
      let email = String(ev.email_contatto ?? "").trim().toLowerCase().replace(/^mailto:/, "");
      if (email && !emailOk(email)) email = "";

      const chiave = di ? `${norm(ev.nome)}|${iso(di)}` : null;
      const id = di ? `${slug(ev.nome).slice(0, 40)}_${iso(di)}` : null;
      if (id && chiave && (idVisti.has(id) || chiaviViste.has(chiave))) continue;
      const doppione = di ? noti.find((n) => sameEvent(n, { nome: ev.nome, data: iso(di), km: dist })) : undefined;
      if (doppione) {
        // se il doppione porta l'email che mancava, la aggiungiamo all'evento già noto
        const target = doppione.esistente ?? doppione.lead;
        if (email && target && !target.email_contatto) {
          if (doppione.esistente) {
            out.aggiornamenti.push({ key: String(doppione.esistente.id), patch: {
              email_contatto: email, ...(doppione.esistente.stato === "senza_email" ? { stato: "nuovo" } : {}),
              ...(!doppione.esistente.organizzatore && ev.organizzatore ? { organizzatore: ev.organizzatore } : {}),
            } });
            doppione.esistente.email_contatto = email;
          } else if (doppione.lead) {
            doppione.lead.email_contatto = email;
            if (doppione.lead.stato === "senza_email") doppione.lead.stato = "nuovo";
            if (!doppione.lead.organizzatore && ev.organizzatore) doppione.lead.organizzatore = ev.organizzatore;
          }
        }
        continue;
      }

      let motivo: string | null = null;
      if (!ev.nome) motivo = "nome mancante";
      else if (!di) motivo = "data mancante o non leggibile";
      else if (df && df < oggi) motivo = "evento già passato";
      else if (di > limite) motivo = "oltre l'orizzonte temporale";
      else if (dist === null) motivo = "posizione sconosciuta";
      else if (dist > cfg.raggio_km) motivo = `fuori raggio (${dist} km)`;
      else if (punteggio < cfg.punteggio_minimo) motivo = `pernottamento improbabile (${punteggio}/10)`;

      if (!motivo && email) {
        const p = perEmail[email];
        if (p?.optout) motivo = "organizzatore ha chiesto di non essere contattato";
        else if (p?.ultimoInvio && (+ora - +p.ultimoInvio) / 86400000 < cfg.giorni_blocco_contatto) motivo = "organizzatore contattato di recente";
      }

      if (id && chiave) {
        idVisti.add(id);
        chiaviViste.add(chiave);
      }
      if (motivo) {
        out.scarti.push({
          trovato_il: adesso, fonte_id, evento: ev.nome ?? "", data_inizio: di ? iso(di) : String(ev.data_inizio ?? ""),
          comune: ev.comune ?? "", distanza_km: dist ?? "", motivo,
        });
        continue;
      }
      const nuovo: Record<string, string | number> = {
        id: id!, stato: email ? "nuovo" : "senza_email", approvato: "", punteggio,
        evento: ev.nome!, tipo: ev.tipo ?? "", data_inizio: iso(di!), data_fine: iso(df ?? di!),
        comune: ev.comune ?? "", distanza_km: dist!, organizzatore: ev.organizzatore ?? "",
        email_contatto: email, url_contatto: ev.url_contatto ?? "", url_evento: ev.url_evento ?? "",
        partecipanti_stimati: ev.partecipanti_stimati ?? "", motivazione: ev.motivazione ?? "",
        fonte_id, trovato_il: adesso,
      };
      out.lead.push(nuovo);
      noti.push({ nome: ev.nome!, data: iso(di!), km: dist, lead: nuovo });
    }
    for (const s of dati.nuove_fonti ?? []) {
      const u = normUrl(s?.url);
      if (!u || urlVisti.has(u)) continue;
      urlVisti.add(u);
      out.suggerite.push({ trovato_il: adesso, da_fonte: fonte_id, url: s.url, motivo: s.motivo ?? "", gestita: "" });
    }
  }
  return out;
}

/**
 * Doppioni tra lead già salvati e non ancora inviati: per ogni coppia dello stesso evento
 * tiene quello con l'email (o il primo) e restituisce gli altri da chiudere.
 */
export function findStoredDuplicates(leads: Row[]) {
  const aperti = leads.filter((l) => l.id && ["nuovo", "da_approvare", "senza_email", "errore_bozza"].includes(l.stato));
  const chiusi: { key: string; patch: Record<string, string> }[] = [];
  const tenuti: Row[] = [];
  const info = (l: Row) => {
    const d = parseData(l.data_inizio);
    const km = parseFloat(String(l.distanza_km));
    return { nome: l.evento, data: d ? iso(d) : "", km: Number.isFinite(km) ? km : null };
  };
  // prima quelli con email, così restano loro
  for (const l of [...aperti].sort((a, b) => Number(!a.email_contatto) - Number(!b.email_contatto))) {
    const t = tenuti.find((x) => sameEvent(info(x), info(l)));
    if (t) chiusi.push({ key: l.id, patch: { stato: "scartato", approvato: "NO", note: `Doppione di "${t.evento}"` } });
    else tenuti.push(l);
  }
  return chiusi;
}

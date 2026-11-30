import "server-only";
import type { Row, Table } from "./sheets";

// Dati finti in memoria per provare l'interfaccia senza Google Sheets (DEMO=1).
const y = new Date().getFullYear() + 1;
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString();

const seed: Record<string, Record<string, string>[]> = {
  Config: [
    { chiave: "hotel_nome", valore: "Hotel Olimpia", descrizione: "Nome usato nelle mail" },
    { chiave: "hotel_citta", valore: "Avezzano", descrizione: "" },
    { chiave: "hotel_email", valore: "info@hotelolimpia.example", descrizione: "Indirizzo Gmail da cui partono le mail" },
    { chiave: "hotel_info", valore: "Via ..., Avezzano. 40 camere, parcheggio gratuito, ristorante, deposito sci.", descrizione: "Unica fonte di verità per le mail" },
    { chiave: "sconto_percentuale", valore: "10", descrizione: "" },
    { chiave: "raggio_km", valore: "50", descrizione: "Distanza massima in linea d'aria" },
    { chiave: "mesi_orizzonte", valore: "6", descrizione: "Quanto avanti cercare" },
    { chiave: "punteggio_minimo", valore: "5", descrizione: "Soglia 0-10 di probabilità di pernottamento" },
    { chiave: "istruzioni_extra_estrazione", valore: "", descrizione: "Affina la ricerca senza toccare n8n" },
    { chiave: "istruzioni_extra_bozze", valore: "", descrizione: "Affina lo stile delle mail" },
  ],
  Fonti: [
    { id: "F01", attiva: "TRUE", tipo: "ricerca", valore: "regolamento gara sci Campo Felice {anno_prossimo}", categoria: "sport neve", note: "Regolamenti FISI con email organizzatore", ultimo_run: daysAgo(6), eventi_ultimo_run: "7", lead_ultimo_run: "3", errore_ultimo_run: "" },
    { id: "F02", attiva: "TRUE", tipo: "ricerca", valore: "regolamento gara sci Ovindoli Monte Magnola {anno_prossimo}", categoria: "sport neve", note: "", ultimo_run: daysAgo(6), eventi_ultimo_run: "4", lead_ultimo_run: "1", errore_ultimo_run: "" },
    { id: "F05", attiva: "TRUE", tipo: "url", valore: "https://www.ticketone.it/venue/teatro-dei-marsi-23270/", categoria: "spettacolo", note: "Contattare la produzione della tournée", ultimo_run: daysAgo(6), eventi_ultimo_run: "9", lead_ultimo_run: "2", errore_ultimo_run: "" },
    { id: "F07", attiva: "TRUE", tipo: "ricerca", valore: "congresso Avezzano {mese_prossimo} {anno}", categoria: "congresso", note: "", ultimo_run: daysAgo(6), eventi_ultimo_run: "1", lead_ultimo_run: "0", errore_ultimo_run: "Timeout" },
    { id: "F14", attiva: "FALSE", tipo: "url", valore: "https://iltaccodibacco.it/celano/pdf/", categoria: "generico", note: "Molti eventi locali", ultimo_run: "", eventi_ultimo_run: "", lead_ultimo_run: "", errore_ultimo_run: "" },
  ],
  Lead: [
    { id: `orsello-cup_${y}-01-30`, stato: "da_approvare", approvato: "", punteggio: "8", evento: "17° Orsello Cup", tipo: "sport", data_inizio: `${y}-01-30`, data_fine: `${y}-01-31`, comune: "Campo Felice", distanza_km: "24", organizzatore: "Sci Club Orsello", email_contatto: "info@scicluborsello.it", url_evento: "https://www.scicluborsello.it", partecipanti_stimati: "120", motivazione: "Due giorni di gare con sci club da Lazio e Abruzzo, riunione di giuria la sera prima.", fonte_id: "F01", trovato_il: daysAgo(6), codice_sconto: `OLIMPIA-ORSELL${String(y).slice(2)}`, oggetto: "Convenzione alloggio per la 17ª Orsello Cup a Campo Felice", corpo: "Gentili organizzatori,\n\nabbiamo visto che il 30 e 31 gennaio organizzerete la 17ª Orsello Cup a Campo Felice. L'Hotel Olimpia si trova ad Avezzano, a circa 24 km dalle piste, con parcheggio gratuito e deposito sci.\n\nPer atleti, accompagnatori e staff offriamo il 10% di sconto sulle notti dell'evento con il codice OLIMPIA-ORSELL27, e siamo disponibili a preparare un preventivo per gruppi.\n\nSe vi fa piacere, potete girare la proposta alle società iscritte o inserirci tra gli alloggi consigliati nel regolamento.\n\nCordiali saluti\nHotel Olimpia\n\nSe preferisce non ricevere altre proposte, risponda \"rimuovi\".", data_invio: "", message_id: "", thread_id: "", followup_inviato: "", data_risposta: "", ultima_risposta: "", note: "" },
    { id: `criterium-interappenninico_${y}-02-16`, stato: "da_approvare", approvato: "", punteggio: "9", evento: "Criterium Interappenninico", tipo: "sport", data_inizio: `${y}-02-16`, data_fine: `${y}-02-19`, comune: "Ovindoli", distanza_km: "15", organizzatore: "FISI Comitato Lazio Sardegna", email_contatto: "crcls@fisi.org", url_evento: "", partecipanti_stimati: "200", motivazione: "Quattro giorni di gare con rappresentative regionali del Centro-Sud.", fonte_id: "F01", trovato_il: daysAgo(6), codice_sconto: `OLIMPIA-CRITER${String(y).slice(2)}`, oggetto: "Alloggi convenzionati per il Criterium Interappenninico", corpo: "Gentili responsabili,\n\nin vista del Criterium Interappenninico a Ovindoli...\n\nCordiali saluti\nHotel Olimpia", data_invio: "", message_id: "", thread_id: "", followup_inviato: "", data_risposta: "", ultima_risposta: "", note: "" },
    { id: `bella-addormentata_${y - 1}-12-21`, stato: "da_approvare", approvato: "", gruppo: `bella-addormentata_${y - 1}-12-21`, punteggio: "6", evento: "La Bella Addormentata – Balletto del Sud", tipo: "spettacolo", data_inizio: `${y - 1}-12-21`, data_fine: `${y - 1}-12-21`, comune: "Avezzano", distanza_km: "0", organizzatore: "Harmonia Novissima ETS (Stagione Musicale)", email_contatto: "info@harmonianovissima.example", url_evento: "", partecipanti_stimati: "30", motivazione: "Compagnia di danza con ballerini e tecnici da fuori regione.", fonte_id: "F05", trovato_il: daysAgo(1), codice_sconto: `OLIMPIA-HARMON${String(y - 1).slice(2)}`, oggetto: "Convenzione hotel per la Stagione Musicale al Teatro dei Marsi", corpo: "Gentili organizzatori di Harmonia Novissima,\n\nper le compagnie e gli artisti della vostra Stagione Musicale proponiamo una convenzione unica all'Hotel Olimpia, a pochi passi dal Teatro dei Marsi:\n\n• La Bella Addormentata – 21 dicembre\n• Festa Gospel – 28 dicembre\n• Cantata dei Pastori – 5 gennaio\n\n10% di sconto con il codice OLIMPIA-HARMON26 e preventivi dedicati per i gruppi.\n\nCordiali saluti\nHotel Olimpia", data_invio: "", message_id: "", thread_id: "", followup_inviato: "", data_risposta: "", ultima_risposta: "", note: "" },
    { id: `festa-gospel_${y - 1}-12-28`, stato: "da_approvare", approvato: "", gruppo: `bella-addormentata_${y - 1}-12-21`, punteggio: "8", evento: "Festa Gospel – David Gulley & The Cleveland Chorale", tipo: "spettacolo", data_inizio: `${y - 1}-12-28`, data_fine: `${y - 1}-12-28`, comune: "Avezzano", distanza_km: "0", organizzatore: "Harmonia Novissima ETS (Stagione Musicale)", email_contatto: "info@harmonianovissima.example", url_evento: "", partecipanti_stimati: "25", motivazione: "Coro statunitense in tournée.", fonte_id: "F05", trovato_il: daysAgo(1), codice_sconto: `OLIMPIA-HARMON${String(y - 1).slice(2)}`, oggetto: "", corpo: "", data_invio: "", message_id: "", thread_id: "", followup_inviato: "", data_risposta: "", ultima_risposta: "", note: "" },
    { id: `cantata-pastori_${y}-01-05`, stato: "da_approvare", approvato: "", gruppo: `bella-addormentata_${y - 1}-12-21`, punteggio: "6", evento: "Cantata dei Pastori – Peppe Barra", tipo: "spettacolo", data_inizio: `${y}-01-05`, data_fine: `${y}-01-05`, comune: "Avezzano", distanza_km: "0", organizzatore: "Harmonia Novissima ETS (Stagione Musicale)", email_contatto: "info@harmonianovissima.example", url_evento: "", partecipanti_stimati: "15", motivazione: "Compagnia napoletana con musicisti e tecnici.", fonte_id: "F05", trovato_il: daysAgo(1), codice_sconto: `OLIMPIA-HARMON${String(y - 1).slice(2)}`, oggetto: "", corpo: "", data_invio: "", message_id: "", thread_id: "", followup_inviato: "", data_risposta: "", ultima_risposta: "", note: "" },
    { id: `siani-viva-voce_${y}-02-09`, stato: "inviato", approvato: "SI", punteggio: "6", evento: "Alessandro Siani – Viva Voce", tipo: "spettacolo", data_inizio: `${y}-02-09`, data_fine: `${y}-02-09`, comune: "Avezzano", distanza_km: "1", organizzatore: "Produzione tour", email_contatto: "booking@produzione.example", url_evento: "https://www.ticketone.it/venue/teatro-dei-marsi-23270/", partecipanti_stimati: "15", motivazione: "Troupe e tecnici della tournée.", fonte_id: "F05", trovato_il: daysAgo(13), codice_sconto: "OLIMPIA-ALESSA27", oggetto: "Ospitalità per la troupe di Viva Voce ad Avezzano", corpo: "...", data_invio: daysAgo(3), message_id: "m1", thread_id: "t1", followup_inviato: "", data_risposta: "", ultima_risposta: "", note: "" },
    { id: `trofeo-master-ovindoli_${y}-03-07`, stato: "risposto", approvato: "SI", punteggio: "7", evento: "Trofeo Master Ovindoli", tipo: "sport", data_inizio: `${y}-03-07`, data_fine: `${y}-03-08`, comune: "Ovindoli", distanza_km: "15", organizzatore: "Aliski Racing", email_contatto: "info@aliski.example", url_evento: "", partecipanti_stimati: "80", motivazione: "Circuito Master Appennino.", fonte_id: "F02", trovato_il: daysAgo(20), codice_sconto: "OLIMPIA-MASTER27", oggetto: "Convenzione alloggio Trofeo Master", corpo: "...", data_invio: daysAgo(12), message_id: "m2", thread_id: "t2", followup_inviato: "", data_risposta: daysAgo(10), ultima_risposta: "Grazie, giriamo volentieri la proposta alle società iscritte. Potete mandarci un preventivo per 20 camere?", note: "" },
    { id: `congresso-radiologia_${y}-03-20`, stato: "senza_email", approvato: "", punteggio: "7", evento: "Congresso regionale di radiologia interventistica", tipo: "congresso", data_inizio: `${y}-03-20`, data_fine: `${y}-03-21`, comune: "Avezzano", distanza_km: "1", organizzatore: "ASL 1 Avezzano-Sulmona-L'Aquila", email_contatto: "", url_contatto: "https://www.asl1abruzzo.it", url_evento: "", partecipanti_stimati: "130", motivazione: "Medici da Abruzzo e Molise.", fonte_id: "F07", trovato_il: daysAgo(6), codice_sconto: "", oggetto: "", corpo: "", data_invio: "", message_id: "", thread_id: "", followup_inviato: "", data_risposta: "", ultima_risposta: "", note: "" },
  ],
  Scarti: [
    { trovato_il: daysAgo(6), fonte_id: "F05", evento: "Concerto di Natale in piazza", data_inizio: `${y - 1}-12-20`, comune: "Avezzano", distanza_km: "1", motivo: "pernottamento improbabile (2/10)" },
    { trovato_il: daysAgo(6), fonte_id: "F01", evento: "Gara FIS Roccaraso", data_inizio: `${y}-02-10`, comune: "Roccaraso", distanza_km: "58", motivo: "fuori raggio (58 km)" },
  ],
  Fonti_suggerite: [
    { trovato_il: daysAgo(6), da_fonte: "F01", url: "https://www.fisicls.it/calendario/", motivo: "Calendario ufficiale delle gare del comitato", gestita: "" },
  ],
};

const g = globalThis as unknown as { __olimpiaDemo?: Record<string, Record<string, string>[]> };
const db = () => (g.__olimpiaDemo ??= structuredClone(seed));

export const demoStore = {
  read(tab: string): Table {
    const rows = db()[tab] ?? [];
    const headers = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
    return { headers, rows: rows.map((r, i) => ({ ...r, _row: String(i + 2) }) as Row) };
  },
  update(tab: string, keyCol: string, keyVal: string, patch: Record<string, string>) {
    const r = (db()[tab] ?? []).find((x) => x[keyCol] === keyVal);
    if (!r) throw new Error(`Riga non trovata in ${tab}: ${keyVal}`);
    Object.assign(r, patch);
  },
  append(tab: string, obj: Record<string, string>) {
    (db()[tab] ??= []).push({ ...obj });
  },
};

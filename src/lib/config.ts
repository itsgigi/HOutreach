import "server-only";
import { getConfig } from "./data";

export type Cfg = {
  hotel_info?: string;
  firma_email?: string;
  riga_optout?: string;
  testo_followup?: string;
  istruzioni_extra_estrazione?: string;
  istruzioni_extra_bozze?: string;
  hotel_nome: string;
  hotel_citta: string;
  hotel_email: string;
  hotel_lat: number;
  hotel_lon: number;
  raggio_km: number;
  mesi_orizzonte: number;
  punteggio_minimo: number;
  sconto_percentuale: number;
  giorni_followup: number;
  giorni_blocco_contatto: number;
  max_bozze_per_run: number;
  max_invii_per_run: number;
  prefisso_codice: string;
  modello_estrazione: string;
  modello_bozze: string;
};

/** Il tab Config (chiave | valore) come oggetto tipizzato, con default sensati. */
export async function loadCfg(): Promise<Cfg> {
  const raw: Record<string, string> = {};
  for (const r of await getConfig()) raw[r.chiave] = r.valore ?? "";
  const num = (k: string, d: number) => {
    const v = parseFloat(String(raw[k] ?? "").replace(",", "."));
    return Number.isFinite(v) ? v : d;
  };
  return {
    hotel_info: raw.hotel_info,
    firma_email: raw.firma_email,
    riga_optout: raw.riga_optout,
    testo_followup: raw.testo_followup,
    istruzioni_extra_estrazione: raw.istruzioni_extra_estrazione,
    istruzioni_extra_bozze: raw.istruzioni_extra_bozze,
    hotel_nome: raw.hotel_nome || "Hotel Olimpia",
    hotel_citta: raw.hotel_citta || "Avezzano",
    hotel_email: raw.hotel_email && !raw.hotel_email.startsWith("DA_COMPILARE") ? raw.hotel_email : process.env.SMTP_USER ?? "",
    hotel_lat: num("hotel_lat", 42.0311),
    hotel_lon: num("hotel_lon", 13.4258),
    raggio_km: num("raggio_km", 50),
    mesi_orizzonte: num("mesi_orizzonte", 6),
    punteggio_minimo: num("punteggio_minimo", 5),
    sconto_percentuale: num("sconto_percentuale", 10),
    giorni_followup: num("giorni_followup", 7),
    giorni_blocco_contatto: num("giorni_blocco_contatto", 60),
    max_bozze_per_run: num("max_bozze_per_run", 15),
    max_invii_per_run: num("max_invii_per_run", 10),
    prefisso_codice: raw.prefisso_codice || "OLIMPIA",
    modello_estrazione: raw.modello_estrazione || "claude-sonnet-5-5",
    modello_bozze: raw.modello_bozze || "claude-sonnet-5-5",
  };
}

export { parseData } from "./discovery-core";

export const isoD = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const isOn = (v: unknown) =>
  v === true || ["true", "vero", "si", "sì", "1", "x", "yes", "ok"].includes(String(v ?? "").trim().toLowerCase());

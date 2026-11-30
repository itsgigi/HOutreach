import "server-only";
import { createPrivateKey } from "node:crypto";
import { JWT } from "google-auth-library";
import { demoStore } from "./demo-data";

export type Row = Record<string, string> & { _row: string };
export type Table = { headers: string[]; rows: Row[] };

export const isDemo = () => process.env.DEMO === "1" || !process.env.SHEET_ID;

/**
 * Normalizza la chiave privata comunque sia stata incollata nelle variabili d'ambiente:
 * con o senza virgolette, con "\n" letterali, con a capo veri, o tutta su una riga con spazi.
 * Accetta anche l'intero JSON del service account.
 */
export function normalizePrivateKey(raw: string) {
  let k = raw.trim();
  if (k.startsWith("{")) {
    try {
      k = JSON.parse(k).private_key ?? k;
    } catch {}
  }
  k = k.replace(/^["']|["'],?$/g, "").replace(/\\\\n/g, "\n").replace(/\\n/g, "\n").replace(/\r/g, "");
  const m = k.match(/-----BEGIN ([A-Z ]+)-----([\s\S]*?)-----END \1-----/);
  if (!m) return k;
  const body = m[2].replace(/\s+/g, "");
  const lines = body.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${m[1]}-----\n${lines.join("\n")}\n-----END ${m[1]}-----\n`;
}

/** Verifica la chiave e, se non è valida, spiega perché senza mai mostrarne il contenuto. */
function serviceAccountFromB64(): { client_email?: string; private_key?: string } | null {
  const b64 = process.env.GOOGLE_SERVICE_ACCOUNT_B64;
  if (!b64) return null;
  try {
    return JSON.parse(Buffer.from(b64.trim(), "base64").toString("utf8"));
  } catch {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_B64 non è un JSON in base64 valido");
  }
}

function checkedKey() {
  const raw = serviceAccountFromB64()?.private_key ?? process.env.GOOGLE_PRIVATE_KEY ?? "";
  const key = normalizePrivateKey(raw);
  try {
    createPrivateKey(key);
    return key;
  } catch {
    const info = {
      lunghezza: raw.length,
      inizia_con_BEGIN: /^["']?-----BEGIN/.test(raw.trim()),
      contiene_END: raw.includes("-----END"),
      inizia_con_graffa: raw.trim().startsWith("{"),
      a_capo_veri: (raw.match(/\n/g) ?? []).length,
      backslash_n: (raw.match(/\\n/g) ?? []).length,
    };
    console.error("[olimpia] GOOGLE_PRIVATE_KEY non valida", JSON.stringify(info));
    throw new Error("GOOGLE_PRIVATE_KEY non valida: " + JSON.stringify(info));
  }
}

let client: JWT | null = null;
function auth() {
  if (!client) {
    client = new JWT({
      email: serviceAccountFromB64()?.client_email ?? process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      key: checkedKey(),
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
  }
  return client;
}

const BASE = () => `https://sheets.googleapis.com/v4/spreadsheets/${process.env.SHEET_ID}`;
const q = (tab: string) => `'${tab.replace(/'/g, "''")}'`;

async function api(path: string, init?: RequestInit) {
  const { token } = await auth().getAccessToken();
  const res = await fetch(BASE() + path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Google Sheets ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

function colLetter(i: number) {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

export async function readTab(tab: string): Promise<Table> {
  if (isDemo()) return demoStore.read(tab);
  const data = await api(`/values/${encodeURIComponent(q(tab))}?valueRenderOption=FORMATTED_VALUE`);
  const values: string[][] = data.values ?? [];
  const headers = (values[0] ?? []).map((h) => String(h).trim());
  const rows = values.slice(1).map((r, i) => {
    const o: Row = { _row: String(i + 2) } as Row;
    headers.forEach((h, j) => (o[h] = r[j] === undefined ? "" : String(r[j])));
    return o;
  });
  return { headers, rows };
}

/** Aggiunge in fondo all'intestazione le colonne che mancano (il foglio si aggiorna da solo con le nuove versioni). */
async function ensureHeaders(tab: string, headers: string[], keys: string[]) {
  const missing = [...new Set(keys)].filter((k) => k && !k.startsWith("_") && !headers.includes(k));
  if (!missing.length) return headers;
  const start = headers.length;
  // allarga la griglia se il foglio non ha abbastanza colonne
  const meta = await api(`?fields=sheets.properties(sheetId,title,gridProperties.columnCount)`);
  const p = (meta.sheets ?? []).map((x: { properties: { sheetId: number; title: string; gridProperties: { columnCount: number } } }) => x.properties)
    .find((x: { title: string }) => x.title === tab);
  const servono = start + missing.length - (p?.gridProperties?.columnCount ?? Infinity);
  if (p && servono > 0) {
    await api(`:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({ requests: [{ appendDimension: { sheetId: p.sheetId, dimension: "COLUMNS", length: servono } }] }),
    });
  }
  await api(`/values/${encodeURIComponent(`${q(tab)}!${colLetter(start)}1`)}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values: [missing] }),
  });
  return [...headers, ...missing];
}

/** Aggiorna più righe con una sola scrittura: ogni voce indica la chiave e le colonne da cambiare. */
export async function updateRows(tab: string, keyCol: string, updates: { key: string; patch: Record<string, string> }[]) {
  if (!updates.length) return;
  if (isDemo()) {
    for (const u of updates) demoStore.update(tab, keyCol, u.key, u.patch);
    return;
  }
  const t = await readTab(tab);
  const headers = await ensureHeaders(tab, t.headers, updates.flatMap((u) => Object.keys(u.patch)));
  const data = updates.flatMap((u) => {
    const row = t.rows.find((r) => r[keyCol] === u.key);
    if (!row) throw new Error(`Riga non trovata in ${tab}: ${u.key}`);
    return Object.entries(u.patch).map(([k, v]) => ({ range: `${q(tab)}!${colLetter(headers.indexOf(k))}${row._row}`, values: [[v]] }));
  });
  if (data.length) await api(`/values:batchUpdate`, { method: "POST", body: JSON.stringify({ valueInputOption: "RAW", data }) });
}

/** Aggiorna le colonne indicate della riga in cui keyCol === keyVal. */
export async function updateRow(tab: string, keyCol: string, keyVal: string, patch: Record<string, string>) {
  return updateRows(tab, keyCol, [{ key: keyVal, patch }]);
}

export async function appendRow(tab: string, obj: Record<string, string>) {
  return appendRows(tab, [obj]);
}

export async function appendRows(tab: string, objs: Record<string, unknown>[]) {
  if (!objs.length) return;
  const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  if (isDemo()) {
    for (const o of objs) demoStore.append(tab, Object.fromEntries(Object.entries(o).map(([k, v]) => [k, str(v)])));
    return;
  }
  const t = await readTab(tab);
  const headers = await ensureHeaders(tab, t.headers, objs.flatMap((o) => Object.keys(o)));
  const values = objs.map((o) => headers.map((h) => str(o[h])));
  await api(`/values/${encodeURIComponent(q(tab) + "!A1")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
    method: "POST",
    body: JSON.stringify({ values }),
  });
}

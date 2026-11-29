import "server-only";
import { isDemo } from "./sheets";

type Hook = "discovery" | "bozze";

/** Lancia un workflow n8n tramite il suo webhook. Ritorna un messaggio leggibile. */
export async function triggerN8n(hook: Hook): Promise<{ ok: boolean; msg: string }> {
  const url = hook === "discovery" ? process.env.N8N_DISCOVERY_WEBHOOK_URL : process.env.N8N_BOZZE_WEBHOOK_URL;
  if (isDemo()) return { ok: true, msg: "Modalità demo: in produzione qui partirebbe il workflow n8n." };
  if (!url) return { ok: false, msg: `Webhook ${hook} non configurato (variabile d'ambiente mancante).` };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-olimpia-secret": process.env.N8N_WEBHOOK_SECRET ?? "" },
      body: JSON.stringify({ origine: "dashboard", quando: new Date().toISOString() }),
      cache: "no-store",
    });
    return res.ok
      ? { ok: true, msg: hook === "discovery" ? "Ricerca avviata: i nuovi lead arrivano in qualche minuto." : "Generazione bozze avviata." }
      : { ok: false, msg: `n8n ha risposto ${res.status}.` };
  } catch (e) {
    return { ok: false, msg: `n8n non raggiungibile: ${(e as Error).message}` };
  }
}

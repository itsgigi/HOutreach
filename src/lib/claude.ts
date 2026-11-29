import "server-only";

type Block = { type: string; text?: string };
export type ClaudeResponse = { content?: Block[]; stop_reason?: string; error?: { message?: string } };

export const hasClaude = () => Boolean(process.env.ANTHROPIC_API_KEY);

/** Chiamata all'API Messages. Ritenta su errori temporanei; toglie l'header beta se non è più accettato. */
export async function callClaude(body: Record<string, unknown>, opts: { beta?: string } = {}): Promise<ClaudeResponse> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("ANTHROPIC_API_KEY mancante nelle variabili d'ambiente di Vercel.");
  let beta = opts.beta;
  let lastErr = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const headers: Record<string, string> = {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    };
    if (beta) headers["anthropic-beta"] = beta;
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
    });
    if (res.ok) return res.json();
    lastErr = `${res.status} ${(await res.text()).slice(0, 300)}`;
    if (res.status === 400 && beta && /beta/i.test(lastErr)) {
      beta = undefined; // header obsoleto: riprova senza
      continue;
    }
    if (![429, 500, 502, 503, 529].includes(res.status)) break;
    await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
  }
  throw new Error(`Claude API: ${lastErr}`);
}

export const textOf = (r: ClaudeResponse) =>
  (r.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("\n");

/** Estrae il JSON da <json>…</json>, da un blocco ```json o dal primo {…} del testo. */
export function extractJson<T = unknown>(testo: string): T {
  const m = testo.match(/<json>([\s\S]*?)<\/json>/) || testo.match(/```json([\s\S]*?)```/);
  let s = m ? m[1] : testo;
  if (!m) {
    const a = s.indexOf("{");
    const b = s.lastIndexOf("}");
    if (a >= 0 && b > a) s = s.slice(a, b + 1);
  }
  return JSON.parse(s.trim()) as T;
}

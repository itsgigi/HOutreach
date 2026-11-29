import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isDemo } from "./sheets";

export const SESSION_COOKIE = "olimpia_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 giorni

const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET mancante o troppo corto (min 32 caratteri)");
  return s;
};
const b64 = (s: string) => Buffer.from(s).toString("base64url");
const sign = (data: string) => createHmac("sha256", secret()).update(data).digest("base64url");

export function allowedEmails() {
  return (process.env.ALLOWED_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

export function createSessionValue(email: string) {
  const payload = b64(JSON.stringify({ email, exp: Math.floor(Date.now() / 1000) + MAX_AGE }));
  return { value: `${payload}.${sign(payload)}`, maxAge: MAX_AGE };
}

function readSession(value?: string): { email: string } | null {
  if (!value) return null;
  const [payload, sig] = value.split(".");
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload));
  const got = Buffer.from(sig);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (typeof data.email !== "string" || data.exp < Date.now() / 1000) return null;
    // Se tolgo qualcuno da ALLOWED_EMAILS, perde l'accesso subito
    if (!allowedEmails().includes(data.email.toLowerCase())) return null;
    return { email: data.email };
  } catch {
    return null;
  }
}

export async function getUser() {
  if (isDemo()) return { email: "demo@olimpia.local" };
  return readSession((await cookies()).get(SESSION_COOKIE)?.value);
}

/** Da chiamare in ogni pagina e Server Action: è il vero controllo d'accesso. */
export async function requireUser() {
  const u = await getUser();
  if (!u) redirect("/login");
  return u;
}

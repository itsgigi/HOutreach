import { NextResponse, type NextRequest } from "next/server";
import { oauthClient, appUrl } from "../google";
import { allowedEmails, createSessionValue, SESSION_COOKIE } from "@/lib/session";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const fail = (e: string) => NextResponse.redirect(`${appUrl()}/login?errore=${e}`);

  if (!code || !state || state !== req.cookies.get("olimpia_oauth_state")?.value) return fail("stato");

  try {
    const client = oauthClient();
    const { tokens } = await client.getToken(code);
    const ticket = await client.verifyIdToken({ idToken: tokens.id_token!, audience: process.env.GOOGLE_CLIENT_ID });
    const p = ticket.getPayload();
    const email = p?.email?.toLowerCase();
    if (!email || !p?.email_verified) return fail("email");
    if (!allowedEmails().includes(email)) return fail("non_autorizzato");

    const { value, maxAge } = createSessionValue(email);
    const res = NextResponse.redirect(`${appUrl()}/`);
    res.cookies.set(SESSION_COOKIE, value, { httpOnly: true, secure: true, sameSite: "lax", maxAge, path: "/" });
    res.cookies.delete("olimpia_oauth_state");
    return res;
  } catch {
    return fail("google");
  }
}

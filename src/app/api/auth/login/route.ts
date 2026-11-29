import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { oauthClient } from "../google";

export async function GET() {
  const state = randomBytes(16).toString("hex");
  const url = oauthClient().generateAuthUrl({
    scope: ["openid", "email", "profile"],
    state,
    prompt: "select_account",
  });
  const res = NextResponse.redirect(url);
  res.cookies.set("olimpia_oauth_state", state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/" });
  return res;
}

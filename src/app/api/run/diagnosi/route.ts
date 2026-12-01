import { NextResponse } from "next/server";
import { getUser } from "@/lib/session";
import { diagnoseImap } from "@/lib/mail";

export const maxDuration = 60;

/** Diagnosi della connessione IMAP (nessun segreto nella risposta). */
export async function GET() {
  if (!(await getUser())) return NextResponse.json({ errore: "Non autenticato" }, { status: 401 });
  return NextResponse.json(await diagnoseImap());
}

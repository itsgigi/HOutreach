import { NextResponse } from "next/server";
import { getUser } from "@/lib/session";
import { checkReplies } from "@/lib/jobs";

export const maxDuration = 120;

export async function POST() {
  if (!(await getUser())) return NextResponse.json({ errore: "Non autenticato" }, { status: 401 });
  try {
    return NextResponse.json({ aggiornati: await checkReplies() });
  } catch (e) {
    return NextResponse.json({ errore: (e as Error).message }, { status: 500 });
  }
}

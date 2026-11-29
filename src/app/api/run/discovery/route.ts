import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/session";
import { discoverSource } from "@/lib/jobs";

export const maxDuration = 300;

/** Analizza una singola fonte (il bottone "Cerca eventi ora" le chiama una alla volta). */
export async function POST(req: NextRequest) {
  if (!(await getUser())) return NextResponse.json({ errore: "Non autenticato" }, { status: 401 });
  const { fonte } = (await req.json().catch(() => ({}))) as { fonte?: string };
  if (!fonte) return NextResponse.json({ errore: "Fonte mancante" }, { status: 400 });
  try {
    return NextResponse.json(await discoverSource(fonte, Date.now() + 280_000));
  } catch (e) {
    return NextResponse.json({ fonte, errore: (e as Error).message }, { status: 500 });
  }
}

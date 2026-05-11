import { NextResponse } from "next/server";

const MELISSA_API_URL = process.env.AI_API_URL || "http://localhost:8001/api/v1";

export async function GET() {
  // Si OpenAI est configuré côté Next.js, on indique "configuré" (pas forcément vérifié quota/facturation)
  const openaiKey = process.env.OPENAI_API_KEY;
  if (openaiKey && openaiKey !== "sk-...") {
    return NextResponse.json({
      status: "degraded",
      provider: "openai",
      melissa: "configured",
      detail: "OpenAI configuré côté serveur. Validation réelle au premier message.",
    });
  }

  // Sinon, vérifier le backend IA Python
  try {
    const res = await fetch(`${MELISSA_API_URL}/melissa/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });

    const data = await res.json().catch(() => ({ status: "error", melissa: "error" }));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { status: "error", melissa: "offline", detail: "Aucune clé OpenAI configurée et backend IA indisponible." },
      { status: 503 },
    );
  }
}
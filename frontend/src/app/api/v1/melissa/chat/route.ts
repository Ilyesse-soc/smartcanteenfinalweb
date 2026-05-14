import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import OpenAI from "openai";

import { fetchWeatherForDate, WEATHER_DEFAULTS } from "@/lib/api/weather";

const MELISSA_API_URL = process.env.AI_API_URL || "http://ai-api:8000/api/v1";
const API_URL = process.env.API_URL || "http://dashboard-api:8000/api";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type MelissaRequest = {
  question: string;
  conversation_history?: ChatMessage[];
};

type DashboardSummary = {
  today_iso?: string;
  latest_import?: { file_name?: string | null; row_count?: number | null; selected_date?: string | null } | null;
  total_imports?: number;
  total_active_users?: number;
  alerts?: Array<{ severity?: string; title?: string; message?: string }>;
  today_menus?: Array<{
    date: string;
    secteur: number;
    nom_plat: string;
    code_plat: string;
    entree?: string | null;
    dessert?: string | null;
    predicted_participation_pct?: number | null;
    predicted_waste_pct?: number | null;
  }>;
  upcoming_menus?: Array<{
    date: string;
    secteur: number;
    nom_plat: string;
    code_plat: string;
  }>;
  recent_menu_updates?: Array<{
    date: string;
    secteur: number;
    nom_plat: string;
    code_plat: string;
  }>;
  kpis?: Array<{ label?: string; value?: string; detail?: string }>;
};

type StocksSummary = {
  critical_count?: number;
  warning_count?: number;
  healthy_count?: number;
  items?: Array<{
    product: string;
    unit: string;
    required_quantity: number;
    reference_stock: number;
    remaining_quantity: number;
    status: string;
    source_menu_count: number;
    labels?: string[];
  }>;
};

type MenuPlan = {
  date: string;
  secteur: number;
  nom_plat: string;
  recipe_name?: string | null;
  planned_servings?: number | null;
  recipe_items_count: number;
  is_ready: boolean;
  issues: string[];
};

type MelissaContext = {
  dashboard: DashboardSummary | null;
  stocks: StocksSummary | null;
  menuPlans: MenuPlan[];
  weather: {
    today: {
      date: string;
      temperature: number;
      humidite: number;
      vent: number;
      fallback: boolean;
    };
    week?: Array<{
      date: string;
      temperature: number;
      humidite: number;
      vent: number;
      fallback: boolean;
    }>;
  };
};

function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function extractDetail(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const candidate = payload as { detail?: unknown; error?: { message?: unknown } };
  if (typeof candidate.detail === "string") return candidate.detail;
  if (candidate.error && typeof candidate.error.message === "string") return candidate.error.message;
  return null;
}

function isLegacyFallbackResponse(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return false;
  const response = (payload as { response?: unknown }).response;
  if (typeof response !== "string") return false;
  const normalized = normalize(response);
  return normalized.includes("mode secours") || normalized.includes("claude indisponible");
}

async function getAuthHeader(): Promise<Record<string, string>> {
  const cookieStore = await cookies();
  const token = cookieStore.get("access_token")?.value;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function fetchInternalJson<T>(
  url: string,
  headers: Record<string, string>,
): Promise<T | null> {
  try {
    const res = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function parisTodayIso() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function plusDaysIso(baseIso: string, days: number) {
  const [year, month, day] = baseIso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ");
}

function formatPct(value?: number | null) {
  return value == null ? "n/a" : `${Math.round(value)}%`;
}

function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function weatherSentence(item: { date: string; temperature: number; humidite: number; vent: number; fallback: boolean }) {
  return `${item.date}: ${Math.round(item.temperature)}°C, ${Math.round(item.humidite)}% humidité, ${Math.round(item.vent)} km/h`;
}

type OpenAiFailure = {
  status: number | null;
  reason: string;
  action: string;
};

function getOpenAiFailure(err: unknown): OpenAiFailure | null {
  if (!err || typeof err !== "object") return null;

  const candidate = err as { status?: unknown; code?: unknown; type?: unknown; message?: unknown };
  const status = typeof candidate.status === "number" ? candidate.status : null;
  const code = typeof candidate.code === "string" ? candidate.code : "";
  const type = typeof candidate.type === "string" ? candidate.type : "";
  const message = typeof candidate.message === "string" ? candidate.message : "Erreur OpenAI inconnue.";

  if (status === 429 || code === "insufficient_quota" || type === "insufficient_quota") {
    return {
      status,
      reason: "quota OpenAI dépassé",
      action: "Vérifier la facturation et les quotas de la clé OpenAI dans le dashboard OpenAI.",
    };
  }

  if (status === 401) {
    return {
      status,
      reason: "clé OpenAI invalide",
      action: "Vérifier la valeur OPENAI_API_KEY dans .env.local puis redémarrer Next.js.",
    };
  }

  return {
    status,
    reason: message,
    action: "Consulter les logs serveur Next.js pour le détail de l'erreur OpenAI.",
  };
}

async function buildLiveContext(question: string): Promise<MelissaContext> {
  const authHeader = await getAuthHeader();
  const todayIso = parisTodayIso();
  const wantsWeeklyWeather = /meteo|m[eé]t[eé]o|temps|semaine|7 jours/.test(normalize(question));

  const [dashboard, stocks, menuPlans] = await Promise.all([
    fetchInternalJson<DashboardSummary>(`${API_URL}/dashboard/summary`, authHeader),
    fetchInternalJson<StocksSummary>(`${API_URL}/stocks/summary?coverage_days=5`, authHeader),
    fetchInternalJson<{ items: MenuPlan[] }>(`${API_URL}/inventory/menus/plans?days=7`, authHeader),
  ]);

  const weatherDates = wantsWeeklyWeather
    ? Array.from({ length: 7 }, (_, index) => plusDaysIso(todayIso, index))
    : [todayIso];

  const weatherRows = await Promise.all(
    weatherDates.map(async (date) => {
      try {
        const data = await fetchWeatherForDate(date);
        return { date, ...data, fallback: false };
      } catch {
        return { date, ...WEATHER_DEFAULTS, fallback: true };
      }
    }),
  );

  return {
    dashboard,
    stocks,
    menuPlans: menuPlans?.items ?? [],
    weather: {
      today: weatherRows[0],
      week: wantsWeeklyWeather ? weatherRows : undefined,
    },
  };
}

function buildSystemPrompt(context: MelissaContext): string {
  const { dashboard, stocks, menuPlans, weather } = context;

  const todayMenus = dashboard?.today_menus ?? [];
  const upcomingMenus = dashboard?.upcoming_menus ?? [];
  const alerts = dashboard?.alerts ?? [];
  const criticalStocks = (stocks?.items ?? []).filter((i) => i.status?.toLowerCase() === "critical");
  const warningStocks = (stocks?.items ?? []).filter((i) => i.status?.toLowerCase() === "warning");
  const readyPlans = menuPlans.filter((p) => p.is_ready);
  const incompletePlans = menuPlans.filter((p) => !p.is_ready);

  return `Tu es Melissa, l'assistante IA de SmartCanteen.
Tu aides les gestionnaires de cantine à :
- Analyser les stocks et prévenir les ruptures
- Optimiser la production et réduire le gaspillage
- Interpréter les prévisions de participation
- Gérer les menus et planifier les services

Réponds TOUJOURS en JSON valide avec ce format exact :
{
  "response": "ta réponse claire et professionnelle en français",
  "urgency": "low|medium|high|critical",
  "next_actions": ["action 1", "action 2", "action 3"]
}

=== DONNÉES EN TEMPS RÉEL ===

📅 Aujourd'hui : ${parisTodayIso()}

🌤️ MÉTÉO
${weatherSentence(weather.today)}${weather.today.fallback ? " (données de secours)" : ""}
${weather.week ? `Prévisions semaine :\n${weather.week.map(weatherSentence).join("\n")}` : ""}

🍽️ MENUS DU JOUR (${todayMenus.length} menus publiés)
${
  todayMenus.length > 0
    ? todayMenus
        .map(
          (m) =>
            `- Secteur ${m.secteur}: ${m.nom_plat}${m.predicted_participation_pct != null ? ` | Participation: ${Math.round(m.predicted_participation_pct)}%` : ""}${m.predicted_waste_pct != null ? ` | Gaspillage: ${Math.round(m.predicted_waste_pct)}%` : ""}`,
        )
        .join("\n")
    : "Aucun menu publié aujourd'hui."
}

📅 MENUS À VENIR
${
  upcomingMenus.length > 0
    ? upcomingMenus
        .slice(0, 10)
        .map((m) => `- ${m.date} Secteur ${m.secteur}: ${m.nom_plat}`)
        .join("\n")
    : "Aucun menu planifié."
}

📦 PLANS MENUS (7 jours) — Prêts: ${readyPlans.length} | Incomplets: ${incompletePlans.length}
${
  incompletePlans.length > 0
    ? `Menus à corriger:\n${incompletePlans
        .slice(0, 5)
        .map((p) => `- ${p.date} Secteur ${p.secteur} ${p.nom_plat}: ${p.issues.join(", ")}`)
        .join("\n")}`
    : "Tous les plans sont complets."
}

🏭 STOCKS — Critiques: ${stocks?.critical_count ?? 0} | Alertes: ${stocks?.warning_count ?? 0} | OK: ${stocks?.healthy_count ?? 0}
${
  criticalStocks.length > 0
    ? `Stocks critiques:\n${criticalStocks
        .map(
          (i) =>
            `- ${i.product}: besoin ${formatNumber(i.required_quantity)} ${i.unit}, en stock ${formatNumber(i.reference_stock)} ${i.unit}, reste ${formatNumber(i.remaining_quantity)} ${i.unit}`,
        )
        .join("\n")}`
    : ""
}
${
  warningStocks.length > 0
    ? `Stocks à surveiller:\n${warningStocks
        .slice(0, 5)
        .map((i) => `- ${i.product}: reste ${formatNumber(i.remaining_quantity)} ${i.unit}`)
        .join("\n")}`
    : ""
}

⚠️ ALERTES ACTIVES (${alerts.length})
${alerts.length > 0 ? alerts.map((a) => `- [${a.severity?.toUpperCase() ?? "INFO"}] ${a.title}: ${a.message}`).join("\n") : "Aucune alerte active."}

📊 KPIs
${dashboard?.kpis?.map((k) => `- ${k.label}: ${k.value}${k.detail ? ` (${k.detail})` : ""}`).join("\n") ?? "Pas de KPIs disponibles."}

=== FIN DES DONNÉES ===

Utilise ces données pour répondre de façon précise. Si les données sont insuffisantes, dis-le honnêtement.`;
}

function buildDetailedFallback(question: string, context: MelissaContext) {
  const q = normalize(question);
  const dashboard = context.dashboard;
  const stocks = context.stocks;
  const menuPlans = context.menuPlans;
  const alerts = dashboard?.alerts ?? [];
  const todayMenus = dashboard?.today_menus ?? [];
  const upcomingMenus = dashboard?.upcoming_menus ?? [];
  const readyPlans = menuPlans.filter((plan) => plan.is_ready);
  const incompletePlans = menuPlans.filter((plan) => !plan.is_ready);
  const criticalStocks = (stocks?.items ?? []).filter((item) => item.status?.toLowerCase() === "critical");
  const warningStocks = (stocks?.items ?? []).filter((item) => item.status?.toLowerCase() === "warning");

  if (q.includes("stock")) {
    const lines = [
      `Voici l'état live des stocks: ${criticalStocks.length} critique(s), ${warningStocks.length} à surveiller et ${stocks?.healthy_count ?? 0} OK.`,
    ];

    if (criticalStocks.length > 0) {
      const details = criticalStocks
        .slice(0, 3)
        .map(
          (item) =>
            `${item.product}: besoin ${formatNumber(item.required_quantity)} ${item.unit}, stock ${formatNumber(item.reference_stock)} ${item.unit}, reste ${formatNumber(item.remaining_quantity)} ${item.unit}`,
        );
      lines.push(`Produits les plus urgents: ${details.join(" ; ")}.`);
    } else if ((stocks?.items?.length ?? 0) > 0) {
      const top = stocks?.items?.slice(0, 3).map((item) => `${item.product} (${formatNumber(item.remaining_quantity)} ${item.unit} restants)`) ?? [];
      lines.push(`Aucun stock critique pour l'instant. Les références suivies actuellement sont: ${top.join(", ")}.`);
    } else {
      lines.push("Je n'ai pas encore de projection stock exploitable en base.");
    }

    return {
      response: lines.join(" "),
      urgency: criticalStocks.length > 0 ? "high" : "medium",
      next_actions: criticalStocks.length > 0
        ? [
            "Réapprovisionner d'abord les produits en critique.",
            "Vérifier les menus planifiés qui consomment ces produits.",
            "Contrôler les seuils et les quantités par portion des recettes concernées.",
          ]
        : [
            "Continuer à compléter les plans menus pour fiabiliser la projection.",
            "Vérifier les seuils d'alerte des produits sensibles.",
            "Contrôler les recettes à forte consommation avant les prochains services.",
          ],
    };
  }

  if (q.includes("menu") || q.includes("semaine")) {
    const readyLines = readyPlans.slice(0, 5).map(
      (plan) => `${plan.date} secteur ${plan.secteur}: ${plan.nom_plat} (${plan.planned_servings ?? 0} portions)`,
    );
    const issueLines = incompletePlans.slice(0, 3).map(
      (plan) => `${plan.date} secteur ${plan.secteur}: ${plan.nom_plat} - ${plan.issues.join(", ")}`,
    );

    const responseParts = [
      `Sur les 7 prochains jours, ${readyPlans.length} menu(s) sont prêts et ${incompletePlans.length} restent à compléter.`,
    ];

    if (readyLines.length > 0) {
      responseParts.push(`Menus prêts: ${readyLines.join(" ; ")}.`);
    }

    if (issueLines.length > 0) {
      responseParts.push(`Menus à corriger en priorité: ${issueLines.join(" ; ")}.`);
    }

    return {
      response: responseParts.join(" "),
      urgency: incompletePlans.length > 0 ? "medium" : "low",
      next_actions: incompletePlans.length > 0
        ? [
            "Renseigner les recettes manquantes sur les menus non prêts.",
            "Ajouter les ingrédients des recettes vides.",
            "Compléter les portions prévues pour fiabiliser stocks et prévisions.",
          ]
        : [
            "Vérifier que les portions prévues restent cohérentes avec les prévisions IA.",
            "Surveiller les menus à forte participation prédite.",
          ],
    };
  }

  if (q.includes("alerte") || q.includes("urgent") || q.includes("urgence")) {
    const alertLines = alerts.slice(0, 4).map((alert) => `${alert.title}: ${alert.message}`);
    const issueCount = incompletePlans.length + criticalStocks.length;
    const response = alertLines.length > 0
      ? `Alertes live à traiter: ${alertLines.join(" ; ")}.`
      : `Je ne vois pas d'alerte dashboard bloquante pour l'instant, mais ${incompletePlans.length} plan(s) menu restent incomplets et ${criticalStocks.length} stock(s) sont critiques.`;

    return {
      response,
      urgency: issueCount > 0 ? "high" : "low",
      next_actions: issueCount > 0
        ? [
            "Traiter d'abord les stocks critiques s'il y en a.",
            "Finaliser ensuite les menus avec recette ou portions manquantes.",
            "Repasser sur le dashboard pour confirmer la disparition des alertes.",
          ]
        : [
            "Maintenir la surveillance live du dashboard.",
            "Vérifier les prochains services avant validation finale.",
          ],
    };
  }

  if (q.includes("base") || q.includes("donnee") || q.includes("database") || q.includes("bdd")) {
    const latestImport = dashboard?.latest_import;
    const response = `La base dashboard contient actuellement ${dashboard?.total_imports ?? 0} import(s) CSV historisé(s), ${dashboard?.total_active_users ?? 0} utilisateur(s) actif(s), ${todayMenus.length} menu(s) publiés aujourd'hui et ${menuPlans.length} plan(s) menu suivis sur 7 jours.${latestImport?.file_name ? ` Dernier import: ${latestImport.file_name}${latestImport.selected_date ? ` ciblé sur ${latestImport.selected_date}` : ""}${latestImport.row_count ? ` (${latestImport.row_count} lignes)` : ""}.` : ""}`;
    return {
      response,
      urgency: "low",
      next_actions: [
        "Vérifier la fraîcheur du dernier import si tu attends de nouvelles données.",
        "Contrôler les menus du jour et les plans stocks après chaque import.",
      ],
    };
  }

  if (q.includes("meteo") || q.includes("temps")) {
    const today = context.weather.today;
    const week = context.weather.week ?? [today];
    const response = `Météo du jour sur le site: ${weatherSentence(today)}.${today.fallback ? " Valeurs de secours utilisées." : ""} Prévision sur la semaine: ${week.slice(0, 7).map(weatherSentence).join(" ; ")}.`;
    return {
      response,
      urgency: "low",
      next_actions: [
        "Comparer la météo prévue aux variations de participation attendue.",
        "Surveiller les jours les plus chauds ou venteux pour ajuster les portions.",
      ],
    };
  }

  if (q.includes("secteur") || q.includes("service")) {
    const grouped = [1, 2, 3]
      .map((secteur) => {
        const menu = todayMenus.find((item) => item.secteur === secteur);
        return menu
          ? `Secteur ${secteur}: ${menu.nom_plat} (${formatPct(menu.predicted_participation_pct)} participation, ${formatPct(menu.predicted_waste_pct)} gaspillage)`
          : `Secteur ${secteur}: aucun menu publié aujourd'hui`;
      })
      .join(" ; ");

    return {
      response: `Voici la situation par secteur pour le service du jour: ${grouped}.`,
      urgency: "low",
      next_actions: [
        "Vérifier les secteurs sans menu publié.",
        "Comparer les prévisions IA avec les portions prévues avant service.",
      ],
    };
  }

  const generic = `Je peux te résumer l'état live du projet. Aujourd'hui, j'ai ${todayMenus.length} menu(s) publiés, ${readyPlans.length} plan(s) prêts, ${criticalStocks.length} stock(s) critiques et ${alerts.length} alerte(s) dashboard.${upcomingMenus.length > 0 ? ` Prochains menus en base: ${upcomingMenus.slice(0, 3).map((item) => `${item.date} secteur ${item.secteur} ${item.nom_plat}`).join(" ; ")}.` : ""}`;
  return {
    response: generic,
    urgency: criticalStocks.length > 0 ? "medium" : "low",
    next_actions: [
      "Pose-moi une question ciblée sur les stocks, menus, alertes, base ou météo.",
      "Utilise les plans menus pour rendre les calculs stocks totalement fiables.",
    ],
  };
}

export async function POST(req: Request) {
  let body: MelissaRequest;

  try {
    body = (await req.json()) as MelissaRequest;
  } catch {
    return NextResponse.json({ detail: "Corps JSON invalide." }, { status: 400 });
  }

  if (!body?.question || typeof body.question !== "string") {
    return NextResponse.json({ detail: "Question manquante." }, { status: 400 });
  }

  // Récupérer les données réelles en parallèle
  const context = await buildLiveContext(body.question);

  // ── Priorité 1 : OpenAI directement depuis Next.js (clé serveur, jamais exposée) ──
  const openaiKey = process.env.OPENAI_API_KEY;
  if (openaiKey && openaiKey !== "sk-...") {
    try {
      const openai = new OpenAI({ apiKey: openaiKey });

      const systemPrompt = buildSystemPrompt(context);

      const conversationMessages: { role: "user" | "assistant"; content: string }[] = (
        body.conversation_history ?? []
      ).map((m) => ({ role: m.role, content: m.content }));

      const completion = await openai.chat.completions.create({
        model: "gpt-4.1-mini",
        messages: [
          { role: "system", content: systemPrompt },
          ...conversationMessages,
          { role: "user", content: body.question },
        ],
        temperature: 0.7,
        max_tokens: 1200,
        response_format: { type: "json_object" },
      });

      const rawContent = completion.choices[0]?.message?.content ?? "{}";
      let parsed: { response?: string; urgency?: string; next_actions?: string[] } = {};
      try {
        parsed = JSON.parse(rawContent) as typeof parsed;
      } catch {
        parsed = { response: rawContent };
      }

      return NextResponse.json({
        response: parsed.response ?? rawContent,
        urgency: parsed.urgency ?? "low",
        next_actions: Array.isArray(parsed.next_actions) ? parsed.next_actions : [],
        provider: "openai",
      });
    } catch (err) {
      console.error("[Melissa OpenAI error]", err);

      const failure = getOpenAiFailure(err);
      const fallback = buildDetailedFallback(body.question, context);

      return NextResponse.json(
        {
          ...fallback,
          response: `OpenAI indisponible (${failure?.reason ?? "erreur inconnue"}). ${fallback.response}`,
          urgency: fallback.urgency === "low" ? "medium" : fallback.urgency,
          next_actions: [
            failure?.action ?? "Vérifier la configuration OpenAI côté serveur.",
            ...(fallback.next_actions ?? []).slice(0, 2),
          ],
          provider: "fallback",
          openai_status: failure?.status ?? null,
        },
        { status: 200 },
      );
    }
  }

  // ── Priorité 2 : fallback basé sur les mots-clés + données réelles ──
  const fallback = buildDetailedFallback(body.question, context);
  return NextResponse.json({ ...fallback }, { status: 200 });
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { formatDistanceToNowStrict } from "date-fns";
import { fr } from "date-fns/locale/fr";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  CalendarDays,
  Database,
  Loader2,
  RefreshCw,
  Sparkles,
  Package,
  TrendingDown,
  TrendingUp,
  UtensilsCrossed,
  Users,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Topbar } from "@/components/topbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getDashboardSummaryApi } from "@/lib/api/dashboard";
import type { DashboardAlert, DashboardKpi, DashboardMenuItem, DashboardSeriesPoint, DashboardSummaryResponse } from "@/types";

function trendTone(direction: string | null) {
  if (direction === "up") return "bg-emerald-500/10 text-emerald-700";
  if (direction === "down") return "bg-amber-500/10 text-amber-700";
  return "bg-slate-500/10 text-slate-700";
}

function alertTone(severity: string) {
  if (severity === "critical") return "border-rose-200 bg-rose-50 text-rose-900";
  if (severity === "warning") return "border-amber-200 bg-amber-50 text-amber-900";
  if (severity === "success") return "border-emerald-200 bg-emerald-50 text-emerald-900";
  return "border-sky-200 bg-sky-50 text-sky-900";
}

function buildPath(
  points: DashboardSeriesPoint[],
  key: "predicted_participation_pct" | "predicted_waste_pct",
  width: number,
  height: number,
) {
  const values = points.map((point) => point[key] ?? 0);
  const max = Math.max(...values, 1);

  return points
    .map((point, index) => {
      const x = (index / Math.max(points.length - 1, 1)) * width;
      const value = point[key] ?? 0;
      const y = height - (value / max) * (height - 10) - 5;
      return `${index === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(" ");
}

function KpiCard({ kpi, index = 0 }: { kpi: DashboardKpi; index?: number }) {
  const Icon = kpi.trend_direction === "down" ? TrendingDown : TrendingUp;

  return (
    <Card
      className="border-border/60 shadow-sm card-lift animate-fade-in-up overflow-hidden"
      style={{ animationDelay: `${index * 70}ms` }}
    >
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/80 leading-none">{kpi.label}</p>
          <div className="rounded-lg bg-primary/10 p-1.5 text-primary shrink-0">
            <Activity className="size-4" />
          </div>
        </div>
        <p className="mt-3 text-[2rem] font-bold tracking-tight text-foreground leading-none">{kpi.value}</p>
        <p className="mt-2 text-xs text-muted-foreground leading-relaxed">{kpi.detail}</p>
        <div className="mt-3">
          <Badge className={cn(trendTone(kpi.trend_direction), "gap-1")}>
            <Icon className="size-3" />
            {kpi.trend ?? "Aucune tendance"}
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}

function MenuSummaryCard({ menu }: { menu: DashboardMenuItem }) {
  return (
    <div className="rounded-xl border border-border/60 bg-muted/30 p-4 transition-colors hover:bg-muted/50">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground/70">Secteur {menu.secteur}</p>
          <h3 className="mt-1.5 text-base font-bold text-foreground leading-snug">{menu.nom_plat}</h3>
        </div>
        <Badge variant="outline" className="text-[10px] shrink-0">{menu.code_plat}</Badge>
      </div>

      <div className="mt-3 space-y-1 text-xs text-muted-foreground">
        <p><span className="font-semibold text-foreground/80">Entrée :</span> {menu.entree ?? "Non renseignée"}</p>
        <p><span className="font-semibold text-foreground/80">Dessert :</span> {menu.dessert ?? "Non renseigné"}</p>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {menu.predicted_participation_pct !== null && (
          <Badge className="bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/10 text-[10px]">
            Participation {menu.predicted_participation_pct.toFixed(1)}%
          </Badge>
        )}
        {menu.predicted_waste_pct !== null && (
          <Badge className="bg-amber-500/10 text-amber-700 hover:bg-amber-500/10 text-[10px]">
            Gaspillage {menu.predicted_waste_pct.toFixed(1)}%
          </Badge>
        )}
        {menu.predicted_error && (
          <Badge className="bg-rose-500/10 text-rose-700 hover:bg-rose-500/10 text-[10px]">
            Prédiction indisponible
          </Badge>
        )}
      </div>
    </div>
  );
}

export default function Home() {
  const router = useRouter();
  const [summary, setSummary] = useState<DashboardSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("error") === "unauthorized") {
      toast.error("Vous n'avez pas accès à cette page avec votre rôle actuel.");
      router.replace("/", { scroll: false });
    }
  }, [router]);

  useEffect(() => {
    let cancelled = false;

    const loadSummary = async (background: boolean) => {
      if (background) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const data = await getDashboardSummaryApi();
        if (cancelled) return;
        setSummary(data);
        setError(null);
      } catch (loadError: unknown) {
        if (cancelled) return;
        setError(loadError instanceof Error ? loadError.message : "Impossible de charger la vue d'ensemble.");
      } finally {
        if (cancelled) return;
        setLoading(false);
        setRefreshing(false);
      }
    };

    void loadSummary(false);
    const id = window.setInterval(() => {
      void loadSummary(true);
    }, 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [refreshTick]);

  const participationPath = useMemo(
    () => buildPath(summary?.series ?? [], "predicted_participation_pct", 700, 220),
    [summary?.series],
  );
  const wastePath = useMemo(
    () => buildPath(summary?.series ?? [], "predicted_waste_pct", 700, 220),
    [summary?.series],
  );

  const latestImportLabel = useMemo(() => {
    if (!summary?.latest_import) return "Aucun import détecté";
    return `${summary.latest_import.file_name} · ${formatDistanceToNowStrict(new Date(summary.latest_import.imported_at), {
      addSuffix: true,
      locale: fr,
    })}`;
  }, [summary?.latest_import]);

  return (
    <>
      <Topbar title="Vue d'ensemble" breadcrumb={[{ label: "Dashboard", href: "/" }]} showNotifDot showHelpBtn />
      <main className="min-w-0 space-y-6 p-6">
        <Card className="overflow-hidden border-primary/20 bg-gradient-to-r from-primary/8 via-primary/5 to-transparent shadow-sm animate-fade-in-up">
          <CardContent className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/20 text-primary ring-1 ring-primary/20">
              <Sparkles className="size-6" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-primary/70">
                Pilotage live de la cantine
              </p>
              <p className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                Toutes les cartes de cette vue sont alimentées en direct par les menus,
                les prédictions et les données en base.
              </p>
              <p className="mt-1.5 max-w-3xl text-sm text-muted-foreground">
                Dernier import détecté : {latestImportLabel}. Rafraîchissement automatique toutes les 60 secondes.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-primary/15 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/15">
                {summary ? `${summary.total_active_users} utilisateur(s) actif(s)` : "Chargement..."}
              </Badge>
              <Button variant="outline" className="gap-2" onClick={() => setRefreshTick((value) => value + 1)}>
                {refreshing ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
                Actualiser
              </Button>
            </div>
          </CardContent>
        </Card>

        {error && (
          <Card className="border-rose-200 bg-rose-50">
            <CardContent className="p-4 text-sm text-rose-900">{error}</CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {(summary?.kpis ?? []).map((kpi, i) => (
            <KpiCard key={kpi.label} kpi={kpi} index={i} />
          ))}
          {loading && !summary && Array.from({ length: 4 }).map((_, index) => (
            <Card key={index} className="border-border/80 shadow-sm">
              <CardContent className="flex h-40 items-center justify-center">
                <Loader2 className="size-5 animate-spin text-muted-foreground" />
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_1fr] animate-fade-in-up stagger-3">
          <Card>
            <CardHeader className="flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-base">Prédictions sur 7 jours</CardTitle>
                <CardDescription>Participation et gaspillage moyens à partir des menus prédits.</CardDescription>
              </div>
              <Badge className="bg-primary/10 text-primary hover:bg-primary/10">
                {summary ? `${summary.prediction_ready_count} prédiction(s)` : "Live"}
              </Badge>
            </CardHeader>
            <CardContent>
              {summary?.series?.length ? (
                <>
                  <div className="relative h-[220px] w-full overflow-hidden rounded-lg bg-gradient-to-b from-emerald-500/5 to-transparent">
                    <svg viewBox="0 0 700 220" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
                      <path d={participationPath} fill="none" stroke="#22c55e" strokeWidth="3" strokeLinecap="round" />
                      <path d={wastePath} fill="none" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" strokeDasharray="6 4" />
                    </svg>
                  </div>
                  <div className="mt-3 grid grid-cols-7 gap-2 text-center text-[11px] text-muted-foreground">
                    {summary.series.map((point) => (
                      <span key={point.date}>{point.label}</span>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-5">
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="inline-block h-0.5 w-3 rounded-full bg-emerald-500" />
                      Participation prévue
                    </span>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="inline-block h-0.5 w-3 rounded-full bg-amber-500" />
                      Gaspillage prévu
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex min-h-56 items-center justify-center text-sm text-muted-foreground">
                  Pas encore assez de donnees pour tracer la serie.
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-base">Alertes live</CardTitle>
                <CardDescription>Générées à partir des menus, prédictions et imports.</CardDescription>
              </div>
              <Badge className="bg-amber-500/10 text-amber-700 hover:bg-amber-500/10">
                {summary?.alerts.length ?? 0} active(s)
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              {(summary?.alerts ?? []).map((alert: DashboardAlert, index) => (
                <div key={`${alert.title}-${index}`} className={`rounded-xl border p-3 ${alertTone(alert.severity)}`}>
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold">{alert.title}</p>
                      <p className="mt-1 text-sm">{alert.message}</p>
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.15fr_1fr_1fr_1fr] animate-fade-in-up stagger-5">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <UtensilsCrossed className="size-5 text-primary" />
                Menus du jour
              </CardTitle>
              <CardDescription>Publication live des services actuellement visibles.</CardDescription>
            </CardHeader>
            <CardContent>
              {summary?.today_menus.length ? (
                <div className="grid gap-4">
                  {summary.today_menus.map((menu) => (
                    <MenuSummaryCard key={menu.ulid} menu={menu} />
                  ))}
                </div>
              ) : (
                <div className="flex min-h-48 items-center justify-center text-sm text-muted-foreground">
                  Aucun menu publié pour aujourd&apos;hui.
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarDays className="size-5 text-primary" />
                Menus à venir
              </CardTitle>
              <CardDescription>Prochains menus trouvés dans la base.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(summary?.upcoming_menus ?? []).map((menu) => (
                <div key={menu.ulid} className="rounded-xl border border-border/70 bg-background/70 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{menu.date}</p>
                      <p className="mt-1 font-semibold text-foreground">{menu.nom_plat}</p>
                    </div>
                    <Badge variant="outline">Secteur {menu.secteur}</Badge>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {menu.entree ?? "Sans entrée"} · {menu.dessert ?? "Sans dessert"}
                  </p>
                </div>
              ))}
              {!summary?.upcoming_menus.length && (
                <div className="flex min-h-48 items-center justify-center text-sm text-muted-foreground">
                  Aucun menu à venir en base.
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Package className="size-5 text-primary" />
                Stocks critiques
              </CardTitle>
              <CardDescription>Projection live des produits à réassortir selon les menus à venir.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(summary?.critical_stocks ?? []).map((item) => (
                <div key={item.product} className="rounded-xl border border-border/70 bg-background/70 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-foreground">{item.product}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Besoin {item.required_quantity} {item.unit} · Stock ref {item.reference_stock} {item.unit}
                      </p>
                    </div>
                    <Badge
                      className={
                        item.status === "critical"
                          ? "bg-rose-500/10 text-rose-700 hover:bg-rose-500/10"
                          : item.status === "warning"
                            ? "bg-amber-500/10 text-amber-700 hover:bg-amber-500/10"
                            : "bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/10"
                      }
                    >
                      {item.status === "critical" ? "Critique" : item.status === "warning" ? "Surveiller" : "OK"}
                    </Badge>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Reste estimé: {item.remaining_quantity} {item.unit} · {item.source_menu_count} menu(s) concernés
                  </p>
                </div>
              ))}
              {!summary?.critical_stocks.length && (
                <div className="flex min-h-48 items-center justify-center text-sm text-muted-foreground">
                  Aucun stock critique détecté.
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Database className="size-5 text-primary" />
                Dernières données base
              </CardTitle>
              <CardDescription>Imports CSV et mises à jour de menus détectés en direct.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl border border-border/70 bg-background/70 p-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Database className="size-4" />
                  Import le plus récent
                </div>
                <p className="mt-2 font-semibold text-foreground">
                  {summary?.latest_import?.file_name ?? "Aucun import"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {summary?.latest_import
                    ? `${summary.latest_import.row_count} lignes · date cible ${summary.latest_import.selected_date ?? "non définie"}`
                    : "Charge un CSV depuis la page Base de données pour enrichir la base."}
                </p>
              </div>

              <div className="rounded-xl border border-border/70 bg-background/70 p-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Users className="size-4" />
                  Utilisateurs actifs
                </div>
                <p className="mt-2 text-2xl font-semibold text-foreground">{summary?.total_active_users ?? "--"}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Comptes actifs trouves dans la base du dashboard.
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium text-foreground">Mises à jour récentes</p>
                {(summary?.recent_menu_updates ?? []).slice(0, 4).map((menu) => (
                  <div key={menu.ulid} className="rounded-xl bg-muted/55 p-3">
                    <p className="text-sm font-semibold text-foreground">{menu.nom_plat}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {menu.date} · secteur {menu.secteur} · maj {formatDistanceToNowStrict(new Date(menu.updated_at), {
                        addSuffix: true,
                        locale: fr,
                      })}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </>
  );
}

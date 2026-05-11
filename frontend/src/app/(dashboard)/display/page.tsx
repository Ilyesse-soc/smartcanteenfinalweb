"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { addDays, format, startOfWeek } from "date-fns";
import { fr } from "date-fns/locale/fr";
import {
  Activity,
  CalendarDays,
  ChefHat,
  CloudSun,
  Droplets,
  Loader2,
  RefreshCw,
  Thermometer,
  UtensilsCrossed,
  Wind,
} from "lucide-react";

import { Topbar } from "@/components/topbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { listMenusApi } from "@/lib/api/menus";
import { fetchWeatherForDate, WEATHER_DEFAULTS, type WeatherData } from "@/lib/api/weather";
import type { Menu } from "@/types";

const SECTEURS = [1, 2, 3] as const;

type WeeklyWeatherItem = {
  date: string;
  label: string;
  shortLabel: string;
  data: WeatherData;
  fallback: boolean;
};

type NutritionInfo = {
  calories: number;
  proteins: number;
  carbs: number;
  fibers: number;
  salt: number;
  tags: string[];
};

type AvailabilityInfo = {
  percentage: number;
  label: string;
  toneClassName: string;
  detail: string;
};

function isoDate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

function inferNutrition(menu: Menu): NutritionInfo {
  const text = [menu.nom_plat, menu.entree, menu.dessert].filter(Boolean).join(" ").toLowerCase();

  let calories = 520;
  let proteins = 22;
  let carbs = 48;
  let fibers = 6;
  let salt = 1.8;

  const add = (delta: Partial<NutritionInfo>) => {
    calories += delta.calories ?? 0;
    proteins += delta.proteins ?? 0;
    carbs += delta.carbs ?? 0;
    fibers += delta.fibers ?? 0;
    salt += delta.salt ?? 0;
  };

  switch (menu.code_plat) {
    case "VBF":
    case "BBC":
      add({ calories: 120, proteins: 10, carbs: -4, salt: 0.2 });
      break;
    case "VPF":
      add({ calories: 95, proteins: 8, salt: 0.3 });
      break;
    case "PLC":
      add({ calories: 70, proteins: 12, carbs: -6 });
      break;
    case "AB":
      add({ calories: -35, fibers: 2, carbs: 4 });
      break;
    case "FLS":
      add({ calories: -20, fibers: 1 });
      break;
    default:
      break;
  }

  if (text.includes("poisson") || text.includes("saumon") || text.includes("colin") || text.includes("lieu")) {
    add({ calories: -40, proteins: 6, salt: -0.1 });
  }
  if (text.includes("riz") || text.includes("pates") || text.includes("pâtes") || text.includes("gratin")) {
    add({ calories: 70, carbs: 12, fibers: -1 });
  }
  if (text.includes("salade") || text.includes("legume") || text.includes("légume") || text.includes("soupe")) {
    add({ calories: -30, fibers: 2 });
  }
  if (text.includes("frites") || text.includes("beurre") || text.includes("creme") || text.includes("crème")) {
    add({ calories: 110, salt: 0.2 });
  }
  if (menu.dessert) {
    add({ calories: 85, carbs: 14 });
  }
  if (menu.entree) {
    add({ calories: 40, fibers: 1 });
  }

  const tags = [];
  if (proteins >= 30) tags.push("Riche en proteines");
  if (fibers >= 8) tags.push("Source de fibres");
  if (salt <= 1.9) tags.push("Sel maitrise");
  if (calories <= 650) tags.push("Equilibre");

  return {
    calories: Math.round(calories),
    proteins: Math.round(proteins),
    carbs: Math.round(carbs),
    fibers: Math.round(fibers),
    salt: Number(salt.toFixed(1)),
    tags: tags.slice(0, 3),
  };
}

function deriveAvailability(menu?: Menu): AvailabilityInfo {
  if (!menu) {
    return {
      percentage: 0,
      label: "Aucun menu saisi",
      toneClassName: "bg-slate-500/10 text-slate-600",
      detail: "Le service du jour n'a pas encore ete publie pour ce secteur.",
    };
  }

  if (menu.predicted_participation === null || menu.predicted_waste === null) {
    return {
      percentage: 74,
      label: "Service prepare",
      toneClassName: "bg-sky-500/10 text-sky-700",
      detail: "Disponibilite estimee a partir du menu en attendant la prediction.",
    };
  }

  const percentage = Math.max(
    18,
    Math.min(98, Math.round(100 - menu.predicted_participation * 55 - menu.predicted_waste * 25)),
  );

  if (percentage >= 70) {
    return {
      percentage,
      label: "Disponible",
      toneClassName: "bg-emerald-500/10 text-emerald-700",
      detail: "Flux attendu fluide, marge confortable pour le service.",
    };
  }

  if (percentage >= 45) {
    return {
      percentage,
      label: "Tension moderee",
      toneClassName: "bg-amber-500/10 text-amber-700",
      detail: "Affluence attendue plus forte, surveiller le stock en ligne.",
    };
  }

  return {
    percentage,
    label: "Forte demande",
    toneClassName: "bg-rose-500/10 text-rose-700",
    detail: "Risque de rupture plus eleve si l'affluence depasse la prevision.",
  };
}

function WeatherMetric({
  icon,
  value,
  label,
}: {
  icon: ReactNode;
  value: string;
  label: string;
}) {
  return (
    <div className="rounded-xl border border-border/70 bg-background/70 p-3">
      <div className="mb-2 flex items-center gap-2 text-muted-foreground">
        {icon}
        <span className="text-xs uppercase tracking-wide">{label}</span>
      </div>
      <p className="text-lg font-semibold text-foreground">{value}</p>
    </div>
  );
}

function NutritionStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-lg bg-muted/60 px-3 py-2">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-base font-semibold text-foreground">{value}</p>
    </div>
  );
}

export default function DisplayPage() {
  const [now, setNow] = useState(new Date());
  const [menus, setMenus] = useState<Menu[]>([]);
  const [weeklyWeather, setWeeklyWeather] = useState<WeeklyWeatherItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [manualRefreshToken, setManualRefreshToken] = useState(0);

  const todayKey = format(now, "yyyy-MM-dd");
  const today = useMemo(() => new Date(`${todayKey}T00:00:00`), [todayKey]);
  const todayIso = isoDate(today);
  const weekStart = useMemo(() => startOfWeek(today, { weekStartsOn: 1 }), [today]);
  const weekMenuDays = useMemo(
    () => Array.from({ length: 5 }, (_, index) => addDays(weekStart, index)),
    [weekStart],
  );
  const weatherDays = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(today, index)),
    [today],
  );

  useEffect(() => {
    const clockId = window.setInterval(() => setNow(new Date()), 1_000);
    return () => window.clearInterval(clockId);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadScreen = async (isBackgroundRefresh: boolean) => {
      if (isBackgroundRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const [menuResponse, weatherResponses] = await Promise.all([
          listMenusApi(isoDate(weekStart), isoDate(addDays(weekStart, 4))),
          Promise.all(
            weatherDays.map(async (date) => {
              const dateValue = isoDate(date);
              try {
                const data = await fetchWeatherForDate(dateValue);
                return {
                  date: dateValue,
                  label: format(date, "EEEE d MMMM", { locale: fr }),
                  shortLabel: format(date, "EEE d", { locale: fr }),
                  data,
                  fallback: false,
                };
              } catch {
                return {
                  date: dateValue,
                  label: format(date, "EEEE d MMMM", { locale: fr }),
                  shortLabel: format(date, "EEE d", { locale: fr }),
                  data: WEATHER_DEFAULTS,
                  fallback: true,
                };
              }
            }),
          ),
        ]);

        if (cancelled) return;

        setMenus(menuResponse.items);
        setWeeklyWeather(weatherResponses);
        setLoadError(null);
        setLastUpdated(new Date());
      } catch (error) {
        if (cancelled) return;
        setLoadError(error instanceof Error ? error.message : "Impossible de charger l'ecran cantine.");
      } finally {
        if (cancelled) return;
        setLoading(false);
        setRefreshing(false);
      }
    };

    void loadScreen(false);
    const refreshId = window.setInterval(() => {
      void loadScreen(true);
    }, 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(refreshId);
    };
  }, [manualRefreshToken, weekStart, weatherDays]);

  const todayWeather = weeklyWeather.find((item) => item.date === todayIso)?.data ?? WEATHER_DEFAULTS;
  const todayWeatherFallback = weeklyWeather.find((item) => item.date === todayIso)?.fallback ?? false;
  const todayMenus = SECTEURS.map((secteur) => menus.find((menu) => menu.date === todayIso && menu.secteur === secteur));
  const menusPublished = todayMenus.filter(Boolean).length;

  const nextServiceDay =
    weekMenuDays.find((date) => menus.some((menu) => menu.date === isoDate(date))) ?? weekMenuDays[0];

  return (
    <>
      <Topbar title="Ecran cantine" breadcrumb={[{ label: "Dashboard", href: "/" }]} />
      <main className="min-w-0 space-y-6 p-6">
        <Card className="border border-border/80 bg-gradient-to-br from-emerald-500/[0.08] via-background to-sky-500/[0.07] shadow-sm">
          <CardContent className="p-6">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="space-y-3">
                <Badge className="bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/10">
                  Affichage temps reel
                </Badge>
                <div>
                  <h2 className="text-2xl font-semibold text-foreground">
                    Service du {format(now, "EEEE d MMMM yyyy", { locale: fr })}
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                    Menus du jour, disponibilites estimees, nutrition et meteo de la semaine
                    sont rafraichis automatiquement pour l&apos;ecran de la cantine.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="rounded-2xl border border-border/80 bg-background/80 px-4 py-3 text-right">
                  <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">Heure locale</p>
                  <p className="mt-1 text-3xl font-semibold text-foreground">
                    {format(now, "HH:mm:ss")}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setManualRefreshToken((value) => value + 1)}
                  className="gap-2"
                >
                  {refreshing ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
                  Actualiser
                </Button>
              </div>
            </div>

            <div className="mt-5 grid gap-3 md:grid-cols-3">
              <div className="rounded-2xl border border-border/70 bg-background/75 p-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <UtensilsCrossed className="size-4" />
                  Menus publies aujourd&apos;hui
                </div>
                <p className="mt-3 text-3xl font-semibold text-foreground">{menusPublished}/3</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {menusPublished === 3 ? "Tous les secteurs sont affiches." : "Des secteurs restent a completer."}
                </p>
              </div>
              <div className="rounded-2xl border border-border/70 bg-background/75 p-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CloudSun className="size-4" />
                  Meteo du jour
                </div>
                <p className="mt-3 text-3xl font-semibold text-foreground">{Math.round(todayWeather.temperature)}°C</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {todayWeatherFallback ? "Valeurs de secours affichees." : "Conditions du site mises a jour automatiquement."}
                </p>
              </div>
              <div className="rounded-2xl border border-border/70 bg-background/75 p-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Activity className="size-4" />
                  Derniere synchro
                </div>
                <p className="mt-3 text-3xl font-semibold text-foreground">
                  {lastUpdated ? format(lastUpdated, "HH:mm:ss") : "--:--:--"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Rafraichissement automatique toutes les 60 secondes.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {loadError && (
          <Card className="border border-rose-200 bg-rose-50 text-rose-900">
            <CardContent className="p-4 text-sm">
              {loadError}
            </CardContent>
          </Card>
        )}

        <section className="grid gap-6 xl:grid-cols-[1.45fr_1fr]">
          <Card className="border border-border/80 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ChefHat className="size-5 text-primary" />
                Menus du jour par secteur
              </CardTitle>
              <CardDescription>
                Disponibilite estimee et profil nutritionnel du service en cours.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  Chargement de l&apos;ecran cantine...
                </div>
              ) : (
                <div className="grid gap-4 lg:grid-cols-3">
                  {SECTEURS.map((secteur) => {
                    const menu = todayMenus[secteur - 1];
                    const availability = deriveAvailability(menu);
                    const nutrition = menu ? inferNutrition(menu) : null;

                    return (
                      <div
                        key={secteur}
                        className="rounded-2xl border border-border/70 bg-muted/20 p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                              Secteur {secteur}
                            </p>
                            <h3 className="mt-2 text-lg font-semibold text-foreground">
                              {menu?.nom_plat ?? "Menu en attente"}
                            </h3>
                          </div>
                          <Badge className={availability.toneClassName}>
                            {availability.label}
                          </Badge>
                        </div>

                        <div className="mt-4 space-y-2 text-sm text-muted-foreground">
                          <p><span className="font-medium text-foreground">Entree:</span> {menu?.entree ?? "Non renseignee"}</p>
                          <p><span className="font-medium text-foreground">Dessert:</span> {menu?.dessert ?? "Non renseigne"}</p>
                          <p><span className="font-medium text-foreground">Code plat:</span> {menu?.code_plat ?? "--"}</p>
                        </div>

                        <div className="mt-4">
                          <div className="mb-2 flex items-center justify-between text-sm">
                            <span className="text-muted-foreground">Disponibilite estimee</span>
                            <span className="font-semibold text-foreground">{availability.percentage}%</span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-muted">
                            <div
                              className={`h-full rounded-full ${
                                availability.percentage >= 70
                                  ? "bg-emerald-500"
                                  : availability.percentage >= 45
                                    ? "bg-amber-500"
                                    : "bg-rose-500"
                              }`}
                              style={{ width: `${availability.percentage}%` }}
                            />
                          </div>
                          <p className="mt-2 text-xs text-muted-foreground">{availability.detail}</p>
                        </div>

                        <div className="mt-4 space-y-3">
                          <div className="grid grid-cols-2 gap-2">
                            <NutritionStat value={nutrition ? `${nutrition.calories} kcal` : "--"} label="Energie" />
                            <NutritionStat value={nutrition ? `${nutrition.proteins} g` : "--"} label="Proteines" />
                            <NutritionStat value={nutrition ? `${nutrition.carbs} g` : "--"} label="Glucides" />
                            <NutritionStat value={nutrition ? `${nutrition.fibers} g` : "--"} label="Fibres" />
                          </div>
                          <div className="rounded-xl border border-border/70 bg-background/70 p-3">
                            <div className="mb-2 flex items-center justify-between text-sm">
                              <span className="text-muted-foreground">Sel estime</span>
                              <span className="font-semibold text-foreground">
                                {nutrition ? `${nutrition.salt} g` : "--"}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {(nutrition?.tags.length ? nutrition.tags : ["Nutrition a calculer"]).map((tag) => (
                                <Badge key={tag} variant="outline">{tag}</Badge>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border border-border/80 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CloudSun className="size-5 text-primary" />
                Conditions du jour
              </CardTitle>
              <CardDescription>
                Meteo live du site et indicateurs utiles pour l&apos;ecran public.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-2xl border border-border/70 bg-gradient-to-br from-sky-500/10 to-emerald-500/10 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Aujourd&apos;hui</p>
                <p className="mt-2 text-4xl font-semibold text-foreground">
                  {Math.round(todayWeather.temperature)}°C
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {todayWeatherFallback ? "Source meteo indisponible, valeurs de secours affichees." : "Mise a jour automatique en continu."}
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <WeatherMetric
                  icon={<Thermometer className="size-4" />}
                  value={`${Math.round(todayWeather.temperature)}°C`}
                  label="Temperature"
                />
                <WeatherMetric
                  icon={<Droplets className="size-4" />}
                  value={`${Math.round(todayWeather.humidite)}%`}
                  label="Humidite"
                />
                <WeatherMetric
                  icon={<Wind className="size-4" />}
                  value={`${Math.round(todayWeather.vent)} km/h`}
                  label="Vent"
                />
              </div>

              <div className="rounded-2xl border border-border/70 bg-muted/25 p-4">
                <p className="text-sm font-medium text-foreground">Prochain service visible</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Planning hebdo centre sur{" "}
                  <span className="font-medium text-foreground">
                    {format(nextServiceDay, "EEEE d MMMM", { locale: fr })}
                  </span>
                  .
                </p>
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.1fr_1.2fr]">
          <Card className="border border-border/80 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarDays className="size-5 text-primary" />
                Meteo sur 7 jours
              </CardTitle>
              <CardDescription>
                Tendance de la semaine pour anticiper la frequentation de la cantine.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3">
                {weeklyWeather.map((item) => (
                  <div
                    key={item.date}
                    className="grid grid-cols-[96px_1fr_auto_auto_auto] items-center gap-3 rounded-xl border border-border/70 bg-background/70 px-3 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium capitalize text-foreground">{item.shortLabel}</p>
                      <p className="text-xs text-muted-foreground">{item.date}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate capitalize text-muted-foreground">{item.label}</p>
                    </div>
                    <div className="text-right font-semibold text-foreground">{Math.round(item.data.temperature)}°C</div>
                    <div className="text-right text-muted-foreground">{Math.round(item.data.humidite)}%</div>
                    <div className="text-right text-muted-foreground">{Math.round(item.data.vent)} km/h</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="border border-border/80 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UtensilsCrossed className="size-5 text-primary" />
                Planning menus de la semaine
              </CardTitle>
              <CardDescription>
                Vue continue des menus publies du lundi au vendredi.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4">
                {weekMenuDays.map((day) => {
                  const dateKey = isoDate(day);
                  const dayMenus = menus.filter((menu) => menu.date === dateKey).sort((a, b) => a.secteur - b.secteur);

                  return (
                    <div key={dateKey} className="rounded-2xl border border-border/70 bg-background/70 p-4">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold capitalize text-foreground">
                            {format(day, "EEEE d MMMM", { locale: fr })}
                          </p>
                          <p className="text-xs text-muted-foreground">{dateKey}</p>
                        </div>
                        <Badge variant="outline">{dayMenus.length}/3 secteurs</Badge>
                      </div>

                      {dayMenus.length > 0 ? (
                        <div className="grid gap-3 md:grid-cols-3">
                          {dayMenus.map((menu) => (
                            <div key={menu.ulid} className="rounded-xl bg-muted/55 p-3">
                              <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                                Secteur {menu.secteur}
                              </p>
                              <p className="mt-2 font-semibold text-foreground">{menu.nom_plat}</p>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {menu.entree ?? "Sans entree"} · {menu.dessert ?? "Sans dessert"}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          Aucun menu publie pour cette journee.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </section>
      </main>
    </>
  );
}

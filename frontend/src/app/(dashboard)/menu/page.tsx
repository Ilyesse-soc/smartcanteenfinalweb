"use client";

import { useCallback, useEffect, useState } from "react";
import { Topbar } from "@/components/topbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Cloud,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { addDays, format, startOfWeek } from "date-fns";
import { fr } from "date-fns/locale/fr";

import {
  listMenusApi,
  createMenuApi,
  updateMenuApi,
  deleteMenuApi,
  recalculatePredictionApi,
} from "@/lib/api/menus";
import { useHasRole } from "@/lib/auth/hooks";
import type { Menu, MenuCreateRequest, MenuUpdateRequest } from "@/types";

// ─── Constants ────────────────────────────────────────────────────────────────

const CODE_PLAT_OPTIONS = [
  { value: "VBF", label: "VBF — Viande bovine française" },
  { value: "VPF", label: "VPF — Viande de porc française" },
  { value: "PLC", label: "PLC — Poulet label" },
  { value: "AB", label: "AB — Agriculture biologique" },
  { value: "EBR", label: "EBR — Élevage biologique" },
  { value: "BBC", label: "BBC — Bœuf bio certifié" },
  { value: "FLS", label: "FLS — Filière locale saisonnière" },
  { value: "INCONNU", label: "Autre / inconnu" },
];

const SECTEURS = [1, 2, 3] as const;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

// ─── PredictionBadge ──────────────────────────────────────────────────────────

function PredictionBadge({
  menu,
  canWrite,
  recalculating,
  onRecalculate,
}: {
  menu: Menu;
  canWrite: boolean;
  recalculating: boolean;
  onRecalculate: (m: Menu) => void;
}) {
  const noPrediction = menu.predicted_participation === null && menu.predicted_waste === null;

  if (menu.predicted_error || (noPrediction && canWrite)) {
    return (
      <div className="flex items-center gap-1.5 flex-wrap mt-1">
        {menu.predicted_error && (
          <Badge variant="outline" className="text-amber-700 border-amber-300 bg-amber-50 text-[10px]">
            Prédiction indisponible
          </Badge>
        )}
        {canWrite && (
          <button
            type="button"
            disabled={recalculating}
            onClick={(e) => { e.stopPropagation(); onRecalculate(menu); }}
            className="inline-flex items-center gap-1 text-[10px] text-amber-700 hover:text-amber-900 border border-amber-300 rounded px-1.5 py-0.5 bg-amber-50 hover:bg-amber-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RefreshCw size={10} className={recalculating ? "animate-spin" : ""} />
            {recalculating ? "En cours…" : menu.predicted_error ? "Recalculer" : "Calculer"}
          </button>
        )}
      </div>
    );
  }

  if (menu.predicted_participation !== null && menu.predicted_waste !== null) {
    const part = Math.round(menu.predicted_participation * 100);
    const waste = Math.round(menu.predicted_waste * 100);
    return (
      <div className="flex items-center gap-1 mt-1 text-[10px] text-muted-foreground">
        <Cloud size={10} />
        <span>{part}% part. · {waste}% gaspillage</span>
      </div>
    );
  }

  return null;
}

// ─── MenuCard ─────────────────────────────────────────────────────────────────

function MenuCard({
  menu,
  canWrite,
  recalculating,
  deleting,
  onEdit,
  onDelete,
  onRecalculate,
}: {
  menu: Menu;
  canWrite: boolean;
  recalculating: boolean;
  deleting: boolean;
  onEdit: (m: Menu) => void;
  onDelete: (m: Menu) => void;
  onRecalculate: (m: Menu) => void;
}) {
  return (
    <div className="group relative rounded-lg border border-border bg-card p-3 h-full min-h-[80px] text-sm">
      {/* Action buttons on hover */}
      {canWrite && (
        <div className="absolute top-1.5 right-1.5 hidden group-hover:flex gap-1">
          <button
            type="button"
            onClick={() => onEdit(menu)}
            className="w-6 h-6 flex items-center justify-center rounded border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            aria-label="Modifier"
          >
            <Pencil size={11} />
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => onDelete(menu)}
            className="w-6 h-6 flex items-center justify-center rounded border border-border bg-background text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            aria-label="Supprimer"
          >
            {deleting ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />}
          </button>
        </div>
      )}

      <div className="space-y-0.5 pr-10">
        {menu.entree && (
          <p className="text-[10px] text-muted-foreground truncate">{menu.entree}</p>
        )}
        <p className="font-semibold text-[12px] leading-snug">{menu.nom_plat}</p>
        {menu.dessert && (
          <p className="text-[10px] text-muted-foreground truncate">{menu.dessert}</p>
        )}
        {menu.planned_servings !== null && (
          <p className="text-[10px] text-muted-foreground">{menu.planned_servings} portions prévues</p>
        )}
      </div>

      <PredictionBadge menu={menu} canWrite={canWrite} recalculating={recalculating} onRecalculate={onRecalculate} />
    </div>
  );
}

// ─── EmptyCell ────────────────────────────────────────────────────────────────

function EmptyCell({ canWrite, onClick }: { canWrite: boolean; onClick: () => void }) {
  if (canWrite) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full h-full min-h-[80px] rounded-lg border-2 border-dashed border-border flex items-center justify-center text-muted-foreground hover:border-primary hover:text-primary hover:bg-primary/5 transition-colors"
        aria-label="Ajouter un menu"
      >
        <Plus size={16} />
      </button>
    );
  }

  return (
    <div className="w-full min-h-[80px] rounded-lg border-2 border-dashed border-border/40" />
  );
}

// ─── MenuFormDialog ───────────────────────────────────────────────────────────

interface MenuFormState {
  code_plat: string;
  nom_plat: string;
  entree: string;
  dessert: string;
  planned_servings: string;
  is_ferie: boolean;
  is_vacances: boolean;
}

function MenuFormDialog({
  open,
  onClose,
  onSaved,
  prefillDate,
  prefillSecteur,
  editMenu,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (menu: Menu) => void;
  prefillDate?: string;
  prefillSecteur?: 1 | 2 | 3;
  editMenu?: Menu;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState<MenuFormState>({
    code_plat: "VBF",
    nom_plat: "",
    entree: "",
    dessert: "",
    planned_servings: "",
    is_ferie: false,
    is_vacances: false,
  });

  // Dismiss on Escape key
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onClose]);

  // Reset form when dialog opens
  useEffect(() => {
    if (!open) return;
    if (editMenu) {
      setForm({
        code_plat: editMenu.code_plat,
        nom_plat: editMenu.nom_plat,
        entree: editMenu.entree ?? "",
        dessert: editMenu.dessert ?? "",
        planned_servings: editMenu.planned_servings !== null ? String(editMenu.planned_servings) : "",
        is_ferie: editMenu.is_ferie,
        is_vacances: editMenu.is_vacances,
      });
    } else {
      setForm({
        code_plat: "VBF",
        nom_plat: "",
        entree: "",
        dessert: "",
        planned_servings: "",
        is_ferie: false,
        is_vacances: false,
      });
    }
  }, [open, editMenu]);

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!form.nom_plat.trim()) {
      toast.error("Le nom du plat est requis.");
      return;
    }
    const plannedServingsValue = form.planned_servings.trim();
    const parsedPlannedServings =
      plannedServingsValue === "" ? null : Number.parseInt(plannedServingsValue, 10);
    if (
      plannedServingsValue !== ""
      && (
        parsedPlannedServings === null
        || Number.isNaN(parsedPlannedServings)
        || parsedPlannedServings < 0
      )
    ) {
      toast.error("Le nombre de portions prévues doit être un entier positif.");
      return;
    }
    const plannedServings = parsedPlannedServings;
    setSubmitting(true);
    try {
      let saved: Menu;
      if (editMenu) {
        const patch: MenuUpdateRequest = {
          code_plat: form.code_plat,
          nom_plat: form.nom_plat,
          entree: form.entree || null,
          dessert: form.dessert || null,
          planned_servings: plannedServings,
          is_ferie: form.is_ferie,
          is_vacances: form.is_vacances,
        };
        saved = await updateMenuApi(editMenu.ulid, patch);
        toast.success("Menu mis à jour.");
      } else {
        const payload: MenuCreateRequest = {
          date: prefillDate ?? isoDate(new Date()),
          secteur: prefillSecteur ?? 1,
          code_plat: form.code_plat,
          nom_plat: form.nom_plat,
          entree: form.entree || undefined,
          dessert: form.dessert || undefined,
          planned_servings: plannedServings ?? undefined,
          is_ferie: form.is_ferie,
          is_vacances: form.is_vacances,
        };
        saved = await createMenuApi(payload);
        toast.success("Menu créé avec prédiction.");
      }
      onSaved(saved);
      onClose();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Une erreur est survenue.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  const title = editMenu ? "Modifier le menu" : "Nouveau menu";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        aria-hidden
        onClick={onClose}
      />

      {/* Dialog panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="menu-dialog-title"
        className="relative w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl p-6"
      >
        <div className="mb-5">
          <h2 id="menu-dialog-title" className="font-bold text-lg text-foreground">
            {title}
          </h2>
          {!editMenu && prefillDate && prefillSecteur && (
            <p className="text-sm text-muted-foreground mt-1">
              {prefillDate} — Secteur {prefillSecteur}
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Code plat */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="menu-code-plat">
              Code plat
            </label>
            <select
              id="menu-code-plat"
              autoFocus
              value={form.code_plat}
              onChange={(e) => setForm((f) => ({ ...f, code_plat: e.target.value }))}
              className="w-full h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {CODE_PLAT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Nom du plat */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="menu-nom-plat">
              Nom du plat <span className="text-destructive">*</span>
            </label>
            <Input
              id="menu-nom-plat"
              placeholder="ex : Saumon grillé, riz pilaf"
              value={form.nom_plat}
              onChange={(e) => setForm((f) => ({ ...f, nom_plat: e.target.value }))}
              required
            />
          </div>

          {/* Entrée */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="menu-entree">
              Entrée <span className="text-muted-foreground text-xs">(optionnel)</span>
            </label>
            <Input
              id="menu-entree"
              placeholder="ex : Velouté de courgettes"
              value={form.entree}
              onChange={(e) => setForm((f) => ({ ...f, entree: e.target.value }))}
            />
          </div>

          {/* Dessert */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="menu-dessert">
              Dessert <span className="text-muted-foreground text-xs">(optionnel)</span>
            </label>
            <Input
              id="menu-dessert"
              placeholder="ex : Fondant au chocolat"
              value={form.dessert}
              onChange={(e) => setForm((f) => ({ ...f, dessert: e.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="menu-planned-servings">
              Portions prévues <span className="text-muted-foreground text-xs">(optionnel)</span>
            </label>
            <Input
              id="menu-planned-servings"
              type="number"
              min={0}
              step={1}
              placeholder="ex : 120"
              value={form.planned_servings}
              onChange={(e) => setForm((f) => ({ ...f, planned_servings: e.target.value }))}
            />
          </div>

          {/* Checkboxes */}
          <div className="flex gap-6">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_ferie}
                onChange={(e) => setForm((f) => ({ ...f, is_ferie: e.target.checked }))}
                className="w-4 h-4 rounded border-input"
              />
              Jour férié
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_vacances}
                onChange={(e) => setForm((f) => ({ ...f, is_vacances: e.target.checked }))}
                className="w-4 h-4 rounded border-input"
              />
              Vacances scolaires
            </label>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
              Annuler
            </Button>
            <Button type="submit" disabled={submitting} className="gap-2">
              {submitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  Prédiction en cours…
                </>
              ) : editMenu ? (
                "Mettre à jour"
              ) : (
                "Créer"
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── MenuPage (main) ──────────────────────────────────────────────────────────

export default function MenuPage() {
  const canWrite = useHasRole("admin", "predictor");

  const [weekStart, setWeekStart] = useState<Date>(() =>
    startOfWeek(new Date(), { weekStartsOn: 1 })
  );
  const [menus, setMenus] = useState<Menu[]>([]);
  const [loading, setLoading] = useState(false);

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [prefillDate, setPrefillDate] = useState<string | undefined>();
  const [prefillSecteur, setPrefillSecteur] = useState<1 | 2 | 3 | undefined>();
  const [editMenu, setEditMenu] = useState<Menu | undefined>();

  // In-flight guards (ulid of the menu currently being deleted/recalculated)
  const [deletingUlid, setDeletingUlid] = useState<string | null>(null);
  const [recalculatingUlid, setRecalculatingUlid] = useState<string | null>(null);

  // Compute week days (Mon–Fri)
  const weekDays = Array.from({ length: 5 }, (_, i) => addDays(weekStart, i));

  // Fetch menus for the current week
  const fetchMenus = useCallback(async (monday: Date) => {
    setLoading(true);
    const from = isoDate(monday);
    const to = isoDate(addDays(monday, 4));
    try {
      const res = await listMenusApi(from, to);
      setMenus(res.items);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Impossible de charger les menus.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchMenus(weekStart);
  }, [weekStart, fetchMenus]);

  // Week navigation
  const goToPrevWeek = () => setWeekStart((d) => addDays(d, -7));
  const goToNextWeek = () => setWeekStart((d) => addDays(d, 7));
  const goToCurrentWeek = () =>
    setWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }));

  // Week label
  const monday = weekDays[0];
  const friday = weekDays[4];
  const weekLabel = `Semaine du ${format(monday, "d MMM", { locale: fr })} – ${format(friday, "d MMM yyyy", { locale: fr })}`;

  // Find menu for a given day + secteur
  const findMenu = (day: Date, secteur: 1 | 2 | 3): Menu | undefined =>
    menus.find((m) => m.date === isoDate(day) && m.secteur === secteur);

  // Upsert a menu into the local state
  const upsertMenu = (saved: Menu) => {
    setMenus((prev) => {
      const idx = prev.findIndex((m) => m.ulid === saved.ulid);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [...prev, saved];
    });
  };

  // Handlers
  const handleSaved = (menu: Menu) => {
    upsertMenu(menu);
  };

  const handleDelete = async (menu: Menu) => {
    if (deletingUlid === menu.ulid) return;
    setDeletingUlid(menu.ulid);
    try {
      await deleteMenuApi(menu.ulid);
      setMenus((prev) => prev.filter((m) => m.ulid !== menu.ulid));
      toast.success("Menu supprimé.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de la suppression.");
    } finally {
      setDeletingUlid(null);
    }
  };

  const handleRecalculate = async (menu: Menu) => {
    if (recalculatingUlid === menu.ulid) return;
    setRecalculatingUlid(menu.ulid);
    try {
      const updated = await recalculatePredictionApi(menu.ulid);
      upsertMenu(updated);
      toast.success("Prédiction recalculée.");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erreur lors du recalcul de la prédiction.");
    } finally {
      setRecalculatingUlid(null);
    }
  };

  const openCreate = (date: string, secteur: 1 | 2 | 3) => {
    setPrefillDate(date);
    setPrefillSecteur(secteur);
    setEditMenu(undefined);
    setDialogOpen(true);
  };

  const openEdit = (menu: Menu) => {
    setPrefillDate(undefined);
    setPrefillSecteur(undefined);
    setEditMenu(menu);
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setEditMenu(undefined);
    setPrefillDate(undefined);
    setPrefillSecteur(undefined);
  };

  const noMenus = !loading && menus.length === 0;

  return (
    <>
      <Topbar title="Menus de la semaine" breadcrumb={[{ label: "Dashboard", href: "/" }]} />
      <main className="p-6 space-y-6 min-w-0">

        {/* Week navigation header */}
        <div className="flex items-center gap-3 flex-wrap">
          <Button variant="outline" size="icon" onClick={goToPrevWeek} aria-label="Semaine précédente">
            <ChevronLeft size={16} />
          </Button>

          <span className="font-semibold text-foreground text-sm min-w-[220px] text-center">
            {weekLabel}
          </span>

          <Button variant="outline" size="icon" onClick={goToNextWeek} aria-label="Semaine suivante">
            <ChevronRight size={16} />
          </Button>

          <Button variant="outline" size="sm" onClick={goToCurrentWeek}>
            Aujourd&apos;hui
          </Button>

          {loading && (
            <Loader2 size={16} className="animate-spin text-muted-foreground" />
          )}
        </div>

        {/* Empty state */}
        {noMenus && (
          <p className="text-sm text-muted-foreground italic">
            Aucun menu cette semaine — commencez par cliquer sur + dans une case.
          </p>
        )}

        {/* Grid: 5 days × 3 secteurs */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-separate border-spacing-0">
            <thead>
              <tr>
                {/* Row header column */}
                <th className="w-20 pb-2" />
                {weekDays.map((day) => (
                  <th
                    key={isoDate(day)}
                    className="pb-2 px-2 text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider"
                  >
                    <span className="block">{format(day, "EEE", { locale: fr })}</span>
                    <span className="block text-foreground font-bold text-sm">
                      {format(day, "d MMM", { locale: fr })}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SECTEURS.map((secteur) => (
                <tr key={secteur}>
                  <td className="pr-2 py-1.5 text-xs font-medium text-muted-foreground text-right align-top pt-3">
                    Sect. {secteur}
                  </td>
                  {weekDays.map((day) => {
                    const menu = findMenu(day, secteur);
                    return (
                      <td key={isoDate(day)} className="px-1.5 py-1.5 align-top">
                        {menu ? (
                          <MenuCard
                            menu={menu}
                            canWrite={canWrite}
                            deleting={deletingUlid === menu.ulid}
                            recalculating={recalculatingUlid === menu.ulid}
                            onEdit={openEdit}
                            onDelete={handleDelete}
                            onRecalculate={handleRecalculate}
                          />
                        ) : (
                          <EmptyCell
                            canWrite={canWrite}
                            onClick={() => openCreate(isoDate(day), secteur)}
                          />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>

      {/* Form dialog */}
      <MenuFormDialog
        open={dialogOpen}
        onClose={closeDialog}
        onSaved={handleSaved}
        prefillDate={prefillDate}
        prefillSecteur={prefillSecteur}
        editMenu={editMenu}
      />
    </>
  );
}

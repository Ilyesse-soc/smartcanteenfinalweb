"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Package, Plus, RefreshCw, Save, Settings2, Trash2 } from "lucide-react";
import { Topbar } from "@/components/topbar";
import { showAlertToast } from "@/components/ui/alert-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { extractApiError } from "@/lib/api/client";
import {
  createInventoryProductApi,
  createInventoryRecipeApi,
  deleteInventoryProductApi,
  deleteInventoryRecipeApi,
  listInventoryProductsApi,
  listInventoryRecipesApi,
  listMenuStockPlansApi,
  replaceInventoryRecipeItemsApi,
  updateInventoryProductApi,
  updateInventoryRecipeApi,
  updateMenuStockPlanApi,
} from "@/lib/api/inventory";
import { getStocksSummaryApi } from "@/lib/api/stocks";
import type { InventoryProduct, InventoryRecipe, MenuStockPlan, StocksSummaryResponse } from "@/types";

type ProductFormState = {
  name: string;
  unit: string;
  current_stock: string;
  warning_threshold: string;
  critical_threshold: string;
};

type RecipeDraftItem = {
  product_ulid: string;
  quantity_per_serving: string;
};

type ProductDraft = {
  name: string;
  unit: string;
  current_stock: string;
  warning_threshold: string;
  critical_threshold: string;
};

const EMPTY_PRODUCT_FORM: ProductFormState = {
  name: "",
  unit: "kg",
  current_stock: "",
  warning_threshold: "",
  critical_threshold: "",
};

function tone(status: string) {
  if (status === "critical") return "bg-rose-500/10 text-rose-700 hover:bg-rose-500/10";
  if (status === "warning") return "bg-amber-500/10 text-amber-700 hover:bg-amber-500/10";
  return "bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/10";
}

function statusLabel(status: string) {
  if (status === "critical") return "Critique";
  if (status === "warning") return "Surveiller";
  return "OK";
}

function planTone(plan: MenuStockPlan) {
  if (plan.is_ready) return "bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/10";
  if (plan.recipe_ulid && plan.recipe_items_count === 0) return "bg-amber-500/10 text-amber-700 hover:bg-amber-500/10";
  if (plan.issues.some((issue) => issue.includes("incoherent") || issue.includes("differente"))) {
    return "bg-rose-500/10 text-rose-700 hover:bg-rose-500/10";
  }
  return "bg-slate-500/10 text-slate-700 hover:bg-slate-500/10";
}

function planLabel(plan: MenuStockPlan) {
  if (plan.is_ready) return "Pret";
  if (plan.recipe_ulid && plan.recipe_items_count === 0) return "Recette vide";
  if (plan.issues.some((issue) => issue.includes("incoherent") || issue.includes("differente"))) {
    return "Incoherent";
  }
  return "A completer";
}

export default function StocksPage() {
  const [summary, setSummary] = useState<StocksSummaryResponse | null>(null);
  const [products, setProducts] = useState<InventoryProduct[]>([]);
  const [recipes, setRecipes] = useState<InventoryRecipe[]>([]);
  const [plans, setPlans] = useState<MenuStockPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [productForm, setProductForm] = useState<ProductFormState>(EMPTY_PRODUCT_FORM);
  const [productDrafts, setProductDrafts] = useState<Record<string, ProductDraft>>({});
  const [submittingProduct, setSubmittingProduct] = useState(false);
  const [updatingProductUlid, setUpdatingProductUlid] = useState<string | null>(null);
  const [deletingProductUlid, setDeletingProductUlid] = useState<string | null>(null);

  const [selectedRecipeUlid, setSelectedRecipeUlid] = useState<string>("");
  const [recipeName, setRecipeName] = useState("");
  const [recipeCodePlat, setRecipeCodePlat] = useState("");
  const [recipeDraftItems, setRecipeDraftItems] = useState<RecipeDraftItem[]>([]);
  const [savingRecipe, setSavingRecipe] = useState(false);
  const [deletingRecipeUlid, setDeletingRecipeUlid] = useState<string | null>(null);

  const [savingPlanUlid, setSavingPlanUlid] = useState<string | null>(null);
  const configuredRecipesCount = useMemo(
    () => recipes.filter((recipe) => recipe.items.length > 0).length,
    [recipes],
  );
  const readyPlansCount = useMemo(
    () => plans.filter((plan) => plan.is_ready).length,
    [plans],
  );
  const planIssuesCount = useMemo(
    () => plans.filter((plan) => !plan.is_ready).length,
    [plans],
  );
  const criticalItems = useMemo(
    () => (summary?.items ?? []).filter((item) => item.status === "critical"),
    [summary],
  );

  const selectedRecipe = useMemo(
    () => recipes.find((recipe) => recipe.ulid === selectedRecipeUlid) ?? null,
    [recipes, selectedRecipeUlid],
  );

  const loadAll = async (background = false) => {
    if (background) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const [stocksData, productsData, recipesData, plansData] = await Promise.all([
        getStocksSummaryApi(5),
        listInventoryProductsApi(),
        listInventoryRecipesApi(),
        listMenuStockPlansApi(10),
      ]);

      setSummary(stocksData);
      setProducts(productsData);
      setProductDrafts(
        Object.fromEntries(
          productsData.map((product) => [
            product.ulid,
            {
              name: product.name,
              unit: product.unit,
              current_stock: String(product.current_stock),
              warning_threshold: String(product.warning_threshold),
              critical_threshold: String(product.critical_threshold),
            },
          ]),
        ),
      );
      setRecipes(recipesData);
      setPlans(plansData);
      setError(null);
    } catch (loadError: unknown) {
      setError(extractApiError(loadError).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadAll(false);
    const id = window.setInterval(() => {
      void loadAll(true);
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (criticalItems.length === 0) return;
    const productsLabel = criticalItems.slice(0, 3).map((item) => item.product).join(", ");
    showAlertToast({
      id: "stocks-critical-summary",
      level: "critical",
      title: `${criticalItems.length} stock(s) critique(s) detecte(s)`,
      message: `Le calcul a detecte un risque sur ${productsLabel}${criticalItems.length > 3 ? "..." : ""}. Le stock restant passe sous le seuil critique.`,
      actionLabel: "Verifier les produits concernes, corriger les portions prevues ou reapprovisionner le stock reel.",
      duration: 10000,
    });
  }, [criticalItems]);

  useEffect(() => {
    if (planIssuesCount === 0) return;
    showAlertToast({
      id: "stocks-plan-issues",
      level: "warning",
      title: `${planIssuesCount} plan(s) a completer`,
      message: "Certains menus ont une recette vide, une recette manquante ou des portions non renseignees. Le calcul stock reste partiel tant que ces points ne sont pas corriges.",
      actionLabel: "Associer la bonne recette a chaque menu, ajouter les ingredients exacts et renseigner les portions prevues.",
      duration: 10000,
    });
  }, [planIssuesCount]);

  useEffect(() => {
    if (!selectedRecipe) {
      setRecipeName("");
      setRecipeCodePlat("");
      setRecipeDraftItems([]);
      return;
    }
    setRecipeName(selectedRecipe.name);
    setRecipeCodePlat(selectedRecipe.code_plat ?? "");
    setRecipeDraftItems(
      selectedRecipe.items.map((item) => ({
        product_ulid: item.product_ulid,
        quantity_per_serving: String(item.quantity_per_serving),
      })),
    );
  }, [selectedRecipe]);

  const handleCreateProduct = async () => {
    if (!productForm.name.trim() || !productForm.unit.trim()) {
      showAlertToast({
        level: "warning",
        title: "Produit incomplet",
        message: "Le produit ne peut pas etre enregistre sans nom ni unite.",
        actionLabel: "Renseigner le nom du produit et une unite simple comme kg, L ou u.",
      });
      return;
    }
    const warningThreshold = Number(productForm.warning_threshold || 0);
    const criticalThreshold = Number(productForm.critical_threshold || 0);
    if (criticalThreshold > warningThreshold) {
      showAlertToast({
        level: "warning",
        title: "Seuils incoherents",
        message: "Le seuil critique ne peut pas etre superieur au seuil d'alerte.",
        actionLabel: "Definir un seuil critique plus bas que le seuil d'alerte.",
      });
      return;
    }

    setSubmittingProduct(true);
    try {
      await createInventoryProductApi({
        name: productForm.name.trim(),
        unit: productForm.unit.trim(),
        current_stock: Number(productForm.current_stock || 0),
        warning_threshold: warningThreshold,
        critical_threshold: criticalThreshold,
      });
      setProductForm(EMPTY_PRODUCT_FORM);
      showAlertToast({
        level: "success",
        title: "Produit cree",
        message: "Le produit a ete ajoute au catalogue des stocks.",
        actionLabel: "Verifier maintenant ses seuils et l'utiliser dans une recette si besoin.",
      });
      await loadAll(true);
    } catch (submitError: unknown) {
      showAlertToast({
        level: "critical",
        title: "Creation du produit impossible",
        message: extractApiError(submitError).message,
        actionLabel: "Verifier les champs du produit et corriger les donnees avant de reessayer.",
      });
    } finally {
      setSubmittingProduct(false);
    }
  };

  const handleSaveProduct = async (product: InventoryProduct) => {
    const draft = productDrafts[product.ulid];
    if (!draft || !draft.name.trim() || !draft.unit.trim()) {
      showAlertToast({
        level: "warning",
        title: "Produit incomplet",
        message: "La modification d'un produit exige un nom et une unite valides.",
        actionLabel: "Completer le nom et l'unite avant d'enregistrer.",
      });
      return;
    }

    const currentStock = Number(draft.current_stock);
    const warningThreshold = Number(draft.warning_threshold);
    const criticalThreshold = Number(draft.critical_threshold);

    if (
      !Number.isFinite(currentStock)
      || !Number.isFinite(warningThreshold)
      || !Number.isFinite(criticalThreshold)
      || currentStock < 0
      || warningThreshold < 0
      || criticalThreshold < 0
    ) {
      showAlertToast({
        level: "warning",
        title: "Valeurs invalides",
        message: "Le stock reel et les seuils doivent etre des nombres positifs.",
        actionLabel: "Verifier les trois champs numeriques puis enregistrer a nouveau.",
      });
      return;
    }
    if (criticalThreshold > warningThreshold) {
      showAlertToast({
        level: "warning",
        title: "Seuils incoherents",
        message: "Le seuil critique doit etre inferieur ou egal au seuil d'alerte.",
        actionLabel: "Ajuster les seuils pour refleter un vrai niveau d'urgence.",
      });
      return;
    }

    setUpdatingProductUlid(product.ulid);
    try {
      const updated = await updateInventoryProductApi(product.ulid, {
        name: draft.name.trim(),
        unit: draft.unit.trim(),
        current_stock: currentStock,
        warning_threshold: warningThreshold,
        critical_threshold: criticalThreshold,
      });
      setProducts((prev) => prev.map((item) => (item.ulid === updated.ulid ? updated : item)));
      setProductDrafts((prev) => ({
        ...prev,
        [updated.ulid]: {
          name: updated.name,
          unit: updated.unit,
          current_stock: String(updated.current_stock),
          warning_threshold: String(updated.warning_threshold),
          critical_threshold: String(updated.critical_threshold),
        },
      }));
      await loadAll(true);
      showAlertToast({
        level: "success",
        title: "Produit mis a jour",
        message: "Le produit et ses seuils ont ete enregistres.",
        actionLabel: "Controle maintenant la projection des stocks pour verifier l'impact.",
      });
    } catch (updateError: unknown) {
      showAlertToast({
        level: "critical",
        title: "Modification impossible",
        message: extractApiError(updateError).message,
        actionLabel: "Verifier les donnees du produit puis reessayer.",
      });
    } finally {
      setUpdatingProductUlid(null);
    }
  };

  const handleDeleteProduct = async (product: InventoryProduct) => {
    setDeletingProductUlid(product.ulid);
    try {
      await deleteInventoryProductApi(product.ulid);
      if (selectedRecipe && selectedRecipe.items.some((item) => item.product_ulid === product.ulid)) {
        setRecipeDraftItems((prev) => prev.filter((item) => item.product_ulid !== product.ulid));
      }
      await loadAll(true);
      showAlertToast({
        level: "success",
        title: "Produit supprime",
        message: "Le produit a ete retire du catalogue.",
        actionLabel: "Verifier qu'aucune recette ne depend encore de ce produit.",
      });
    } catch (deleteError: unknown) {
      showAlertToast({
        level: "critical",
        title: "Suppression refusee",
        message: extractApiError(deleteError).message,
        actionLabel: "Retirer d'abord le produit des recettes ou corriger l'usage en base.",
      });
    } finally {
      setDeletingProductUlid(null);
    }
  };

  const handleSaveRecipe = async () => {
    if (!recipeName.trim()) {
      showAlertToast({
        level: "warning",
        title: "Recette incomplete",
        message: "Une recette ne peut pas etre enregistree sans nom.",
        actionLabel: "Renseigner le nom de la recette avant de continuer.",
      });
      return;
    }

    const sanitizedItems = recipeDraftItems
      .filter((item) => item.product_ulid && Number(item.quantity_per_serving) > 0)
      .map((item) => ({
        product_ulid: item.product_ulid,
        quantity_per_serving: Number(item.quantity_per_serving),
      }));

    if (sanitizedItems.length === 0) {
      showAlertToast({
        level: "warning",
        title: "Recette vide",
        message: "La recette n'a aucun ingredient exploitable pour le calcul de stock.",
        actionLabel: "Ajouter au moins un ingredient avec une quantite par portion.",
      });
      return;
    }

    setSavingRecipe(true);
    try {
      if (selectedRecipe) {
        await updateInventoryRecipeApi(selectedRecipe.ulid, {
          name: recipeName.trim(),
          code_plat: recipeCodePlat.trim() || null,
        });
        await replaceInventoryRecipeItemsApi(selectedRecipe.ulid, sanitizedItems);
        showAlertToast({
          level: "success",
          title: "Recette mise a jour",
          message: "Les ingredients et informations de la recette ont ete enregistres.",
          actionLabel: "Associer maintenant cette recette aux bons menus si besoin.",
        });
      } else {
        const created = await createInventoryRecipeApi({
          name: recipeName.trim(),
          code_plat: recipeCodePlat.trim() || null,
          items: sanitizedItems,
        });
        setSelectedRecipeUlid(created.ulid);
        showAlertToast({
          level: "success",
          title: "Recette creee",
          message: "La recette est maintenant disponible pour les menus.",
          actionLabel: "Ajouter des ingredients ou lier la recette a un menu de production.",
        });
      }
      await loadAll(true);
    } catch (saveError: unknown) {
      showAlertToast({
        level: "critical",
        title: "Enregistrement de la recette impossible",
        message: extractApiError(saveError).message,
        actionLabel: "Verifier les ingredients, le code plat et les produits selectionnes.",
      });
    } finally {
      setSavingRecipe(false);
    }
  };

  const handleDeleteRecipe = async () => {
    if (!selectedRecipe) {
      showAlertToast({
        level: "warning",
        title: "Aucune recette selectionnee",
        message: "La suppression ne peut pas etre lancee sans recette active.",
        actionLabel: "Selectionner d'abord une recette dans la liste.",
      });
      return;
    }

    setDeletingRecipeUlid(selectedRecipe.ulid);
    try {
      await deleteInventoryRecipeApi(selectedRecipe.ulid);
      setSelectedRecipeUlid("");
      setRecipeName("");
      setRecipeCodePlat("");
      setRecipeDraftItems([]);
      await loadAll(true);
      showAlertToast({
        level: "success",
        title: "Recette supprimee",
        message: "La recette a ete retiree et detachee des menus qui l'utilisaient.",
        actionLabel: "Verifier les menus concernes pour reassocier une recette correcte.",
      });
    } catch (deleteError: unknown) {
      showAlertToast({
        level: "critical",
        title: "Suppression de la recette impossible",
        message: extractApiError(deleteError).message,
        actionLabel: "Verifier les dependances de la recette puis reessayer.",
      });
    } finally {
      setDeletingRecipeUlid(null);
    }
  };

  const handleSavePlan = async (plan: MenuStockPlan, plannedServings: number | null, recipeUlid: string | null) => {
    if (plannedServings !== null && (!Number.isInteger(plannedServings) || plannedServings < 0)) {
      showAlertToast({
        level: "warning",
        title: "Portions invalides",
        message: "Les portions prevues doivent etre un entier positif.",
        actionLabel: "Saisir une valeur comme 120, 250 ou laisser vide si le menu n'est pas encore planifie.",
      });
      return;
    }
    setSavingPlanUlid(plan.menu_ulid);
    try {
      const updated = await updateMenuStockPlanApi(plan.menu_ulid, {
        planned_servings: plannedServings,
        recipe_ulid: recipeUlid,
      });
      setPlans((prev) => prev.map((item) => (item.menu_ulid === updated.menu_ulid ? updated : item)));
      await loadAll(true);
      showAlertToast({
        level: "success",
        title: "Plan de production mis a jour",
        message: "Le menu a bien ete mis a jour avec sa recette et ses portions prevues.",
        actionLabel: "Verifier le statut du menu et la projection des stocks.",
      });
    } catch (planError: unknown) {
      showAlertToast({
        level: "critical",
        title: "Mise a jour du plan impossible",
        message: extractApiError(planError).message,
        actionLabel: "Associer une recette coherente avec le menu et renseigner des portions valides.",
      });
    } finally {
      setSavingPlanUlid(null);
    }
  };

  return (
    <>
      <Topbar title="Stocks" breadcrumb={[{ label: "Dashboard", href: "/" }]} />
      <main className="min-w-0 space-y-6 p-6">
        <Card className="border border-border/80 shadow-sm">
          <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="rounded-2xl bg-primary/10 p-3 text-primary">
                <Package className="size-6" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-foreground">Stocks 100% data-driven</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Le calcul utilise uniquement les produits, les recettes, les ingredients par portion
                  et les portions prevues en base.
                </p>
              </div>
            </div>
            <Button variant="outline" className="gap-2" onClick={() => void loadAll(true)}>
              {refreshing ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
              Actualiser
            </Button>
          </CardContent>
        </Card>

        {error && (
          <Card className="border-rose-200 bg-rose-50">
            <CardContent className="p-4 text-sm text-rose-900">{error}</CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Produits critiques</CardTitle>
              <CardDescription>Reste estime sous le seuil critique</CardDescription>
            </CardHeader>
            <CardContent>
                <p className="text-3xl font-semibold text-foreground">{summary?.critical_count ?? "--"}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recettes configurees</CardTitle>
              <CardDescription>Recettes avec ingredients en base</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold text-foreground">{configuredRecipesCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Menus planifies</CardTitle>
              <CardDescription>Menus avec portions prevues</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold text-foreground">{readyPlansCount}</p>
            </CardContent>
          </Card>
        </div>

        {planIssuesCount > 0 && (
          <Card className="border-amber-200 bg-amber-50">
            <CardContent className="p-4 text-sm text-amber-900">
              {planIssuesCount} element(s) a completer ou a corriger avant d&apos;avoir un calcul stock totalement fiable.
            </CardContent>
          </Card>
        )}

        {loading && !summary ? (
          <Card>
            <CardContent className="flex min-h-64 items-center justify-center">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Projection des stocks</CardTitle>
                <CardDescription>Resultat du calcul a partir des menus, recettes et niveaux reels.</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Produit</TableHead>
                      <TableHead>Besoin</TableHead>
                      <TableHead>Stock reel</TableHead>
                      <TableHead>Reste</TableHead>
                      <TableHead>Menus</TableHead>
                      <TableHead>Statut</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(summary?.items ?? []).map((item) => (
                      <TableRow key={item.product}>
                        <TableCell className="font-medium">{item.product}</TableCell>
                        <TableCell>{item.required_quantity} {item.unit}</TableCell>
                        <TableCell>{item.reference_stock} {item.unit}</TableCell>
                        <TableCell>{item.remaining_quantity} {item.unit}</TableCell>
                        <TableCell>{item.source_menu_count}</TableCell>
                        <TableCell>
                          <Badge className={tone(item.status)}>{statusLabel(item.status)}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <section className="grid gap-6 xl:grid-cols-[1fr_1.2fr]">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Plus className="size-5 text-primary" />
                    Produits
                  </CardTitle>
                  <CardDescription>Catalogue des produits et niveaux reels de stock.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-3">
                    <Input
                      placeholder="Nom du produit"
                      value={productForm.name}
                      onChange={(e) => setProductForm((prev) => ({ ...prev, name: e.target.value }))}
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <Input
                        placeholder="Unite (kg, L, u.)"
                        value={productForm.unit}
                        onChange={(e) => setProductForm((prev) => ({ ...prev, unit: e.target.value }))}
                      />
                      <Input
                        placeholder="Stock reel"
                        value={productForm.current_stock}
                        onChange={(e) => setProductForm((prev) => ({ ...prev, current_stock: e.target.value }))}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Input
                        placeholder="Seuil alerte"
                        value={productForm.warning_threshold}
                        onChange={(e) => setProductForm((prev) => ({ ...prev, warning_threshold: e.target.value }))}
                      />
                      <Input
                        placeholder="Seuil critique"
                        value={productForm.critical_threshold}
                        onChange={(e) => setProductForm((prev) => ({ ...prev, critical_threshold: e.target.value }))}
                      />
                    </div>
                    <Button className="gap-2" disabled={submittingProduct} onClick={() => void handleCreateProduct()}>
                      {submittingProduct ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
                      Ajouter le produit
                    </Button>
                  </div>

                  <div className="space-y-3">
                    {products.map((product) => (
                      <div key={product.ulid} className="rounded-xl border border-border/70 bg-background/70 p-3">
                        <div className="grid gap-3">
                          <div className="grid gap-3 md:grid-cols-2">
                            <Input
                              value={productDrafts[product.ulid]?.name ?? product.name}
                              onChange={(e) =>
                                setProductDrafts((prev) => ({
                                  ...prev,
                                  [product.ulid]: {
                                    ...(prev[product.ulid] ?? {
                                      name: product.name,
                                      unit: product.unit,
                                      current_stock: String(product.current_stock),
                                      warning_threshold: String(product.warning_threshold),
                                      critical_threshold: String(product.critical_threshold),
                                    }),
                                    name: e.target.value,
                                  },
                                }))
                              }
                            />
                            <Input
                              value={productDrafts[product.ulid]?.unit ?? product.unit}
                              onChange={(e) =>
                                setProductDrafts((prev) => ({
                                  ...prev,
                                  [product.ulid]: {
                                    ...(prev[product.ulid] ?? {
                                      name: product.name,
                                      unit: product.unit,
                                      current_stock: String(product.current_stock),
                                      warning_threshold: String(product.warning_threshold),
                                      critical_threshold: String(product.critical_threshold),
                                    }),
                                    unit: e.target.value,
                                  },
                                }))
                              }
                            />
                          </div>
                          <div className="grid gap-3 md:grid-cols-3">
                            <Input
                              type="number"
                              step="0.01"
                              value={productDrafts[product.ulid]?.current_stock ?? String(product.current_stock)}
                              onChange={(e) =>
                                setProductDrafts((prev) => ({
                                  ...prev,
                                  [product.ulid]: {
                                    ...(prev[product.ulid] ?? {
                                      name: product.name,
                                      unit: product.unit,
                                      current_stock: String(product.current_stock),
                                      warning_threshold: String(product.warning_threshold),
                                      critical_threshold: String(product.critical_threshold),
                                    }),
                                    current_stock: e.target.value,
                                  },
                                }))
                              }
                            />
                            <Input
                              type="number"
                              step="0.01"
                              value={productDrafts[product.ulid]?.warning_threshold ?? String(product.warning_threshold)}
                              onChange={(e) =>
                                setProductDrafts((prev) => ({
                                  ...prev,
                                  [product.ulid]: {
                                    ...(prev[product.ulid] ?? {
                                      name: product.name,
                                      unit: product.unit,
                                      current_stock: String(product.current_stock),
                                      warning_threshold: String(product.warning_threshold),
                                      critical_threshold: String(product.critical_threshold),
                                    }),
                                    warning_threshold: e.target.value,
                                  },
                                }))
                              }
                            />
                            <Input
                              type="number"
                              step="0.01"
                              value={productDrafts[product.ulid]?.critical_threshold ?? String(product.critical_threshold)}
                              onChange={(e) =>
                                setProductDrafts((prev) => ({
                                  ...prev,
                                  [product.ulid]: {
                                    ...(prev[product.ulid] ?? {
                                      name: product.name,
                                      unit: product.unit,
                                      current_stock: String(product.current_stock),
                                      warning_threshold: String(product.warning_threshold),
                                      critical_threshold: String(product.critical_threshold),
                                    }),
                                    critical_threshold: e.target.value,
                                  },
                                }))
                              }
                            />
                          </div>
                          <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                            <span>
                              Seuils {product.warning_threshold} / {product.critical_threshold} {product.unit}
                            </span>
                            <div className="flex items-center gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                className="gap-2"
                                disabled={updatingProductUlid === product.ulid}
                                onClick={() => void handleSaveProduct(product)}
                              >
                                {updatingProductUlid === product.ulid ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                                Modifier
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                className="gap-2 text-destructive hover:text-destructive"
                                disabled={deletingProductUlid === product.ulid}
                                onClick={() => void handleDeleteProduct(product)}
                              >
                                {deletingProductUlid === product.ulid ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                                Supprimer
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Settings2 className="size-5 text-primary" />
                    Recettes et ingredients
                  </CardTitle>
                  <CardDescription>Chaque recette definit les quantites exactes par portion.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-3 md:grid-cols-[1fr_1fr]">
                    <select
                      className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
                      value={selectedRecipeUlid}
                      onChange={(e) => setSelectedRecipeUlid(e.target.value)}
                    >
                      <option value="">Nouvelle recette</option>
                      {recipes.map((recipe) => (
                        <option key={recipe.ulid} value={recipe.ulid}>
                          {recipe.name}
                        </option>
                      ))}
                    </select>
                    <Input
                      placeholder="Nom de la recette"
                      value={recipeName}
                      onChange={(e) => setRecipeName(e.target.value)}
                    />
                  </div>
                  <Input
                    placeholder="Code plat (optionnel)"
                    value={recipeCodePlat}
                    onChange={(e) => setRecipeCodePlat(e.target.value)}
                  />

                  <div className="space-y-3">
                    {recipeDraftItems.map((item, index) => (
                      <div key={index} className="grid gap-3 md:grid-cols-[1fr_180px_auto]">
                        <select
                          className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
                          value={item.product_ulid}
                          onChange={(e) =>
                            setRecipeDraftItems((prev) =>
                              prev.map((draft, draftIndex) =>
                                draftIndex === index ? { ...draft, product_ulid: e.target.value } : draft,
                              ),
                            )
                          }
                        >
                          <option value="">Choisir un produit</option>
                          {products.map((product) => (
                            <option key={product.ulid} value={product.ulid}>
                              {product.name} ({product.unit})
                            </option>
                          ))}
                        </select>
                        <Input
                          placeholder="Quantite / portion"
                          value={item.quantity_per_serving}
                          onChange={(e) =>
                            setRecipeDraftItems((prev) =>
                              prev.map((draft, draftIndex) =>
                                draftIndex === index ? { ...draft, quantity_per_serving: e.target.value } : draft,
                              ),
                            )
                          }
                        />
                        <Button
                          variant="outline"
                          onClick={() =>
                            setRecipeDraftItems((prev) => prev.filter((_, draftIndex) => draftIndex !== index))
                          }
                        >
                          Supprimer
                        </Button>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      onClick={() =>
                        setRecipeDraftItems((prev) => [...prev, { product_ulid: "", quantity_per_serving: "" }])
                      }
                    >
                      Ajouter un ingredient
                    </Button>
                    <Button className="gap-2" disabled={savingRecipe} onClick={() => void handleSaveRecipe()}>
                      {savingRecipe ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                      {selectedRecipe ? "Modifier la recette" : "Enregistrer la recette"}
                    </Button>
                    {selectedRecipe && (
                      <Button
                        variant="outline"
                        className="gap-2 text-destructive hover:text-destructive"
                        disabled={deletingRecipeUlid === selectedRecipe.ulid}
                        onClick={() => void handleDeleteRecipe()}
                      >
                        {deletingRecipeUlid === selectedRecipe.ulid ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                        Supprimer la recette
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            </section>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Menus et portions prevues</CardTitle>
                <CardDescription>
                  Ces portions pilotent directement le calcul des besoins ingredients.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Secteur</TableHead>
                      <TableHead>Menu</TableHead>
                      <TableHead>Recette</TableHead>
                      <TableHead>Portions prevues</TableHead>
                      <TableHead>Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {plans.map((plan) => (
                      <TableRow key={plan.menu_ulid}>
                        <TableCell>{plan.date}</TableCell>
                        <TableCell>{plan.secteur}</TableCell>
                        <TableCell className="font-medium">{plan.nom_plat}</TableCell>
                        <TableCell>
                          <select
                            className="h-9 min-w-[220px] rounded-lg border border-input bg-background px-3 text-sm"
                            defaultValue={plan.recipe_ulid ?? ""}
                            onChange={(e) => {
                              const recipeUlid = e.target.value || null;
                              const servings = plan.planned_servings;
                              void handleSavePlan(plan, servings, recipeUlid);
                            }}
                          >
                            <option value="">Aucune recette</option>
                            {recipes.map((recipe) => (
                              <option key={recipe.ulid} value={recipe.ulid}>
                                {recipe.name} {recipe.items.length > 0 ? `(${recipe.items.length} ing.)` : "(vide)"}
                              </option>
                            ))}
                          </select>
                        </TableCell>
                        <TableCell>
                          <Input
                            className="w-32"
                            type="number"
                            min="0"
                            defaultValue={plan.planned_servings ?? ""}
                            onBlur={(e) => {
                              const raw = e.target.value.trim();
                              if (raw !== "" && !/^\d+$/.test(raw)) {
                                showAlertToast({
                                  level: "warning",
                                  title: "Portions invalides",
                                  message: "La valeur saisie n'est pas conforme pour un plan de production.",
                                  actionLabel: "Saisir un entier positif ou vider le champ si le menu n'est pas encore planifie.",
                                });
                                e.target.value = plan.planned_servings !== null ? String(plan.planned_servings) : "";
                                return;
                              }
                              const value = raw === "" ? null : Number.parseInt(raw, 10);
                              if (value === plan.planned_servings) return;
                              void handleSavePlan(plan, value, plan.recipe_ulid);
                            }}
                          />
                        </TableCell>
                        <TableCell>
                          {savingPlanUlid === plan.menu_ulid ? (
                            <Loader2 className="size-4 animate-spin text-muted-foreground" />
                          ) : (
                            <div className="space-y-1">
                              <Badge className={planTone(plan)}>{planLabel(plan)}</Badge>
                              {plan.issues.length > 0 && (
                                <p className="max-w-[220px] text-[11px] text-muted-foreground">
                                  {plan.issues.join(" · ")}
                                </p>
                              )}
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </>
  );
}

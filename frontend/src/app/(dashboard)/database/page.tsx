"use client";

import { useState, useRef, useCallback, useMemo, useEffect } from "react";
import { Topbar } from "@/components/topbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Upload, FileUp, FolderOpen, Info, FileSpreadsheet, Rows3,
  Database, X, Brain, Loader2,
  CheckCircle, Check, XCircle, History,
} from "lucide-react";

import {
  parseCantineRows,
  pickDefaultPredictionRow,
  toAiPredictionRequestFromRow,
  tauxParticipationFromRow,
  saveLastCsvImport,
} from "@/lib/csv/cantineCsv";
import { apiClient, extractApiError } from "@/lib/api/client";
import type { AiPredictionRequest } from "@/types";

const importSteps = [
  { p: 30, t: "Insertion…", s: "438 / 1 247 lignes" },
  { p: 70, t: "Mise à jour du modèle…", s: "Ré-entraînement" },
  { p: 100, t: "Terminé", s: "1 247 lignes importées" },
];

type ImportListItem = { id: number; importedAt: string; sourceFileName: string; rowCount: number };

export default function DatabasePage() {
  const [showPreview, setShowPreview] = useState(false);
  const [fileName, setFileName] = useState("");
  const [fileSize, setFileSize] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressText, setProgressText] = useState("");
  const [progressStatus, setProgressStatus] = useState("");
  const [showSuccess, setShowSuccess] = useState(false);
  const [savedInfo, setSavedInfo] = useState<{ id: number; rowCount: number; fileName: string } | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [rowCount, setRowCount] = useState<number | null>(null);
  const [sampleRows, setSampleRows] = useState<Array<{ id: number; date: string; nb: string; plat: string; secteur: string }>>([]);
  const [selectedMeta, setSelectedMeta] = useState<{ date: string | null; cantineId: number | null } | null>(null);
  const [selectedPayloadOk, setSelectedPayloadOk] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyItems, setHistoryItems] = useState<ImportListItem[]>([]);
  const csvTextRef = useRef<string | null>(null);
  const fileNameRef = useRef<string>("");
  const fileRef = useRef<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res = await apiClient.get("/data/csv-imports", { params: { limit: 10 } });
      const data = res.data as { items?: ImportListItem[] };
      setHistoryItems(Array.isArray(data?.items) ? data.items : []);
    } catch (e: unknown) {
      const apiErr = extractApiError(e);
      setHistoryError(apiErr.message || "Impossible de charger l'historique.");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleFile = useCallback((file: File) => {
    setParseError(null);
    setShowSuccess(false);
    setSavedInfo(null);
    setSelectedPayloadOk(false);
    setSelectedMeta(null);
    setRowCount(null);
    setSampleRows([]);

    setFileName(file.name);
    fileNameRef.current = file.name;
    fileRef.current = file;
    const kb = file.size / 1024;
    setFileSize((kb > 1024 ? (kb / 1024).toFixed(1) + " Mo" : kb.toFixed(1) + " Ko") + " · CSV");

    void (async () => {
      try {
        const text = await file.text();
        csvTextRef.current = text;
        const { rows } = parseCantineRows(text);
        setRowCount(rows.length);

        const preview = rows.slice(0, 3).map((r, idx) => ({
          id: idx + 1,
          date: r.date || "—",
          nb: tauxParticipationFromRow(r) ?? "—",
          plat: r.plat || "—",
          secteur: r.secteur || "—",
        }));
        setSampleRows(preview);

        const picked = pickDefaultPredictionRow(rows);
        setSelectedMeta({ date: picked.date, cantineId: picked.cantineId });

        // Valide qu’on peut construire un payload IA
        toAiPredictionRequestFromRow(picked.row);
        setSelectedPayloadOk(true);
        setShowPreview(true);
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : "Impossible de lire ce CSV.";
        setParseError(msg);
        setShowPreview(false);
        csvTextRef.current = null;
      }
    })();
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files.length > 0) handleFile(e.dataTransfer.files[0]);
  }, [handleFile]);

  const canImport = useMemo(() => {
    return Boolean(csvTextRef.current) && selectedPayloadOk && !importing;
  }, [selectedPayloadOk, importing]);

  const simulateImport = useCallback(() => {
    if (!csvTextRef.current) {
      setParseError("Aucun CSV chargé.");
      return;
    }
    if (!selectedPayloadOk) {
      setParseError("CSV valide, mais colonnes requises manquantes pour la prédiction IA.");
      return;
    }

    setImporting(true);
    setProgressPct(0);
    setProgressText("Analyse du fichier…");
    setProgressStatus("Lecture des données");
    let i = 0;
    function nextStep() {
      if (i >= importSteps.length) {
        setTimeout(() => {
          let startedUpload = false;
          try {
            // 1) Enregistrer côté BDD via dashboard-api
            const f = fileRef.current;
            if (!f) throw new Error("Fichier manquant pour l'upload.");

            const form = new FormData();
            form.append("file", f);

            startedUpload = true;
            void (async () => {
              try {
                const res = await apiClient.post("/data/csv-imports", form);
                const data = res.data as {
                  id: number;
                  importedAt: string;
                  sourceFileName: string;
                  rowCount: number;
                  source: { date: string | null; cantineId: number | null };
                  payload: unknown;
                };

                if (!data || !data.payload || typeof data.payload !== "object") {
                  throw new Error("Réponse invalide du backend lors de l'import.");
                }

                // 2) Enregistrer localement (pour /predictions)
                saveLastCsvImport({
                  version: 1,
                  importedAt: data.importedAt,
                  sourceFileName: data.sourceFileName,
                  source: { date: data.source?.date ?? null, cantineId: data.source?.cantineId ?? null },
                  payload: data.payload as AiPredictionRequest,
                });

                setSavedInfo({ id: data.id, rowCount: data.rowCount, fileName: data.sourceFileName });

                setShowSuccess(true);
                setShowPreview(false);
                setParseError(null);

                void loadHistory();
              } catch (e: unknown) {
                const apiErr = extractApiError(e);
                setParseError(apiErr.message || "Import impossible.");
                setShowSuccess(false);
              } finally {
                setImporting(false);
              }
            })();
          } catch (e: unknown) {
            const msg = e instanceof Error ? e.message : "Import impossible.";
            setParseError(msg);
            setShowSuccess(false);
          } finally {
            // Si on a échoué avant de lancer l'upload async
            if (!startedUpload) setImporting(false);
          }
        }, 500);
        return;
      }
      const step = importSteps[i];
      setProgressPct(step.p);
      setProgressText(step.t);
      setProgressStatus(step.s);
      i++;
      setTimeout(nextStep, 700);
    }
    nextStep();
  }, [importing, selectedPayloadOk, loadHistory]);

  const reset = useCallback(() => {
    setShowPreview(false);
    setImporting(false);
    setShowSuccess(false);
    setParseError(null);
    setRowCount(null);
    setSampleRows([]);
    setSelectedMeta(null);
    setSelectedPayloadOk(false);
    csvTextRef.current = null;
    fileRef.current = null;
    setProgressPct(0);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  return (
    <>
      <Topbar title="Base de données" breadcrumb={[{ label: "Dashboard", href: "/" }]} />
      <main className="p-6 space-y-6 min-w-0">
        {showSuccess && (
          <Card className="border-emerald-500/20 bg-emerald-500/5">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/12 flex items-center justify-center text-emerald-600 shrink-0">
                <CheckCircle size={20} />
              </div>
              <div>
                <p className="font-bold text-sm text-emerald-800">Import réussi</p>
                <p className="text-xs text-muted-foreground">
                  CSV enregistré en base — la page Prédiction IA utilisera ces données.
                  {savedInfo ? ` (#${savedInfo.id} · ${savedInfo.rowCount.toLocaleString("fr-FR")} lignes)` : ""}
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {parseError && (
          <Card className="border-red-500/20 bg-red-500/5">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-500/12 flex items-center justify-center text-red-600 shrink-0">
                <XCircle size={20} />
              </div>
              <div>
                <p className="font-bold text-sm text-red-800">CSV invalide</p>
                <p className="text-xs text-muted-foreground">{parseError}</p>
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="flex-row items-center justify-between pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Upload size={18} className="text-primary" /> Importer un CSV
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div
              className={`border-2 border-dashed rounded-xl py-10 px-5 text-center transition-all cursor-pointer ${
                dragOver ? "border-primary bg-primary/5" : "border-border hover:border-primary/60 hover:bg-muted/40"
              }`}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e: React.DragEvent) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              role="button"
              tabIndex={0}
              onKeyDown={(e: React.KeyboardEvent) => { if (e.key === "Enter") fileInputRef.current?.click(); }}
            >
              <div className="w-14 h-14 rounded-xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
                <FileUp size={26} />
              </div>
              <p className="font-semibold text-[15px] mb-1">Déposez un fichier CSV</p>
              <p className="text-sm text-muted-foreground mb-4">ou cliquez pour parcourir</p>
              <Button type="button" onClick={(e: React.MouseEvent) => { e.stopPropagation(); fileInputRef.current?.click(); }}>
                <FolderOpen size={16} className="mr-1.5" /> Choisir un fichier
              </Button>
              <p className="mt-3 text-[11px] text-muted-foreground flex items-center justify-center gap-1">
                <Info size={11} /> .csv · max 50 Mo · UTF-8
              </p>
              <input ref={fileInputRef} type="file" className="hidden" accept=".csv" onChange={(e: React.ChangeEvent<HTMLInputElement>) => { if (e.target.files?.[0]) handleFile(e.target.files[0]); }} />
            </div>

            {importing && (
              <div className="pt-4">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-sm font-medium">{progressText}</span>
                  <span className="text-sm font-semibold text-primary">{progressPct}%</span>
                </div>
                <Progress value={progressPct} className="h-1.5" />
                <p className="mt-2 text-xs text-muted-foreground flex items-center gap-1.5">
                  {progressPct >= 100 ? <CheckCircle size={12} className="text-primary" /> : <Loader2 size={12} className="animate-spin" />}
                  {progressStatus}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {showPreview && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileSpreadsheet size={18} className="text-blue-500" /> Fichier & mapping
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-3 text-sm">
                  <span className="font-medium">{fileName || "—"}</span>
                  <span className="text-muted-foreground">{fileSize}</span>
                  <Badge variant="secondary" className="font-normal">
                    {rowCount != null ? `${rowCount.toLocaleString("fr-FR")} lignes` : "—"}
                  </Badge>
                </div>
                {selectedMeta && (
                  <p className="text-xs text-muted-foreground">
                    Ligne utilisée par défaut pour la prédiction : {selectedMeta.date ?? "date inconnue"}
                    {selectedMeta.cantineId != null ? ` · secteur ${selectedMeta.cantineId}` : ""}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 pt-2 border-t">
                  <Button type="button" onClick={simulateImport} disabled={!canImport}><Database size={16} className="mr-1.5" /> Lancer l&apos;import</Button>
                  <Button type="button" variant="outline" onClick={reset}><X size={16} className="mr-1.5" /> Annuler</Button>
                  <span className="text-[11px] text-muted-foreground flex items-center gap-1 ml-auto">
                    <Brain size={12} className="text-primary" /> Ré-entraînement après import
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Rows3 size={18} className="text-amber-500" /> Aperçu
                </CardTitle>
                <Badge variant="outline" className="text-[10px]">3 lignes</Badge>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {["Date", "Repas", "Plat", "Secteur"].map((h) => (
                        <TableHead key={h} className="text-[10px] uppercase">{h}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sampleRows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="text-sm">{row.date}</TableCell>
                        <TableCell className="text-sm font-semibold">{row.nb}</TableCell>
                        <TableCell className="text-sm">{row.plat}</TableCell>
                        <TableCell className="text-sm">{row.secteur}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        )}

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <History size={18} className="text-muted-foreground" /> Derniers imports
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-0">
            {historyLoading && (
              <div className="py-6 text-sm text-muted-foreground">Chargement…</div>
            )}

            {!historyLoading && historyError && (
              <div className="py-6 text-sm text-red-700">{historyError}</div>
            )}

            {!historyLoading && !historyError && historyItems.length === 0 && (
              <div className="py-6 text-sm text-muted-foreground">Aucun import pour le moment.</div>
            )}

            {!historyLoading && !historyError && historyItems.map((item) => {
              const d = new Date(item.importedAt);
              const when = Number.isFinite(d.getTime())
                ? d.toLocaleDateString("fr-FR")
                : item.importedAt;
              const meta = `${when} · ${item.rowCount.toLocaleString("fr-FR")} lignes`;

              return (
                <div key={item.id} className="flex items-center gap-3 py-3 border-b last:border-b-0">
                  <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-emerald-500/10 text-emerald-600">
                    <CheckCircle size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{item.sourceFileName}</p>
                    <p className="text-xs text-muted-foreground">{meta}</p>
                  </div>
                  <Badge variant="default" className="bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/10 shrink-0">
                    <Check size={10} className="mr-0.5" /> OK
                  </Badge>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </main>
    </>
  );
}

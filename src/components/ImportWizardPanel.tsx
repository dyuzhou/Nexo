import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  ScanSearch,
  ShieldCheck,
  AlertTriangle,
  Copy,
  CheckCircle2,
  Loader2,
  Link2,
  ArrowRight,
  ChevronLeft,
} from "lucide-react";
import * as api from "../lib/tauri";
import type {
  AgentDiscoveryReport,
  DuplicateCluster,
  ImportWizardEntry,
  ImportWizardResult,
  PendingTriageSummary,
} from "../lib/tauri";
import { useApp } from "../context/AppContext";
import { AgentIcon } from "./AgentIcon";
import { compactHomePath, cn } from "../utils";

export interface ImportWizardPanelProps {
  mode?: "modal" | "embedded";
  onClose?: () => void;
  onCompleted?: () => Promise<void> | void;
}

type WizardStep = 1 | 2 | 3 | 4;

interface TriageItemState {
  id: string;
  name: string;
  agentKey: string;
  agentName: string;
  diskPath: string;
  description: string | null;
  clusterKind?: "exact_duplicate" | "name_conflict";
  inCentral: boolean;
  centralDiffers: boolean;
  resolution: ImportWizardEntry["resolution"];
  newName: string;
  snippet: string;
}

function buildInitialTriageItems(
  triage: PendingTriageSummary,
  reports: AgentDiscoveryReport[],
): TriageItemState[] {
  const agentNameByKey = new Map(reports.map((r) => [r.agentKey, r.displayName]));
  const items: TriageItemState[] = [];
  const seenKeys = new Set<string>();

  for (const cluster of triage.duplicateClusters) {
    cluster.items.forEach((item, index) => {
      const id = `${item.agentKey}:${cluster.name}:${item.diskPath}`;
      seenKeys.add(`${item.agentKey}:${cluster.name}`);

      let defaultResolution: ImportWizardEntry["resolution"] = "import";
      if (cluster.kind === "exact_duplicate") {
        defaultResolution = item.inCentral || index > 0 ? "merge" : "import";
      } else {
        // Name conflict with differing content: NEVER overwrite silently.
        defaultResolution = item.inCentral
          ? "rename"
          : index === 0
            ? "import"
            : "rename";
      }

      items.push({
        id,
        name: cluster.name,
        agentKey: item.agentKey,
        agentName: item.agentName || agentNameByKey.get(item.agentKey) || item.agentKey,
        diskPath: item.diskPath,
        description: item.description,
        clusterKind: cluster.kind,
        inCentral: item.inCentral,
        centralDiffers: item.centralDiffers,
        resolution: defaultResolution,
        newName: `${cluster.name}-${item.agentKey.replace(/_/g, "-")}`,
        snippet: item.markdownContent.split("\n").slice(0, 4).join(" "),
      });
    });
  }

  for (const skill of triage.unmanagedSkills) {
    const dedupKey = `${skill.agentKey}:${skill.name}`;
    if (seenKeys.has(dedupKey)) continue;
    items.push({
      id: skill.id,
      name: skill.name,
      agentKey: skill.agentKey,
      agentName: agentNameByKey.get(skill.agentKey) || skill.agentKey,
      diskPath: skill.diskPath,
      description: skill.description,
      inCentral: Boolean(skill.centralSkillId),
      centralDiffers: false,
      resolution: "import",
      newName: `${skill.name}-${skill.agentKey.replace(/_/g, "-")}`,
      snippet: skill.markdownContent.split("\n").slice(0, 4).join(" "),
    });
  }

  return items;
}

export function ImportWizardPanel({
  mode = "embedded",
  onClose,
  onCompleted,
}: ImportWizardPanelProps) {
  const { t } = useTranslation();
  const { refreshManagedSkills, refreshTools } = useApp();

  const [step, setStep] = useState<WizardStep>(1);
  const [scanning, setScanning] = useState(true);
  const [reports, setReports] = useState<AgentDiscoveryReport[]>([]);
  const [triage, setTriage] = useState<PendingTriageSummary | null>(null);
  const [items, setItems] = useState<TriageItemState[]>([]);
  const [replaceOriginalWithLink, setReplaceOriginalWithLink] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [result, setResult] = useState<ImportWizardResult | null>(null);

  const runScan = useCallback(async () => {
    setScanning(true);
    setStep(1);
    setResult(null);
    setReplaceOriginalWithLink(false);
    try {
      const res = await api.rescanAllAgents();
      setReports(res.reports);
      setTriage(res.triage);
      setItems(buildInitialTriageItems(res.triage, res.reports));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setScanning(false);
    }
  }, [t]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await api.rescanAllAgents();
        if (cancelled) return;
        setReports(res.reports);
        setTriage(res.triage);
        setItems(buildInitialTriageItems(res.triage, res.reports));
      } catch {
        if (!cancelled) toast.error(t("common.error"));
      } finally {
        if (!cancelled) setScanning(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [t]);

  const discoveredCount = useMemo(
    () => reports.filter((r) => r.status !== "not_found").length,
    [reports],
  );

  const summaryCounts = useMemo(() => {
    const adopt = items.filter((i) => i.resolution !== "skip").length;
    const skip = items.filter((i) => i.resolution === "skip").length;
    const link = replaceOriginalWithLink ? adopt : 0;
    return { adopt, skip, link };
  }, [items, replaceOriginalWithLink]);

  const updateItem = (id: string, patch: Partial<TriageItemState>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const handleExecute = async () => {
    setExecuting(true);
    try {
      const payload: ImportWizardEntry[] = items.map((item) => ({
        id: item.id,
        name: item.name,
        agentKey: item.agentKey,
        diskPath: item.diskPath,
        resolution: item.resolution,
        newName:
          item.resolution === "rename"
            ? item.newName.trim() || `${item.name}-copy`
            : undefined,
        replaceOriginalWithLink,
      }));
      const res = await api.runImportWizard(payload);
      setResult(res);
      setStep(4);
      await Promise.all([refreshManagedSkills(), refreshTools()]);
      if (onCompleted) await onCompleted();
    } catch {
      toast.error(t("common.error"));
    } finally {
      setExecuting(false);
    }
  };

  const steps: { id: WizardStep; label: string }[] = [
    { id: 1, label: t("agentHub.wizard.stepScan") },
    { id: 2, label: t("agentHub.wizard.stepTriage") },
    { id: 3, label: t("agentHub.wizard.stepPreview") },
    { id: 4, label: t("agentHub.wizard.stepDone") },
  ];

  const clusterGroups: DuplicateCluster[] = triage?.duplicateClusters ?? [];
  const standaloneItems = items.filter((i) => !i.clusterKind);
  const clusteredItemsByName = new Map<string, TriageItemState[]>();
  for (const item of items) {
    if (item.clusterKind) {
      const arr = clusteredItemsByName.get(item.name) ?? [];
      arr.push(item);
      clusteredItemsByName.set(item.name, arr);
    }
  }

  return (
    <div className={cn(mode === "embedded" ? "app-panel overflow-hidden" : "flex min-h-0 flex-1 flex-col overflow-hidden")}>
      {/* Embedded Header */}
      {mode === "embedded" && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4">
          <div>
            <h2 className="text-[14px] font-semibold text-primary">
              {t("agentHub.wizard.title")}
            </h2>
            <p className="mt-0.5 text-[12px] text-muted">
              {t("agentHub.wizard.subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void runScan()}
            disabled={scanning || executing}
            className="app-button-secondary h-8 px-3 py-0 text-[12px]"
          >
            <ScanSearch className="h-3.5 w-3.5" />
            {t("agentHub.overview.rescan")}
          </button>
        </div>
      )}

      {/* Stepper */}
      <div className="grid grid-cols-2 gap-2 border-b border-border-subtle bg-bg-secondary px-5 py-2.5 sm:grid-cols-4">
        {steps.map((s) => {
          const active = step === s.id;
          const completed = step > s.id;
          return (
            <button
              key={s.id}
              type="button"
              disabled={s.id > step || (s.id === 4 && !result)}
              onClick={() => {
                if (s.id <= step && step !== 4) setStep(s.id);
              }}
              className={cn(
                "flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] font-medium transition-colors",
                active
                  ? "bg-surface text-primary shadow-card"
                  : completed
                    ? "text-success hover:bg-surface/60"
                    : "text-muted opacity-75",
              )}
            >
              {completed ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <span
                  className={cn(
                    "h-2 w-2 shrink-0 rounded-full",
                    active ? "bg-accent" : "bg-border",
                  )}
                />
              )}
              <span className="truncate">{s.label}</span>
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className={cn("space-y-4 p-5", mode === "modal" && "flex-1 overflow-y-auto")}>
        {step === 1 && (
          <div className="space-y-4">
            {scanning ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Loader2 className="mb-3 h-7 w-7 animate-spin text-accent" />
                <p className="text-[13px] text-secondary">
                  {t("agentHub.wizard.scanRunning")}
                </p>
              </div>
            ) : (
              <>
                <div className="app-panel-muted flex items-center gap-3 p-4">
                  <ScanSearch className="h-5 w-5 shrink-0 text-accent" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium text-primary">
                      {t("agentHub.wizard.scanSummary", {
                        agents: discoveredCount,
                        unmanaged: items.length,
                        clusters: clusterGroups.length,
                      })}
                    </p>
                    <p className="mt-0.5 text-[12px] text-muted">
                      {items.length === 0
                        ? t("agentHub.wizard.noUnmanaged")
                        : t("agentHub.wizard.linkBackHint")}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {reports
                    .filter((r) => r.status !== "not_found")
                    .map((report) => (
                      <div
                        key={report.agentKey}
                        className="app-panel-muted flex items-center gap-3 px-3.5 py-2.5"
                      >
                        <AgentIcon
                          agentKey={report.agentKey}
                          iconOverride={report.icon}
                          displayName={report.displayName}
                          className="h-7 w-7 shrink-0 rounded-md"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-primary">
                            {report.displayName}
                          </p>
                          <p className="truncate font-mono text-[11px] text-muted">
                            {compactHomePath(report.skillsDir)}
                          </p>
                        </div>
                        <div className="text-right text-[12px] tabular-nums">
                          <div className="font-medium text-secondary">
                            {report.totalOnDisk}
                          </div>
                          {report.unmanagedCount > 0 && (
                            <div className="text-[11px] text-warning">
                              +{report.unmanagedCount}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            {items.length === 0 ? (
              <div className="app-panel-muted flex flex-col items-center justify-center py-12 text-center">
                <CheckCircle2 className="mb-2.5 h-8 w-8 text-success" />
                <p className="text-[13px] font-medium text-secondary">
                  {t("agentHub.wizard.noUnmanaged")}
                </p>
              </div>
            ) : (
              <>
                {/* Duplicate & Conflict Clusters */}
                {clusterGroups.map((cluster) => {
                  const groupItems = clusteredItemsByName.get(cluster.name) ?? [];
                  const isConflict = cluster.kind === "name_conflict";
                  return (
                    <div
                      key={cluster.name}
                      className="app-panel-muted overflow-hidden"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-4 py-2.5">
                        <div className="flex min-w-0 items-center gap-2">
                          {isConflict ? (
                            <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
                          ) : (
                            <Copy className="h-4 w-4 shrink-0 text-accent" />
                          )}
                          <span className="truncate font-mono text-[13px] font-semibold text-primary">
                            {cluster.name}
                          </span>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 text-[12px] font-medium",
                            isConflict ? "text-warning" : "text-accent-light",
                          )}
                        >
                          {isConflict
                            ? t("agentHub.wizard.nameConflict")
                            : t("agentHub.wizard.exactDuplicate")}
                        </span>
                      </div>
                      <div className="divide-y divide-border-subtle bg-surface">
                        {groupItems.map((item) => (
                          <div
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                          >
                            <div className="flex min-w-[220px] flex-1 items-start gap-2.5">
                              <AgentIcon
                                agentKey={item.agentKey}
                                displayName={item.agentName}
                                className="mt-0.5 h-6 w-6 shrink-0 rounded-md"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 text-[13px] font-medium text-secondary">
                                  <span>{item.agentName}</span>
                                  {item.centralDiffers && (
                                    <span className="text-[11px] font-medium text-warning">
                                      {t("agentHub.wizard.centralDiffers")}
                                    </span>
                                  )}
                                </div>
                                <p className="truncate font-mono text-[11px] text-muted">
                                  {compactHomePath(item.diskPath)}
                                </p>
                                {item.snippet && (
                                  <p className="mt-1 truncate text-[12px] text-tertiary">
                                    {item.snippet}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-col items-end gap-1.5">
                              <select
                                value={item.resolution}
                                onChange={(e) =>
                                  updateItem(item.id, {
                                    resolution: e.target
                                      .value as ImportWizardEntry["resolution"],
                                  })
                                }
                                className="rounded-lg border border-border-subtle bg-background px-2.5 py-1.5 text-[12px] font-medium text-secondary outline-none focus:border-accent"
                              >
                                {!isConflict && (
                                  <option value="merge">
                                    {t("agentHub.wizard.actionMerge")}
                                  </option>
                                )}
                                <option value="import">
                                  {t("agentHub.wizard.actionImport")}
                                </option>
                                <option value="rename">
                                  {t("agentHub.wizard.actionRename")}
                                </option>
                                {item.inCentral && isConflict && (
                                  <option value="overwrite_central">
                                    {t("agentHub.wizard.actionOverwrite")}
                                  </option>
                                )}
                                <option value="skip">
                                  {t("agentHub.wizard.actionSkip")}
                                </option>
                              </select>
                              {item.resolution === "rename" && (
                                <input
                                  type="text"
                                  value={item.newName}
                                  onChange={(e) =>
                                    updateItem(item.id, { newName: e.target.value })
                                  }
                                  placeholder={t("agentHub.wizard.renamePlaceholder")}
                                  className="w-[180px] rounded-lg border border-border-subtle bg-background px-2 py-1 font-mono text-[12px] text-primary outline-none focus:border-accent"
                                />
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}

                {/* Standalone Unmanaged Skills */}
                {standaloneItems.length > 0 && (
                  <div className="app-panel-muted overflow-hidden">
                    <div className="border-b border-border-subtle px-4 py-2 text-[12px] font-medium text-muted">
                      {t("agentHub.wizard.uniqueUnmanaged")}
                    </div>
                    <div className="divide-y divide-border-subtle bg-surface">
                      {standaloneItems.map((item) => (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="flex min-w-[220px] flex-1 items-center gap-2.5">
                            <AgentIcon
                              agentKey={item.agentKey}
                              displayName={item.agentName}
                              className="h-6 w-6 shrink-0 rounded-md"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="truncate font-mono text-[13px] font-semibold text-primary">
                                  {item.name}
                                </span>
                                <span className="text-[12px] text-muted">
                                  {item.agentName}
                                </span>
                              </div>
                              <p className="truncate font-mono text-[11px] text-muted">
                                {compactHomePath(item.diskPath)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {item.resolution === "rename" && (
                              <input
                                type="text"
                                value={item.newName}
                                onChange={(e) =>
                                  updateItem(item.id, { newName: e.target.value })
                                }
                                placeholder={t("agentHub.wizard.renamePlaceholder")}
                                className="w-[160px] rounded-lg border border-border-subtle bg-background px-2 py-1 font-mono text-[12px] text-primary outline-none focus:border-accent"
                              />
                            )}
                            <select
                              value={item.resolution}
                              onChange={(e) =>
                                updateItem(item.id, {
                                  resolution: e.target
                                    .value as ImportWizardEntry["resolution"],
                                })
                              }
                              className="rounded-lg border border-border-subtle bg-background px-2.5 py-1.5 text-[12px] font-medium text-secondary outline-none focus:border-accent"
                            >
                              <option value="import">
                                {t("agentHub.wizard.actionImport")}
                              </option>
                              <option value="rename">
                                {t("agentHub.wizard.actionRename")}
                              </option>
                              <option value="skip">
                                {t("agentHub.wizard.actionSkip")}
                              </option>
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="app-panel-muted flex items-start gap-3 p-4">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-success" />
              <div>
                <p className="text-[13px] font-medium text-primary">
                  {t("agentHub.wizard.backupNotice")}
                </p>
                <p className="mt-1 text-[12px] text-muted tabular-nums">
                  {t("agentHub.wizard.previewCount", {
                    adopt: summaryCounts.adopt,
                    skip: summaryCounts.skip,
                    link: summaryCounts.link,
                  })}
                </p>
              </div>
            </div>

            <label className="app-panel-muted flex cursor-pointer items-start gap-3 p-4 transition-colors hover:bg-surface-hover">
              <input
                type="checkbox"
                checked={replaceOriginalWithLink}
                onChange={(e) => setReplaceOriginalWithLink(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded-md border-border accent-accent"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[13px] font-medium text-primary">
                  <Link2 className="h-3.5 w-3.5 text-accent" />
                  {t("agentHub.wizard.linkBackOption")}
                </div>
                <p className="mt-1 text-[12px] text-muted">
                  {t("agentHub.wizard.linkBackHint")}
                </p>
              </div>
            </label>

            <div className="app-panel-muted divide-y divide-border-subtle overflow-hidden">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 bg-surface px-4 py-2.5 text-[12px]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <AgentIcon
                      agentKey={item.agentKey}
                      displayName={item.agentName}
                      className="h-5 w-5 shrink-0 rounded-md"
                    />
                    <span className="truncate font-mono font-medium text-primary">
                      {item.resolution === "rename" ? item.newName : item.name}
                    </span>
                    <span className="text-muted">({item.agentName})</span>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 font-medium",
                      item.resolution === "skip" ? "text-muted" : "text-success",
                    )}
                  >
                    {item.resolution === "merge"
                      ? t("agentHub.wizard.actionMerge")
                      : item.resolution === "rename"
                        ? t("agentHub.wizard.actionRename")
                        : item.resolution === "overwrite_central"
                          ? t("agentHub.wizard.actionOverwrite")
                          : item.resolution === "skip"
                            ? t("agentHub.wizard.actionSkip")
                            : t("agentHub.wizard.actionImport")}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 4 && result && (
          <div className="space-y-4">
            <div className="app-panel-muted flex flex-col items-center justify-center p-8 text-center">
              <CheckCircle2 className="mb-3 h-10 w-10 text-success" />
              <h3 className="text-[14px] font-semibold text-primary">
                {t("agentHub.wizard.resultTitle")}
              </h3>
              <p className="mt-1.5 max-w-[480px] text-[13px] text-muted tabular-nums">
                {t("agentHub.wizard.resultSummary", {
                  snapshot: result.backupSnapshot,
                  imported: result.imported,
                  merged: result.merged,
                  verified: result.verifiedHashes,
                })}
              </p>
            </div>
            {result.errors.length > 0 && (
              <div className="rounded-xl border border-danger/30 bg-danger-bg p-3.5 text-[12px] text-danger">
                {result.errors.join("\n")}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between gap-3 border-t border-border-subtle bg-bg-secondary px-5 py-3.5">
        {step === 1 && (
          <>
            <button
              type="button"
              onClick={() => void runScan()}
              disabled={scanning}
              className="app-button-secondary py-2"
            >
              <ScanSearch className="h-3.5 w-3.5" />
              {t("agentHub.overview.rescan")}
            </button>
            <div className="flex items-center gap-2">
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="app-button-secondary py-2"
                >
                  {t("common.cancel")}
                </button>
              )}
              <button
                type="button"
                onClick={() => setStep(2)}
                disabled={scanning}
                className="app-button-primary py-2"
              >
                {t("agentHub.wizard.next")}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="app-button-secondary py-2"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              {t("agentHub.wizard.back")}
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              disabled={items.length === 0}
              className="app-button-primary py-2"
            >
              {t("agentHub.wizard.next")}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        {step === 3 && (
          <>
            <button
              type="button"
              onClick={() => setStep(2)}
              disabled={executing}
              className="app-button-secondary py-2"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              {t("agentHub.wizard.back")}
            </button>
            <button
              type="button"
              onClick={() => void handleExecute()}
              disabled={executing || summaryCounts.adopt === 0}
              className="app-button-primary py-2"
            >
              {executing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {executing
                ? t("agentHub.wizard.executing")
                : t("agentHub.wizard.executeBtn")}
            </button>
          </>
        )}

        {step === 4 && (
          <div className="ml-auto flex items-center gap-2">
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                className="app-button-primary py-2"
              >
                {t("agentHub.wizard.finish")}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void runScan()}
                className="app-button-secondary py-2"
              >
                <ScanSearch className="h-3.5 w-3.5" />
                {t("agentHub.overview.rescan")}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

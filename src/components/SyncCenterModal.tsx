import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  X,
  Share2,
  Wrench,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Link2,
  Unlink,
  ShieldAlert,
} from "lucide-react";
import * as api from "../lib/tauri";
import type {
  BatchDeployExecutionItem,
  BatchDeployPlanItem,
  DiskAgentSkill,
  PendingTriageSummary,
} from "../lib/tauri";
import { useApp } from "../context/AppContext";
import { AgentIcon } from "./AgentIcon";
import { cn, compactHomePath } from "../utils";

interface SyncCenterModalProps {
  open: boolean;
  onClose: () => void;
  initialSkillIds?: string[];
  initialMode?: "deploy" | "undeploy";
  initialTab?: "deploy" | "health";
  onCompleted?: () => Promise<void> | void;
}

export function SyncCenterModal(props: SyncCenterModalProps) {
  if (!props.open) return null;
  return <SyncCenterContent {...props} />;
}

function SyncCenterContent({
  onClose,
  initialSkillIds,
  initialMode = "deploy",
  initialTab = "deploy",
  onCompleted,
}: SyncCenterModalProps) {
  const { t } = useTranslation();
  const { managedSkills, tools, refreshManagedSkills, refreshTools } = useApp();

  const installedTools = useMemo(
    () => tools.filter((tool) => tool.installed && tool.enabled),
    [tools],
  );

  const [tab, setTab] = useState<"deploy" | "health">(initialTab);
  const [mode, setMode] = useState<"deploy" | "undeploy">(initialMode);
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>(() =>
    initialSkillIds && initialSkillIds.length > 0
      ? initialSkillIds
      : managedSkills.slice(0, 3).map((s) => s.id),
  );
  const [selectedAgentKeys, setSelectedAgentKeys] = useState<string[]>(() =>
    installedTools.map((tool) => tool.key),
  );
  const [plan, setPlan] = useState<BatchDeployPlanItem[]>([]);
  const [planLoading, setPlanLoading] = useState(false);
  const [overwriteConflicts, setOverwriteConflicts] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [results, setResults] = useState<BatchDeployExecutionItem[] | null>(null);

  const [triage, setTriage] = useState<PendingTriageSummary | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [repairingKey, setRepairingKey] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const next = await api.getPendingTriage();
      setTriage(next);
    } catch {
      setTriage(null);
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const next = await api.getPendingTriage();
        if (!cancelled) setTriage(next);
      } catch {
        if (!cancelled) setTriage(null);
      } finally {
        if (!cancelled) setHealthLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (
      tab !== "deploy" ||
      mode !== "deploy" ||
      selectedSkillIds.length === 0 ||
      selectedAgentKeys.length === 0
    ) {
      return;
    }
    let cancelled = false;
    void (async () => {
      setPlanLoading(true);
      try {
        const next = await api.previewBatchDeployPlan(
          selectedSkillIds,
          selectedAgentKeys,
        );
        if (!cancelled) setPlan(next);
      } catch {
        if (!cancelled) setPlan([]);
      } finally {
        if (!cancelled) setPlanLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab, mode, selectedSkillIds, selectedAgentKeys]);

  const activePlan = useMemo(
    () =>
      tab === "deploy" &&
      mode === "deploy" &&
      selectedSkillIds.length > 0 &&
      selectedAgentKeys.length > 0
        ? plan
        : [],
    [tab, mode, selectedSkillIds.length, selectedAgentKeys.length, plan],
  );

  const blockedCount = useMemo(
    () => activePlan.filter((item) => item.action === "blocked_unmanaged").length,
    [activePlan],
  );

  const healthIssues: DiskAgentSkill[] = useMemo(() => {
    if (!triage) return [];
    return [...triage.brokenLinks, ...triage.divergedSkills];
  }, [triage]);

  const toggleSkill = (id: string) => {
    setResults(null);
    setSelectedSkillIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleAgent = (key: string) => {
    setResults(null);
    setSelectedAgentKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const handleExecute = async () => {
    if (selectedSkillIds.length === 0 || selectedAgentKeys.length === 0) return;
    setExecuting(true);
    try {
      if (mode === "deploy") {
        const res = await api.executeBatchDeployPlan(
          selectedSkillIds,
          selectedAgentKeys,
          overwriteConflicts,
        );
        setResults(res);
      } else {
        const { removed } = await api.executeBatchUndeploy(
          selectedSkillIds,
          selectedAgentKeys,
        );
        toast.success(t("globalWorkspace.batchRemoved", { count: removed }));
        setResults(
          selectedSkillIds.flatMap((skillId) => {
            const skillName =
              managedSkills.find((s) => s.id === skillId)?.name ?? skillId;
            return selectedAgentKeys.map((agentKey) => ({
              skillId,
              skillName,
              agentKey,
              agentName:
                tools.find((tool) => tool.key === agentKey)?.display_name ?? agentKey,
              status: "deployed" as const,
              mode: "symlink" as const,
              message: `Unlinked from ${agentKey}`,
            }));
          }),
        );
      }
      await Promise.all([refreshManagedSkills(), refreshTools(), loadHealth()]);
      if (onCompleted) await onCompleted();
    } catch {
      toast.error(t("common.error"));
    } finally {
      setExecuting(false);
    }
  };

  const handleRepair = async (skill: DiskAgentSkill) => {
    const key = `${skill.agentKey}:${skill.dirName}`;
    setRepairingKey(key);
    try {
      const outcome = await api.repairAgentLink(skill.agentKey, skill.dirName);
      if (outcome.status === "deployed") {
        toast.success(outcome.message);
      } else {
        toast.error(outcome.message);
      }
      await Promise.all([refreshManagedSkills(), refreshTools(), loadHealth()]);
      if (onCompleted) await onCompleted();
    } catch {
      toast.error(t("common.error"));
    } finally {
      setRepairingKey(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-label={t("agentHub.syncCenter.title")}
        className="relative flex max-h-[86vh] w-full max-w-[820px] flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4">
          <div>
            <h2 className="text-[17px] font-semibold text-primary">
              {t("agentHub.syncCenter.title")}
            </h2>
            <p className="mt-1 text-[13px] text-muted">
              {t("agentHub.syncCenter.subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-muted hover:bg-surface-hover hover:text-secondary outline-none"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Top Tabs */}
        <div className="flex items-center justify-between gap-3 border-b border-border-subtle bg-bg-secondary px-5 py-2.5">
          <div className="app-segmented">
            <button
              type="button"
              onClick={() => setTab("deploy")}
              className={cn(
                "app-segmented-button py-1.5",
                tab === "deploy" && "app-segmented-button-active",
              )}
            >
              {t("agentHub.syncCenter.tabDeploy")}
            </button>
            <button
              type="button"
              onClick={() => setTab("health")}
              className={cn(
                "app-segmented-button py-1.5 tabular-nums",
                tab === "health" && "app-segmented-button-active",
              )}
            >
              {t("agentHub.syncCenter.tabHealth", { count: healthIssues.length })}
            </button>
          </div>

          {tab === "deploy" && (
            <div className="app-segmented">
              <button
                type="button"
                onClick={() => {
                  setMode("deploy");
                  setResults(null);
                }}
                className={cn(
                  "app-segmented-button inline-flex items-center gap-1.5 py-1.5",
                  mode === "deploy" && "app-segmented-button-active",
                )}
              >
                <Link2 className="h-3.5 w-3.5" />
                {t("agentHub.syncCenter.modeDeploy")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("undeploy");
                  setResults(null);
                }}
                className={cn(
                  "app-segmented-button inline-flex items-center gap-1.5 py-1.5",
                  mode === "undeploy" && "app-segmented-button-active",
                )}
              >
                <Unlink className="h-3.5 w-3.5" />
                {t("agentHub.syncCenter.modeUndeploy")}
              </button>
            </div>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === "deploy" ? (
            <>
              {/* Skills selector */}
              <div className="space-y-2">
                <div className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted tabular-nums">
                  {t("agentHub.syncCenter.selectSkills", {
                    count: selectedSkillIds.length,
                  })}
                </div>
                <div className="flex max-h-[120px] flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-border-subtle bg-bg-secondary p-2.5">
                  {managedSkills.map((skill) => {
                    const active = selectedSkillIds.includes(skill.id);
                    return (
                      <button
                        key={skill.id}
                        type="button"
                        onClick={() => toggleSkill(skill.id)}
                        className={cn(
                          "rounded-md border px-2.5 py-1 font-mono text-[12px] font-medium transition-colors",
                          active
                            ? "border-accent-border bg-accent-bg text-accent-light"
                            : "border-border-subtle bg-surface text-muted hover:text-secondary",
                        )}
                      >
                        {skill.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Agents selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
                    {t("agentHub.syncCenter.selectAgents")}
                  </span>
                  <div className="flex items-center gap-3 text-[12px]">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedAgentKeys(installedTools.map((tool) => tool.key))
                      }
                      className="font-medium text-accent hover:underline"
                    >
                      {t("agentHub.syncCenter.selectAllAgents")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedAgentKeys([])}
                      className="text-muted hover:text-secondary"
                    >
                      {t("agentHub.syncCenter.clearAgents")}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {installedTools.map((tool) => {
                    const active = selectedAgentKeys.includes(tool.key);
                    return (
                      <button
                        key={tool.key}
                        type="button"
                        onClick={() => toggleAgent(tool.key)}
                        className={cn(
                          "flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-[13px] transition-colors",
                          active
                            ? "border-accent-border bg-accent-bg text-primary"
                            : "border-border-subtle bg-surface text-muted hover:text-secondary",
                        )}
                      >
                        <AgentIcon
                          agentKey={tool.key}
                          iconOverride={tool.icon}
                          displayName={tool.display_name}
                          className="h-5 w-5 rounded-md shrink-0"
                        />
                        <span className="truncate font-medium">
                          {tool.display_name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Deployment Plan Preview */}
              {mode === "deploy" && activePlan.length > 0 && !results && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
                      {t("agentHub.syncCenter.previewPlan")}
                    </span>
                    {planLoading && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-muted" />
                    )}
                  </div>
                  <div className="app-panel max-h-[200px] divide-y divide-border-subtle overflow-y-auto">
                    {activePlan.map((item) => (
                      <div
                        key={`${item.skillId}:${item.agentKey}`}
                        className="flex items-center justify-between gap-3 px-3.5 py-2 text-[12px]"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-mono font-medium text-primary">
                            {item.skillName}
                          </span>
                          <span className="text-muted">→ {item.agentName}</span>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 font-medium",
                            item.action === "blocked_unmanaged"
                              ? "text-amber-600 dark:text-amber-400"
                              : item.action === "already_synced"
                                ? "text-muted"
                                : "text-emerald-600 dark:text-emerald-400",
                          )}
                        >
                          {item.action === "will_link"
                            ? t("agentHub.syncCenter.statusWillLink", {
                                mode: item.mode,
                              })
                            : item.action === "already_synced"
                              ? t("agentHub.syncCenter.statusAlreadySynced")
                              : item.action === "blocked_unmanaged"
                                ? t("agentHub.syncCenter.statusBlocked")
                                : t("agentHub.syncCenter.statusInitDir")}
                        </span>
                      </div>
                    ))}
                  </div>
                  {blockedCount > 0 && (
                    <label className="app-panel-muted flex cursor-pointer items-center gap-2.5 px-3.5 py-2.5 text-[12px] text-amber-600 dark:text-amber-400">
                      <input
                        type="checkbox"
                        checked={overwriteConflicts}
                        onChange={(e) => setOverwriteConflicts(e.target.checked)}
                        className="h-4 w-4 rounded-md accent-accent"
                      />
                      <ShieldAlert className="h-4 w-4 shrink-0" />
                      <span>
                        {t("agentHub.syncCenter.confirmOverwriteBlocked", {
                          count: blockedCount,
                        })}
                      </span>
                    </label>
                  )}
                </div>
              )}

              {/* Results */}
              {results && (
                <div className="space-y-2">
                  <div className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted">
                    {t("agentHub.syncCenter.resultsTitle")}
                  </div>
                  <div className="app-panel max-h-[200px] divide-y divide-border-subtle overflow-y-auto">
                    {results.map((item, idx) => (
                      <div
                        key={`${item.skillId}:${item.agentKey}:${idx}`}
                        className="flex items-center justify-between gap-3 px-3.5 py-2 text-[12px]"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-mono font-medium text-primary">
                            {item.skillName}
                          </span>
                          <span className="ml-2 text-muted">{item.message}</span>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 font-medium",
                            item.status === "deployed"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : item.status === "failed"
                                ? "text-danger"
                                : "text-muted",
                          )}
                        >
                          {item.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              {healthLoading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-6 w-6 animate-spin text-accent" />
                </div>
              ) : healthIssues.length === 0 ? (
                <div className="app-panel flex flex-col items-center justify-center py-12 text-center">
                  <CheckCircle2 className="mb-2.5 h-8 w-8 text-emerald-500" />
                  <p className="text-[13px] font-medium text-secondary">
                    {t("agentHub.syncCenter.healthEmpty")}
                  </p>
                </div>
              ) : (
                <div className="app-panel divide-y divide-border-subtle overflow-hidden">
                  {healthIssues.map((issue) => {
                    const key = `${issue.agentKey}:${issue.dirName}`;
                    const busy = repairingKey === key;
                    const isBroken = issue.linkState === "broken_link";
                    return (
                      <div
                        key={issue.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="flex min-w-[220px] flex-1 items-center gap-3">
                          <AgentIcon
                            agentKey={issue.agentKey}
                            displayName={issue.agentKey}
                            className="h-7 w-7 rounded-md shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate font-mono text-[13px] font-semibold text-primary">
                                {issue.name}
                              </span>
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 text-[11px] font-medium",
                                  isBroken
                                    ? "text-danger"
                                    : "text-amber-600 dark:text-amber-400",
                                )}
                              >
                                <AlertTriangle className="h-3 w-3" />
                                {isBroken
                                  ? t("agentHub.syncCenter.brokenLink")
                                  : t("agentHub.syncCenter.divergedCopy")}
                              </span>
                            </div>
                            <p className="truncate font-mono text-[11px] text-muted">
                              {compactHomePath(issue.diskPath)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleRepair(issue)}
                          disabled={busy}
                          className="app-button-secondary py-1.5 px-3 text-[12px]"
                        >
                          {busy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Wrench className="h-3.5 w-3.5 text-accent" />
                          )}
                          {isBroken
                            ? t("agentHub.syncCenter.repairAction")
                            : t("agentHub.syncCenter.syncFromCenter")}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-border-subtle bg-bg-secondary px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="app-button-secondary py-2"
          >
            {t("common.cancel")}
          </button>
          {tab === "deploy" && (
            <button
              type="button"
              onClick={() => void handleExecute()}
              disabled={
                executing ||
                selectedSkillIds.length === 0 ||
                selectedAgentKeys.length === 0
              }
              className="app-button-primary py-2"
            >
              {executing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Share2 className="h-3.5 w-3.5" />
              )}
              {executing
                ? t("agentHub.syncCenter.executing")
                : mode === "deploy"
                  ? t("agentHub.syncCenter.executeDeploy", {
                      count: selectedSkillIds.length * selectedAgentKeys.length,
                    })
                  : t("agentHub.syncCenter.executeUndeploy", {
                      count: selectedAgentKeys.length,
                    })}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

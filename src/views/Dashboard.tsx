import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  ScanSearch,
  RefreshCw,
  Share2,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Layers,
  Copy,
  Wrench,
  Clock,
  FolderOpen,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { AgentControlSetupCard } from "../components/AgentControlSetupCard";
import { AgentIcon } from "../components/AgentIcon";
import { SyncCenterModal } from "../components/SyncCenterModal";
import * as api from "../lib/tauri";
import type {
  AgentDiscoveryReport,
  AuditActivityEntry,
  PendingTriageSummary,
} from "../lib/tauri";
import { cn, compactHomePath } from "../utils";

function formatRelativeTime(ts: number): string {
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function Dashboard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { managedSkills, tools, refreshManagedSkills, refreshTools } = useApp();

  const [reports, setReports] = useState<AgentDiscoveryReport[]>([]);
  const [triage, setTriage] = useState<PendingTriageSummary | null>(null);
  const [auditLog, setAuditLog] = useState<AuditActivityEntry[]>([]);
  const [rescanning, setRescanning] = useState(false);

  const [syncOpen, setSyncOpen] = useState(false);
  const [syncTab, setSyncTab] = useState<"deploy" | "health">("deploy");

  const loadHubOverview = useCallback(async () => {
    try {
      const [nextReports, nextTriage, nextAudit] = await Promise.all([
        api.getAgentDiscoveryReports(),
        api.getPendingTriage(),
        api.getAuditActivity(),
      ]);
      setReports(nextReports);
      setTriage(nextTriage);
      setAuditLog(nextAudit);
    } catch {
      // Fallback gracefully if backend command isn't ready
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [nextReports, nextTriage, nextAudit] = await Promise.all([
          api.getAgentDiscoveryReports(),
          api.getPendingTriage(),
          api.getAuditActivity(),
        ]);
        if (cancelled) return;
        setReports(nextReports);
        setTriage(nextTriage);
        setAuditLog(nextAudit);
      } catch {
        // Fallback gracefully if backend command isn't ready
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [managedSkills, tools]);

  const handleRescan = async () => {
    setRescanning(true);
    try {
      const res = await api.rescanAllAgents();
      setReports(res.reports);
      setTriage(res.triage);
      const nextAudit = await api.getAuditActivity();
      setAuditLog(nextAudit);
      await Promise.all([refreshManagedSkills(), refreshTools()]);
      toast.success(t("agentHub.overview.rescan"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setRescanning(false);
    }
  };

  const discoveredReports = useMemo(
    () => reports.filter((r) => r.status !== "not_found"),
    [reports],
  );
  const notFoundReports = useMemo(
    () => reports.filter((r) => r.status === "not_found"),
    [reports],
  );

  const unmanagedCount = triage?.unmanagedSkills.length ?? 0;
  const clusterCount = triage?.duplicateClusters.length ?? 0;
  const anomalyCount =
    (triage?.brokenLinks.length ?? 0) + (triage?.divergedSkills.length ?? 0);
  const pendingAdoptCount = unmanagedCount + clusterCount;

  const getStatusDisplay = (status: AgentDiscoveryReport["status"]) => {
    switch (status) {
      case "valid":
        return {
          label: t("agentHub.agents.statusValid"),
          className: "text-success",
        };
      case "missing_skills_dir":
        return {
          label: t("agentHub.agents.statusMissingDir"),
          className: "text-warning",
        };
      case "unaccessible":
        return {
          label: t("agentHub.agents.statusUnaccessible"),
          className: "text-danger",
        };
      case "custom":
        return {
          label: t("agentHub.agents.statusCustom"),
          className: "text-accent-light",
        };
      default:
        return {
          label: t("agentHub.agents.statusNotFound"),
          className: "text-muted",
        };
    }
  };

  const summaryItems = [
    {
      label: t("agentHub.overview.stats.discoveredAgents"),
      value: discoveredReports.length,
      tone: "text-primary",
      onClick: () => navigate("/global-workspace"),
    },
    {
      label: t("agentHub.overview.stats.managedSkills"),
      value: managedSkills.length,
      tone: "text-success",
      onClick: () => navigate("/my-skills"),
    },
    {
      label: t("agentHub.overview.stats.unmanagedSkills"),
      value: pendingAdoptCount,
      tone: pendingAdoptCount > 0 ? "text-warning" : "text-muted",
      onClick: () => navigate("/install?tab=discover"),
    },
    {
      label: t("agentHub.overview.stats.anomalies"),
      value: anomalyCount,
      tone: anomalyCount > 0 ? "text-danger" : "text-muted",
      onClick: () => {
        setSyncTab("health");
        setSyncOpen(true);
      },
    },
  ];

  return (
    <div className="app-page">
      {/* Header */}
      <div className="app-page-header flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="app-page-title">{t("agentHub.overview.title")}</h1>
          <p className="app-page-subtitle tabular-nums">
            {t("agentHub.overview.subtitle", {
              discovered: discoveredReports.length,
              managed: managedSkills.length,
              unmanaged: unmanagedCount,
              anomalies: anomalyCount,
            })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleRescan()}
            disabled={rescanning}
            className="app-toolbar-button app-toolbar-button-secondary px-3"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", rescanning && "animate-spin")} />
            {rescanning
              ? t("agentHub.overview.rescanning")
              : t("agentHub.overview.rescan")}
          </button>
          <button
            type="button"
            onClick={() => {
              setSyncTab("deploy");
              setSyncOpen(true);
            }}
            className="app-toolbar-button app-toolbar-button-secondary px-3"
          >
            <Share2 className="h-3.5 w-3.5" />
            {t("agentHub.overview.syncCenter")}
          </button>
          <button
            type="button"
            onClick={() => navigate("/install?tab=discover")}
            className="app-toolbar-button app-toolbar-button-primary"
          >
            <ScanSearch className="h-3.5 w-3.5" />
            {t("sidebar.installSkills")}
          </button>
        </div>
      </div>

      <AgentControlSetupCard />

      {/* Restrained 4-metric single luminance strip */}
      <div className="app-panel grid grid-cols-2 divide-y divide-border-faint overflow-hidden sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {summaryItems.map((metric) => (
          <button
            key={metric.label}
            type="button"
            onClick={metric.onClick}
            className="flex flex-col items-start px-4 py-3 text-left transition-colors hover:bg-surface-hover"
          >
            <span className="w-full truncate text-[11px] font-medium text-muted">
              {metric.label}
            </span>
            <span
              className={cn(
                "mt-1 text-[17px] font-semibold leading-none tabular-nums",
                metric.tone,
              )}
            >
              {metric.value}
            </span>
          </button>
        ))}
      </div>

      {/* Pending Action Center */}
      <section className="space-y-2.5">
        <h2 className="app-section-title">{t("agentHub.overview.pendingTitle")}</h2>
        {unmanagedCount === 0 && clusterCount === 0 && anomalyCount === 0 ? (
          <div className="app-panel flex items-center gap-3 px-4 py-3.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
            <span className="text-[13px] font-medium text-secondary">
              {t("agentHub.overview.pendingAllClear")}
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-3">
            {unmanagedCount > 0 && (
              <button
                type="button"
                onClick={() => navigate("/install?tab=discover")}
                className="app-panel group flex items-start gap-3 p-4 text-left transition-all hover:bg-surface-hover"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-bg text-accent">
                  <Layers className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-primary tabular-nums">
                    {t("agentHub.overview.unmanagedTaskTitle", {
                      count: unmanagedCount,
                    })}
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">
                    {t("agentHub.overview.unmanagedTaskDesc")}
                  </p>
                </div>
                <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
              </button>
            )}

            {clusterCount > 0 && (
              <button
                type="button"
                onClick={() => navigate("/install?tab=discover")}
                className="app-panel group flex items-start gap-3 p-4 text-left transition-all hover:bg-surface-hover"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-warning-bg text-warning">
                  <Copy className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-primary tabular-nums">
                    {t("agentHub.overview.conflictTaskTitle", {
                      count: clusterCount,
                    })}
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">
                    {t("agentHub.overview.conflictTaskDesc")}
                  </p>
                </div>
                <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
              </button>
            )}

            {anomalyCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSyncTab("health");
                  setSyncOpen(true);
                }}
                className="app-panel group flex items-start gap-3 p-4 text-left transition-all hover:bg-surface-hover"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-danger-bg text-danger">
                  <Wrench className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-primary tabular-nums">
                    {t("agentHub.overview.anomalyTaskTitle", {
                      count: anomalyCount,
                    })}
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">
                    {t("agentHub.overview.anomalyTaskDesc")}
                  </p>
                </div>
                <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
              </button>
            )}
          </div>
        )}
      </section>

      {/* Main Content Split: Discovered Agents (Primary) + Recent Operations */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Discovered Agents */}
        <section className="space-y-2.5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="app-section-title">
              {t("agentHub.overview.agentsSection")}
            </h2>
            <button
              type="button"
              onClick={() => navigate("/global-workspace")}
              className="text-[12px] font-medium text-accent hover:underline"
            >
              {t("agentHub.overview.viewAllAgents")}
            </button>
          </div>

          <div className="app-panel divide-y divide-border-subtle overflow-hidden">
            {discoveredReports.map((agent) => {
              const statusMeta = getStatusDisplay(agent.status);
              const route =
                agent.category === "lobster"
                  ? `/lobster-workspace/${agent.agentKey}`
                  : `/global-workspace/${agent.agentKey}`;
              return (
                <button
                  key={agent.agentKey}
                  type="button"
                  onClick={() => navigate(route)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-hover"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <AgentIcon
                      agentKey={agent.agentKey}
                      iconOverride={agent.icon}
                      displayName={agent.displayName}
                      className="h-8 w-8 shrink-0 rounded-lg"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[13px] font-semibold text-primary">
                          {agent.displayName}
                        </span>
                        <span className={cn("text-[11px] font-medium", statusMeta.className)}>
                          {statusMeta.label}
                        </span>
                      </div>
                      <p
                        className="truncate font-mono text-[11px] text-muted"
                        title={agent.skillsDir}
                      >
                        {compactHomePath(agent.skillsDir)} · {agent.deploymentMethod}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-4 text-[12px] tabular-nums">
                    <div className="text-right">
                      <div className="font-semibold text-primary">
                        {agent.totalOnDisk}
                      </div>
                      <div className="text-[11px] text-muted">
                        {t("agentHub.agents.totalDisk")}
                      </div>
                    </div>
                    {agent.unmanagedCount > 0 && (
                      <div className="text-right">
                        <div className="font-semibold text-warning">
                          +{agent.unmanagedCount}
                        </div>
                        <div className="text-[11px] text-muted">
                          {t("agentHub.agents.unmanaged")}
                        </div>
                      </div>
                    )}
                    {agent.anomalyCount > 0 && (
                      <div className="text-right">
                        <div className="font-semibold text-danger">
                          {agent.anomalyCount}
                        </div>
                        <div className="text-[11px] text-muted">
                          {t("agentHub.agents.anomalies")}
                        </div>
                      </div>
                    )}
                    <ChevronRight className="h-4 w-4 text-faint" />
                  </div>
                </button>
              );
            })}

            {notFoundReports.length > 0 && (
              <div className="flex items-center justify-between gap-2 bg-bg-secondary px-4 py-2.5 text-[12px] text-muted">
                <div className="flex items-center gap-2 truncate">
                  <FolderOpen className="h-3.5 w-3.5 shrink-0 text-faint" />
                  <span className="truncate">
                    {notFoundReports.map((r) => r.displayName).join(" · ")}
                  </span>
                </div>
                <span className="shrink-0 text-[11px]">
                  {t("agentHub.agents.statusNotFound")}
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Recent Operations */}
        <section className="space-y-2.5">
          <h2 className="app-section-title">
            {t("agentHub.overview.recentOps")}
          </h2>
          <div className="app-panel divide-y divide-border-subtle overflow-hidden">
            {auditLog.length === 0 ? (
              <div className="px-4 py-8 text-center text-[13px] text-muted">
                {t("agentHub.overview.noRecentOps")}
              </div>
            ) : (
              auditLog.slice(0, 6).map((entry) => (
                <div key={entry.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {entry.status === "warning" ? (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" />
                      ) : entry.status === "error" ? (
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-danger" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
                      )}
                      <span className="truncate text-[13px] font-medium text-primary">
                        {entry.title}
                      </span>
                    </div>
                    <span className="flex shrink-0 items-center gap-1 text-[11px] text-faint tabular-nums">
                      <Clock className="h-3 w-3" />
                      {formatRelativeTime(entry.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">
                    {entry.detail}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <SyncCenterModal
        open={syncOpen}
        onClose={() => setSyncOpen(false)}
        initialTab={syncTab}
        onCompleted={loadHubOverview}
      />
    </div>
  );
}

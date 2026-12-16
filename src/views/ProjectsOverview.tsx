import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  FolderOpen,
  Link2,
  Plus,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
  ArrowUpDown,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { AddProjectDialog } from "../components/AddProjectDialog";
import { useRevealProjectFolder } from "../hooks/useRevealProjectFolder";
import { isTauriRuntime, safeClipboardWriteText } from "../lib/tauriPlugins";
import { compactHomePath, cn } from "../utils";

export function ProjectsOverview() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { projects, refreshProjects } = useApp();
  const { reveal: revealProjectFolder } = useRevealProjectFolder();
  const [showAdd, setShowAdd] = useState(false);

  const handleOpenFolder = async (projectId: string, path: string) => {
    if (isTauriRuntime()) {
      await revealProjectFolder(projectId);
      return;
    }
    try {
      await safeClipboardWriteText(path);
      toast.success(t("agentHub.projects.pathCopied", { path: compactHomePath(path) }));
    } catch {
      toast.info(compactHomePath(path));
    }
  };

  return (
    <div className="app-page app-page-narrow">
      <div className="app-page-header flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="app-page-title flex items-center gap-2">
            <FolderOpen className="h-5 w-5 text-accent" />
            {t("agentHub.projects.title")}
            <span className="app-badge tabular-nums">{projects.length}</span>
          </h1>
          <p className="app-page-subtitle">{t("agentHub.projects.subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="app-toolbar-button app-toolbar-button-primary"
        >
          <Plus className="h-4 w-4" />
          {t("agentHub.projects.addProject")}
        </button>
      </div>

      {projects.length === 0 ? (
        <div className="app-panel flex flex-col items-center justify-center py-16 text-center">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-surface-hover">
            <FolderOpen className="h-5 w-5 text-muted" />
          </div>
          <p className="max-w-[360px] text-[13px] leading-relaxed text-muted">
            {t("agentHub.projects.empty")}
          </p>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="app-button-primary mt-4"
          >
            <Plus className="h-4 w-4" />
            {t("agentHub.projects.addProject")}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {projects.map((project) => {
            const diffCount =
              project.sync_health.diverged +
              project.sync_health.project_newer +
              project.sync_health.center_newer;
            const hasAttention = diffCount > 0;
            return (
              <div
                key={project.id}
                className="app-panel group flex flex-col gap-3 p-4 transition-colors hover:bg-surface-hover"
              >
                <button
                  type="button"
                  onClick={() => navigate(`/project/${project.id}`)}
                  className="flex w-full items-start justify-between gap-3 text-left outline-none"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                        project.workspace_type === "linked"
                          ? "bg-success-bg text-success"
                          : "bg-accent-bg text-accent"
                      )}
                    >
                      {project.workspace_type === "linked" ? (
                        <Link2 className="h-4 w-4" />
                      ) : (
                        <FolderOpen className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-[14px] font-semibold text-primary group-hover:text-accent-light">
                        {project.name}
                      </h3>
                      <p
                        className="truncate font-mono text-[12px] text-muted"
                        title={project.path}
                      >
                        {compactHomePath(project.path)}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-faint pt-2.5 text-[12px]">
                  <div className="flex items-center gap-2.5">
                    <span className="font-medium text-secondary tabular-nums">
                      {t("agentHub.projects.skillsCount", {
                        count: project.skill_count,
                      })}
                    </span>
                    <span className="text-faint">·</span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 font-medium tabular-nums",
                        hasAttention ? "text-warning" : "text-success"
                      )}
                    >
                      {hasAttention ? (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {hasAttention
                        ? t("agentHub.projects.attentionCount", { count: diffCount })
                        : t("agentHub.projects.inSync")}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleOpenFolder(project.id, project.path)}
                      className="inline-flex h-7 items-center gap-1 rounded-md border border-border-subtle bg-bg-secondary px-2 text-[11px] font-medium text-secondary transition-colors hover:bg-surface-active hover:text-primary"
                      title={project.path}
                    >
                      <FolderOpen className="h-3 w-3" />
                      {t("agentHub.projects.openFolder")}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/project/${project.id}`)}
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-accent-bg px-2.5 text-[11px] font-medium text-accent-light transition-colors hover:bg-accent hover:text-white"
                    >
                      {hasAttention && <ArrowUpDown className="h-3 w-3" />}
                      {hasAttention
                        ? t("agentHub.projects.syncDiff")
                        : t("agentHub.projects.openWorkspace")}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AddProjectDialog
        open={showAdd}
        onClose={() => setShowAdd(false)}
        onAdded={async () => {
          await refreshProjects();
          toast.success(t("project.workspaceAdded"));
        }}
      />
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Check,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  GripVertical,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  arrayMove,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import * as api from "../lib/tauri";
import type { AgentDiscoveryReport, ToolInfo } from "../lib/tauri";
import {
  safeDialogOpen as dialogOpen,
  safeDialogConfirm as dialogConfirm,
} from "../lib/tauriPlugins";
import { getErrorMessage } from "../lib/error";
import { cn, compactHomePath } from "../utils";
import { AgentIcon } from "./AgentIcon";
import { AgentIconPicker } from "./AgentIconPicker";
import { ToggleSwitch } from "./ToggleSwitch";

interface SortableAgentRowProps {
  agentKey: string;
  dragLabel: string;
  children: (dragHandle: React.ReactNode) => React.ReactNode;
}

function SortableAgentRow({ agentKey, dragLabel, children }: SortableAgentRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: agentKey });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : undefined,
  };

  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...listeners}
      onClick={(e) => e.stopPropagation()}
      className="flex shrink-0 cursor-grab items-center justify-center rounded-md p-1 text-faint opacity-0 outline-none transition-opacity hover:text-muted group-hover:opacity-100 active:cursor-grabbing"
      title={dragLabel}
      aria-label={dragLabel}
    >
      <GripVertical className="h-3.5 w-3.5" />
    </button>
  );

  return (
    <div ref={setNodeRef} style={style} {...attributes}>
      {children(handle)}
    </div>
  );
}

interface AgentManagementListProps {
  tools: ToolInfo[];
  categoryTools: ToolInfo[];
  basePath: string;
  reportByKey: Map<string, AgentDiscoveryReport>;
  localCountByAgent: Record<string, number>;
  skillCountByAgent: Record<string, number>;
  onRefreshTools: () => Promise<void>;
  showAddCustom: boolean;
  onCloseAddCustom: () => void;
}

export function AgentManagementList({
  tools,
  categoryTools,
  basePath,
  reportByKey,
  localCountByAgent,
  skillCountByAgent,
  onRefreshTools,
  showAddCustom,
  onCloseAddCustom,
}: AgentManagementListProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [togglingTools, setTogglingTools] = useState<Set<string>>(new Set());
  const [editingPathKey, setEditingPathKey] = useState<string | null>(null);
  const [editingPathValue, setEditingPathValue] = useState("");
  const [editingProjectPathKey, setEditingProjectPathKey] = useState<string | null>(null);
  const [editingProjectPathValue, setEditingProjectPathValue] = useState("");
  const [editingIconFor, setEditingIconFor] = useState<string | null>(null);
  const [showUndetected, setShowUndetected] = useState(false);

  // Custom agent creation state
  const [customName, setCustomName] = useState("");
  const [customPath, setCustomPath] = useState("");
  const [customProjectPath, setCustomProjectPath] = useState("");
  const [customIcon, setCustomIcon] = useState<string | null>(null);
  const [addingCustom, setAddingCustom] = useState(false);

  const dragSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  useEffect(() => {
    if (!editingIconFor) return;
    const handlePointer = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest("[data-icon-picker-root]")) {
        setEditingIconFor(null);
      }
    };
    document.addEventListener("mousedown", handlePointer);
    return () => document.removeEventListener("mousedown", handlePointer);
  }, [editingIconFor]);

  const detectedOrCustom = useMemo(
    () => categoryTools.filter((tool) => tool.installed || tool.is_custom),
    [categoryTools]
  );
  const undetectedTools = useMemo(
    () => categoryTools.filter((tool) => !tool.installed && !tool.is_custom),
    [categoryTools]
  );

  const handleBrowsePath = async (setter: (v: string) => void) => {
    const selected = await dialogOpen({ directory: true, multiple: false });
    if (selected && typeof selected === "string") {
      setter(selected);
    }
  };

  const handleToggleTool = async (key: string, enabled: boolean) => {
    setTogglingTools((prev) => new Set(prev).add(key));
    try {
      await api.setToolEnabled(key, enabled);
      await onRefreshTools();
    } catch {
      toast.error(t("common.error"));
    } finally {
      setTogglingTools((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  const handleSavePath = async () => {
    if (!editingPathKey || !editingPathValue.trim()) return;
    try {
      await api.setCustomToolPath(editingPathKey, editingPathValue.trim());
      await onRefreshTools();
      toast.success(t("settings.pathSaved"));
    } catch (e) {
      toast.error(String(e));
    } finally {
      setEditingPathKey(null);
    }
  };

  const handleResetPath = async (key: string) => {
    try {
      await api.resetCustomToolPath(key);
      await onRefreshTools();
      toast.success(t("settings.pathReset"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  const handleSaveProjectPath = async () => {
    if (!editingProjectPathKey) return;
    const trimmed = editingProjectPathValue.trim();
    try {
      await api.setCustomToolProjectPath(editingProjectPathKey, trimmed || null);
      await onRefreshTools();
      toast.success(t("settings.pathSaved"));
      setEditingProjectPathKey(null);
    } catch (e) {
      toast.error(String(e));
    }
  };

  const handleResetProjectPath = async (key: string) => {
    try {
      await api.resetCustomToolProjectPath(key);
      await onRefreshTools();
      toast.success(t("settings.projectPathReset"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  const handleChangeAgentIcon = async (key: string, icon: string | null) => {
    try {
      await api.setCustomToolIcon(key, icon);
      await onRefreshTools();
    } catch (e) {
      toast.error(String(e));
    } finally {
      setEditingIconFor(null);
    }
  };

  const handleRemoveCustomAgent = async (key: string, name: string) => {
    const shouldRemove = await dialogConfirm(
      t("settings.removeCustomAgentConfirm", { name })
    );
    if (!shouldRemove) return;
    try {
      await api.removeCustomTool(key);
      await onRefreshTools();
      toast.success(t("settings.customAgentRemoved"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  const generateCustomAgentKey = useCallback(
    (name: string) => {
      const base = name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
      const seed = base || "agent";
      const existingKeys = new Set(tools.map((tool) => tool.key));
      if (!existingKeys.has(seed)) return seed;
      let n = 2;
      while (existingKeys.has(`${seed}_${n}`)) n += 1;
      return `${seed}_${n}`;
    },
    [tools]
  );

  const handleAddCustomAgent = async () => {
    const trimName = customName.trim();
    const trimPath = customPath.trim();
    const trimProjectPath = customProjectPath.trim();
    if (!trimName || !trimPath) return;
    const trimKey = generateCustomAgentKey(trimName);
    setAddingCustom(true);
    try {
      await api.addCustomTool(
        trimKey,
        trimName,
        trimPath,
        trimProjectPath || undefined,
        customIcon
      );
      await onRefreshTools();
      toast.success(t("settings.customAgentAdded"));
      onCloseAddCustom();
      setCustomName("");
      setCustomPath("");
      setCustomProjectPath("");
      setCustomIcon(null);
    } catch (e) {
      toast.error(String(e));
    } finally {
      setAddingCustom(false);
    }
  };

  const handleAgentDragEnd = useCallback(
    async (event: DragEndEvent, groupKeys: string[]) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      const oldIdx = groupKeys.indexOf(String(active.id));
      const newIdx = groupKeys.indexOf(String(over.id));
      if (oldIdx < 0 || newIdx < 0) return;

      const newGroupKeys = arrayMove(groupKeys, oldIdx, newIdx);
      const fullOrder = tools.map((item) => item.key);
      const groupKeySet = new Set(groupKeys);
      let cursor = 0;
      const newFullOrder = fullOrder.map((k) =>
        groupKeySet.has(k) ? newGroupKeys[cursor++] : k
      );

      try {
        await api.setToolOrder(newFullOrder);
        await onRefreshTools();
      } catch (e) {
        toast.error(getErrorMessage(e, t("common.error")));
      }
    },
    [tools, onRefreshTools, t]
  );

  const renderAgentRow = (agent: ToolInfo, dragHandle?: React.ReactNode) => {
    const report = reportByKey.get(agent.key);
    const count =
      report?.totalOnDisk ?? localCountByAgent[agent.key] ?? skillCountByAgent[agent.key] ?? 0;
    const managed = report?.managedCount ?? skillCountByAgent[agent.key] ?? 0;
    const unmanaged = report?.unmanagedCount ?? Math.max(0, count - managed);
    const anomalies = report?.anomalyCount ?? 0;
    const canOpenWorkspace = agent.installed && agent.enabled;

    const statusLabel = !agent.installed
      ? t("settings.notInstalled")
      : !agent.enabled
        ? t("settings.disableAgent")
        : report?.status === "missing_skills_dir"
          ? t("agentHub.agents.statusMissingDir")
          : agent.is_custom || report?.status === "custom"
            ? t("agentHub.agents.statusCustom")
            : t("agentHub.agents.statusValid");

    const statusTone = !agent.installed || !agent.enabled
      ? "text-faint"
      : report?.status === "missing_skills_dir"
        ? "text-amber-600 dark:text-amber-400"
        : agent.is_custom || report?.status === "custom"
          ? "text-accent-light"
          : "text-emerald-600 dark:text-emerald-400";

    return (
      <div
        className={cn(
          "group flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors",
          canOpenWorkspace ? "hover:bg-surface-hover" : "opacity-80 hover:bg-surface-hover/60"
        )}
      >
        <div className="flex min-w-[260px] flex-1 items-center gap-2.5">
          {dragHandle}
          {agent.is_custom ? (
            <div className="relative shrink-0" data-icon-picker-root>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setEditingIconFor((current) =>
                    current === agent.key ? null : agent.key
                  );
                }}
                title={t("settings.changeAgentIcon")}
                className="outline-none"
              >
                <AgentIcon
                  agentKey={agent.key}
                  iconOverride={agent.icon}
                  displayName={agent.display_name}
                  className="h-8 w-8 rounded-lg ring-offset-1 hover:ring-2 hover:ring-accent"
                />
              </button>
              {editingIconFor === agent.key && (
                <div className="absolute left-0 top-full z-20 mt-1 w-56 rounded-xl border border-border bg-surface p-1.5 shadow-lg">
                  <AgentIconPicker
                    value={agent.icon}
                    onChange={(icon) => void handleChangeAgentIcon(agent.key, icon)}
                  />
                </div>
              )}
            </div>
          ) : (
            <AgentIcon
              agentKey={agent.key}
              displayName={agent.display_name}
              className="h-8 w-8 shrink-0 rounded-lg"
            />
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!canOpenWorkspace}
                onClick={() => canOpenWorkspace && navigate(`${basePath}/${agent.key}`)}
                className={cn(
                  "truncate text-[14px] font-semibold outline-none",
                  canOpenWorkspace
                    ? "text-primary hover:text-accent-light cursor-pointer"
                    : "text-muted cursor-default"
                )}
              >
                {agent.display_name}
              </button>
              <span className="text-faint">·</span>
              <span className={cn("text-[12px] font-medium", statusTone)}>
                {statusLabel}
              </span>
              {agent.has_path_override && !agent.is_custom && (
                <>
                  <span className="text-faint">·</span>
                  <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    {t("settings.pathOverridden")}
                  </span>
                </>
              )}
            </div>

            {/* Inline path viewer / editor */}
            {editingPathKey === agent.key ? (
              <div className="mt-1 flex max-w-[440px] items-center gap-1">
                <input
                  type="text"
                  value={editingPathValue}
                  onChange={(e) => setEditingPathValue(e.target.value)}
                  className="h-7 min-w-0 flex-1 rounded-lg border border-border-subtle bg-background px-2 font-mono text-[12px] text-secondary outline-none focus:border-accent"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleSavePath();
                    if (e.key === "Escape") setEditingPathKey(null);
                  }}
                />
                <button
                  type="button"
                  onClick={() => void handleBrowsePath(setEditingPathValue)}
                  className="rounded-md p-1 text-muted hover:text-accent outline-none"
                  title={t("settings.selectFolder")}
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleSavePath()}
                  className="rounded-md p-1 text-emerald-600 hover:bg-surface-active dark:text-emerald-400 outline-none"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditingPathKey(null)}
                  className="rounded-md p-1 text-muted hover:text-secondary outline-none"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <span
                  className="truncate font-mono text-[12px] text-muted"
                  title={agent.skills_dir}
                >
                  {compactHomePath(agent.skills_dir)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingPathKey(agent.key);
                    setEditingPathValue(agent.skills_dir);
                  }}
                  className="rounded-md p-0.5 text-faint opacity-0 transition-opacity hover:text-accent group-hover:opacity-100 outline-none"
                  title={t("settings.editPath")}
                >
                  <Pencil className="h-3 w-3" />
                </button>
                {agent.has_path_override && !agent.is_custom && (
                  <button
                    type="button"
                    onClick={() => void handleResetPath(agent.key)}
                    className="rounded-md p-0.5 text-faint opacity-0 transition-opacity hover:text-amber-500 group-hover:opacity-100 outline-none"
                    title={t("settings.resetPath")}
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                )}
                {editingProjectPathKey === agent.key ? (
                  <span className="inline-flex items-center gap-1">
                    <input
                      type="text"
                      value={editingProjectPathValue}
                      onChange={(e) => setEditingProjectPathValue(e.target.value)}
                      placeholder={t("settings.projectSkillsPathPlaceholder")}
                      className="h-6 w-36 rounded-md border border-border-subtle bg-background px-1.5 font-mono text-[11px] text-secondary outline-none focus:border-accent"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void handleSaveProjectPath();
                        if (e.key === "Escape") setEditingProjectPathKey(null);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveProjectPath()}
                      className="p-0.5 text-emerald-600 dark:text-emerald-400 outline-none"
                    >
                      <Check className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingProjectPathKey(null)}
                      className="p-0.5 text-muted outline-none"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ) : agent.project_relative_skills_dir ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-faint">
                    <span>·</span>
                    <span>{agent.project_relative_skills_dir}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProjectPathKey(agent.key);
                        setEditingProjectPathValue(agent.project_relative_skills_dir ?? "");
                      }}
                      className="p-0.5 text-faint opacity-0 transition-opacity hover:text-accent group-hover:opacity-100 outline-none"
                      title={t("settings.editPath")}
                    >
                      <Pencil className="h-2.5 w-2.5" />
                    </button>
                    {!agent.is_custom && agent.has_project_path_override && (
                      <button
                        type="button"
                        onClick={() => void handleResetProjectPath(agent.key)}
                        className="p-0.5 text-faint opacity-0 transition-opacity hover:text-amber-500 group-hover:opacity-100 outline-none"
                        title={t("settings.resetPath")}
                      >
                        <RotateCcw className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </span>
                ) : null}
              </div>
            )}
          </div>
        </div>

        {/* Right: Metrics + Toggle + Action */}
        <div className="flex shrink-0 items-center gap-4">
          {agent.installed && (
            <div className="hidden sm:flex items-center gap-3 text-[12px] tabular-nums text-muted">
              <span>
                {t("agentHub.agents.totalDisk")}{" "}
                <strong className="font-semibold text-primary">{count}</strong>
              </span>
              <span>
                {t("agentHub.agents.managed")}{" "}
                <strong className="font-semibold text-emerald-600 dark:text-emerald-400">
                  {managed}
                </strong>
              </span>
              {(unmanaged > 0 || anomalies > 0) && (
                <span
                  className={cn(
                    "font-medium",
                    anomalies > 0 ? "text-danger" : "text-amber-600 dark:text-amber-400"
                  )}
                >
                  {anomalies > 0
                    ? `${t("agentHub.agents.anomalies")} ${anomalies}`
                    : `${t("agentHub.agents.unmanaged")} ${unmanaged}`}
                </span>
              )}
            </div>
          )}

          <div className="flex items-center gap-2.5">
            {agent.is_custom && (
              <button
                type="button"
                onClick={() => void handleRemoveCustomAgent(agent.key, agent.display_name)}
                className="rounded-md p-1 text-faint opacity-0 transition-opacity hover:text-danger group-hover:opacity-100 outline-none"
                title={t("settings.removeCustomAgent")}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}

            <ToggleSwitch
              checked={agent.installed && agent.enabled}
              disabled={!agent.installed}
              loading={togglingTools.has(agent.key)}
              onChange={() => void handleToggleTool(agent.key, !agent.enabled)}
              title={
                !agent.installed
                  ? (t("settings.notInstalled") as string)
                  : agent.enabled
                    ? (t("settings.disableAgent") as string)
                    : (t("settings.enableAgent") as string)
              }
            />

            {canOpenWorkspace && (
              <button
                type="button"
                onClick={() => navigate(`${basePath}/${agent.key}`)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-accent-light transition-colors hover:bg-accent-bg outline-none"
              >
                <span>{t("agentHub.agents.manageSkills")}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {showAddCustom && (
        <div className="app-panel p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-semibold text-primary">
              {t("settings.addCustomAgent")}
            </h3>
            <button
              type="button"
              onClick={onCloseAddCustom}
              className="rounded-md p-1 text-muted hover:text-secondary outline-none"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] text-muted">
                {t("settings.agentName")}
              </label>
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder={t("settings.agentNamePlaceholder")}
                className="app-input w-full bg-background"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] text-muted">
                {t("settings.skillsPath")}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={customPath}
                  onChange={(e) => setCustomPath(e.target.value)}
                  placeholder={t("settings.skillsPathPlaceholder")}
                  className="app-input min-w-0 flex-1 bg-background font-mono"
                />
                <button
                  type="button"
                  onClick={() => void handleBrowsePath(setCustomPath)}
                  className="app-button-secondary px-2.5 py-2"
                  title={t("settings.selectFolder")}
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[12px] text-muted">
              {t("settings.projectSkillsPath")}
            </label>
            <input
              type="text"
              value={customProjectPath}
              onChange={(e) => setCustomProjectPath(e.target.value)}
              placeholder={t("settings.projectSkillsPathPlaceholder")}
              className="app-input w-full bg-background font-mono"
            />
            <p className="mt-1 text-[12px] text-muted">
              {t("settings.projectSkillsPathDesc")}
            </p>
          </div>
          <AgentIconPicker
            value={customIcon}
            onChange={setCustomIcon}
            label={t("settings.agentIcon")}
            noneLabel={t("settings.noIcon")}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onCloseAddCustom}
              className="app-button-secondary"
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              onClick={() => void handleAddCustomAgent()}
              disabled={addingCustom || !customName.trim() || !customPath.trim()}
              className="app-button-primary"
            >
              {addingCustom ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              {t("settings.addAgent")}
            </button>
          </div>
        </div>
      )}

      {detectedOrCustom.length > 0 && (
        <div className="app-panel overflow-hidden divide-y divide-border-subtle">
          <DndContext
            sensors={dragSensors}
            collisionDetection={closestCenter}
            onDragEnd={(e) =>
              void handleAgentDragEnd(
                e,
                detectedOrCustom.map((item) => item.key)
              )
            }
          >
            <SortableContext
              items={detectedOrCustom.map((item) => item.key)}
              strategy={verticalListSortingStrategy}
            >
              {detectedOrCustom.map((agent) => (
                <SortableAgentRow
                  key={agent.key}
                  agentKey={agent.key}
                  dragLabel={t("settings.dragToReorder")}
                >
                  {(handle) => renderAgentRow(agent, handle)}
                </SortableAgentRow>
              ))}
            </SortableContext>
          </DndContext>
        </div>
      )}

      {undetectedTools.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowUndetected((value) => !value)}
            className="mb-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted transition-colors hover:text-primary outline-none"
          >
            {showUndetected ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            {t("settings.otherAgentsSection", { count: undetectedTools.length })}
          </button>
          {showUndetected && (
            <div className="app-panel overflow-hidden divide-y divide-border-subtle">
              {undetectedTools.map((agent) => (
                <div key={agent.key}>{renderAgentRow(agent)}</div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

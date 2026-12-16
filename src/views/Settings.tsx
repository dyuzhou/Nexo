import { useState, useEffect } from "react";
import {
  Folder,
  FolderOpen,
  RefreshCw,
  Link as LinkIcon,
  Unlink,
  Copy,
  Settings2,
  Github,
  Globe,
  Loader2,
  ExternalLink,
  Sun,
  Moon,
  Monitor,
  AlertTriangle,
  BookOpen,
  Bug,
  Download,
  FileArchive,
  Type,
  Pencil,
  RotateCcw,
  X,
  Check,
  ChevronDown,
  ChevronRight,
  Sparkles,
  Bot,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  isTauriRuntime,
  safeGetVersion as getVersion,
  safeOpenUrl as openUrl,
  safeListen as listen,
  safeClipboardWriteText as clipboardWriteText,
  safeCheckUpdater as checkUpdater,
  safeDialogOpen as dialogOpen,
} from "../lib/tauriPlugins";
import { useNavigate } from "react-router-dom";
import { cn, compactHomePath } from "../utils";
import { useApp } from "../context/AppContext";
import { useThemeContext } from "../context/ThemeContext";
import { ToggleSwitch } from "../components/ToggleSwitch";
import { WhatsNewDialog } from "../components/WhatsNewDialog";
import { loadChangelog, selectWhatsNew, type ChangelogEntry } from "../lib/changelog";
import * as api from "../lib/tauri";
import { applyTextSize } from "../lib/textScale";
import { getErrorMessage } from "../lib/error";
import { IS_MACOS, IS_WINDOWS } from "../lib/platform";
import type { Theme } from "../hooks/useTheme";

/** Platforms whose updater artifact can replace the running install.
 *
 *  Linux is excluded on purpose: only the AppImage can be updated in place,
 *  and a .deb/.rpm install is indistinguishable from it here, so those users
 *  keep the download link rather than a button that fails for half of them. */
const CAN_INSTALL_IN_APP = IS_WINDOWS || IS_MACOS;

const RESTART_TOAST_ID = "app-update-restart";

export function Settings() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { tools, refreshManagedSkills, refreshAppData, openHelp, appUpdate, refreshAppUpdate } = useApp();
  const { theme, setTheme } = useThemeContext();
  const [syncMode, setSyncMode] = useState("symlink");
  const [savingSyncMode, setSavingSyncMode] = useState(false);
  const [closeAction, setCloseAction] = useState("");
  const [showTrayIcon, setShowTrayIcon] = useState(true);
  const [openingRepo, setOpeningRepo] = useState(false);
  const [openingGithub, setOpeningGithub] = useState(false);
  const [reportingIssue, setReportingIssue] = useState(false);
  const [exportingLogs, setExportingLogs] = useState(false);
  const [lastPanic, setLastPanic] = useState<api.PanicInfo | null>(null);
  const [repoWarnings, setRepoWarnings] = useState<string[]>([]);
  const [centralRepoPath, setCentralRepoPath] = useState("");
  const [centralRepoPathOverride, setCentralRepoPathOverride] = useState<string | null>(null);
  const [centralRepoPendingPath, setCentralRepoPendingPath] = useState<string | null>(null);
  const [editingCentralRepoPath, setEditingCentralRepoPath] = useState(false);
  const [centralRepoPathInput, setCentralRepoPathInput] = useState("");
  const [savingCentralRepoPath, setSavingCentralRepoPath] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [appVersion, setAppVersion] = useState("");
  // This version's "What's new"; empty hides the entry point.
  const [currentRelease, setCurrentRelease] = useState<ChangelogEntry[]>([]);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [gitRemoteInput, setGitRemoteInput] = useState("");
  const [gitRemoteSaving, setGitRemoteSaving] = useState(false);
  const [gitRemoteDisconnecting, setGitRemoteDisconnecting] = useState(false);
  const [gitEngineGit2, setGitEngineGit2] = useState(false);
  // Object merge is the default since 3d-β; "system" is the opt-out.
  const [gitMergeEngineObject, setGitMergeEngineObject] = useState(true);
  const [proxyInput, setProxyInput] = useState("");
  const [proxySaving, setProxySaving] = useState(false);
  const [textSize, setTextSize] = useState("default");
  const [autoUpdateInterval, setAutoUpdateInterval] = useState("off");
  const [autoUpdateApply, setAutoUpdateApply] = useState("off");
  const [autoUpdateLastRun, setAutoUpdateLastRun] = useState<string | null>(null);

  const GITHUB_URL = "https://github.com/dyuzhou/Nexo";
  const WEBSITE_URL = "https://skillsmanager.dev";

  const handleBrowsePath = async (setter: (v: string) => void) => {
    const selected = await dialogOpen({ directory: true, multiple: false });
    if (selected && typeof selected === "string") {
      setter(selected);
    }
  };

  useEffect(() => {
    api.checkLastPanic().then(setLastPanic).catch(() => {});
    api.getCentralRepoWarnings().then(setRepoWarnings).catch(() => {});
    getVersion().then(setAppVersion).catch(() => {});
  }, []);

  useEffect(() => {
    if (!appVersion) return;
    let cancelled = false;
    loadChangelog(i18n.language)
      .then((entries) => {
        if (!cancelled) setCurrentRelease(selectWhatsNew(entries, appVersion, null));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [appVersion, i18n.language]);

  useEffect(() => {
    api.getSettings("sync_mode").then((v) => { if (v) setSyncMode(v); });
    api.getSettings("proxy_url").then((v) => { setProxyInput(v ?? ""); });
    api.getSettings("close_action").then((v) => { setCloseAction(v ?? ""); });
    api.getSettings("show_tray_icon").then((v) => {
      const normalized = (v ?? "true").trim().toLowerCase();
      setShowTrayIcon(!(normalized === "false" || normalized === "0" || normalized === "no" || normalized === "off"));
    });
    api.getSettings("text_size").then((v) => { if (v) { setTextSize(v); applyTextSize(v); } });
    api.getSettings("auto_update_check_interval").then((v) => { if (v) setAutoUpdateInterval(v); });
    api.getSettings("auto_update_apply").then((v) => { if (v) setAutoUpdateApply(v); });
    // The `skills-auto-updated` listener may populate this concurrently, so
    // keep whichever timestamp is newer rather than blindly overwriting.
    api.getSettings("auto_update_last_run_at").then((v) => {
      if (!v) return;
      setAutoUpdateLastRun((prev) =>
        prev && Date.parse(prev) >= Date.parse(v) ? prev : v
      );
    });
    api.getCentralRepoPath().then((path) => {
      setCentralRepoPath(path);
      setCentralRepoPathInput(path);
    }).catch(() => {});
    api.getCentralRepoPathOverride().then(setCentralRepoPathOverride).catch(() => {});
    api.getCentralRepoPendingPath().then(setCentralRepoPendingPath).catch(() => {});

    // The saved setting is the single source of truth. Do not backfill from
    // `.git/config` — that made a cleared URL reappear on reopen (#260).
    api.getSettings("git_backup_remote_url").then((v) => {
      setGitRemoteInput(v?.trim() || "");
    }).catch(() => {});
    api.getSettings("git_backup_engine").then((v) => {
      setGitEngineGit2(v?.trim() === "git2");
    }).catch(() => {});
    api.getSettings("merge_engine").then((v) => {
      setGitMergeEngineObject((v ?? "").trim() !== "system");
    }).catch(() => {});
  }, []);

  const handleSyncModeChange = async (mode: string) => {
    if (savingSyncMode) return;
    setSyncMode(mode);
    setSavingSyncMode(true);
    try {
      // Saving the mode also converts the deployments made in the old mode
      // (#654), so a failure here names what is still on the old mode.
      await api.setSettings("sync_mode", mode);
    } catch (e) {
      toast.error(getErrorMessage(e, t("common.error")));
    } finally {
      setSavingSyncMode(false);
      await refreshManagedSkills();
    }
  };

  const handleCloseActionChange = async (action: string) => {
    if (action === "hide" && !showTrayIcon) return;
    setCloseAction(action);
    await api.setSettings("close_action", action);
  };

  const handleShowTrayIconChange = async (enabled: boolean) => {
    setShowTrayIcon(enabled);
    await api.setSettings("show_tray_icon", enabled ? "true" : "false");
    if (!enabled && closeAction === "hide") {
      setCloseAction("close");
      await api.setSettings("close_action", "close");
    }
  };

  const handleLanguageChange = async (lng: string) => {
    localStorage.setItem("language", lng);
    await i18n.changeLanguage(lng);
    await api.setSettings("language", lng);
    if (!isTauriRuntime()) {
      await refreshAppData();
    }
  };

  const handleTextSizeChange = (size: string) => {
    setTextSize(size);
    applyTextSize(size);
    api.setSettings("text_size", size);
  };

  const handleAutoUpdateIntervalChange = async (value: string) => {
    setAutoUpdateInterval(value);
    await api.setSettings("auto_update_check_interval", value);
  };

  const handleAutoUpdateApplyChange = async (value: string) => {
    setAutoUpdateApply(value);
    await api.setSettings("auto_update_apply", value);
  };

  // Keep the last-run timestamp in sync with both the background scheduler
  // and the tray's manual "Check for skill updates" so the user doesn't see
  // a stale value if Settings is open. Backend always persists `last_run_at`
  // first and then emits with the same `ran_at`, so reading from the payload
  // avoids a follow-up DB roundtrip.
  useEffect(() => {
    type AutoUpdatedPayload = { ran_at?: string };
    const unlistenPromise = listen<AutoUpdatedPayload>("skills-auto-updated", (event) => {
      const ranAt = event.payload?.ran_at;
      if (ranAt) {
        setAutoUpdateLastRun(ranAt);
      }
    });
    return () => {
      unlistenPromise
        .then((unlisten) => unlisten())
        .catch(() => {});
    };
  }, []);

  const handleOpenRepoInFinder = async () => {
    try {
      setOpeningRepo(true);
      await api.openCentralRepoFolder();
    } catch (error) {
      console.error("Failed to open central repository folder", error);
      toast.error(t("common.error"));
    } finally {
      setOpeningRepo(false);
    }
  };

  const handleStartEditCentralRepoPath = () => {
    setCentralRepoPathInput(centralRepoPathOverride ?? centralRepoPath);
    setEditingCentralRepoPath(true);
  };

  const handleSaveCentralRepoPath = async () => {
    const trimmed = centralRepoPathInput.trim();
    if (!trimmed) {
      toast.error(t("settings.repoPathEmpty"));
      return;
    }
    setSavingCentralRepoPath(true);
    try {
      // The running session keeps using the current library; the move
      // happens at the next launch.
      const nextPath = await api.setCentralRepoPath(trimmed);
      setCentralRepoPathOverride(nextPath);
      const pending = await api.getCentralRepoPendingPath();
      setCentralRepoPendingPath(pending);
      setEditingCentralRepoPath(false);
      toast.success(t("settings.repoPathSaved"));
      if (pending) toast.info(t("settings.repoPathRestartNotice"));
    } catch (error) {
      toast.error(centralRepoPathError(error));
    } finally {
      setSavingCentralRepoPath(false);
    }
  };

  // The backend refuses a move the next launch could not make as
  // "<CODE>: <folder>" (`central_repo.rs`). Match the code exactly: the folder
  // name itself may contain either code.
  const centralRepoPathError = (error: unknown) => {
    const message = getErrorMessage(error, t("common.error"));
    const separator = message.indexOf(": ");
    const code = separator === -1 ? "" : message.slice(0, separator);
    const path = compactHomePath(message.slice(separator + 2));
    if (code === "REPO_TARGET_NOT_EMPTY") {
      return t("settings.repoPathTargetNotEmpty", { path });
    }
    if (code === "REPO_TARGET_INSIDE_LIBRARY") {
      return t("settings.repoPathTargetInsideLibrary", { path });
    }
    return message;
  };

  const handleResetCentralRepoPath = async () => {
    setSavingCentralRepoPath(true);
    try {
      const nextPath = await api.setCentralRepoPath(null);
      setCentralRepoPathOverride(null);
      setCentralRepoPathInput(nextPath);
      const pending = await api.getCentralRepoPendingPath();
      setCentralRepoPendingPath(pending);
      setEditingCentralRepoPath(false);
      toast.success(t("settings.repoPathReset"));
      if (pending) toast.info(t("settings.repoPathRestartNotice"));
    } catch (error) {
      toast.error(centralRepoPathError(error));
    } finally {
      setSavingCentralRepoPath(false);
    }
  };

  const handleOpenGithub = async () => {
    try {
      setOpeningGithub(true);
      await openUrl(GITHUB_URL);
    } catch (error) {
      console.error("Failed to open GitHub repository", error);
      toast.error(t("common.error"));
    } finally {
      setOpeningGithub(false);
    }
  };

  const handleExportLogs = async () => {
    setExportingLogs(true);
    try {
      const result = await api.exportLogsZip();
      toast.success(t("settings.exportLogsDone", { count: result.file_count }), {
        description: result.zip_path,
      });
    } catch (error) {
      console.error("Failed to export logs", error);
      toast.error(t("settings.exportLogsFailed"));
    } finally {
      setExportingLogs(false);
    }
  };

  const handleDismissPanic = async () => {
    try {
      await api.clearLastPanic();
    } catch (err) {
      console.warn("Failed to clear last_panic.log", err);
    }
    setLastPanic(null);
  };

  const handleReportIssue = async () => {
    setReportingIssue(true);
    try {
      const [info, logExcerpt, panicInfo] = await Promise.all([
        api.getDiagnosticInfo(),
        api.getRecentLogExcerpt().catch((err) => {
          console.warn("Failed to read log excerpt", err);
          return null;
        }),
        api.checkLastPanic().catch(() => null),
      ]);
      const enabledBuiltin = enabledTools
        .filter((tool) => !tool.is_custom)
        .map((tool) => tool.key);
      const enabledCustomCount = enabledTools.filter((tool) => tool.is_custom).length;
      const agentsLine = enabledBuiltin.length === 0 && enabledCustomCount === 0
        ? "(none)"
        : [
            enabledBuiltin.join(", "),
            enabledCustomCount > 0 ? `${enabledCustomCount} custom` : "",
          ].filter(Boolean).join(", ");
      const parts = [
        "**Diagnostics** (auto-collected by Nexo)",
        "",
        `- App version: \`${info.app_version}\``,
        `- OS: \`${info.os} ${info.os_version} (${info.arch})\``,
        `- UI locale: \`${i18n.language}\``,
        `- Enabled agents: ${agentsLine}`,
        `- Central repo: \`${info.central_repo_path}\`${info.central_repo_path_overridden ? " (custom path)" : ""}`,
      ];
      if (panicInfo) {
        parts.push(
          "",
          `**Last panic** (${panicInfo.timestamp})`,
          "",
          "```",
          panicInfo.message,
          "```",
        );
      }
      if (logExcerpt) {
        parts.push(
          "",
          `**Recent log** (\`${logExcerpt.log_path}\`, ${logExcerpt.line_count} lines${logExcerpt.has_warnings ? ", includes warnings/errors" : ""})`,
          "",
          "```log",
          logExcerpt.excerpt,
          "```",
          "",
          `> ${t("settings.reportIssueExportHint")}`,
        );
      }
      const md = parts.join("\n");
      let copied = false;
      try {
        await clipboardWriteText(md);
        copied = true;
      } catch (err) {
        console.error("Clipboard write failed", err);
        try {
          await navigator.clipboard.writeText(md);
          copied = true;
        } catch (err2) {
          console.error("Browser clipboard fallback also failed", err2);
        }
      }
      try {
        await openUrl(`${GITHUB_URL}/issues/new?template=bug_report.md`);
      } catch (err) {
        console.error("Failed to open issue page", err);
      }
      if (copied) {
        toast.success(t("settings.diagnosticsCopied"));
        if (panicInfo) {
          try {
            await api.clearLastPanic();
          } catch (err) {
            console.warn("Failed to clear last_panic.log", err);
          }
          setLastPanic(null);
        }
      } else {
        toast.message(t("settings.diagnosticsCopyManual"), { description: md });
      }
    } catch (error) {
      console.error("Failed to prepare diagnostics", error);
      toast.error(t("common.error"));
    } finally {
      setReportingIssue(false);
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const info = await refreshAppUpdate();
      if (info.has_update) {
        toast.info(t("settings.updateAvailable", { version: info.latest_version }));
      } else {
        toast.success(t("settings.noUpdate"));
      }
    } catch {
      toast.error(t("settings.updateError"));
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleAutoUpdate = async () => {
    setInstalling(true);
    try {
      // Read-only image or Gatekeeper-translocated copy: the updater would
      // download the whole bundle and only then fail to swap it, so stop first
      // and say what to do instead.
      const blocker = await api.updateInstallBlocker();
      if (blocker) {
        toast.error(t("settings.updateRelocate"));
        return;
      }
      // The updater plugin does not inherit the app's proxy setting the way
      // `check_app_update` does. Without this, a user behind a proxy is told a
      // new version exists and then cannot install it. The proxy given to
      // check() is carried through to the download.
      const proxy = (await api.getSettings("proxy_url")) || undefined;
      const update = await checkUpdater(proxy ? { proxy } : undefined);
      if (!update) {
        toast.success(t("settings.noUpdate"));
        return;
      }
      toast.info(t("settings.installing"));
      await update.downloadAndInstall();
      // Installing was the user's choice; restarting is a second one. Offered
      // as a toast action rather than a modal so a stray keypress cannot end
      // the session mid-task, and it stays up until acted on.
      toast.success(t("settings.restartToApply"), {
        id: RESTART_TOAST_ID,
        duration: Infinity,
        action: {
          label: t("settings.restartNow"),
          onClick: () => {
            api.restartApp().catch((err) => {
              toast.error(getErrorMessage(err, t("common.error")));
            });
          },
        },
      });
    } catch (err) {
      console.error("In-app update failed:", err);
      toast.error(t("settings.updateError"));
      if (appUpdate?.release_url) {
        await openUrl(appUpdate.release_url);
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleSaveGitRemote = async () => {
    setGitRemoteSaving(true);
    try {
      // Credentials embedded in the URL go to the OS keychain; only the
      // sanitized URL is persisted (backup redesign §3.7).
      const trimmed = gitRemoteInput.trim();
      const effective = trimmed ? await api.gitBackupSanitizeRemoteUrl(trimmed) : "";
      await api.setSettings("git_backup_remote_url", effective);
      setGitRemoteInput(effective);
      toast.success(t("settings.gitConfigSaved"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setGitRemoteSaving(false);
    }
  };

  const handleDisconnectGitRemote = async () => {
    setGitRemoteDisconnecting(true);
    try {
      await api.gitBackupRemoveRemote();
      setGitRemoteInput("");
      toast.success(t("settings.gitDisconnected"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setGitRemoteDisconnecting(false);
    }
  };

  const handleSaveProxy = async () => {
    const trimmed = proxyInput.trim();
    if (trimmed && !/^(https?|socks5):\/\//i.test(trimmed)) {
      toast.error(t("settings.proxyUrlInvalid"));
      return;
    }
    setProxySaving(true);
    try {
      await api.setSettings("proxy_url", trimmed);
      toast.success(t("settings.proxyUrlSaved"));
    } catch {
      toast.error(t("common.error"));
    } finally {
      setProxySaving(false);
    }
  };

  // Compose the shared control classes from index.css rather than a parallel
  // set — bg-background keeps fields readable against the surface-colored panel.
  const fieldClass = "app-input bg-background";
  const actionButtonClass = "app-button-secondary gap-1.5";
  const segmentedButtonClass = "app-segmented-button flex items-center gap-1.5";

  const themeOptions: Array<{ value: Theme; label: string; icon: typeof Sun }> = [
    { value: "light", label: t("settings.themeLight"), icon: Sun },
    { value: "dark", label: t("settings.themeDark"), icon: Moon },
    { value: "system", label: t("settings.themeSystem"), icon: Monitor },
  ];
  const installedTools = tools.filter((tool) => tool.installed);
  const enabledTools = installedTools.filter((tool) => tool.enabled);
  const autoUpdateIntervalOptions = [
    { value: "off", label: t("settings.autoUpdate.intervalOff") },
    { value: "1h", label: t("settings.autoUpdate.interval1h") },
    { value: "6h", label: t("settings.autoUpdate.interval6h") },
    { value: "24h", label: t("settings.autoUpdate.interval24h") },
  ] as const;
  const autoUpdateApplyOptions = [
    { value: "off", label: t("settings.autoUpdate.applyOff") },
    { value: "on", label: t("settings.autoUpdate.applyOn") },
  ] as const;
  const displayedRepoPath = centralRepoPath
    ? compactHomePath(centralRepoPath)
    : t("common.loading");

  return (
    <div className="app-page app-page-narrow">
      <div className="app-page-header">
        <h1 className="app-page-title flex items-center gap-2">
          <Settings2 className="w-4 h-4 text-accent" />
          {t("settings.title")}
        </h1>
      </div>

      <div className="space-y-6">
        {/* Agent Management shortcut (single source of truth at /global-workspace) */}
        <section>
          <div className="app-panel flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-bg text-accent">
                <Bot className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-[14px] font-semibold text-primary">
                  {t("settings.supportedAgents")}
                </h2>
                <p className="mt-0.5 text-[12px] text-muted tabular-nums">
                  {t("settings.detectedAgents")} {installedTools.length}/{tools.length} · {t("settings.enabledAgents")} {enabledTools.length}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate("/global-workspace")}
              className="app-button-secondary gap-1.5 py-1.5"
            >
              <span>{t("agentHub.overview.viewAllAgents")}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>

        {/* Global config */}
        <section>
          <h2 className="app-section-title mb-3">
            {t("settings.globalConfig")}
          </h2>
          <div className="app-panel overflow-hidden divide-y divide-border-faint">
            {/* Repo path */}
            <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
              <div className="min-w-0 flex-1">
                <h3 className="text-[14px] font-semibold text-primary">{t("settings.repoPath")}</h3>
                <p className="mt-0.5 text-[12px] text-muted">{t("settings.repoPathDesc")}</p>
              </div>
              <div className="flex max-w-full flex-wrap items-center gap-2">
                {editingCentralRepoPath ? (
                  <div className="flex min-w-[320px] max-w-full items-center gap-1">
                    <input
                      type="text"
                      value={centralRepoPathInput}
                      onChange={(e) => setCentralRepoPathInput(e.target.value)}
                      className={`${fieldClass} min-w-0 flex-1 font-mono`}
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void handleSaveCentralRepoPath();
                        if (e.key === "Escape") {
                          setCentralRepoPathInput(centralRepoPathOverride ?? centralRepoPath);
                          setEditingCentralRepoPath(false);
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => handleBrowsePath(setCentralRepoPathInput)}
                      disabled={savingCentralRepoPath}
                      className={`${actionButtonClass} text-muted hover:text-secondary`}
                    >
                      <FolderOpen className="w-3 h-3" />
                      {t("settings.selectFolder")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveCentralRepoPath()}
                      disabled={savingCentralRepoPath}
                      className={`${actionButtonClass} border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/5 dark:text-emerald-400`}
                    >
                      {savingCentralRepoPath ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Check className="w-3 h-3" />
                      )}
                      {t("common.save")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCentralRepoPathInput(centralRepoPathOverride ?? centralRepoPath);
                        setEditingCentralRepoPath(false);
                      }}
                      disabled={savingCentralRepoPath}
                      className={`${actionButtonClass} text-muted hover:text-secondary`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-border-subtle bg-background px-3 py-2">
                    <Folder className="w-3 h-3 text-muted" />
                    <span className="truncate text-[13px] font-mono text-tertiary">{displayedRepoPath}</span>
                  </div>
                )}
                {!editingCentralRepoPath && (
                  <button
                    type="button"
                    onClick={handleStartEditCentralRepoPath}
                    className={`${actionButtonClass} text-muted hover:text-secondary`}
                  >
                    <Pencil className="w-3 h-3" />
                    {t("settings.changeDir")}
                  </button>
                )}
                {!editingCentralRepoPath && centralRepoPathOverride && (
                  <button
                    type="button"
                    onClick={() => void handleResetCentralRepoPath()}
                    disabled={savingCentralRepoPath}
                    className={`${actionButtonClass} text-muted hover:text-secondary`}
                  >
                    {savingCentralRepoPath ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <RotateCcw className="w-3 h-3" />
                    )}
                    {t("settings.resetPath")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleOpenRepoInFinder}
                  disabled={openingRepo}
                  className={cn(
                    actionButtonClass,
                    "border-accent-border bg-accent-bg text-accent",
                    "hover:border-accent hover:bg-accent-bg",
                    openingRepo && "cursor-wait opacity-70"
                  )}
                >
                  {openingRepo ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <ExternalLink className="w-3 h-3" />
                  )}
                  {t("settings.openInFinder")}
                </button>
              </div>
              <div className="w-full text-[12px] text-muted">
                {centralRepoPendingPath ? (
                  <span className="text-amber-600 dark:text-amber-400">
                    {t("settings.repoPathPendingHint", {
                      path: compactHomePath(centralRepoPendingPath),
                    })}
                  </span>
                ) : centralRepoPathOverride ? (
                  t("settings.repoPathCustomHint")
                ) : (
                  t("settings.repoPathDefaultHint")
                )}
              </div>
              {/* Why this session is not on the configured path, next to it. */}
              {repoWarnings.length > 0 && (
                <div className="flex w-full items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-300" />
                  <div className="min-w-0 flex-1 space-y-1 text-[13px] text-amber-800 dark:text-amber-300">
                    {repoWarnings.map((code) => (
                      <p key={code}>{t(`settings.repoWarning_${code}`)}</p>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Sync mode */}
            <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
              <div className="min-w-0 flex-1">
                <h3 className="text-[14px] font-semibold text-primary">{t("settings.syncMode")}</h3>
                <p className="mt-0.5 text-[12px] text-muted">{t("settings.syncModeDesc")}</p>
              </div>
              <div className="app-segmented flex-wrap bg-background">
                <button
                  onClick={() => handleSyncModeChange("symlink")}
                  disabled={savingSyncMode}
                  className={cn(
                    segmentedButtonClass,
                    syncMode === "symlink" ? "bg-surface-active text-secondary" : "text-muted hover:text-tertiary"
                  )}
                >
                  <LinkIcon className="w-3 h-3" /> {t("settings.symlink")}
                </button>
                <button
                  onClick={() => handleSyncModeChange("copy")}
                  disabled={savingSyncMode}
                  className={cn(
                    segmentedButtonClass,
                    syncMode === "copy" ? "bg-surface-active text-secondary" : "text-muted hover:text-tertiary"
                  )}
                >
                  <Copy className="w-3 h-3" /> {t("settings.copy")}
                </button>
              </div>
            </div>

            {/* Theme */}
            <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
              <div className="min-w-0 flex-1">
                <h3 className="text-[14px] font-semibold text-primary">{t("settings.theme")}</h3>
                <p className="mt-0.5 text-[12px] text-muted">{t("settings.themeDesc")}</p>
              </div>
              <div className="app-segmented flex-wrap bg-background">
                {themeOptions.map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.value}
                      onClick={() => setTheme(opt.value)}
                      className={cn(
                        segmentedButtonClass,
                        theme === opt.value ? "bg-surface-active text-secondary" : "text-muted hover:text-tertiary"
                      )}
                    >
                      <Icon className="w-3 h-3" /> {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Text size */}
            <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
              <div className="min-w-0 flex-1">
                <h3 className="text-[14px] font-semibold text-primary">{t("settings.textSize")}</h3>
                <p className="mt-0.5 text-[12px] text-muted">{t("settings.textSizeDesc")}</p>
              </div>
              <div className="app-segmented flex-wrap bg-background">
                {([
                  { value: "small", label: t("settings.textSizeSmall") },
                  { value: "default", label: t("settings.textSizeDefault") },
                  { value: "large", label: t("settings.textSizeLarge") },
                  { value: "xlarge", label: t("settings.textSizeXLarge") },
                ] as const).map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => handleTextSizeChange(opt.value)}
                    className={cn(
                      segmentedButtonClass,
                      textSize === opt.value ? "bg-surface-active text-secondary" : "text-muted hover:text-tertiary"
                    )}
                  >
                    {opt.value === "small" && <Type className="w-2.5 h-2.5" />}
                    {opt.value === "default" && <Type className="w-3 h-3" />}
                    {opt.value === "large" && <Type className="w-3.5 h-3.5" />}
                    {opt.value === "xlarge" && <Type className="w-4 h-4" />}
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Language */}
            <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
              <div className="min-w-0 flex-1">
                <h3 className="text-[14px] font-semibold text-primary">{t("settings.language")}</h3>
              </div>
              {/* More languages than a segmented control holds, so a select. */}
              <div className="relative">
                <select
                  value={i18n.language}
                  onChange={(e) => handleLanguageChange(e.target.value)}
                  aria-label={t("settings.language")}
                  className="app-input h-[34px] cursor-pointer appearance-none bg-background pr-8 dark:[color-scheme:dark]"
                >
                  {[
                    { value: "zh", label: "简体中文" },
                    { value: "zh-TW", label: "繁體中文" },
                    { value: "en", label: "English" },
                    { value: "es", label: "Español" },
                    { value: "ko", label: "한국어" },
                  ].map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              </div>
            </div>

            {/* Close action */}
            <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
              <div className="min-w-0 flex-1">
                <h3 className="text-[14px] font-semibold text-primary">{t("settings.closeAction")}</h3>
                <p className="mt-0.5 text-[12px] text-muted">{t("settings.closeActionDesc")}</p>
                {!showTrayIcon && (
                  <p className="text-[12px] text-muted mt-1">{t("settings.trayIconOffHint")}</p>
                )}
              </div>
              <div className="app-segmented flex-wrap bg-background">
                {(["", "hide", "close"] as const).map((val) => (
                  <button
                    key={val}
                    onClick={() => handleCloseActionChange(val)}
                    disabled={val === "hide" && !showTrayIcon}
                    className={cn(
                      segmentedButtonClass,
                      closeAction === val ? "bg-surface-active text-secondary" : "text-muted hover:text-tertiary",
                      val === "hide" && !showTrayIcon && "opacity-50 cursor-not-allowed hover:text-muted"
                    )}
                  >
                    {t(`settings.closeAction_${val || "ask"}`)}
                  </button>
                ))}
              </div>
            </div>

            {/* Tray icon */}
            <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
              <div className="min-w-0 flex-1">
                <h3 className="text-[14px] font-semibold text-primary">{t("settings.trayIcon")}</h3>
                <p className="mt-0.5 text-[12px] text-muted">{t("settings.trayIconDesc")}</p>
              </div>
              <ToggleSwitch
                className="mt-1"
                checked={showTrayIcon}
                onChange={() => handleShowTrayIconChange(!showTrayIcon)}
                title={showTrayIcon ? t("settings.trayIcon_on") : t("settings.trayIcon_off")}
              />
            </div>
          </div>
        </section>

        {/* Proxy config */}
        <section>
          <h2 className="app-section-title mb-3">
            {t("settings.proxyConfig")}
          </h2>
          <div className="app-panel overflow-hidden divide-y divide-border-faint">
            <div className="px-4 py-3">
              <h3 className="text-[14px] font-semibold text-primary">{t("settings.proxyUrl")}</h3>
              <p className="mt-0.5 mb-2 text-[12px] text-muted">{t("settings.proxyUrlDesc")}</p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={proxyInput}
                  onChange={(e) => setProxyInput(e.target.value)}
                  placeholder={t("settings.proxyUrlPlaceholder")}
                  className={`${fieldClass} min-w-0 flex-1 font-mono`}
                />
                <button
                  onClick={handleSaveProxy}
                  disabled={proxySaving}
                  className={`${actionButtonClass} bg-surface-hover hover:bg-surface-active text-tertiary border-border`}
                >
                  {proxySaving ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <LinkIcon className="w-3 h-3" />
                  )}
                  {t("common.save")}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Skill auto-update */}
        <section>
          <h2 className="app-section-title mb-3">
            {t("settings.autoUpdate.title")}
          </h2>
          <div className="app-panel overflow-hidden divide-y divide-border-faint">
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <div className="min-w-0">
                <h3 className="text-[14px] font-semibold text-primary">
                  {t("settings.autoUpdate.intervalLabel")}
                </h3>
                <p className="text-[12px] text-muted">
                  {t("settings.autoUpdate.intervalDesc")}
                  {autoUpdateLastRun
                    ? ` · ${t("settings.autoUpdate.lastRun", {
                        time: new Date(autoUpdateLastRun).toLocaleString(),
                      })}`
                    : ""}
                </p>
              </div>
              <div className="app-segmented flex-wrap bg-background">
                {autoUpdateIntervalOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={autoUpdateInterval === option.value}
                    onClick={() => handleAutoUpdateIntervalChange(option.value)}
                    className={cn(
                      segmentedButtonClass,
                      autoUpdateInterval === option.value
                        ? "bg-surface-active text-secondary"
                        : "text-muted hover:text-tertiary"
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <div className="min-w-0">
                <h3 className="text-[14px] font-semibold text-primary">
                  {t("settings.autoUpdate.applyLabel")}
                </h3>
                <p className="text-[12px] text-muted">
                  {t("settings.autoUpdate.applyDesc")}
                </p>
              </div>
              <div className="app-segmented flex-wrap bg-background">
                {autoUpdateApplyOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={autoUpdateApply === option.value}
                    onClick={() => handleAutoUpdateApplyChange(option.value)}
                    className={cn(
                      segmentedButtonClass,
                      autoUpdateApply === option.value
                        ? "bg-surface-active text-secondary"
                        : "text-muted hover:text-tertiary"
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Git sync config */}
        <section>
          <h2 className="app-section-title mb-3">
            {t("settings.gitSyncConfig")}
          </h2>
          <div className="app-panel overflow-hidden divide-y divide-border-faint">
            <div className="px-4 py-3">
              <h3 className="text-[14px] font-semibold text-primary">{t("settings.gitRemoteUrl")}</h3>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="mt-0.5 text-[12px] text-muted">{t("settings.gitSyncConfigDesc")}</p>
                <button
                  type="button"
                  onClick={() => navigate("/backup")}
                  className={`${actionButtonClass} bg-surface-hover hover:bg-surface-active text-tertiary border-border`}
                >
                  <ExternalLink className="w-3 h-3" />
                  {t("settings.openBackupPage")}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={gitRemoteInput}
                  onChange={(e) => setGitRemoteInput(e.target.value)}
                  placeholder={t("settings.gitRemoteUrlPlaceholder")}
                  className={`${fieldClass} min-w-0 flex-1 font-mono`}
                />
                <button
                  onClick={handleSaveGitRemote}
                  disabled={gitRemoteSaving}
                  className={`${actionButtonClass} bg-surface-hover hover:bg-surface-active text-tertiary border-border`}
                >
                  {gitRemoteSaving ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <LinkIcon className="w-3 h-3" />
                  )}
                  {t("common.save")}
                </button>
                <button
                  onClick={handleDisconnectGitRemote}
                  disabled={gitRemoteDisconnecting}
                  className={`${actionButtonClass} bg-surface-hover hover:bg-surface-active text-tertiary border-border`}
                >
                  {gitRemoteDisconnecting ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Unlink className="w-3 h-3" />
                  )}
                  {t("settings.gitDisconnect")}
                </button>
              </div>
              <p className="text-[12px] text-muted mt-2">{t("settings.gitDisconnectHint")}</p>
              <div className="mt-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-primary">{t("settings.gitEngineGit2")}</div>
                  <p className="mt-0.5 text-[12px] text-muted">{t("settings.gitEngineGit2Desc")}</p>
                </div>
                <ToggleSwitch
                  className="mt-1"
                  checked={gitEngineGit2}
                  title={t("settings.gitEngineGit2")}
                  onChange={async () => {
                    const next = !gitEngineGit2;
                    setGitEngineGit2(next);
                    try {
                      await api.setSettings("git_backup_engine", next ? "git2" : "system");
                      toast.success(t("common.success"));
                    } catch {
                      setGitEngineGit2(!next);
                      toast.error(t("common.error"));
                    }
                  }}
                />
              </div>
              <div className="mt-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-primary">{t("settings.gitMergeEngineObject")}</div>
                  <p className="mt-0.5 text-[12px] text-muted">{t("settings.gitMergeEngineObjectDesc")}</p>
                </div>
                <ToggleSwitch
                  className="mt-1"
                  checked={gitMergeEngineObject}
                  title={t("settings.gitMergeEngineObject")}
                  onChange={async () => {
                    const next = !gitMergeEngineObject;
                    setGitMergeEngineObject(next);
                    try {
                      await api.setSettings("merge_engine", next ? "object" : "system");
                      toast.success(t("common.success"));
                    } catch {
                      setGitMergeEngineObject(!next);
                      toast.error(t("common.error"));
                    }
                  }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* About */}
        <section className="space-y-2">
          {lastPanic && (
            <div className="app-panel flex flex-wrap items-center justify-between gap-2 p-3 border border-red-500/40 bg-red-500/10">
              <div className="flex min-w-0 items-center gap-2 text-[13px] text-red-700 dark:text-red-300">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{t("settings.panicBanner", { time: lastPanic.timestamp })}</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleReportIssue}
                  disabled={reportingIssue}
                  className={`${actionButtonClass} bg-red-600 hover:bg-red-700 text-white border-red-600`}
                >
                  {reportingIssue ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Bug className="w-3 h-3" />
                  )}
                  {t("settings.reportIssue")}
                </button>
                <button
                  type="button"
                  onClick={handleDismissPanic}
                  className={`${actionButtonClass} bg-surface-hover hover:bg-surface-active text-tertiary border-border`}
                >
                  {t("settings.panicDismiss")}
                </button>
              </div>
            </div>
          )}
          <div className="app-panel flex flex-wrap items-start justify-between gap-3 p-4">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-surface-hover border border-border flex items-center justify-center">
                <Settings2 className="w-4 h-4 text-accent" />
              </div>
              <div>
                <h3 className="text-[13px] font-semibold text-primary">
                  {t("settings.version", { version: appVersion }).trim()}
                </h3>
                <p className="text-muted text-[13px]">
                  {t("settings.tagline")}
                  {appUpdate?.has_update && (
                    <span className="ml-2 text-amber-500 font-medium">
                      {t("settings.updateAvailable", { version: appUpdate.latest_version })}
                    </span>
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {appUpdate?.has_update ? (
                CAN_INSTALL_IN_APP ? (
                  <>
                    <button
                      type="button"
                      onClick={handleAutoUpdate}
                      disabled={installing}
                      className={`${actionButtonClass} bg-accent text-white border-accent hover:opacity-90`}
                    >
                      {installing ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Download className="w-3 h-3" />
                      )}
                      {installing ? t("settings.installing") : t("settings.installUpdate")}
                    </button>
                    <button
                      type="button"
                      onClick={() => { openUrl(appUpdate.release_url).catch(() => {}); }}
                      className={`${actionButtonClass} bg-surface-hover hover:bg-surface-active text-tertiary border-border`}
                    >
                      <ExternalLink className="w-3 h-3" /> {t("settings.download")}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => { openUrl(appUpdate.release_url).catch(() => {}); }}
                    className={`${actionButtonClass} bg-accent text-white border-accent hover:opacity-90`}
                  >
                    <Download className="w-3 h-3" /> {t("settings.download")}
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={handleCheckUpdate}
                  disabled={checkingUpdate}
                  className={`${actionButtonClass} bg-surface-hover hover:bg-surface-active text-tertiary border-border`}
                >
                  {checkingUpdate ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  {checkingUpdate ? t("settings.checking") : t("settings.checkUpdate")}
                </button>
              )}
              <button
                type="button"
                onClick={openHelp}
                className={`${actionButtonClass} bg-surface-hover hover:bg-surface-active text-tertiary border-border`}
              >
                <BookOpen className="w-3 h-3" /> {t("settings.help")}
              </button>
              {currentRelease.length > 0 && (
                <button
                  type="button"
                  onClick={() => setWhatsNewOpen(true)}
                  className={`${actionButtonClass} bg-surface-hover hover:bg-surface-active text-tertiary border-border`}
                >
                  <Sparkles className="w-3 h-3" /> {t("settings.whatsNew")}
                </button>
              )}
              <button
                type="button"
                onClick={handleReportIssue}
                disabled={reportingIssue}
                title={t("settings.reportIssueHint")}
                className={`${actionButtonClass} bg-surface-hover hover:bg-surface-active text-tertiary border-border`}
              >
                {reportingIssue ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Bug className="w-3 h-3" />
                )}
                {t("settings.reportIssue")}
              </button>
              <button
                type="button"
                onClick={handleExportLogs}
                disabled={exportingLogs}
                title={t("settings.exportLogsHint")}
                className={`${actionButtonClass} bg-surface-hover hover:bg-surface-active text-tertiary border-border`}
              >
                {exportingLogs ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <FileArchive className="w-3 h-3" />
                )}
                {t("settings.exportLogs")}
              </button>
              <button
                type="button"
                onClick={() => { openUrl(WEBSITE_URL).catch(() => {}); }}
                className={`${actionButtonClass} bg-surface-hover hover:bg-surface-active text-tertiary border-border`}
              >
                <Globe className="w-3 h-3" /> {t("settings.website")}
              </button>
              <button
                type="button"
                onClick={handleOpenGithub}
                disabled={openingGithub}
                className={`${actionButtonClass} bg-surface-hover hover:bg-surface-active text-tertiary border-border`}
              >
                <Github className="w-3 h-3" /> GitHub
              </button>
            </div>
          </div>
        </section>

        {!isTauriRuntime() && (
          <section>
            <h2 className="app-section-title mb-2.5">
              {t("agentHub.settings.demoTitle")}
            </h2>
            <div className="app-panel flex flex-wrap items-center justify-between gap-3 p-4">
              <p className="min-w-[240px] flex-1 text-[13px] text-muted">
                {t("agentHub.settings.demoDesc")}
              </p>
              <button
                type="button"
                onClick={async () => {
                  await api.resetDemoState();
                  await refreshAppData();
                  toast.success(t("agentHub.settings.resetDemoDone"));
                }}
                className={`${actionButtonClass} bg-surface-hover hover:bg-surface-active text-secondary border-border`}
              >
                <RotateCcw className="w-3 h-3" />
                {t("agentHub.settings.resetDemo")}
              </button>
            </div>
          </section>
        )}
      </div>
      {whatsNewOpen && (
        <WhatsNewDialog entries={currentRelease} onClose={() => setWhatsNewOpen(false)} />
      )}
    </div>
  );
}

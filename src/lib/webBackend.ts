import type {
  AppUpdateInfo,
  BatchDeleteSkillsResult,
  BatchImportResult,
  BatchUpdateSkillsResult,
  DiagnosticInfo,
  DiscoveredGroup,
  GitBackupSizeReport,
  GitBackupStatus,
  GitBackupVersion,
  GitPreviewResult,
  GithubBackupConnectResult,
  GithubDeviceFlowStart,
  GithubDevicePollResult,
  InstallLocalResult,
  LogExcerpt,
  LogExportResult,
  ManagedSkill,
  MergeSummary,
  PendingConflict,
  Preset,
  Project,
  ProjectAgentTarget,
  ProjectSkill,
  ProjectSkillDocument,
  RecloneResult,
  ReimportSkillResult,
  ScanResult,
  SkillDocument,
  SkillFile,
  SkillFileContent,
  SkillInstallItem,
  SkillsShSkill,
  SkillSourceDiff,
  SkillTarget,
  SkillToolToggle,
  SourceSkillDocument,
  SyncHealth,
  SyncOutcome,
  ToolInfo,
  UpdateSkillResult,
} from "./tauri";
import { emitWebEvent } from "./tauriPlugins";

// ── Agent Hub Extended Types ──

export type AgentDiscoveryStatus =
  | "valid"
  | "missing_skills_dir"
  | "unaccessible"
  | "custom"
  | "not_found";

export type DiskSkillLinkState =
  | "managed_link"
  | "managed_copy"
  | "unmanaged"
  | "broken_link"
  | "diverged";

export interface AgentDiscoveryReport {
  agentKey: string;
  displayName: string;
  category: "coding" | "lobster";
  status: AgentDiscoveryStatus;
  installPath: string;
  skillsDir: string;
  deploymentMethod: "symlink" | "junction" | "copy";
  totalOnDisk: number;
  managedCount: number;
  unmanagedCount: number;
  anomalyCount: number;
  lastScannedAt: number;
  enabled: boolean;
  isCustom: boolean;
  icon: string | null;
}

export interface DiskAgentSkill {
  id: string;
  agentKey: string;
  name: string;
  dirName: string;
  description: string | null;
  diskPath: string;
  linkState: DiskSkillLinkState;
  deploymentMethod: "symlink" | "junction" | "copy" | "none";
  contentHash: string;
  centralSkillId: string | null;
  centralHash: string | null;
  files: string[];
  updatedAt: number;
  markdownContent: string;
}

export interface DuplicateCluster {
  name: string;
  kind: "exact_duplicate" | "name_conflict";
  items: {
    agentKey: string;
    agentName: string;
    diskPath: string;
    contentHash: string;
    description: string | null;
    inCentral: boolean;
    centralDiffers: boolean;
    markdownContent: string;
  }[];
}

export interface PendingTriageSummary {
  unmanagedSkills: DiskAgentSkill[];
  duplicateClusters: DuplicateCluster[];
  brokenLinks: DiskAgentSkill[];
  divergedSkills: DiskAgentSkill[];
  lastScannedAt: number;
}

export interface BatchDeployPlanItem {
  skillId: string;
  skillName: string;
  agentKey: string;
  agentName: string;
  action: "will_link" | "already_synced" | "blocked_unmanaged" | "missing_dir_create";
  mode: "symlink" | "junction" | "copy";
  targetPath: string;
  reason?: string;
}

export interface BatchDeployExecutionItem {
  skillId: string;
  skillName: string;
  agentKey: string;
  agentName: string;
  status: "deployed" | "skipped" | "failed";
  mode: "symlink" | "junction" | "copy";
  message: string;
}

export interface ImportWizardEntry {
  id: string;
  name: string;
  agentKey: string;
  diskPath: string;
  resolution: "import" | "merge" | "rename" | "overwrite_central" | "skip";
  newName?: string;
  replaceOriginalWithLink: boolean;
}

export interface ImportWizardResult {
  backupSnapshot: string;
  imported: number;
  merged: number;
  skipped: number;
  linkedBack: number;
  verifiedHashes: number;
  errors: string[];
}

export interface AuditActivityEntry {
  id: string;
  action: "discover" | "adopt" | "deploy" | "undeploy" | "repair" | "backup" | "project_sync";
  title: string;
  detail: string;
  timestamp: number;
  status: "success" | "warning" | "error";
}

interface DiskSkillStoreEntry {
  agentKey: string;
  dirName: string;
  name: string;
  description: string | null;
  diskPath: string;
  linkState: DiskSkillLinkState;
  deploymentMethod: "symlink" | "junction" | "copy" | "none";
  contentHash: string;
  centralSkillId: string | null;
  files: string[];
  updatedAt: number;
  markdownContent: string;
}

interface WebState {
  centralRepoPath: string;
  tools: ToolInfo[];
  toolOrder: string[];
  skills: ManagedSkill[];
  skillDocs: Record<string, string>;
  skillFiles: Record<string, Record<string, string>>;
  diskSkills: DiskSkillStoreEntry[];
  presets: Preset[];
  activePresetId: string | null;
  presetSkillOrders: Record<string, string[]>;
  presetToolToggles: Record<string, boolean>;
  projects: Project[];
  projectSkills: Record<string, ProjectSkill[]>;
  projectDocs: Record<string, string>;
  settings: Record<string, string>;
  gitBackup: GitBackupStatus;
  backupVersions: GitBackupVersion[];
  auditLog: AuditActivityEntry[];
  lastScannedAt: number;
}

const STORAGE_KEY = "nexo.web-state.v2";

function hashText(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0") + "9a4f2c8e";
}

function nowMs(): number {
  return Date.now();
}

function buildInitialState(): WebState {
  const now = nowMs();
  const min = 60_000;
  const hour = 60 * min;

  const tools: ToolInfo[] = [
    {
      key: "claude_code",
      display_name: "Claude Code",
      installed: true,
      skills_dir: "~/.claude/skills",
      enabled: true,
      is_custom: false,
      has_path_override: false,
      project_relative_skills_dir: ".claude/skills",
      has_project_path_override: false,
      category: "coding",
      icon: null,
    },
    {
      key: "cursor",
      display_name: "Cursor",
      installed: true,
      skills_dir: "~/.cursor/skills",
      enabled: true,
      is_custom: false,
      has_path_override: false,
      project_relative_skills_dir: ".cursor/skills",
      has_project_path_override: false,
      category: "coding",
      icon: null,
    },
    {
      key: "codex",
      display_name: "Codex",
      installed: true,
      skills_dir: "~/.codex/skills",
      enabled: true,
      is_custom: false,
      has_path_override: false,
      project_relative_skills_dir: ".codex/skills",
      has_project_path_override: false,
      category: "coding",
      icon: null,
    },
    {
      key: "windsurf",
      display_name: "Windsurf",
      installed: true,
      skills_dir: "~/.codeium/windsurf/skills",
      enabled: true,
      is_custom: false,
      has_path_override: false,
      project_relative_skills_dir: ".windsurf/skills",
      has_project_path_override: false,
      category: "coding",
      icon: null,
    },
    {
      key: "gemini_cli",
      display_name: "Gemini CLI",
      installed: true,
      skills_dir: "~/.gemini/skills",
      enabled: true,
      is_custom: false,
      has_path_override: false,
      project_relative_skills_dir: ".gemini/skills",
      has_project_path_override: false,
      category: "coding",
      icon: null,
    },
    {
      key: "opencode",
      display_name: "OpenCode",
      installed: true,
      skills_dir: "~/.config/opencode/skills",
      enabled: true,
      is_custom: false,
      has_path_override: false,
      project_relative_skills_dir: ".opencode/skills",
      has_project_path_override: false,
      category: "coding",
      icon: null,
    },
    {
      key: "cline",
      display_name: "Cline",
      installed: true,
      skills_dir: "~/.agents/skills",
      enabled: true,
      is_custom: false,
      has_path_override: false,
      project_relative_skills_dir: ".cline/skills",
      has_project_path_override: false,
      category: "coding",
      icon: null,
    },
    {
      key: "roo_code",
      display_name: "Roo Code",
      installed: true,
      skills_dir: "~/.roo/skills",
      enabled: true,
      is_custom: false,
      has_path_override: false,
      project_relative_skills_dir: ".roo/skills",
      has_project_path_override: false,
      category: "coding",
      icon: null,
    },
    {
      key: "antigravity",
      display_name: "Antigravity",
      installed: true,
      skills_dir: "~/.gemini/config/skills",
      enabled: false,
      is_custom: false,
      has_path_override: false,
      project_relative_skills_dir: ".agents/skills",
      has_project_path_override: false,
      category: "coding",
      icon: null,
    },
    {
      key: "goose",
      display_name: "Goose",
      installed: false,
      skills_dir: "~/.config/goose/skills",
      enabled: true,
      is_custom: false,
      has_path_override: false,
      project_relative_skills_dir: ".goose/skills",
      has_project_path_override: false,
      category: "coding",
      icon: null,
    },
    {
      key: "trae",
      display_name: "TRAE IDE",
      installed: false,
      skills_dir: "~/.trae/skills",
      enabled: true,
      is_custom: false,
      has_path_override: false,
      project_relative_skills_dir: ".trae/skills",
      has_project_path_override: false,
      category: "coding",
      icon: null,
    },
    {
      key: "openclaw",
      display_name: "OpenClaw",
      installed: true,
      skills_dir: "~/.openclaw/skills",
      enabled: true,
      is_custom: false,
      has_path_override: false,
      project_relative_skills_dir: ".openclaw/skills",
      has_project_path_override: false,
      category: "lobster",
      icon: null,
    },
  ];

  const skillDocs: Record<string, string> = {
    "skill-code-review": `---
name: code-review
description: Systematic security, architecture, and performance review checklist for pull requests and local diffs.
---

# Code Review Skill

Perform thorough, constructive engineering reviews focused on correctness, boundary conditions, security invariants, and maintainability.

## Review Checklist

1. **Correctness & Edge Cases**: Check null/empty handling, off-by-one loops, race conditions, and async error propagation.
2. **Security Boundaries**: Verify input validation, path traversal guards, parameterized SQL, and no hardcoded secrets.
3. **Architecture & Coupling**: Flag unnecessary abstractions or duplicated business logic.
4. **Performance**: Check N+1 queries, redundant re-renders, and blocking I/O in hot paths.
`,
    "skill-git-commit": `---
name: git-commit
description: Generate clean Conventional Commits messages grounded in staged git diff hunks.
---

# Conventional Git Commit

Inspect staged changes (\`git diff --cached\`) and produce an accurate, concise commit message following Conventional Commits.

## Format

\`\`\`text
<type>(<scope>): <imperative summary>

- Key behavioral change
- Verification performed
\`\`\`
`,
    "skill-react-perf": `---
name: react-performance
description: Diagnose unnecessary re-renders, bundle bloat, and layout thrashing in React 19 + Vite apps.
---

# React Performance Diagnostics

## Workflow

1. Inspect state placement and context subscriptions.
2. Identify unstable references passed to memoized children.
3. Defer heavy non-critical computation and split large routes.
`,
    "skill-rust-safety": `---
name: rust-fs-safety
description: Safe filesystem operations with symlink_metadata checks, canonicalization, and atomic rollback patterns.
---

# Rust Filesystem Safety

- Never follow symlinks blindly before \`remove_dir_all\`.
- Always check \`symlink_metadata()\` before replacing a target directory.
- Verify source and destination paths do not overlap prior to recursive copy.
`,
    "skill-sql-opt": `---
name: sql-query-optimizer
description: Analyze SQLite/PostgreSQL execution plans and recommend covering indexes.
---

# SQL Query Optimizer (Central)

Analyze \`EXPLAIN QUERY PLAN\` output, eliminate full table scans on hot paths, and verify WAL concurrency settings.
`,
    "skill-ui-audit": `---
name: design-system-audit
description: Audit spacing, contrast ratios, typography scale, and light/dark token parity.
---

# Design System Audit

Verify WCAG AA contrast, consistent radius scales, tabular numerals for metrics, and zero hardcoded single-theme colors.
`,
    "skill-humanizer": `---
name: humanizer
description: Remove AI-sounding phrasing and repetitive templates to make documentation and prose read naturally.
---

# Humanizer

Refine technical documentation, release notes, and articles so they read clearly, naturally, and directly without robotic boilerplate.

## Guidelines

1. Replace bloated transition filler with concise, concrete statements.
2. Preserve technical accuracy, code blocks, and domain terms.
3. Match the author's tone across Chinese and English copy.
`,
    "skill-ponytial": `---
name: ponytial
description: Software engineering and coding Skill covering implementation patterns, refactoring, and debugging workflows.
---

# Ponytial

Structured coding assistant playbook for full-stack feature delivery, refactoring, and root-cause debugging.

## Workflow

1. Trace existing module contracts before editing.
2. Keep changes minimal, typed, and verified with automated tests.
3. Document edge cases and invariants clearly.
`,
  };

  const skillFiles: Record<string, Record<string, string>> = {
    "skill-code-review": {
      "SKILL.md": skillDocs["skill-code-review"],
      "references/security-checklist.md": "# Security Checklist\n\n- Validate all IPC inputs\n- Enforce path containment\n- Check symlink traversal\n",
      "scripts/run-lint.sh": "#!/usr/bin/env bash\nset -euo pipefail\nnpm run lint\n",
    },
    "skill-git-commit": {
      "SKILL.md": skillDocs["skill-git-commit"],
    },
    "skill-react-perf": {
      "SKILL.md": skillDocs["skill-react-perf"],
      "references/profiler-guide.md": "# Profiler Guide\n\nRecord commit durations and flamegraphs.\n",
    },
    "skill-rust-safety": {
      "SKILL.md": skillDocs["skill-rust-safety"],
    },
    "skill-sql-opt": {
      "SKILL.md": skillDocs["skill-sql-opt"],
    },
    "skill-ui-audit": {
      "SKILL.md": skillDocs["skill-ui-audit"],
    },
    "skill-humanizer": {
      "SKILL.md": skillDocs["skill-humanizer"],
    },
    "skill-ponytial": {
      "SKILL.md": skillDocs["skill-ponytial"],
    },
  };

  const mkTarget = (skillId: string, tool: string, mode = "symlink", status = "ok"): SkillTarget => {
    const dir = tools.find((t) => t.key === tool)?.skills_dir ?? `~/.${tool}/skills`;
    const slug = skillId.replace(/^skill-/, "");
    return {
      id: `tgt-${skillId}-${tool}`,
      skill_id: skillId,
      tool,
      target_path: `${dir}/${slug}`,
      mode,
      status,
      synced_at: now - 18 * min,
    };
  };

  const skills: ManagedSkill[] = [
    {
      id: "skill-code-review",
      name: "code-review",
      description: "Systematic security, architecture, and performance review checklist for pull requests and local diffs.",
      source_type: "git",
      source_ref: "https://github.com/agent-hub/core-skills",
      source_ref_resolved: "https://github.com/agent-hub/core-skills",
      source_subpath: "skills/code-review",
      source_branch: "main",
      source_revision: "a19f4e2c91b8",
      remote_revision: "a19f4e2c91b8",
      update_status: "up_to_date",
      last_checked_at: now - 12 * min,
      last_check_error: null,
      central_path: "~/.agent-hub/skills/code-review",
      enabled: true,
      created_at: now - 14 * 24 * hour,
      updated_at: now - 25 * min,
      status: "ok",
      targets: [
        mkTarget("skill-code-review", "claude_code", "symlink"),
        mkTarget("skill-code-review", "cursor", "symlink"),
        mkTarget("skill-code-review", "codex", "symlink"),
        mkTarget("skill-code-review", "windsurf", "copy"),
      ],
      preset_ids: [],
      tags: ["review", "security"],
      note: "Primary PR review rubric across coding agents.",
    },
    {
      id: "skill-git-commit",
      name: "git-commit",
      description: "Generate clean Conventional Commits messages grounded in staged git diff hunks.",
      source_type: "local",
      source_ref: "~/Workspace/dotfiles/skills/git-commit",
      source_ref_resolved: "~/Workspace/dotfiles/skills/git-commit",
      source_subpath: null,
      source_branch: null,
      source_revision: null,
      remote_revision: null,
      update_status: "up_to_date",
      last_checked_at: now - 35 * min,
      last_check_error: null,
      central_path: "~/.agent-hub/skills/git-commit",
      enabled: true,
      created_at: now - 10 * 24 * hour,
      updated_at: now - 2 * hour,
      status: "ok",
      targets: [
        mkTarget("skill-git-commit", "claude_code", "symlink"),
        mkTarget("skill-git-commit", "cursor", "symlink"),
        mkTarget("skill-git-commit", "opencode", "symlink"),
      ],
      preset_ids: [],
      tags: ["git", "workflow"],
      note: "",
    },
    {
      id: "skill-react-perf",
      name: "react-performance",
      description: "Diagnose unnecessary re-renders, bundle bloat, and layout thrashing in React 19 + Vite apps.",
      source_type: "skillssh",
      source_ref: "vercel-labs/agent-skills",
      source_ref_resolved: "https://github.com/vercel-labs/agent-skills",
      source_subpath: "skills/react-performance",
      source_branch: "main",
      source_revision: "7b210d4a88f1",
      remote_revision: "9c841f0b12e4",
      update_status: "update_available",
      last_checked_at: now - 5 * min,
      last_check_error: null,
      central_path: "~/.agent-hub/skills/react-performance",
      enabled: true,
      created_at: now - 8 * 24 * hour,
      updated_at: now - 4 * hour,
      status: "ok",
      targets: [
        mkTarget("skill-react-perf", "cursor", "symlink"),
        mkTarget("skill-react-perf", "claude_code", "symlink"),
        mkTarget("skill-react-perf", "gemini_cli", "symlink", "error"),
      ],
      preset_ids: [],
      tags: ["frontend", "react"],
      note: "",
    },
    {
      id: "skill-rust-safety",
      name: "rust-fs-safety",
      description: "Safe filesystem operations with symlink_metadata checks, canonicalization, and atomic rollback patterns.",
      source_type: "import",
      source_ref: "~/.claude/skills/rust-fs-safety",
      source_ref_resolved: null,
      source_subpath: null,
      source_branch: null,
      source_revision: null,
      remote_revision: null,
      update_status: "up_to_date",
      last_checked_at: null,
      last_check_error: null,
      central_path: "~/.agent-hub/skills/rust-fs-safety",
      enabled: true,
      created_at: now - 5 * 24 * hour,
      updated_at: now - 6 * hour,
      status: "ok",
      targets: [
        mkTarget("skill-rust-safety", "claude_code", "symlink"),
        mkTarget("skill-rust-safety", "codex", "symlink"),
      ],
      preset_ids: [],
      tags: ["rust", "security"],
      note: "Adopted from Claude Code global directory.",
    },
    {
      id: "skill-sql-opt",
      name: "sql-query-optimizer",
      description: "Analyze SQLite/PostgreSQL execution plans and recommend covering indexes.",
      source_type: "git",
      source_ref: "https://github.com/agent-hub/data-skills",
      source_ref_resolved: "https://github.com/agent-hub/data-skills",
      source_subpath: "sql-query-optimizer",
      source_branch: "main",
      source_revision: "3d8e1a9044cc",
      remote_revision: "3d8e1a9044cc",
      update_status: "up_to_date",
      last_checked_at: now - 50 * min,
      last_check_error: null,
      central_path: "~/.agent-hub/skills/sql-query-optimizer",
      enabled: true,
      created_at: now - 3 * 24 * hour,
      updated_at: now - 1 * dayMs(),
      status: "ok",
      targets: [
        mkTarget("skill-sql-opt", "claude_code", "symlink"),
      ],
      preset_ids: [],
      tags: ["database"],
      note: "",
    },
    {
      id: "skill-ui-audit",
      name: "design-system-audit",
      description: "Audit spacing, contrast ratios, typography scale, and light/dark token parity.",
      source_type: "local",
      source_ref: "~/Workspace/design-skills/design-system-audit",
      source_ref_resolved: "~/Workspace/design-skills/design-system-audit",
      source_subpath: null,
      source_branch: null,
      source_revision: null,
      remote_revision: null,
      update_status: "up_to_date",
      last_checked_at: null,
      last_check_error: null,
      central_path: "~/.agent-hub/skills/design-system-audit",
      enabled: true,
      created_at: now - 2 * 24 * hour,
      updated_at: now - 3 * hour,
      status: "ok",
      targets: [
        mkTarget("skill-ui-audit", "cursor", "symlink"),
        mkTarget("skill-ui-audit", "openclaw", "copy"),
      ],
      preset_ids: [],
      tags: ["design", "frontend"],
      note: "",
    },
    {
      id: "skill-humanizer",
      name: "humanizer",
      description: "Remove AI-sounding phrasing and repetitive templates to make documentation and prose read naturally.",
      source_type: "skillssh",
      source_ref: "nexo-hub/writing-skills",
      source_ref_resolved: "https://github.com/dyuzhou/Nexo",
      source_subpath: "skills/humanizer",
      source_branch: "main",
      source_revision: "c42e81b7710a",
      remote_revision: "c42e81b7710a",
      update_status: "up_to_date",
      last_checked_at: now - 15 * min,
      last_check_error: null,
      central_path: "~/.agent-hub/skills/humanizer",
      enabled: true,
      created_at: now - 2 * 24 * hour,
      updated_at: now - 30 * min,
      status: "ok",
      targets: [
        mkTarget("skill-humanizer", "claude_code", "symlink"),
        mkTarget("skill-humanizer", "cursor", "symlink"),
      ],
      preset_ids: ["preset-writing"],
      tags: ["writing", "docs"],
      note: "",
    },
    {
      id: "skill-ponytial",
      name: "ponytial",
      description: "Software engineering and coding Skill covering implementation patterns, refactoring, and debugging workflows.",
      source_type: "git",
      source_ref: "https://github.com/dyuzhou/Nexo",
      source_ref_resolved: "https://github.com/dyuzhou/Nexo",
      source_subpath: "skills/ponytial",
      source_branch: "main",
      source_revision: "f18a90c234de",
      remote_revision: "f18a90c234de",
      update_status: "up_to_date",
      last_checked_at: now - 10 * min,
      last_check_error: null,
      central_path: "~/.agent-hub/skills/ponytial",
      enabled: true,
      created_at: now - 2 * 24 * hour,
      updated_at: now - 20 * min,
      status: "ok",
      targets: [
        mkTarget("skill-ponytial", "claude_code", "symlink"),
        mkTarget("skill-ponytial", "cursor", "symlink"),
        mkTarget("skill-ponytial", "codex", "symlink"),
      ],
      preset_ids: ["preset-coding"],
      tags: ["coding", "dev"],
      note: "",
    },
  ];

  // Realistic disk state: includes managed links, managed copies,
  // unmanaged identical duplicates across agents, a same-name conflict with different content,
  // and a broken symlink!
  const apiReviewerMd = `# API Design Reviewer\n\nAudit REST and RPC endpoints for idempotency, pagination consistency, explicit error codes, and backward compatibility.\n`;
  const apiReviewerHash = hashText(apiReviewerMd);

  const sqlCodexMd = `# SQL Query Optimizer (Codex Local)\n\nCustom local rules for Postgres partitioning and pgvector HNSW index tuning.\n`;
  const sqlWindsurfMd = `# SQL Query Optimizer (Windsurf Local)\n\nFocus on SQLite WAL vacuuming and prepared statement caching.\n`;

  const commitConvMd = `# Commit Conventions\n\nEnforce concise imperative commit subjects under 64 characters with optional scope.\n`;

  const diskSkills: DiskSkillStoreEntry[] = [
    // Managed links & copies corresponding to central skills
    {
      agentKey: "claude_code",
      dirName: "code-review",
      name: "code-review",
      description: skills[0].description,
      diskPath: "~/.claude/skills/code-review",
      linkState: "managed_link",
      deploymentMethod: "symlink",
      contentHash: hashText(skillDocs["skill-code-review"]),
      centralSkillId: "skill-code-review",
      files: ["SKILL.md", "references/security-checklist.md", "scripts/run-lint.sh"],
      updatedAt: now - 25 * min,
      markdownContent: skillDocs["skill-code-review"],
    },
    {
      agentKey: "claude_code",
      dirName: "git-commit",
      name: "git-commit",
      description: skills[1].description,
      diskPath: "~/.claude/skills/git-commit",
      linkState: "managed_link",
      deploymentMethod: "symlink",
      contentHash: hashText(skillDocs["skill-git-commit"]),
      centralSkillId: "skill-git-commit",
      files: ["SKILL.md"],
      updatedAt: now - 2 * hour,
      markdownContent: skillDocs["skill-git-commit"],
    },
    {
      agentKey: "claude_code",
      dirName: "react-performance",
      name: "react-performance",
      description: skills[2].description,
      diskPath: "~/.claude/skills/react-performance",
      linkState: "managed_link",
      deploymentMethod: "symlink",
      contentHash: hashText(skillDocs["skill-react-perf"]),
      centralSkillId: "skill-react-perf",
      files: ["SKILL.md", "references/profiler-guide.md"],
      updatedAt: now - 4 * hour,
      markdownContent: skillDocs["skill-react-perf"],
    },
    {
      agentKey: "claude_code",
      dirName: "rust-fs-safety",
      name: "rust-fs-safety",
      description: skills[3].description,
      diskPath: "~/.claude/skills/rust-fs-safety",
      linkState: "managed_link",
      deploymentMethod: "symlink",
      contentHash: hashText(skillDocs["skill-rust-safety"]),
      centralSkillId: "skill-rust-safety",
      files: ["SKILL.md"],
      updatedAt: now - 6 * hour,
      markdownContent: skillDocs["skill-rust-safety"],
    },
    {
      agentKey: "claude_code",
      dirName: "sql-query-optimizer",
      name: "sql-query-optimizer",
      description: skills[4].description,
      diskPath: "~/.claude/skills/sql-query-optimizer",
      linkState: "managed_link",
      deploymentMethod: "symlink",
      contentHash: hashText(skillDocs["skill-sql-opt"]),
      centralSkillId: "skill-sql-opt",
      files: ["SKILL.md"],
      updatedAt: now - 1 * dayMs(),
      markdownContent: skillDocs["skill-sql-opt"],
    },
    {
      agentKey: "claude_code",
      dirName: "humanizer",
      name: "humanizer",
      description: skills[6].description,
      diskPath: "~/.claude/skills/humanizer",
      linkState: "managed_link",
      deploymentMethod: "symlink",
      contentHash: hashText(skillDocs["skill-humanizer"]),
      centralSkillId: "skill-humanizer",
      files: ["SKILL.md"],
      updatedAt: now - 30 * min,
      markdownContent: skillDocs["skill-humanizer"],
    },
    {
      agentKey: "claude_code",
      dirName: "ponytial",
      name: "ponytial",
      description: skills[7].description,
      diskPath: "~/.claude/skills/ponytial",
      linkState: "managed_link",
      deploymentMethod: "symlink",
      contentHash: hashText(skillDocs["skill-ponytial"]),
      centralSkillId: "skill-ponytial",
      files: ["SKILL.md"],
      updatedAt: now - 20 * min,
      markdownContent: skillDocs["skill-ponytial"],
    },
    {
      agentKey: "cursor",
      dirName: "humanizer",
      name: "humanizer",
      description: skills[6].description,
      diskPath: "~/.cursor/skills/humanizer",
      linkState: "managed_link",
      deploymentMethod: "symlink",
      contentHash: hashText(skillDocs["skill-humanizer"]),
      centralSkillId: "skill-humanizer",
      files: ["SKILL.md"],
      updatedAt: now - 30 * min,
      markdownContent: skillDocs["skill-humanizer"],
    },
    {
      agentKey: "cursor",
      dirName: "ponytial",
      name: "ponytial",
      description: skills[7].description,
      diskPath: "~/.cursor/skills/ponytial",
      linkState: "managed_link",
      deploymentMethod: "symlink",
      contentHash: hashText(skillDocs["skill-ponytial"]),
      centralSkillId: "skill-ponytial",
      files: ["SKILL.md"],
      updatedAt: now - 20 * min,
      markdownContent: skillDocs["skill-ponytial"],
    },
    {
      agentKey: "codex",
      dirName: "ponytial",
      name: "ponytial",
      description: skills[7].description,
      diskPath: "~/.codex/skills/ponytial",
      linkState: "managed_link",
      deploymentMethod: "symlink",
      contentHash: hashText(skillDocs["skill-ponytial"]),
      centralSkillId: "skill-ponytial",
      files: ["SKILL.md"],
      updatedAt: now - 20 * min,
      markdownContent: skillDocs["skill-ponytial"],
    },
    // Unmanaged identical skill in BOTH Claude Code and Cursor -> Duplicate ready to merge!
    {
      agentKey: "claude_code",
      dirName: "api-design-reviewer",
      name: "api-design-reviewer",
      description: "Audit REST and RPC endpoints for idempotency, pagination, and error contracts.",
      diskPath: "~/.claude/skills/api-design-reviewer",
      linkState: "unmanaged",
      deploymentMethod: "none",
      contentHash: apiReviewerHash,
      centralSkillId: null,
      files: ["SKILL.md"],
      updatedAt: now - 3 * hour,
      markdownContent: apiReviewerMd,
    },
    {
      agentKey: "cursor",
      dirName: "code-review",
      name: "code-review",
      description: skills[0].description,
      diskPath: "~/.cursor/skills/code-review",
      linkState: "managed_link",
      deploymentMethod: "symlink",
      contentHash: hashText(skillDocs["skill-code-review"]),
      centralSkillId: "skill-code-review",
      files: ["SKILL.md", "references/security-checklist.md", "scripts/run-lint.sh"],
      updatedAt: now - 25 * min,
      markdownContent: skillDocs["skill-code-review"],
    },
    {
      agentKey: "cursor",
      dirName: "git-commit",
      name: "git-commit",
      description: skills[1].description,
      diskPath: "~/.cursor/skills/git-commit",
      linkState: "managed_link",
      deploymentMethod: "symlink",
      contentHash: hashText(skillDocs["skill-git-commit"]),
      centralSkillId: "skill-git-commit",
      files: ["SKILL.md"],
      updatedAt: now - 2 * hour,
      markdownContent: skillDocs["skill-git-commit"],
    },
    {
      agentKey: "cursor",
      dirName: "react-performance",
      name: "react-performance",
      description: skills[2].description,
      diskPath: "~/.cursor/skills/react-performance",
      linkState: "managed_link",
      deploymentMethod: "symlink",
      contentHash: hashText(skillDocs["skill-react-perf"]),
      centralSkillId: "skill-react-perf",
      files: ["SKILL.md", "references/profiler-guide.md"],
      updatedAt: now - 4 * hour,
      markdownContent: skillDocs["skill-react-perf"],
    },
    {
      agentKey: "cursor",
      dirName: "design-system-audit",
      name: "design-system-audit",
      description: skills[5].description,
      diskPath: "~/.cursor/skills/design-system-audit",
      linkState: "managed_link",
      deploymentMethod: "symlink",
      contentHash: hashText(skillDocs["skill-ui-audit"]),
      centralSkillId: "skill-ui-audit",
      files: ["SKILL.md"],
      updatedAt: now - 3 * hour,
      markdownContent: skillDocs["skill-ui-audit"],
    },
    {
      agentKey: "cursor",
      dirName: "api-design-reviewer",
      name: "api-design-reviewer",
      description: "Audit REST and RPC endpoints for idempotency, pagination, and error contracts.",
      diskPath: "~/.cursor/skills/api-design-reviewer",
      linkState: "unmanaged",
      deploymentMethod: "none",
      contentHash: apiReviewerHash,
      centralSkillId: null,
      files: ["SKILL.md"],
      updatedAt: now - 3 * hour,
      markdownContent: apiReviewerMd,
    },
    {
      agentKey: "cursor",
      dirName: "commit-conventions",
      name: "commit-conventions",
      description: "Enforce concise imperative commit subjects under 64 characters.",
      diskPath: "~/.cursor/skills/commit-conventions",
      linkState: "unmanaged",
      deploymentMethod: "none",
      contentHash: hashText(commitConvMd),
      centralSkillId: null,
      files: ["SKILL.md"],
      updatedAt: now - 5 * hour,
      markdownContent: commitConvMd,
    },
    // Codex
    {
      agentKey: "codex",
      dirName: "code-review",
      name: "code-review",
      description: skills[0].description,
      diskPath: "~/.codex/skills/code-review",
      linkState: "managed_link",
      deploymentMethod: "symlink",
      contentHash: hashText(skillDocs["skill-code-review"]),
      centralSkillId: "skill-code-review",
      files: ["SKILL.md", "references/security-checklist.md", "scripts/run-lint.sh"],
      updatedAt: now - 25 * min,
      markdownContent: skillDocs["skill-code-review"],
    },
    {
      agentKey: "codex",
      dirName: "rust-fs-safety",
      name: "rust-fs-safety",
      description: skills[3].description,
      diskPath: "~/.codex/skills/rust-fs-safety",
      linkState: "managed_link",
      deploymentMethod: "symlink",
      contentHash: hashText(skillDocs["skill-rust-safety"]),
      centralSkillId: "skill-rust-safety",
      files: ["SKILL.md"],
      updatedAt: now - 6 * hour,
      markdownContent: skillDocs["skill-rust-safety"],
    },
    // Name conflict! Codex has sql-query-optimizer with different content from Central & Windsurf
    {
      agentKey: "codex",
      dirName: "sql-query-optimizer",
      name: "sql-query-optimizer",
      description: "Custom Postgres & pgvector HNSW tuning rules (local override).",
      diskPath: "~/.codex/skills/sql-query-optimizer",
      linkState: "diverged",
      deploymentMethod: "none",
      contentHash: hashText(sqlCodexMd),
      centralSkillId: "skill-sql-opt",
      files: ["SKILL.md"],
      updatedAt: now - 45 * min,
      markdownContent: sqlCodexMd,
    },
    // Windsurf
    {
      agentKey: "windsurf",
      dirName: "code-review",
      name: "code-review",
      description: skills[0].description,
      diskPath: "~/.codeium/windsurf/skills/code-review",
      linkState: "managed_copy",
      deploymentMethod: "copy",
      contentHash: hashText(skillDocs["skill-code-review"]),
      centralSkillId: "skill-code-review",
      files: ["SKILL.md", "references/security-checklist.md"],
      updatedAt: now - 2 * hour,
      markdownContent: skillDocs["skill-code-review"],
    },
    {
      agentKey: "windsurf",
      dirName: "sql-query-optimizer",
      name: "sql-query-optimizer",
      description: "SQLite WAL & statement caching rules (Windsurf local copy).",
      diskPath: "~/.codeium/windsurf/skills/sql-query-optimizer",
      linkState: "diverged",
      deploymentMethod: "none",
      contentHash: hashText(sqlWindsurfMd),
      centralSkillId: "skill-sql-opt",
      files: ["SKILL.md"],
      updatedAt: now - 90 * min,
      markdownContent: sqlWindsurfMd,
    },
    // Gemini CLI: broken symlink!
    {
      agentKey: "gemini_cli",
      dirName: "react-performance",
      name: "react-performance",
      description: skills[2].description,
      diskPath: "~/.gemini/skills/react-performance",
      linkState: "broken_link",
      deploymentMethod: "symlink",
      contentHash: "0000000000000000",
      centralSkillId: "skill-react-perf",
      files: [],
      updatedAt: now - 3 * hour,
      markdownContent: "",
    },
    // OpenCode
    {
      agentKey: "opencode",
      dirName: "git-commit",
      name: "git-commit",
      description: skills[1].description,
      diskPath: "~/.config/opencode/skills/git-commit",
      linkState: "managed_link",
      deploymentMethod: "symlink",
      contentHash: hashText(skillDocs["skill-git-commit"]),
      centralSkillId: "skill-git-commit",
      files: ["SKILL.md"],
      updatedAt: now - 2 * hour,
      markdownContent: skillDocs["skill-git-commit"],
    },
    // OpenClaw
    {
      agentKey: "openclaw",
      dirName: "design-system-audit",
      name: "design-system-audit",
      description: skills[5].description,
      diskPath: "~/.openclaw/skills/design-system-audit",
      linkState: "managed_copy",
      deploymentMethod: "copy",
      contentHash: hashText(skillDocs["skill-ui-audit"]),
      centralSkillId: "skill-ui-audit",
      files: ["SKILL.md"],
      updatedAt: now - 3 * hour,
      markdownContent: skillDocs["skill-ui-audit"],
    },
  ];

  const presets: Preset[] = [
    {
      id: "preset-writing",
      name: "Writing & Editorial",
      description: "Standard writing, documentation, and prose refinement preset",
      icon: "notebook-pen",
      sort_order: 0,
      skill_count: 1,
      created_at: now - 7 * dayMs(),
      updated_at: now - 30 * min,
    },
    {
      id: "preset-coding",
      name: "Software Engineering",
      description: "Standard coding, architecture, and development workflow preset",
      icon: "code-2",
      sort_order: 1,
      skill_count: 1,
      created_at: now - 7 * dayMs(),
      updated_at: now - 20 * min,
    },
  ];

  const projectSkills: Record<string, ProjectSkill[]> = {
    "proj-hub-core": [
      {
        name: "code-review",
        dir_name: "code-review",
        relative_path: ".claude/skills/code-review",
        description: skills[0].description,
        path: "~/Workspace/agent-hub-core/.claude/skills/code-review",
        files: ["SKILL.md", "references/security-checklist.md"],
        enabled: true,
        agent: "claude_code",
        agent_display_name: "Claude Code",
        tags: ["review", "security"],
        in_center: true,
        sync_status: "in_sync",
        center_skill_id: "skill-code-review",
      },
      {
        name: "rust-fs-safety",
        dir_name: "rust-fs-safety",
        relative_path: ".codex/skills/rust-fs-safety",
        description: skills[3].description,
        path: "~/Workspace/agent-hub-core/.codex/skills/rust-fs-safety",
        files: ["SKILL.md"],
        enabled: true,
        agent: "codex",
        agent_display_name: "Codex",
        tags: ["rust", "security"],
        in_center: true,
        sync_status: "project_newer",
        center_skill_id: "skill-rust-safety",
      },
    ],
    "proj-design-ui": [
      {
        name: "design-system-audit",
        dir_name: "design-system-audit",
        relative_path: ".cursor/skills/design-system-audit",
        description: skills[5].description,
        path: "~/Workspace/design-system-ui/.cursor/skills/design-system-audit",
        files: ["SKILL.md"],
        enabled: true,
        agent: "cursor",
        agent_display_name: "Cursor",
        tags: ["design", "frontend"],
        in_center: true,
        sync_status: "in_sync",
        center_skill_id: "skill-ui-audit",
      },
      {
        name: "motion-tokens",
        dir_name: "motion-tokens",
        relative_path: ".cursor/skills/motion-tokens",
        description: "Micro-interaction easing curves and compositor-only animation constraints.",
        path: "~/Workspace/design-system-ui/.cursor/skills/motion-tokens",
        files: ["SKILL.md"],
        enabled: true,
        agent: "cursor",
        agent_display_name: "Cursor",
        tags: [],
        in_center: false,
        sync_status: "project_only",
        center_skill_id: null,
      },
    ],
  };

  const projects: Project[] = [
    {
      id: "proj-hub-core",
      name: "agent-hub-core",
      path: "~/Workspace/agent-hub-core",
      workspace_type: "project",
      linked_agent_name: null,
      supports_skill_toggle: true,
      sort_order: 0,
      skill_count: 2,
      sync_health: computeProjectSyncHealth(projectSkills["proj-hub-core"]),
      created_at: now - 10 * dayMs(),
      updated_at: now - 40 * min,
    },
    {
      id: "proj-design-ui",
      name: "design-system-ui",
      path: "~/Workspace/design-system-ui",
      workspace_type: "project",
      linked_agent_name: null,
      supports_skill_toggle: true,
      sort_order: 1,
      skill_count: 2,
      sync_health: computeProjectSyncHealth(projectSkills["proj-design-ui"]),
      created_at: now - 4 * dayMs(),
      updated_at: now - 2 * hour,
    },
  ];

  const auditLog: AuditActivityEntry[] = [
    {
      id: "act-1",
      action: "discover",
      title: "Completed full Agent disk scan",
      detail: "Scanned 12 Agent adapters · found 8 active Agents and 3 unmanaged skills",
      timestamp: now - 8 * min,
      status: "success",
    },
    {
      id: "act-2",
      action: "repair",
      title: "Detected broken symlink in Gemini CLI",
      detail: "react-performance → target missing or moved; queued in Sync Center",
      timestamp: now - 22 * min,
      status: "warning",
    },
    {
      id: "act-3",
      action: "deploy",
      title: "Deployed code-review to 4 Agents",
      detail: "Claude Code, Cursor, Codex (symlink) · Windsurf (copy fallback)",
      timestamp: now - 45 * min,
      status: "success",
    },
    {
      id: "act-4",
      action: "adopt",
      title: "Adopted rust-fs-safety into Central Hub",
      detail: "Copied safely from ~/.claude/skills/rust-fs-safety with hash verification",
      timestamp: now - 6 * hour,
      status: "success",
    },
  ];

  const initial: WebState = {
    centralRepoPath: "~/.agent-hub/skills",
    tools,
    toolOrder: tools.map((t) => t.key),
    skills,
    skillDocs,
    skillFiles,
    diskSkills,
    presets,
    activePresetId: "preset-writing",
    presetSkillOrders: {
      "preset-writing": ["skill-humanizer"],
      "preset-coding": ["skill-ponytial"],
    },
    presetToolToggles: {},
    projects,
    projectSkills,
    projectDocs: {},
    settings: {
      theme: "dark",
      sync_mode: "symlink",
      backup_first_run_prompt: "fresh",
      agent_control_setup_prompt: "dismissed",
      whats_new_seen_version: "1.45.0",
    },
    gitBackup: {
      is_repo: false,
      remote_url: null,
      branch: "main",
      has_changes: false,
      changed_skill_count: 0,
      ahead: 0,
      behind: 0,
      last_commit: null,
      last_commit_time: null,
      current_snapshot_tag: null,
      restored_from_tag: null,
      upstream_health: "no_remote",
    },
    backupVersions: [
      {
        tag: "sm-v-20261215-162000-preimport",
        commit: "f83d921",
        message: "Pre-import safety snapshot",
        committed_at: new Date(now - 6 * hour).toISOString(),
        author: "MacBook-Pro.local",
      },
    ],
    auditLog,
    lastScannedAt: now - 8 * min,
  };
  localizeDemoState(initial, isZhMode());
  return initial;
}

function dayMs(): number {
  return 24 * 60 * 60 * 1000;
}

function computeProjectSyncHealth(list: ProjectSkill[]): SyncHealth {
  const health: SyncHealth = {
    in_sync: 0,
    project_newer: 0,
    center_newer: 0,
    diverged: 0,
    project_only: 0,
  };
  for (const s of list) {
    health[s.sync_status] += 1;
  }
  return health;
}

function isZhMode(explicitLang?: string | null): boolean {
  try {
    const saved =
      explicitLang ??
      (typeof localStorage !== "undefined" ? localStorage.getItem("language") : null);
    if (saved) return saved.toLowerCase().startsWith("zh");
    if (typeof navigator !== "undefined" && navigator.language) {
      return navigator.language.toLowerCase().startsWith("zh");
    }
  } catch {
    // ignore storage/navigator errors
  }
  return false;
}

const DEMO_PRESET_STRINGS: Record<
  string,
  { enName: string; zhName: string; enDesc: string; zhDesc: string }
> = {
  "preset-writing": {
    enName: "Writing & Editorial",
    zhName: "写作润色",
    enDesc: "Standard writing, documentation, and prose refinement preset",
    zhDesc: "用于文档撰写、内容去 AI 味与文本润色的标准预设组",
  },
  "preset-coding": {
    enName: "Software Engineering",
    zhName: "工程编码",
    enDesc: "Standard coding, architecture, and development workflow preset",
    zhDesc: "面向代码编写、工程架构与开发提效的标准预设组",
  },
};

const DEMO_SKILL_STRINGS: Record<
  string,
  { enDesc: string; zhDesc: string; enNote?: string; zhNote?: string }
> = {
  "skill-code-review": {
    enDesc: "Systematic security, architecture, and performance review checklist for pull requests and local diffs.",
    zhDesc: "PR 与本地改动的安全、架构设计及性能系统化审查清单。",
    enNote: "Primary PR review rubric across coding agents.",
    zhNote: "跨编程 Agent 通用的主审查规范。",
  },
  "skill-git-commit": {
    enDesc: "Generate clean Conventional Commits messages grounded in staged git diff hunks.",
    zhDesc: "基于 git 暂存区 diff 内容生成规范清晰的 Conventional Commits 提交信息。",
  },
  "skill-react-perf": {
    enDesc: "Diagnose unnecessary re-renders, bundle bloat, and layout thrashing in React 19 + Vite apps.",
    zhDesc: "排查 React 19 + Vite 应用中的无效重渲染、产物体积膨胀与布局抖动。",
  },
  "skill-rust-safety": {
    enDesc: "Safe filesystem operations with symlink_metadata checks, canonicalization, and atomic rollback patterns.",
    zhDesc: "基于 symlink_metadata 检测、路径规范化与原子回滚的安全文件操作规范。",
    enNote: "Adopted from Claude Code global directory.",
    zhNote: "已从 Claude Code 全局目录安全纳管。",
  },
  "skill-sql-opt": {
    enDesc: "Analyze SQLite/PostgreSQL execution plans and recommend covering indexes.",
    zhDesc: "分析 SQLite / PostgreSQL 执行计划并给出覆盖索引优化建议。",
  },
  "skill-ui-audit": {
    enDesc: "Audit spacing, contrast ratios, typography scale, and light/dark token parity.",
    zhDesc: "审计间距体系、色彩对比度、字体层级及深浅色主题 Token 一致性。",
  },
  "skill-humanizer": {
    enDesc: "Remove AI-sounding phrasing and repetitive templates to make documentation and prose read naturally.",
    zhDesc: "去除文本中的 AI 写作腔与模板化表达，让文档、文章与说明更自然地道。",
  },
  "skill-ponytial": {
    enDesc: "Software engineering and coding Skill covering implementation patterns, refactoring, and debugging workflows.",
    zhDesc: "工程编程与代码实现助手 Skill，覆盖代码生成、重构规范与调试工作流。",
  },
};

const DEMO_AUDIT_STRINGS: Record<
  string,
  { enTitle: string; zhTitle: string; enDetail: string; zhDetail: string }
> = {
  "act-1": {
    enTitle: "Completed full Agent disk scan",
    zhTitle: "完成全量 Agent 磁盘扫描",
    enDetail: "Scanned 12 Agent adapters · found 8 active Agents and 3 unmanaged skills",
    zhDetail: "已扫描 12 个 Agent 适配器 · 发现 8 个活跃 Agent 与 3 个未纳管 Skill",
  },
  "act-2": {
    enTitle: "Detected broken symlink in Gemini CLI",
    zhTitle: "检测到 Gemini CLI 软链接失效",
    enDetail: "react-performance → target missing or moved; queued in Sync Center",
    zhDetail: "react-performance → 目标路径缺失或已移动，已加入同步中心待修复",
  },
  "act-3": {
    enTitle: "Deployed code-review to 4 Agents",
    zhTitle: "已将 code-review 部署到 4 个 Agent",
    enDetail: "Claude Code, Cursor, Codex (symlink) · Windsurf (copy fallback)",
    zhDetail: "Claude Code、Cursor、Codex（软链接）· Windsurf（复制模式）",
  },
  "act-4": {
    enTitle: "Adopted rust-fs-safety into Central Hub",
    zhTitle: "已将 rust-fs-safety 纳管至中央仓库",
    enDetail: "Copied safely from ~/.claude/skills/rust-fs-safety with hash verification",
    zhDetail: "已从 ~/.claude/skills/rust-fs-safety 安全复制并完成哈希校验",
  },
};

function localizeDemoState(state: WebState, zh: boolean): boolean {
  let changed = false;

  for (const preset of state.presets) {
    const map = DEMO_PRESET_STRINGS[preset.id];
    if (!map) continue;
    const expectedName = zh ? map.zhName : map.enName;
    const otherName = zh ? map.enName : map.zhName;
    if (preset.name === otherName) {
      preset.name = expectedName;
      changed = true;
    }
    const expectedDesc = zh ? map.zhDesc : map.enDesc;
    const otherDesc = zh ? map.enDesc : map.zhDesc;
    if (preset.description === otherDesc) {
      preset.description = expectedDesc;
      changed = true;
    }
  }

  for (const skill of state.skills) {
    const map = DEMO_SKILL_STRINGS[skill.id];
    if (!map) continue;
    const expectedDesc = zh ? map.zhDesc : map.enDesc;
    const otherDesc = zh ? map.enDesc : map.zhDesc;
    if (skill.description === otherDesc) {
      skill.description = expectedDesc;
      changed = true;
    }
    if (map.enNote && map.zhNote) {
      const expectedNote = zh ? map.zhNote : map.enNote;
      const otherNote = zh ? map.enNote : map.zhNote;
      if (skill.note === otherNote) {
        skill.note = expectedNote;
        changed = true;
      }
    }
  }

  for (const entry of state.diskSkills) {
    if (entry.centralSkillId && DEMO_SKILL_STRINGS[entry.centralSkillId]) {
      const map = DEMO_SKILL_STRINGS[entry.centralSkillId];
      const expectedDesc = zh ? map.zhDesc : map.enDesc;
      const otherDesc = zh ? map.enDesc : map.zhDesc;
      if (entry.description === otherDesc) {
        entry.description = expectedDesc;
        changed = true;
      }
    }
  }

  for (const log of state.auditLog) {
    const map = DEMO_AUDIT_STRINGS[log.id];
    if (!map) continue;
    const expectedTitle = zh ? map.zhTitle : map.enTitle;
    const otherTitle = zh ? map.enTitle : map.zhTitle;
    if (log.title === otherTitle) {
      log.title = expectedTitle;
      changed = true;
    }
    const expectedDetail = zh ? map.zhDetail : map.enDetail;
    const otherDetail = zh ? map.enDetail : map.zhDetail;
    if (log.detail === otherDetail) {
      log.detail = expectedDetail;
      changed = true;
    }
  }

  return changed;
}

let cachedState: WebState | null = null;

function loadState(): WebState {
  if (cachedState) return cachedState;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      cachedState = JSON.parse(raw) as WebState;
      if (localizeDemoState(cachedState, isZhMode(cachedState.settings?.language ?? null))) {
        saveState(cachedState);
      }
      return cachedState;
    }
  } catch {
    // ignore corrupted storage
  }
  cachedState = buildInitialState();
  saveState(cachedState);
  return cachedState;
}

function saveState(state: WebState): void {
  cachedState = state;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

function addAudit(
  state: WebState,
  action: AuditActivityEntry["action"],
  title: string,
  detail: string,
  status: AuditActivityEntry["status"] = "success",
): void {
  state.auditLog.unshift({
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action,
    title,
    detail,
    timestamp: nowMs(),
    status,
  });
  if (state.auditLog.length > 40) {
    state.auditLog = state.auditLog.slice(0, 40);
  }
}

function syncPresetCounts(state: WebState): void {
  for (const preset of state.presets) {
    preset.skill_count = state.skills.filter((s) => s.preset_ids.includes(preset.id)).length;
  }
}

function recomputeProjectHealth(state: WebState, projectId: string): void {
  const proj = state.projects.find((p) => p.id === projectId);
  if (!proj) return;
  const list = state.projectSkills[projectId] ?? [];
  proj.skill_count = list.length;
  proj.sync_health = computeProjectSyncHealth(list);
}

function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "skill";
}

function getAgentDisplayName(state: WebState, key: string): string {
  return state.tools.find((t) => t.key === key)?.display_name ?? key;
}

function getPreferredDeployMode(state: WebState): "symlink" | "junction" | "copy" {
  const mode = state.settings.sync_mode;
  if (mode === "copy") return "copy";
  if (typeof navigator !== "undefined" && navigator.userAgent.includes("Windows")) {
    return "junction";
  }
  return "symlink";
}

export function computeDiscoveryReports(state: WebState): AgentDiscoveryReport[] {
  return state.tools.map((tool) => {
    const entries = state.diskSkills.filter((d) => d.agentKey === tool.key);
    const managedCount = entries.filter(
      (d) => d.linkState === "managed_link" || d.linkState === "managed_copy",
    ).length;
    const unmanagedCount = entries.filter((d) => d.linkState === "unmanaged").length;
    const anomalyCount = entries.filter(
      (d) => d.linkState === "broken_link" || d.linkState === "diverged",
    ).length;

    let status: AgentDiscoveryStatus = "not_found";
    if (tool.is_custom) {
      status = "custom";
    } else if (tool.installed) {
      status = tool.key === "antigravity" ? "missing_skills_dir" : "valid";
    }

    const deploymentMethod = entries.some((e) => e.deploymentMethod === "copy") && !entries.some((e) => e.deploymentMethod === "symlink")
      ? "copy"
      : getPreferredDeployMode(state);

    return {
      agentKey: tool.key,
      displayName: tool.display_name,
      category: tool.category,
      status,
      installPath: tool.skills_dir.replace(/\/skills$/, ""),
      skillsDir: tool.skills_dir,
      deploymentMethod,
      totalOnDisk: entries.length,
      managedCount,
      unmanagedCount,
      anomalyCount,
      lastScannedAt: state.lastScannedAt,
      enabled: tool.enabled,
      isCustom: tool.is_custom,
      icon: tool.icon,
    };
  });
}

export function computePendingTriage(state: WebState): PendingTriageSummary {
  const toDiskSkill = (d: DiskSkillStoreEntry): DiskAgentSkill => {
    const central = d.centralSkillId
      ? state.skills.find((s) => s.id === d.centralSkillId)
      : state.skills.find((s) => s.name === d.name);
    const centralHash = central ? hashText(state.skillDocs[central.id] ?? "") : null;
    return {
      id: `${d.agentKey}:${d.dirName}`,
      agentKey: d.agentKey,
      name: d.name,
      dirName: d.dirName,
      description: d.description,
      diskPath: d.diskPath,
      linkState: d.linkState,
      deploymentMethod: d.deploymentMethod,
      contentHash: d.contentHash,
      centralSkillId: central?.id ?? d.centralSkillId,
      centralHash,
      files: d.files,
      updatedAt: d.updatedAt,
      markdownContent: d.markdownContent,
    };
  };

  const allDisk = state.diskSkills.map(toDiskSkill);
  const unmanagedSkills = allDisk.filter((d) => d.linkState === "unmanaged");
  const brokenLinks = allDisk.filter((d) => d.linkState === "broken_link");
  const divergedSkills = allDisk.filter((d) => d.linkState === "diverged");

  // Group unmanaged/diverged by skill name to detect duplicates & conflicts
  const byName = new Map<string, DiskAgentSkill[]>();
  for (const item of [...unmanagedSkills, ...divergedSkills]) {
    const arr = byName.get(item.name) ?? [];
    arr.push(item);
    byName.set(item.name, arr);
  }

  const duplicateClusters: DuplicateCluster[] = [];
  for (const [name, list] of byName.entries()) {
    const central = state.skills.find((s) => s.name === name);
    const centralHash = central ? hashText(state.skillDocs[central.id] ?? "") : null;
    const hashes = new Set(list.map((x) => x.contentHash));
    if (list.length > 1 || central) {
      const allSameAsCentral = centralHash ? list.every((x) => x.contentHash === centralHash) : false;
      const kind: DuplicateCluster["kind"] =
        hashes.size === 1 && (!centralHash || allSameAsCentral)
          ? "exact_duplicate"
          : "name_conflict";
      duplicateClusters.push({
        name,
        kind,
        items: list.map((x) => ({
          agentKey: x.agentKey,
          agentName: getAgentDisplayName(state, x.agentKey),
          diskPath: x.diskPath,
          contentHash: x.contentHash,
          description: x.description,
          inCentral: Boolean(central),
          centralDiffers: Boolean(centralHash && centralHash !== x.contentHash),
          markdownContent: x.markdownContent,
        })),
      });
    }
  }

  return {
    unmanagedSkills,
    duplicateClusters,
    brokenLinks,
    divergedSkills,
    lastScannedAt: state.lastScannedAt,
  };
}

function buildScanResult(state: WebState): ScanResult {
  const unmanaged = state.diskSkills.filter((d) => d.linkState === "unmanaged" || d.linkState === "diverged");
  const byName = new Map<string, DiscoveredGroup>();
  for (const item of unmanaged) {
    const existing = byName.get(item.name);
    const loc = {
      id: `${item.agentKey}:${item.dirName}`,
      tool: item.agentKey,
      found_path: item.diskPath,
    };
    if (existing) {
      existing.locations.push(loc);
    } else {
      byName.set(item.name, {
        name: item.name,
        fingerprint: item.contentHash,
        locations: [loc],
        imported: state.skills.some((s) => s.name === item.name),
        found_at: item.updatedAt,
      });
    }
  }
  return {
    tools_scanned: state.tools.filter((t) => t.installed).length,
    skills_found: unmanaged.length,
    groups: [...byName.values()],
  };
}

function deploySkillToAgent(state: WebState, skillId: string, toolKey: string, forceOverwrite = false): BatchDeployExecutionItem {
  const skill = state.skills.find((s) => s.id === skillId);
  const tool = state.tools.find((t) => t.key === toolKey);
  if (!skill || !tool) {
    return {
      skillId,
      skillName: skill?.name ?? skillId,
      agentKey: toolKey,
      agentName: tool?.display_name ?? toolKey,
      status: "failed",
      mode: "copy",
      message: "Skill or Agent not found",
    };
  }

  const slug = slugify(skill.name);
  const targetPath = `${tool.skills_dir}/${slug}`;
  const mode = getPreferredDeployMode(state);
  const doc = state.skillDocs[skill.id] ?? `# ${skill.name}\n\n${skill.description ?? ""}\n`;
  const files = Object.keys(state.skillFiles[skill.id] ?? { "SKILL.md": doc });

  // NoClobber check: check if an unmanaged or diverged folder already sits at targetPath
  const existingDisk = state.diskSkills.find(
    (d) => d.agentKey === toolKey && (d.dirName === slug || d.name === skill.name),
  );
  if (
    existingDisk &&
    (existingDisk.linkState === "unmanaged" || existingDisk.linkState === "diverged") &&
    !forceOverwrite
  ) {
    return {
      skillId,
      skillName: skill.name,
      agentKey: toolKey,
      agentName: tool.display_name,
      status: "failed",
      mode,
      message: `Blocked by safety guard: existing unmanaged directory at ${targetPath} differs from central copy`,
    };
  }

  // Ensure tool is marked installed if custom/override
  if (!tool.installed) {
    tool.installed = true;
  }

  const target: SkillTarget = {
    id: `tgt-${skill.id}-${toolKey}`,
    skill_id: skill.id,
    tool: toolKey,
    target_path: targetPath,
    mode,
    status: "ok",
    synced_at: nowMs(),
  };

  const existingIdx = skill.targets.findIndex((t) => t.tool === toolKey);
  if (existingIdx >= 0) {
    skill.targets[existingIdx] = target;
  } else {
    skill.targets.push(target);
  }
  skill.updated_at = nowMs();

  const diskEntry: DiskSkillStoreEntry = {
    agentKey: toolKey,
    dirName: slug,
    name: skill.name,
    description: skill.description,
    diskPath: targetPath,
    linkState: mode === "copy" ? "managed_copy" : "managed_link",
    deploymentMethod: mode,
    contentHash: hashText(doc),
    centralSkillId: skill.id,
    files,
    updatedAt: nowMs(),
    markdownContent: doc,
  };
  const diskIdx = state.diskSkills.findIndex(
    (d) => d.agentKey === toolKey && (d.dirName === slug || d.name === skill.name),
  );
  if (diskIdx >= 0) {
    state.diskSkills[diskIdx] = diskEntry;
  } else {
    state.diskSkills.push(diskEntry);
  }

  return {
    skillId,
    skillName: skill.name,
    agentKey: toolKey,
    agentName: tool.display_name,
    status: "deployed",
    mode,
    message: `Deployed via ${mode} to ${targetPath}`,
  };
}

function undeploySkillFromAgent(state: WebState, skillId: string, toolKey: string): void {
  const skill = state.skills.find((s) => s.id === skillId);
  if (!skill) return;
  skill.targets = skill.targets.filter((t) => t.tool !== toolKey);
  skill.updated_at = nowMs();

  const slug = slugify(skill.name);
  state.diskSkills = state.diskSkills.filter(
    (d) => !(d.agentKey === toolKey && (d.centralSkillId === skillId || d.dirName === slug) && d.linkState !== "unmanaged"),
  );
}

const CURATED_SKILLSSH_LEADERBOARD: SkillsShSkill[] = [
  { id: "react-best-practices", skill_id: "react-best-practices", name: "React Best Practices", source: "vercel-labs/agent-skills", installs: 18420 },
  { id: "typescript-strict-patterns", skill_id: "typescript-strict-patterns", name: "TypeScript Strict Patterns", source: "anthropics/skills", installs: 14210 },
  { id: "rust-async-architecture", skill_id: "rust-async-architecture", name: "Rust Async Architecture", source: "rust-lang/agent-skills", installs: 9850 },
  { id: "security-threat-modeling", skill_id: "security-threat-modeling", name: "Security Threat Modeling", source: "trailofbits/skills", installs: 8340 },
  { id: "tailwind-design-tokens", skill_id: "tailwind-design-tokens", name: "Tailwind Design Tokens", source: "tailwindlabs/skills", installs: 7690 },
  { id: "playwright-e2e-flows", skill_id: "playwright-e2e-flows", name: "Playwright E2E Flows", source: "microsoft/skills", installs: 6410 },
  { id: "sqlite-wal-performance", skill_id: "sqlite-wal-performance", name: "SQLite WAL Performance", source: "agent-hub/data-skills", installs: 5120 },
  { id: "accessibility-wcag-aa", skill_id: "accessibility-wcag-aa", name: "Accessibility WCAG AA", source: "deque/a11y-skills", installs: 4890 },
];

export async function webInvoke<T = unknown>(
  cmd: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const state = loadState();

  switch (cmd) {
    // ── Tools ──
    case "get_tool_status":
      return structuredClone(state.tools) as T;

    case "set_tool_enabled": {
      const tool = state.tools.find((t) => t.key === args.key);
      if (tool) {
        tool.enabled = Boolean(args.enabled);
        saveState(state);
      }
      return undefined as T;
    }

    case "set_all_tools_enabled": {
      const enabled = Boolean(args.enabled);
      for (const tool of state.tools) {
        if (tool.installed) tool.enabled = enabled;
      }
      saveState(state);
      return undefined as T;
    }

    case "get_tool_order_cmd":
      return structuredClone(state.toolOrder) as T;

    case "set_tool_order_cmd": {
      state.toolOrder = (args.order as string[]) ?? state.toolOrder;
      saveState(state);
      return undefined as T;
    }

    case "set_custom_tool_path": {
      const tool = state.tools.find((t) => t.key === args.key);
      if (tool) {
        tool.skills_dir = String(args.path || tool.skills_dir);
        tool.has_path_override = true;
        tool.installed = true;
        saveState(state);
      }
      return undefined as T;
    }

    case "reset_custom_tool_path": {
      const tool = state.tools.find((t) => t.key === args.key);
      if (tool) {
        tool.has_path_override = false;
        saveState(state);
      }
      return undefined as T;
    }

    case "set_custom_tool_project_path": {
      const tool = state.tools.find((t) => t.key === args.key);
      if (tool) {
        tool.project_relative_skills_dir = (args.projectRelativeSkillsDir as string | null) ?? null;
        tool.has_project_path_override = Boolean(args.projectRelativeSkillsDir);
        saveState(state);
      }
      return undefined as T;
    }

    case "reset_custom_tool_project_path": {
      const tool = state.tools.find((t) => t.key === args.key);
      if (tool) {
        tool.has_project_path_override = false;
        saveState(state);
      }
      return undefined as T;
    }

    case "add_custom_tool": {
      const newTool: ToolInfo = {
        key: String(args.key),
        display_name: String(args.displayName),
        installed: true,
        skills_dir: String(args.skillsDir),
        enabled: true,
        is_custom: true,
        has_path_override: false,
        project_relative_skills_dir: (args.projectRelativeSkillsDir as string | null) ?? null,
        has_project_path_override: false,
        category: "coding",
        icon: (args.icon as string | null) ?? null,
      };
      state.tools.push(newTool);
      state.toolOrder.push(newTool.key);
      addAudit(state, "discover", `Added custom Agent: ${newTool.display_name}`, newTool.skills_dir);
      saveState(state);
      return undefined as T;
    }

    case "set_custom_tool_icon": {
      const tool = state.tools.find((t) => t.key === args.key);
      if (tool) {
        tool.icon = (args.icon as string | null) ?? null;
        saveState(state);
      }
      return undefined as T;
    }

    case "remove_custom_tool": {
      state.tools = state.tools.filter((t) => t.key !== args.key);
      state.toolOrder = state.toolOrder.filter((k) => k !== args.key);
      saveState(state);
      return undefined as T;
    }

    // ── Skills ──
    case "get_managed_skills":
      return structuredClone(state.skills) as T;

    case "get_skills_for_preset": {
      const presetId = String(args.presetId);
      return structuredClone(
        state.skills.filter((s) => s.preset_ids.includes(presetId)),
      ) as T;
    }

    case "get_skill_document": {
      const skillId = String(args.skillId);
      const skill = state.skills.find((s) => s.id === skillId);
      if (!skill) throw new Error(`Skill ${skillId} not found`);
      const content = state.skillDocs[skillId] ?? `# ${skill.name}\n\n${skill.description ?? ""}\n`;
      const doc: SkillDocument = {
        skill_id: skillId,
        filename: "SKILL.md",
        content,
        central_path: skill.central_path,
      };
      return doc as T;
    }

    case "get_source_skill_document": {
      const skillId = String(args.skillId);
      const skill = state.skills.find((s) => s.id === skillId);
      if (!skill) throw new Error(`Skill ${skillId} not found`);
      const localDoc = state.skillDocs[skillId] ?? `# ${skill.name}\n`;
      const doc: SourceSkillDocument = {
        skill_id: skillId,
        filename: "SKILL.md",
        content: skill.update_status === "update_available"
          ? `${localDoc}\n## Remote Enhancements\n\n- Added React Compiler memoization checks\n- Reduced false positives on stable callbacks\n`
          : localDoc,
        source_label: skill.source_ref ?? "Local",
        revision: skill.remote_revision ?? skill.source_revision ?? "HEAD",
      };
      return doc as T;
    }

    case "get_skill_source_diff": {
      const skillId = String(args.skillId);
      const skill = state.skills.find((s) => s.id === skillId);
      const localDoc = state.skillDocs[skillId] ?? "";
      const diff: SkillSourceDiff = {
        skill_id: skillId,
        source_label: skill?.source_ref ?? "upstream",
        revision: skill?.remote_revision ?? "HEAD",
        truncated: false,
        entries: skill?.update_status === "update_available"
          ? [
              {
                relative_path: "SKILL.md",
                status: "modified",
                content_kind: "text",
                original_text: localDoc,
                updated_text: `${localDoc}\n## Remote Enhancements\n\n- Added React Compiler memoization checks\n`,
                executable_before: false,
                executable_after: false,
              },
            ]
          : [],
      };
      return diff as T;
    }

    case "list_skill_files": {
      const skillId = String(args.skillId);
      const map = state.skillFiles[skillId] ?? {
        "SKILL.md": state.skillDocs[skillId] ?? "",
      };
      const files: SkillFile[] = Object.entries(map).map(([relative_path, content]) => ({
        relative_path,
        size: content.length,
        executable: relative_path.endsWith(".sh"),
      }));
      return files as T;
    }

    case "read_skill_file": {
      const skillId = String(args.skillId);
      const rel = String(args.relativePath);
      const map = state.skillFiles[skillId] ?? {};
      const text = map[rel] ?? (rel === "SKILL.md" ? (state.skillDocs[skillId] ?? "") : "");
      const res: SkillFileContent = {
        relative_path: rel,
        content_kind: "text",
        text,
      };
      return res as T;
    }

    case "reveal_skill_folder":
      return undefined as T;

    case "delete_managed_skill": {
      const skillId = String(args.skillId);
      const target = state.skills.find((s) => s.id === skillId);
      state.skills = state.skills.filter((s) => s.id !== skillId);
      state.diskSkills = state.diskSkills.filter((d) => d.centralSkillId !== skillId);
      delete state.skillDocs[skillId];
      delete state.skillFiles[skillId];
      syncPresetCounts(state);
      if (target) {
        addAudit(state, "undeploy", `Removed ${target.name} from Central Hub`, "Removed central copy and managed links");
      }
      saveState(state);
      return undefined as T;
    }

    case "delete_managed_skills": {
      const ids = new Set((args.skillIds as string[]) ?? []);
      state.skills = state.skills.filter((s) => !ids.has(s.id));
      state.diskSkills = state.diskSkills.filter((d) => !d.centralSkillId || !ids.has(d.centralSkillId));
      syncPresetCounts(state);
      addAudit(state, "undeploy", `Deleted ${ids.size} skill(s) from library`, [...ids].join(", "));
      saveState(state);
      return { deleted: ids.size, failed: [] } satisfies BatchDeleteSkillsResult as T;
    }

    case "install_local": {
      const sourcePath = String(args.sourcePath);
      const rawName = (args.name as string | null) || sourcePath.split("/").filter(Boolean).pop() || "local-skill";
      const slug = slugify(rawName);
      const id = `skill-${slug}-${Date.now().toString(36)}`;
      const md = `# ${rawName}\n\nImported from \`${sourcePath}\` into Agent Hub Central Repository.\n`;
      state.skills.unshift({
        id,
        name: rawName,
        description: `Imported from ${sourcePath}`,
        source_type: "local",
        source_ref: sourcePath,
        source_ref_resolved: sourcePath,
        source_subpath: null,
        source_branch: null,
        source_revision: null,
        remote_revision: null,
        update_status: "up_to_date",
        last_checked_at: nowMs(),
        last_check_error: null,
        central_path: `${state.centralRepoPath}/${slug}`,
        enabled: true,
        created_at: nowMs(),
        updated_at: nowMs(),
        status: "ok",
        targets: [],
        preset_ids: [],
        tags: [],
        note: "",
      });
      state.skillDocs[id] = md;
      state.skillFiles[id] = { "SKILL.md": md };
      addAudit(state, "adopt", `Imported ${rawName}`, `Copied from ${sourcePath}`);
      saveState(state);
      return { skill_id: id, name: rawName } satisfies InstallLocalResult as T;
    }

    case "install_git": {
      const repoUrl = String(args.repoUrl);
      const rawName = (args.name as string | null) || repoUrl.split("/").pop()?.replace(/\.git$/, "") || "git-skill";
      const slug = slugify(rawName);
      const id = `skill-${slug}-${Date.now().toString(36)}`;
      const md = `# ${rawName}\n\nInstalled from Git repository \`${repoUrl}\`.\n`;
      state.skills.unshift({
        id,
        name: rawName,
        description: `Skill imported from ${repoUrl}`,
        source_type: "git",
        source_ref: repoUrl,
        source_ref_resolved: repoUrl,
        source_subpath: null,
        source_branch: "main",
        source_revision: "e41c80b2",
        remote_revision: "e41c80b2",
        update_status: "up_to_date",
        last_checked_at: nowMs(),
        last_check_error: null,
        central_path: `${state.centralRepoPath}/${slug}`,
        enabled: true,
        created_at: nowMs(),
        updated_at: nowMs(),
        status: "ok",
        targets: [],
        preset_ids: [],
        tags: [],
        note: "",
      });
      state.skillDocs[id] = md;
      state.skillFiles[id] = { "SKILL.md": md };
      addAudit(state, "adopt", `Installed ${rawName} from Git`, repoUrl);
      saveState(state);
      return undefined as T;
    }

    case "preview_git_install": {
      const repoUrl = String(args.repoUrl);
      const base = repoUrl.split("/").pop()?.replace(/\.git$/, "") || "repo-skill";
      const res: GitPreviewResult = {
        temp_dir: `/tmp/agent-hub-preview-${Date.now()}`,
        skills: [
          {
            rel_path: `skills/${base}`,
            name: base,
            description: `Skill discovered inside ${repoUrl}`,
          },
        ],
      };
      return res as T;
    }

    case "confirm_git_install": {
      const repoUrl = String(args.repoUrl);
      const items = (args.items as SkillInstallItem[]) ?? [];
      for (const item of items) {
        await webInvoke("install_git", { repoUrl, name: item.name });
      }
      return undefined as T;
    }

    case "cancel_git_preview":
    case "cancel_install":
      return true as T;

    case "install_from_skillssh": {
      const source = String(args.source);
      const skillId = String(args.skillId);
      const id = `skill-${slugify(skillId)}-${Date.now().toString(36)}`;
      const md = `# ${skillId}\n\nInstalled from \`${source}\` via Agent Hub.\n`;
      state.skills.unshift({
        id,
        name: skillId,
        description: `Community skill from ${source}`,
        source_type: "skillssh",
        source_ref: source,
        source_ref_resolved: `https://github.com/${source}`,
        source_subpath: `skills/${skillId}`,
        source_branch: "main",
        source_revision: "c90a12d4",
        remote_revision: "c90a12d4",
        update_status: "up_to_date",
        last_checked_at: nowMs(),
        last_check_error: null,
        central_path: `${state.centralRepoPath}/${slugify(skillId)}`,
        enabled: true,
        created_at: nowMs(),
        updated_at: nowMs(),
        status: "ok",
        targets: [],
        preset_ids: [],
        tags: [],
        note: "",
      });
      state.skillDocs[id] = md;
      state.skillFiles[id] = { "SKILL.md": md };
      addAudit(state, "adopt", `Installed ${skillId}`, source);
      saveState(state);
      return undefined as T;
    }

    case "check_skill_update": {
      const skill = state.skills.find((s) => s.id === args.skillId);
      if (!skill) throw new Error("Skill not found");
      skill.last_checked_at = nowMs();
      saveState(state);
      return structuredClone(skill) as T;
    }

    case "check_all_skill_updates": {
      for (const s of state.skills) {
        if (s.source_type === "git" || s.source_type === "skillssh") {
          s.last_checked_at = nowMs();
        }
      }
      saveState(state);
      return undefined as T;
    }

    case "update_skill": {
      const skill = state.skills.find((s) => s.id === args.skillId);
      if (!skill) throw new Error("Skill not found");
      skill.source_revision = skill.remote_revision ?? skill.source_revision;
      skill.update_status = "up_to_date";
      skill.updated_at = nowMs();
      addAudit(state, "deploy", `Updated ${skill.name}`, "Synced latest upstream revision to central copy and linked Agents");
      saveState(state);
      return {
        skill: structuredClone(skill),
        content_changed: true,
        pending_removals: [],
        removal_approval: null,
      } satisfies UpdateSkillResult as T;
    }

    case "batch_update_skills": {
      const ids = (args.skillIds as string[]) ?? [];
      let refreshed = 0;
      for (const id of ids) {
        const s = state.skills.find((sk) => sk.id === id);
        if (s && s.update_status === "update_available") {
          s.source_revision = s.remote_revision ?? s.source_revision;
          s.update_status = "up_to_date";
          s.updated_at = nowMs();
          refreshed += 1;
        }
      }
      saveState(state);
      return {
        source_gone: [],
        refreshed,
        unchanged: ids.length - refreshed,
        held_back: [],
        failed: [],
      } satisfies BatchUpdateSkillsResult as T;
    }

    case "reimport_local_skill":
    case "relink_local_skill_source": {
      const skill = state.skills.find((s) => s.id === args.skillId);
      if (!skill) throw new Error("Skill not found");
      if (args.sourcePath) {
        skill.source_ref = String(args.sourcePath);
      }
      skill.update_status = "up_to_date";
      skill.updated_at = nowMs();
      saveState(state);
      return {
        skill: structuredClone(skill),
        pending_removals: [],
        removal_approval: null,
      } satisfies ReimportSkillResult as T;
    }

    case "detach_local_skill_source": {
      const skill = state.skills.find((s) => s.id === args.skillId);
      if (!skill) throw new Error("Skill not found");
      skill.source_type = "import";
      skill.source_ref = null;
      skill.update_status = "up_to_date";
      saveState(state);
      return structuredClone(skill) as T;
    }

    case "batch_import_folder": {
      const res: BatchImportResult = { imported: 0, skipped: 0, errors: [] };
      return res as T;
    }

    case "get_all_tags": {
      const set = new Set<string>();
      for (const s of state.skills) {
        for (const t of s.tags) set.add(t);
      }
      return [...set].sort() as T;
    }

    case "set_skill_tags": {
      const skill = state.skills.find((s) => s.id === args.skillId);
      if (skill) {
        skill.tags = (args.tags as string[]) ?? [];
        saveState(state);
      }
      return undefined as T;
    }

    case "set_skill_note": {
      const skill = state.skills.find((s) => s.id === args.skillId);
      if (skill) {
        skill.note = String(args.note ?? "");
        saveState(state);
      }
      return undefined as T;
    }

    case "rename_tag": {
      const oldName = String(args.oldName);
      const newName = String(args.newName);
      for (const s of state.skills) {
        s.tags = s.tags.map((t) => (t === oldName ? newName : t));
      }
      saveState(state);
      return undefined as T;
    }

    case "delete_tag": {
      const name = String(args.name);
      for (const s of state.skills) {
        s.tags = s.tags.filter((t) => t !== name);
      }
      saveState(state);
      return undefined as T;
    }

    // ── Sync ──
    case "sync_skill_to_tool": {
      const res = deploySkillToAgent(state, String(args.skillId), String(args.tool), false);
      if (res.status === "failed") {
        throw new Error(res.message);
      }
      addAudit(state, "deploy", `Deployed ${res.skillName} → ${res.agentName}`, res.message);
      saveState(state);
      return undefined as T;
    }

    case "unsync_skill_from_tool": {
      const skillId = String(args.skillId);
      const toolKey = String(args.tool);
      const skillName = state.skills.find((s) => s.id === skillId)?.name ?? skillId;
      undeploySkillFromAgent(state, skillId, toolKey);
      addAudit(state, "undeploy", `Uninstalled ${skillName} from ${getAgentDisplayName(state, toolKey)}`, "Central repository copy preserved");
      saveState(state);
      return undefined as T;
    }

    case "get_skill_tool_toggles": {
      const skillId = String(args.skillId);
      const presetId = String(args.presetId);
      const skill = state.skills.find((s) => s.id === skillId);
      const toggles: SkillToolToggle[] = state.tools.map((tool) => {
        const key = `${presetId}:${skillId}:${tool.key}`;
        const deployed = Boolean(skill?.targets.some((t) => t.tool === tool.key));
        return {
          tool: tool.key,
          display_name: tool.display_name,
          installed: tool.installed,
          globally_enabled: tool.enabled,
          enabled: state.presetToolToggles[key] ?? true,
          deployed,
        };
      });
      return toggles as T;
    }

    case "set_skill_tool_toggle": {
      const key = `${args.presetId}:${args.skillId}:${args.tool}`;
      state.presetToolToggles[key] = Boolean(args.enabled);
      saveState(state);
      return undefined as T;
    }

    // ── Scan ──
    case "scan_local_skills": {
      state.lastScannedAt = nowMs();
      const result = buildScanResult(state);
      addAudit(state, "discover", "Scanned local Agent folders", `Found ${result.skills_found} unmanaged/diverged skill(s) across ${result.tools_scanned} Agents`);
      saveState(state);
      return result as T;
    }

    case "import_existing_skill": {
      const sourcePath = String(args.sourcePath);
      const diskEntry = state.diskSkills.find((d) => d.diskPath === sourcePath);
      const name = (args.name as string | null) || diskEntry?.name || sourcePath.split("/").pop() || "skill";
      const slug = slugify(name);
      const id = `skill-${slug}-${Date.now().toString(36)}`;
      const md = diskEntry?.markdownContent || `# ${name}\n\nAdopted from ${sourcePath}.\n`;

      state.skills.unshift({
        id,
        name,
        description: diskEntry?.description ?? `Adopted from ${sourcePath}`,
        source_type: "import",
        source_ref: sourcePath,
        source_ref_resolved: null,
        source_subpath: null,
        source_branch: null,
        source_revision: null,
        remote_revision: null,
        update_status: "up_to_date",
        last_checked_at: null,
        last_check_error: null,
        central_path: `${state.centralRepoPath}/${slug}`,
        enabled: true,
        created_at: nowMs(),
        updated_at: nowMs(),
        status: "ok",
        targets: diskEntry ? [{
          id: `tgt-${id}-${diskEntry.agentKey}`,
          skill_id: id,
          tool: diskEntry.agentKey,
          target_path: diskEntry.diskPath,
          mode: getPreferredDeployMode(state),
          status: "ok",
          synced_at: nowMs(),
        }] : [],
        preset_ids: [],
        tags: [],
        note: "",
      });
      state.skillDocs[id] = md;
      state.skillFiles[id] = { "SKILL.md": md };
      if (diskEntry) {
        diskEntry.centralSkillId = id;
        diskEntry.linkState = "managed_link";
        diskEntry.deploymentMethod = getPreferredDeployMode(state);
      }
      addAudit(state, "adopt", `Adopted ${name} into Central Hub`, sourcePath);
      saveState(state);
      return undefined as T;
    }

    case "import_all_discovered": {
      const unmanaged = state.diskSkills.filter((d) => d.linkState === "unmanaged");
      for (const entry of unmanaged) {
        const existingCentral = state.skills.find((s) => s.name === entry.name);
        if (!existingCentral) {
          await webInvoke("import_existing_skill", { sourcePath: entry.diskPath, name: entry.name });
        } else {
          entry.centralSkillId = existingCentral.id;
          entry.linkState = "managed_link";
          entry.deploymentMethod = getPreferredDeployMode(state);
        }
      }
      saveState(state);
      return undefined as T;
    }

    // ── Browse ──
    case "fetch_leaderboard":
      return structuredClone(CURATED_SKILLSSH_LEADERBOARD) as T;

    case "search_skillssh": {
      const q = String(args.query || "").trim().toLowerCase();
      const limit = (args.limit as number | null) ?? 60;
      const filtered = q
        ? CURATED_SKILLSSH_LEADERBOARD.filter(
            (s) => s.name.toLowerCase().includes(q) || s.source.toLowerCase().includes(q) || s.skill_id.toLowerCase().includes(q),
          )
        : CURATED_SKILLSSH_LEADERBOARD;
      return structuredClone(filtered.slice(0, limit)) as T;
    }

    // ── Settings ──
    case "get_settings":
      return (state.settings[String(args.key)] ?? null) as T;

    case "set_settings": {
      const key = String(args.key);
      const value = String(args.value);
      state.settings[key] = value;
      if (key === "language") {
        localizeDemoState(state, isZhMode(value));
      }
      saveState(state);
      return undefined as T;
    }

    case "get_central_repo_path":
      return state.centralRepoPath as T;

    case "get_central_repo_path_override":
      return (state.centralRepoPath !== "~/.agent-hub/skills" ? state.centralRepoPath : null) as T;

    case "get_central_repo_pending_path":
      return null as T;

    case "get_central_repo_warnings":
      return [] as T;

    case "set_central_repo_path": {
      state.centralRepoPath = (args.path as string | null) || "~/.agent-hub/skills";
      saveState(state);
      return state.centralRepoPath as T;
    }

    case "app_exit":
    case "hide_to_tray":
    case "open_central_repo_folder":
    case "restart_app":
    case "clear_last_panic":
    case "log_startup_event":
      return undefined as T;

    case "check_app_update":
      return {
        has_update: false,
        current_version: "1.45.0",
        latest_version: "1.45.0",
        release_url: "https://github.com/xingkongliang/skills-manager/releases",
      } satisfies AppUpdateInfo as T;

    case "update_install_blocker":
      return "Web runtime preview — updates are managed via source build" as T;

    case "get_diagnostic_info":
      return {
        app_version: "1.45.0",
        os: typeof navigator !== "undefined" ? navigator.platform : "Web",
        os_version: "Browser Runtime",
        arch: "web",
        central_repo_path: state.centralRepoPath,
        central_repo_path_overridden: false,
      } satisfies DiagnosticInfo as T;

    case "get_recent_log_excerpt":
      return {
        log_path: "~/.agent-hub/logs/agent-hub.log",
        excerpt: state.auditLog.slice(0, 8).map((a) => `[${new Date(a.timestamp).toISOString()}] ${a.action.toUpperCase()} ${a.title}`).join("\n"),
        line_count: Math.min(8, state.auditLog.length),
        has_warnings: state.auditLog.some((a) => a.status === "warning" || a.status === "error"),
      } satisfies LogExcerpt as T;

    case "export_logs_zip":
      return {
        zip_path: "~/.agent-hub/logs/agent-hub-diagnostics.zip",
        file_count: 1,
      } satisfies LogExportResult as T;

    case "check_last_panic":
      return null as T;

    // ── Git Backup ──
    case "git_backup_status":
      return structuredClone(state.gitBackup) as T;

    case "git_backup_fetch":
      return undefined as T;

    case "git_backup_init":
      state.gitBackup.is_repo = true;
      state.gitBackup.upstream_health = state.gitBackup.remote_url ? "healthy" : "no_remote";
      saveState(state);
      return undefined as T;

    case "git_backup_sanitize_remote_url":
      return String(args.url ?? "").replace(/https:\/\/[^@]+@/i, "https://") as T;

    case "git_backup_set_remote": {
      const clean = String(args.url ?? "").replace(/https:\/\/[^@]+@/i, "https://");
      state.gitBackup.is_repo = true;
      state.gitBackup.remote_url = clean;
      state.gitBackup.upstream_health = "healthy";
      state.settings.git_backup_remote_url = clean;
      saveState(state);
      return clean as T;
    }

    case "github_backup_connect": {
      const repoName = String(args.repoName || "agent-hub-backup");
      const url = `https://github.com/local-user/${repoName}.git`;
      state.gitBackup.is_repo = true;
      state.gitBackup.remote_url = url;
      state.gitBackup.upstream_health = "healthy";
      saveState(state);
      return {
        url,
        login: "local-user",
        repo_created: true,
        repo_private: true,
        remote_has_content: false,
      } satisfies GithubBackupConnectResult as T;
    }

    case "github_device_flow_start":
      return {
        device_code: "demo-device-code",
        user_code: "HUB-2026",
        verification_uri: "https://github.com/login/device",
        expires_in: 600,
        interval: 5,
      } satisfies GithubDeviceFlowStart as T;

    case "github_device_flow_poll":
      return {
        status: "connected",
        result: {
          url: `https://github.com/local-user/${String(args.repoName || "agent-hub-backup")}.git`,
          login: "local-user",
          repo_created: false,
          repo_private: true,
          remote_has_content: false,
        },
      } satisfies GithubDevicePollResult as T;

    case "git_backup_migrate_credentials":
      return null as T;

    case "git_backup_size_report":
      return {
        total_bytes: 248_400,
        oversized: [],
        skill_limit_bytes: 50 * 1024 * 1024,
        repo_warn_bytes: 200 * 1024 * 1024,
      } satisfies GitBackupSizeReport as T;

    case "backup_device_name":
      return (state.settings.device_name || "Workstation") as T;

    case "backup_set_device_name": {
      const name = String(args.name || "Workstation").trim();
      state.settings.device_name = name;
      saveState(state);
      return name as T;
    }

    case "git_backup_remove_remote":
      state.gitBackup.remote_url = null;
      state.gitBackup.upstream_health = "no_remote";
      delete state.settings.git_backup_remote_url;
      saveState(state);
      return undefined as T;

    case "git_backup_commit":
    case "git_backup_push":
      state.gitBackup.has_changes = false;
      state.gitBackup.changed_skill_count = 0;
      state.gitBackup.last_commit = String(args.message || "Backup snapshot");
      state.gitBackup.last_commit_time = new Date().toISOString();
      saveState(state);
      return undefined as T;

    case "git_backup_pull":
      return {
        engine: "object",
        up_to_date: true,
        fast_forward: false,
        updated: [],
        kept_local: [],
        new_conflicts: [],
        pending_total: 0,
        old_client_warning: null,
        legacy_fallback: false,
      } satisfies MergeSummary as T;

    case "git_backup_sync": {
      const tag = `sm-v-${new Date().toISOString().replace(/[-:T]/g, "").slice(0, 15)}`;
      state.gitBackup.has_changes = false;
      state.gitBackup.changed_skill_count = 0;
      state.gitBackup.current_snapshot_tag = tag;
      state.gitBackup.last_commit = String(args.message || "Agent Hub backup");
      state.gitBackup.last_commit_time = new Date().toISOString();
      state.backupVersions.unshift({
        tag,
        commit: Math.random().toString(16).slice(2, 9),
        message: String(args.message || "Agent Hub backup"),
        committed_at: new Date().toISOString(),
        author: state.settings.device_name || "Workstation",
      });
      addAudit(state, "backup", "Created backup snapshot", tag);
      saveState(state);
      return {
        committed: true,
        merge: null,
        pushed: true,
        snapshot_tag: tag,
      } satisfies SyncOutcome as T;
    }

    case "git_backup_pending_conflicts":
      return [] as PendingConflict[] as T;

    case "git_backup_resolve_conflict":
    case "git_backup_create_snapshot":
    case "git_backup_restore_version": {
      const tag = `sm-v-${new Date().toISOString().replace(/[-:T]/g, "").slice(0, 15)}`;
      state.backupVersions.unshift({
        tag,
        commit: Math.random().toString(16).slice(2, 9),
        message: cmd === "git_backup_restore_version" ? `Safety point before restoring ${args.tag}` : "Manual safety snapshot",
        committed_at: new Date().toISOString(),
        author: state.settings.device_name || "Workstation",
      });
      addAudit(state, "backup", "Created safety snapshot", tag);
      saveState(state);
      return tag as T;
    }

    case "git_backup_list_versions":
      return structuredClone(state.backupVersions) as T;

    case "git_backup_clone":
      return null as T;

    case "git_backup_reclone":
      return { kept_git: null, local_copies: null } satisfies RecloneResult as T;

    // ── Presets ──
    case "get_presets":
      return structuredClone(state.presets) as T;

    case "get_active_preset":
      return structuredClone(state.presets.find((p) => p.id === state.activePresetId) ?? null) as T;

    case "create_preset": {
      const id = `preset-${Date.now().toString(36)}`;
      const preset: Preset = {
        id,
        name: String(args.name),
        description: (args.description as string | null) ?? null,
        icon: (args.icon as string | null) ?? "layers",
        sort_order: state.presets.length,
        skill_count: 0,
        created_at: nowMs(),
        updated_at: nowMs(),
      };
      state.presets.push(preset);
      state.presetSkillOrders[id] = [];
      saveState(state);
      return structuredClone(preset) as T;
    }

    case "update_preset": {
      const preset = state.presets.find((p) => p.id === args.id);
      if (preset) {
        preset.name = String(args.name);
        preset.description = (args.description as string | null) ?? null;
        preset.icon = (args.icon as string | null) ?? preset.icon;
        preset.updated_at = nowMs();
        saveState(state);
      }
      return undefined as T;
    }

    case "delete_preset": {
      const id = String(args.id);
      state.presets = state.presets.filter((p) => p.id !== id);
      for (const s of state.skills) {
        s.preset_ids = s.preset_ids.filter((pid) => pid !== id);
      }
      if (state.activePresetId === id) {
        state.activePresetId = state.presets[0]?.id ?? null;
      }
      saveState(state);
      return undefined as T;
    }

    case "switch_preset":
    case "apply_preset_to_default": {
      state.activePresetId = String(args.id);
      const preset = state.presets.find((p) => p.id === state.activePresetId);
      if (preset) {
        addAudit(state, "deploy", `Activated preset "${preset.name}"`, "Synchronized preset skills to enabled Agents");
      }
      saveState(state);
      return undefined as T;
    }

    case "add_skill_to_preset": {
      const skill = state.skills.find((s) => s.id === args.skillId);
      const pid = String(args.presetId);
      if (skill && !skill.preset_ids.includes(pid)) {
        skill.preset_ids.push(pid);
        state.presetSkillOrders[pid] = [...(state.presetSkillOrders[pid] ?? []), skill.id];
        syncPresetCounts(state);
        saveState(state);
      }
      return undefined as T;
    }

    case "remove_skill_from_preset": {
      const skill = state.skills.find((s) => s.id === args.skillId);
      const pid = String(args.presetId);
      if (skill) {
        skill.preset_ids = skill.preset_ids.filter((id) => id !== pid);
        state.presetSkillOrders[pid] = (state.presetSkillOrders[pid] ?? []).filter((id) => id !== skill.id);
        syncPresetCounts(state);
        saveState(state);
      }
      return undefined as T;
    }

    case "reorder_presets": {
      const ids = (args.ids as string[]) ?? [];
      state.presets.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      state.presets.forEach((p, idx) => { p.sort_order = idx; });
      saveState(state);
      return undefined as T;
    }

    case "reorder_projects": {
      const ids = (args.ids as string[]) ?? [];
      state.projects.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      state.projects.forEach((p, idx) => { p.sort_order = idx; });
      saveState(state);
      return undefined as T;
    }

    case "get_preset_skill_order":
      return structuredClone(state.presetSkillOrders[String(args.presetId)] ?? []) as T;

    case "reorder_preset_skills": {
      state.presetSkillOrders[String(args.presetId)] = (args.skillIds as string[]) ?? [];
      saveState(state);
      return undefined as T;
    }

    // ── Projects ──
    case "get_projects":
      return structuredClone(state.projects) as T;

    case "add_project": {
      const path = String(args.path);
      const name = path.split("/").filter(Boolean).pop() || "workspace";
      const id = `proj-${slugify(name)}-${Date.now().toString(36)}`;
      const proj: Project = {
        id,
        name,
        path,
        workspace_type: "project",
        linked_agent_name: null,
        supports_skill_toggle: true,
        sort_order: state.projects.length,
        skill_count: 0,
        sync_health: { in_sync: 0, project_newer: 0, center_newer: 0, diverged: 0, project_only: 0 },
        created_at: nowMs(),
        updated_at: nowMs(),
      };
      state.projects.push(proj);
      state.projectSkills[id] = [];
      addAudit(state, "project_sync", `Linked project ${name}`, path);
      saveState(state);
      return structuredClone(proj) as T;
    }

    case "add_linked_workspace": {
      const name = String(args.name);
      const path = String(args.path);
      const id = `proj-${slugify(name)}-${Date.now().toString(36)}`;
      const proj: Project = {
        id,
        name,
        path,
        workspace_type: "linked",
        linked_agent_name: name,
        supports_skill_toggle: Boolean(args.disabledPath),
        sort_order: state.projects.length,
        skill_count: 0,
        sync_health: { in_sync: 0, project_newer: 0, center_newer: 0, diverged: 0, project_only: 0 },
        created_at: nowMs(),
        updated_at: nowMs(),
      };
      state.projects.push(proj);
      state.projectSkills[id] = [];
      saveState(state);
      return structuredClone(proj) as T;
    }

    case "remove_project": {
      const id = String(args.id);
      state.projects = state.projects.filter((p) => p.id !== id);
      delete state.projectSkills[id];
      saveState(state);
      return undefined as T;
    }

    case "reveal_project_folder":
      return undefined as T;

    case "scan_projects": {
      const root = String(args.root || "~/Workspace").replace(/\/$/, "");
      return [`${root}/api-gateway`, `${root}/ml-pipeline`, `${root}/web-console`] as T;
    }

    case "get_project_agent_targets": {
      const targets: ProjectAgentTarget[] = state.tools
        .filter((t) => t.category === "coding")
        .map((t) => ({
          key: t.key,
          display_name: t.display_name,
          enabled: t.enabled,
          installed: t.installed,
          is_custom: t.is_custom,
        }));
      return targets as T;
    }

    case "get_project_skills":
      return structuredClone(state.projectSkills[String(args.projectId)] ?? []) as T;

    case "get_project_skill_document": {
      const projId = String(args.projectId);
      const rel = String(args.skillRelativePath);
      const list = state.projectSkills[projId] ?? [];
      const found = list.find((s) => s.relative_path === rel && s.agent === args.agent);
      const centerDoc = found?.center_skill_id ? state.skillDocs[found.center_skill_id] : null;
      const content = state.projectDocs[`${projId}:${rel}`] ?? centerDoc ?? `# ${found?.name ?? "Skill"}\n\n${found?.description ?? ""}\n`;
      return {
        skill_name: found?.name ?? rel,
        filename: "SKILL.md",
        content,
      } satisfies ProjectSkillDocument as T;
    }

    case "import_project_skill_to_center": {
      const projId = String(args.projectId);
      const rel = String(args.skillRelativePath);
      const list = state.projectSkills[projId] ?? [];
      const item = list.find((s) => s.relative_path === rel && s.agent === args.agent);
      if (item) {
        const id = `skill-${slugify(item.name)}-${Date.now().toString(36)}`;
        state.skills.unshift({
          id,
          name: item.name,
          description: item.description,
          source_type: "import",
          source_ref: item.path,
          source_ref_resolved: null,
          source_subpath: null,
          source_branch: null,
          source_revision: null,
          remote_revision: null,
          update_status: "up_to_date",
          last_checked_at: null,
          last_check_error: null,
          central_path: `${state.centralRepoPath}/${slugify(item.name)}`,
          enabled: true,
          created_at: nowMs(),
          updated_at: nowMs(),
          status: "ok",
          targets: [],
          preset_ids: [],
          tags: item.tags,
          note: "",
        });
        state.skillDocs[id] = `# ${item.name}\n\n${item.description ?? ""}\n`;
        item.in_center = true;
        item.center_skill_id = id;
        item.sync_status = "in_sync";
        recomputeProjectHealth(state, projId);
        addAudit(state, "adopt", `Adopted ${item.name} from project`, item.path);
        saveState(state);
      }
      return undefined as T;
    }

    case "export_skill_to_project": {
      const skill = state.skills.find((s) => s.id === args.skillId);
      const projId = String(args.projectId);
      const proj = state.projects.find((p) => p.id === projId);
      const agents = (args.agents as string[] | null) ?? ["claude_code"];
      if (skill && proj) {
        const list = state.projectSkills[projId] ?? [];
        for (const agent of agents) {
          const tool = state.tools.find((t) => t.key === agent);
          const relDir = tool?.project_relative_skills_dir ?? `.${agent}/skills`;
          const relPath = `${relDir}/${slugify(skill.name)}`;
          if (!list.some((s) => s.relative_path === relPath && s.agent === agent)) {
            list.push({
              name: skill.name,
              dir_name: slugify(skill.name),
              relative_path: relPath,
              description: skill.description,
              path: `${proj.path}/${relPath}`,
              files: ["SKILL.md"],
              enabled: true,
              agent,
              agent_display_name: tool?.display_name ?? agent,
              tags: skill.tags,
              in_center: true,
              sync_status: "in_sync",
              center_skill_id: skill.id,
            });
          }
        }
        state.projectSkills[projId] = list;
        recomputeProjectHealth(state, projId);
        addAudit(state, "project_sync", `Exported ${skill.name} to ${proj.name}`, `Agents: ${agents.join(", ")}`);
        saveState(state);
      }
      return undefined as T;
    }

    case "update_project_skill_to_center":
    case "update_project_skill_from_center": {
      const projId = String(args.projectId);
      const list = state.projectSkills[projId] ?? [];
      const item = list.find((s) => s.relative_path === args.skillRelativePath && s.agent === args.agent);
      if (item) {
        item.sync_status = "in_sync";
        recomputeProjectHealth(state, projId);
        addAudit(state, "project_sync", `Synchronized ${item.name}`, `Direction: ${cmd}`);
        saveState(state);
      }
      return undefined as T;
    }

    case "toggle_project_skill": {
      const projId = String(args.projectId);
      const list = state.projectSkills[projId] ?? [];
      const item = list.find((s) => s.relative_path === args.skillRelativePath && s.agent === args.agent);
      if (item) {
        item.enabled = Boolean(args.enabled);
        saveState(state);
      }
      return undefined as T;
    }

    case "delete_project_skill": {
      const projId = String(args.projectId);
      const list = state.projectSkills[projId] ?? [];
      state.projectSkills[projId] = list.filter(
        (s) => !(s.relative_path === args.skillRelativePath && s.agent === args.agent),
      );
      recomputeProjectHealth(state, projId);
      saveState(state);
      return undefined as T;
    }

    case "slugify_skill_names":
      return ((args.names as string[]) ?? []).map(slugify) as T;

    // ── Agent Local Workspace (Disk-first) ──
    case "get_global_local_skills": {
      const agent = String(args.agent);
      const displayName = getAgentDisplayName(state, agent);
      const entries = state.diskSkills.filter((d) => d.agentKey === agent);
      const result: ProjectSkill[] = entries.map((d) => {
        const central = d.centralSkillId
          ? state.skills.find((s) => s.id === d.centralSkillId)
          : state.skills.find((s) => s.name === d.name);
        let syncStatus: ProjectSkill["sync_status"] = "project_only";
        if (central) {
          if (d.linkState === "broken_link") syncStatus = "center_newer";
          else if (d.linkState === "diverged") syncStatus = "diverged";
          else syncStatus = "in_sync";
        }
        return {
          name: d.name,
          dir_name: d.dirName,
          relative_path: d.dirName,
          description: d.description,
          path: d.diskPath,
          files: d.files,
          enabled: d.linkState !== "broken_link",
          agent,
          agent_display_name: displayName,
          tags: central?.tags ?? [],
          in_center: Boolean(central),
          sync_status: syncStatus,
          center_skill_id: central?.id ?? null,
        };
      });
      return result as T;
    }

    case "get_global_local_skill_document": {
      const agent = String(args.agent);
      const rel = String(args.skillRelativePath);
      const entry = state.diskSkills.find((d) => d.agentKey === agent && d.dirName === rel);
      return {
        skill_name: entry?.name ?? rel,
        filename: "SKILL.md",
        content: entry?.markdownContent || `# ${entry?.name ?? rel}\n\n${entry?.description ?? ""}\n`,
      } satisfies ProjectSkillDocument as T;
    }

    case "import_global_local_skill_to_center": {
      const agent = String(args.agent);
      const rel = String(args.skillRelativePath);
      const entry = state.diskSkills.find((d) => d.agentKey === agent && d.dirName === rel);
      if (entry) {
        await webInvoke("import_existing_skill", { sourcePath: entry.diskPath, name: entry.name });
      }
      return undefined as T;
    }

    case "update_global_local_skill_from_center": {
      const agent = String(args.agent);
      const rel = String(args.skillRelativePath);
      const entry = state.diskSkills.find((d) => d.agentKey === agent && d.dirName === rel);
      if (entry && entry.centralSkillId) {
        deploySkillToAgent(state, entry.centralSkillId, agent, true);
        addAudit(state, "repair", `Synced ${entry.name} from Central Hub → ${getAgentDisplayName(state, agent)}`, entry.diskPath);
        saveState(state);
      }
      return undefined as T;
    }

    case "delete_global_local_skill": {
      const agent = String(args.agent);
      const rel = String(args.skillRelativePath);
      const entry = state.diskSkills.find((d) => d.agentKey === agent && d.dirName === rel);
      state.diskSkills = state.diskSkills.filter((d) => !(d.agentKey === agent && d.dirName === rel));
      if (entry?.centralSkillId) {
        const skill = state.skills.find((s) => s.id === entry.centralSkillId);
        if (skill) {
          skill.targets = skill.targets.filter((t) => t.tool !== agent);
        }
      }
      if (entry) {
        addAudit(state, "undeploy", `Removed ${entry.name} from ${getAgentDisplayName(state, agent)}`, entry.diskPath);
      }
      saveState(state);
      return undefined as T;
    }

    // ── Agent Hub Extended Commands ──
    case "hub_get_discovery_reports":
      return computeDiscoveryReports(state) as T;

    case "hub_rescan_all": {
      state.lastScannedAt = nowMs();
      addAudit(state, "discover", "Refreshed disk scan across all Agents", `Verified ${state.diskSkills.length} skill directories on disk`);
      saveState(state);
      emitWebEvent("app-files-changed");
      return {
        reports: computeDiscoveryReports(state),
        triage: computePendingTriage(state),
      } as T;
    }

    case "hub_get_disk_agent_skills": {
      const agentKey = String(args.agentKey);
      return state.diskSkills
        .filter((d) => d.agentKey === agentKey)
        .map((d): DiskAgentSkill => {
          const central = d.centralSkillId
            ? state.skills.find((s) => s.id === d.centralSkillId)
            : state.skills.find((s) => s.name === d.name);
          return {
            id: `${d.agentKey}:${d.dirName}`,
            agentKey: d.agentKey,
            name: d.name,
            dirName: d.dirName,
            description: d.description,
            diskPath: d.diskPath,
            linkState: d.linkState,
            deploymentMethod: d.deploymentMethod,
            contentHash: d.contentHash,
            centralSkillId: central?.id ?? d.centralSkillId,
            centralHash: central ? hashText(state.skillDocs[central.id] ?? "") : null,
            files: d.files,
            updatedAt: d.updatedAt,
            markdownContent: d.markdownContent,
          };
        }) as T;
    }

    case "hub_get_pending_triage":
      return computePendingTriage(state) as T;

    case "hub_preview_batch_deploy": {
      const skillIds = (args.skillIds as string[]) ?? [];
      const agentKeys = (args.agentKeys as string[]) ?? [];
      const mode = getPreferredDeployMode(state);
      const plan: BatchDeployPlanItem[] = [];

      for (const skillId of skillIds) {
        const skill = state.skills.find((s) => s.id === skillId);
        if (!skill) continue;
        const slug = slugify(skill.name);
        for (const agentKey of agentKeys) {
          const tool = state.tools.find((t) => t.key === agentKey);
          if (!tool) continue;
          const targetPath = `${tool.skills_dir}/${slug}`;
          const existing = state.diskSkills.find(
            (d) => d.agentKey === agentKey && (d.dirName === slug || d.name === skill.name),
          );
          let action: BatchDeployPlanItem["action"] = "will_link";
          let reason: string | undefined;
          if (existing) {
            if (existing.linkState === "managed_link" || existing.linkState === "managed_copy") {
              action = "already_synced";
            } else if (existing.linkState === "unmanaged" || existing.linkState === "diverged") {
              action = "blocked_unmanaged";
              reason = "Existing unmanaged directory with different content — requires confirmation";
            } else if (existing.linkState === "broken_link") {
              action = "will_link";
              reason = "Will repair broken link";
            }
          } else if (agentKey === "antigravity") {
            action = "missing_dir_create";
            reason = "Agent skills directory will be initialized safely";
          }
          plan.push({
            skillId: skill.id,
            skillName: skill.name,
            agentKey,
            agentName: tool.display_name,
            action,
            mode,
            targetPath,
            reason,
          });
        }
      }
      return plan as T;
    }

    case "hub_execute_batch_deploy": {
      const skillIds = (args.skillIds as string[]) ?? [];
      const agentKeys = (args.agentKeys as string[]) ?? [];
      const overwriteConflicts = Boolean(args.overwriteConflicts);
      const results: BatchDeployExecutionItem[] = [];
      for (const skillId of skillIds) {
        for (const agentKey of agentKeys) {
          results.push(deploySkillToAgent(state, skillId, agentKey, overwriteConflicts));
        }
      }
      const deployedCount = results.filter((r) => r.status === "deployed").length;
      const failedCount = results.filter((r) => r.status === "failed").length;
      addAudit(
        state,
        "deploy",
        `Batch deployed ${deployedCount} target(s)`,
        failedCount > 0 ? `${failedCount} target(s) skipped/blocked by safety guard` : `All ${deployedCount} target(s) verified`,
        failedCount > 0 ? "warning" : "success",
      );
      saveState(state);
      return results as T;
    }

    case "hub_execute_batch_undeploy": {
      const skillIds = (args.skillIds as string[]) ?? [];
      const agentKeys = (args.agentKeys as string[]) ?? [];
      let removed = 0;
      for (const skillId of skillIds) {
        for (const agentKey of agentKeys) {
          const skill = state.skills.find((s) => s.id === skillId);
          if (skill?.targets.some((t) => t.tool === agentKey)) {
            undeploySkillFromAgent(state, skillId, agentKey);
            removed += 1;
          }
        }
      }
      addAudit(
        state,
        "undeploy",
        `Batch uninstalled from ${agentKeys.length} Agent(s)`,
        `Removed ${removed} deployment(s); central copies untouched`,
      );
      saveState(state);
      return { removed } as T;
    }

    case "hub_run_import_wizard": {
      const entries = (args.entries as ImportWizardEntry[]) ?? [];
      const backupSnapshot = `sm-v-${new Date().toISOString().replace(/[-:T]/g, "").slice(0, 15)}-preimport`;
      state.backupVersions.unshift({
        tag: backupSnapshot,
        commit: Math.random().toString(16).slice(2, 9),
        message: "Automatic pre-import safety backup",
        committed_at: new Date().toISOString(),
        author: state.settings.device_name || "Workstation",
      });

      let imported = 0;
      let merged = 0;
      let skipped = 0;
      let linkedBack = 0;
      let verifiedHashes = 0;
      const errors: string[] = [];

      for (const entry of entries) {
        if (entry.resolution === "skip") {
          skipped += 1;
          continue;
        }
        const disk = state.diskSkills.find(
          (d) => d.agentKey === entry.agentKey && d.diskPath === entry.diskPath,
        );
        if (!disk) {
          errors.push(`Source not found on disk: ${entry.diskPath}`);
          continue;
        }

        const targetName =
          entry.resolution === "rename" && entry.newName?.trim()
            ? entry.newName.trim()
            : entry.name;
        const slug = slugify(targetName);
        let central = state.skills.find((s) => s.name === targetName);

        if (central) {
          const centralHash = hashText(state.skillDocs[central.id] ?? "");
          if (entry.resolution === "overwrite_central") {
            state.skillDocs[central.id] = disk.markdownContent;
            state.skillFiles[central.id] = { "SKILL.md": disk.markdownContent };
            central.description = disk.description ?? central.description;
            central.updated_at = nowMs();
            imported += 1;
          } else if (centralHash === disk.contentHash || entry.resolution === "merge") {
            merged += 1;
          } else {
            // Do not silently overwrite central copy
            skipped += 1;
            continue;
          }
        } else {
          const id = `skill-${slug}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
          central = {
            id,
            name: targetName,
            description: disk.description ?? `Adopted from ${disk.diskPath}`,
            source_type: "import",
            source_ref: disk.diskPath,
            source_ref_resolved: null,
            source_subpath: null,
            source_branch: null,
            source_revision: null,
            remote_revision: null,
            update_status: "up_to_date",
            last_checked_at: null,
            last_check_error: null,
            central_path: `${state.centralRepoPath}/${slug}`,
            enabled: true,
            created_at: nowMs(),
            updated_at: nowMs(),
            status: "ok",
            targets: [],
            preset_ids: [],
            tags: [],
            note: "",
          };
          state.skills.unshift(central);
          state.skillDocs[id] = disk.markdownContent;
          state.skillFiles[id] = { "SKILL.md": disk.markdownContent };
          imported += 1;
        }

        verifiedHashes += 1;
        if (entry.replaceOriginalWithLink && central) {
          const mode = getPreferredDeployMode(state);
          disk.centralSkillId = central.id;
          disk.linkState = mode === "copy" ? "managed_copy" : "managed_link";
          disk.deploymentMethod = mode;
          disk.name = central.name;
          disk.dirName = slugify(central.name);
          if (!central.targets.some((t) => t.tool === disk.agentKey)) {
            central.targets.push({
              id: `tgt-${central.id}-${disk.agentKey}`,
              skill_id: central.id,
              tool: disk.agentKey,
              target_path: disk.diskPath,
              mode,
              status: "ok",
              synced_at: nowMs(),
            });
          }
          linkedBack += 1;
        }
      }

      addAudit(
        state,
        "adopt",
        `Import wizard: ${imported} adopted, ${merged} merged`,
        `Backup ${backupSnapshot} · ${verifiedHashes} hash(es) verified · ${linkedBack} linked`,
      );
      saveState(state);
      return {
        backupSnapshot,
        imported,
        merged,
        skipped,
        linkedBack,
        verifiedHashes,
        errors,
      } satisfies ImportWizardResult as T;
    }

    case "hub_repair_agent_link": {
      const agentKey = String(args.agentKey);
      const dirName = String(args.dirName);
      const entry = state.diskSkills.find((d) => d.agentKey === agentKey && d.dirName === dirName);
      if (!entry) throw new Error("Skill entry not found on disk");
      const central = entry.centralSkillId
        ? state.skills.find((s) => s.id === entry.centralSkillId)
        : state.skills.find((s) => s.name === entry.name);
      if (!central) throw new Error("Matching central repository skill not found");

      const res = deploySkillToAgent(state, central.id, agentKey, true);
      addAudit(state, "repair", `Repaired ${central.name} link in ${res.agentName}`, res.message);
      saveState(state);
      return res as T;
    }

    case "hub_get_audit_log":
      return structuredClone(state.auditLog) as T;

    case "hub_reset_demo_state": {
      const fresh = buildInitialState();
      saveState(fresh);
      return undefined as T;
    }

    default:
      console.warn(`[webBackend] Unhandled command: ${cmd}`, args);
      return undefined as T;
  }
}

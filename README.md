<p align="center">
  <img src="public/nexo-logo.svg" width="76" alt="Nexo Logo" />
</p>

<h1 align="center">Nexo</h1>

<p align="center">
  An open-source desktop hub to manage, organize, and sync AI agent skills, MCP servers, rules, prompts, and tools across multiple AI agents.
</p>

<p align="center">
  <a href="./README.zh-CN.md">中文文档</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/dyuzhou/Nexo">GitHub</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/dyuzhou/Nexo/issues">Issues</a>
</p>

---

## Preview

<p align="center"><strong>Overview — Discovered Agents &amp; Pending Actions</strong></p>
<p align="center"><img src="assets/demo/en/overview.png" width="840" alt="Nexo Overview" /></p>

<p align="center"><strong>Skills Library — Presets, Tags &amp; Per-Agent Deployment</strong></p>
<p align="center"><img src="assets/demo/en/library.png" width="840" alt="Nexo Skills Library" /></p>

<p align="center"><strong>Agent Management — Live Disk State, Paths &amp; Custom Agents</strong></p>
<p align="center"><img src="assets/demo/en/agents.png" width="840" alt="Nexo Agent Management" /></p>

<p align="center"><strong>Discovery &amp; Adoption — Scan, Deduplicate &amp; Safe Copy</strong></p>
<p align="center"><img src="assets/demo/en/discover.png" width="840" alt="Nexo Discovery and Adoption" /></p>

<p align="center"><strong>Project Workspaces — Repository Sync &amp; Quick Actions</strong></p>
<p align="center"><img src="assets/demo/en/projects.png" width="840" alt="Nexo Project Workspaces" /></p>

<p align="center"><strong>Backup &amp; Multi-Device Sync</strong></p>
<p align="center"><img src="assets/demo/en/backup.png" width="840" alt="Nexo Backup and Sync" /></p>

<p align="center"><strong>Settings</strong></p>
<p align="center"><img src="assets/demo/en/settings.png" width="840" alt="Nexo Settings" /></p>

---

## Core Architecture & Features

Nexo follows a **disk-first, central-hub** model built on top of a Tauri 2 + Rust + React 19 architecture (forked from [`xingkongliang/skills-manager`](https://github.com/xingkongliang/skills-manager) under the MIT license). Complexity around directory layouts, symlinks, junctions, hash verification, and conflict detection stays inside the engine, while the UI stays clean and action-oriented.

### 1. Five-Entry Navigation & Design System
- **Meta × Apple HIG Design System**: Borderless luminance hierarchy (`#18191A` canvas, `#242526` panels, `#3A3B3C` elevated states, `#1877F2` brand blue) paired with translucent glass toolbars (`.app-glass`) and restrained typography.
- **Streamlined Primary Sidebar**: Five primary entries — **Overview** (`/`), **Skills** (`/my-skills`), **Agents** (`/global-workspace`), **Projects** (`/projects`), and **Settings** (`/settings`) — plus quick access to **Presets**, **Linked Projects**, **Import Skills**, **Backup**, **Command Palette (`⌘K`)**, **Theme Toggle**, and the **GitHub** repository.

### 2. Overview & Pending Triage (`/`)
- Compact 4-cell clickable status strip showing **Agents Discovered**, **Managed in Hub**, **Unmanaged on Disk**, and **Broken / Diverged**.
- Actionable **Pending Actions** cards that route directly to **Discovery & Adoption** (`/install?tab=discover`) or the **Sync Center** modal for one-click link repair.
- Live list of discovered Agents with on-disk counts, deployment method (`symlink` / `copy`), and **Recent Operations** audit feed.

### 3. Unified Discovery & Installation (`/install`)
- **Discover & Adopt (`?tab=discover`)**: Guided 4-step workflow (**Scan → Review & Conflicts → Backup & Preview → Verified**). Automatically scans local Agent directories, computes directory content hashes, classifies exact duplicates vs. name conflicts, creates a safety snapshot before writing, and copies skills into the central repository by default (optional opt-in link-back after hash verification).
- **Marketplace (`skills.sh`)**: Browse Hot, Trending, and All-Time leaderboards with keyword and source filtering.
- **Local & Git Import**: Import folders containing `SKILL.md`, `.zip` / `.skill` archives, or clone Git repositories with multi-skill preview.

### 4. Skills Library & Sync Center (`/my-skills`)
- **Decluttered Toolbar**: Sticky glass toolbar with search, preset membership tabs (`All` / `Enabled` / `Available`), collapsible **Filters** drawer (source filter, source picker, tag pills), view switchers (Grid / List / Group by Source), and multi-select mode.
- **Presets**: Organize skills into reusable groups (e.g., **Writing & Editorial** with `humanizer`, **Software Engineering** with `ponytial`) and activate/deactivate them across target agents.
- **Sync Center**: Preview cross-agent deployment plans, detect blocked unmanaged directories without silent overwrite, batch-deploy or uninstall skills, and inspect/repair broken symlinks or diverged copies.

### 5. Unified Agent Management (`/global-workspace` & `/lobster-workspace`)
- Single source of truth for **Coding Agents** and **Personal Assistants** (OpenClaw, Hermes Agent, etc.) via an inline segmented switcher.
- Live filesystem discovery status (`Discovered · Ready`, `Detected · No skills dir`, `Custom path`, `Not installed`), on-disk / managed / unmanaged / anomaly counts, drag-to-reorder, inline global & project path editing, custom Agent creation with icon picker, and per-agent workspace drill-down.

### 6. Project Workspaces (`/projects` & `/project/:id`)
- Manage repository-level Agent skill directories and standalone **Linked Workspaces**.
- Compare project skill hashes against the central hub (`In sync`, `Project newer`, `Center newer`, `Diverged`, `Project only`) with quick **Open Folder** and **Review Sync / Open Workspace** card actions.

### 7. Backup & Multi-Device Sync (`/backup`)
- Git-backed snapshots with skill-aware merging, conflict resolution (**keep mine / use remote / keep both**), and one-click rollback.

---

## Supported Agents

56 built-in Agent adapters are supported out of the box, including:

`Claude Code` · `Cursor` · `Codex` · `GitHub Copilot` · `Gemini CLI` · `Windsurf` · `OpenCode` · `Cline` · `Roo Code` · `Antigravity` · `Goose` · `GitLab Duo` · `OpenHands` · `Continue` · `Qwen Code` · `Kilo Code` · `Amp` · `Kiro CLI` · `Droid` · `TRAE IDE` · `Warp` · `Qoder` · `CodeBuddy` · `MiniMax Code` · `OpenClaw` · `Hermes Agent`

You can also register custom Agents with custom global and project-relative skills directories directly from the **Agents** page.

---

## Tech Stack & Repository Structure

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 7, Tailwind CSS 3 |
| Desktop Shell | Tauri 2 |
| Core Engine | Rust (`tool_adapters`, `scanner`, `installer`, `sync_engine`, `project_scanner`, `skill_store`) |
| Persistence | SQLite (`rusqlite`, schema v10) for desktop; `localStorage` sandbox (`src/lib/webBackend.ts`) for web preview |
| i18n | `react-i18next` (`en`, `zh`, `zh-TW`, `es`, `ko`) |
| Testing & Checks | Vitest (`npm test`), ESLint + UI Spec + i18n checks (`npm run lint`) |

```text
Nexo/
├── public/
│   └── nexo-logo.svg          # Nexo brand mark & favicon
├── src/
│   ├── components/            # Sidebar, AgentManagementList, ImportWizardPanel, SyncCenterModal, etc.
│   ├── views/                 # Dashboard, MySkills, WorkspaceView, InstallSkills, ProjectsOverview, Backup, Settings
│   ├── lib/
│   │   ├── tauri.ts           # Typed IPC facade (Tauri + Browser Sandbox routing)
│   │   ├── tauriPlugins.ts    # Safe plugin adapters for desktop & browser environments
│   │   └── webBackend.ts      # Stateful browser sandbox backend (localStorage)
│   └── i18n/                  # Locale dictionaries (en.json, zh.json, ...)
├── src-tauri/                 # Tauri 2 + Rust core & CLI binary
├── docs/                      # Architecture audit & skill format specs
└── scripts/                   # check-ui-spec.mjs, check-i18n.mjs, CLI runner
```

---

## Roadmap

Nexo is currently focused on cross-agent **Skills** management, discovery, and safe synchronization. Next planned milestones expand the central hub architecture to cover:
- **MCP Servers** configuration & cross-agent sync
- **Rules & System Prompts** unified library
- **Custom Tools** registry across Coding & Personal Assistant Agents

---

## Getting Started

### Prerequisites

- **Node.js** `20.19+` or `22.12+`
- **Rust** `1.77.2+` and [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) (only required for desktop & CLI builds)

### 1. Web UI Preview (Browser Sandbox Mode)

Runs the full interactive UI in a browser on `http://localhost:3000` backed by `localStorage` — no Rust toolchain required:

```bash
npm install
npm run dev
```

### 2. Desktop App (Tauri 2 + Rust)

```bash
npm install
npm run tauri:dev
```

### 3. Build & Verification

```bash
npm test -- --run     # Run Vitest unit & component tests
npm run lint          # Run ESLint, UI spec check, and i18n check
npm run build         # Type-check and build web bundle
npm run tauri:build   # Build native desktop installer
npm run cli:build     # Build standalone Rust CLI
```

### 4. CLI Usage

The Rust CLI shares the same SQLite database, central library, and sync engine as the desktop app:

```bash
npm run cli -- skills list
npm run cli -- skills install ./my-skill
npm run cli -- skills deploy my-skill --agent claude_code --agent codex
npm run cli -- skills adopt ~/.claude/skills --dry-run
npm run cli -- presets list
```

---

## Acknowledgements & License

- Built upon [`xingkongliang/skills-manager`](https://github.com/xingkongliang/skills-manager) (MIT).
- Licensed under the [MIT License](./LICENSE).

<p align="center">
  <img src="public/nexo-logo.svg" width="76" alt="Nexo Logo" />
</p>

<h1 align="center">Nexo</h1>

<p align="center">
  开源桌面端中枢：跨多个 AI Agent 统一管理、编排与同步 Skills、MCP servers、Rules、Prompts 与 Tools。
</p>

<p align="center">
  <a href="./README.md">English</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/dyuzhou/Nexo">GitHub</a>
  &nbsp;·&nbsp;
  <a href="https://github.com/dyuzhou/Nexo/issues">提交 Issue</a>
</p>

---

## 界面预览

<p align="center"><strong>总览 — 已发现 Agent 与待处理事项</strong></p>
<p align="center"><img src="assets/demo/zh/overview.png" width="840" alt="Nexo 总览页" /></p>

<p align="center"><strong>Skills 仓库 — 预设组、标签筛选与跨 Agent 部署</strong></p>
<p align="center"><img src="assets/demo/zh/library.png" width="840" alt="Nexo Skills 仓库" /></p>

<p align="center"><strong>Agent 管理 — 实时磁盘状态、路径配置与自定义 Agent</strong></p>
<p align="center"><img src="assets/demo/zh/agents.png" width="840" alt="Nexo Agent 管理" /></p>

<p align="center"><strong>发现与纳管 — 自动扫描、去重冲突处理与安全复制</strong></p>
<p align="center"><img src="assets/demo/zh/discover.png" width="840" alt="Nexo 发现与纳管向导" /></p>

<p align="center"><strong>项目工作区 — 仓库级双向同步与快捷操作</strong></p>
<p align="center"><img src="assets/demo/zh/projects.png" width="840" alt="Nexo 项目工作区" /></p>

<p align="center"><strong>备份与多设备同步</strong></p>
<p align="center"><img src="assets/demo/zh/backup.png" width="840" alt="Nexo 备份与多设备同步" /></p>

<p align="center"><strong>设置</strong></p>
<p align="center"><img src="assets/demo/zh/settings.png" width="840" alt="Nexo 设置页" /></p>

---

## 核心架构与功能特性

Nexo 采用**磁盘真实状态优先 + 中央仓库统一管理**的架构，基于 Tauri 2 + Rust + React 19 构建（Fork 自 MIT 开源项目 [`xingkongliang/skills-manager`](https://github.com/xingkongliang/skills-manager)）。底层把目录规则、软链接 / Junction、哈希校验与冲突保护留在程序内部，把简洁直观的交互体验留给用户。

### 1. 精简五入口导航与设计系统
- **Meta × Apple HIG 设计语言**：采用无边框明度层级区分界面层次（深色底色 `#18191A`、面板 `#242526`、浮层 `#3A3B3C`、品牌蓝 `#1877F2`），搭配毛玻璃工具栏（`.app-glass`）与克制的字体/色彩规范。
- **零冗余侧边栏**：收拢为 **总览**（`/`）、**Skills 库**（`/my-skills`）、**Agent 管理**（`/global-workspace`）、**项目管理**（`/projects`）、**设置**（`/settings`）五大主入口，底部保留 **预设组**、**关联项目**、**导入 Skills**、**备份**、**快速搜索（`⌘K`）**、**主题切换** 与 **GitHub 仓库跳转**。

### 2. 总览与待处理分诊（`/`）
- 紧凑的 4 格可点击状态条，直观呈现 **已发现 Agent**、**已纳管 Skills**、**未纳管 Skills** 与 **异常状态**。
- **待处理事项**卡片直达 **发现与纳管**（`/install?tab=discover`）或 **同步中心** 弹窗，一键排查未纳管目录、重复冲突与失效链接。
- 实时展示已发现 Agent 列表（磁盘数量、同步方式 `symlink` / `copy`）以及 **最近操作记录**。

### 3. 统一安装与发现纳管（`/install`）
- **发现与纳管（`?tab=discover`）**：四步引导流程（**扫描磁盘 → 冲突与去重 → 备份与预览 → 校验完成**）。自动遍历各 Agent 目录并计算文件哈希，区分完全相同的重复项与同名内容冲突，写入前自动创建快照备份，默认采用安全复制导入中央仓库（校验完成后可按需勾选将原目录替换为软链接）。
- **浏览榜单（`skills.sh`）**：浏览热门、趋势、历史总榜，支持关键词与来源筛选一键安装。
- **本地与 Git 安装**：支持导入包含 `SKILL.md` 的本地文件夹、`.zip` / `.skill` 压缩包，或克隆 Git 仓库并预览选择多 Skill 导入。

### 4. Skills 库与同步中心（`/my-skills`）
- **高效率顶部工具栏**：吸顶毛玻璃工具栏配合可折叠的 **筛选** 抽屉（来源分类、来源仓库选择器、标签筛选），释放首屏浏览空间；支持网格 / 列表 / 按来源分组视图与多选批量操作。
- **中文预设组**：内置 **写作润色**（预设 `humanizer`）与 **工程编码**（预设 `ponytial`）等预设组，支持在各工作区一键激活或停用。
- **同步中心（Sync Center）**：跨 Agent 批量部署或卸载前自动预览执行计划，拦截未纳管的本地目录防止静默覆盖，并支持一键修复失效软链接或同步内容差异。

### 5. 统一 Agent 管理（`/global-workspace` & `/lobster-workspace`）
- 将 **编程 Agent** 与 **个人助理 Agent**（OpenClaw、Hermes Agent 等）合并到同一工作区顶部切换栏，并消除设置页中的重复 Agent 配置列表。
- 展示真实磁盘扫描状态（已发现且路径有效 / 无 Skills 目录 / 自定义路径 / 未安装）、磁盘总量 / 已纳管 / 未纳管 / 异常计数，支持拖拽排序、行内编辑全局与项目相对路径、新增自定义 Agent 及图标选择器。

### 6. 项目工作区（`/projects` & `/project/:id`）
- 管理代码仓库中的项目级 Agent Skills 目录，以及独立挂载的外部 **关联工作区**。
- 对比项目本地与中央仓库的内容哈希状态（`与中心一致`、`项目较新`、`中心较新`、`已分叉`、`仅项目`），卡片直接提供 **打开目录** 与 **同步与差异 / 进入工作区** 快捷操作。

### 7. 备份与多设备同步（`/backup`）
- 基于 Git 仓库的快照备份与跨设备同步，支持按 Skill 粒度智能合并、冲突三选一处理（保留本机 / 使用远端 / 保留两者）与任意快照回滚。

---

## 支持的 Agent

开箱支持 56 个主流 AI Agent 适配器，包括：

`Claude Code` · `Cursor` · `Codex` · `GitHub Copilot` · `Gemini CLI` · `Windsurf` · `OpenCode` · `Cline` · `Roo Code` · `Antigravity` · `Goose` · `GitLab Duo` · `OpenHands` · `Continue` · `Qwen Code` · `Kilo Code` · `Amp` · `Kiro CLI` · `Droid` · `TRAE IDE` · `Warp` · `Qoder` · `CodeBuddy` · `MiniMax Code` · `OpenClaw` · `Hermes Agent`

也可直接在 **Agent 管理** 页面注册自定义 Agent，并指定全局路径与项目级相对路径。

---

## 技术栈与项目结构

| 层级 | 技术选型 |
|---|---|
| 前端 | React 19、TypeScript、Vite 7、Tailwind CSS 3 |
| 桌面容器 | Tauri 2 |
| 核心引擎 | Rust（`tool_adapters`、`scanner`、`installer`、`sync_engine`、`project_scanner`、`skill_store`） |
| 数据持久化 | 桌面端 SQLite（`rusqlite`，Schema v10）；浏览器预览沙盒 `localStorage`（`src/lib/webBackend.ts`） |
| 国际化 | `react-i18next`（`zh`、`en`、`zh-TW`、`es`、`ko`） |
| 测试与校验 | Vitest（`npm test`）、ESLint + UI 规范检查 + i18n 键校验（`npm run lint`） |

```text
Nexo/
├── public/
│   └── nexo-logo.svg          # Nexo 品牌标识与网页图标
├── src/
│   ├── components/            # 侧边栏、AgentManagementList、ImportWizardPanel、SyncCenterModal 等
│   ├── views/                 # 总览、Skills 库、Agent 管理、安装与纳管、项目管理、备份、设置
│   ├── lib/
│   │   ├── tauri.ts           # 统一后端调用层（自动路由 Tauri IPC 与浏览器沙盒）
│   │   ├── tauriPlugins.ts    # 文件选择/剪贴板/外部链接的安全环境适配
│   │   └── webBackend.ts      # 浏览器沙盒状态机（localStorage 持久化）
│   └── i18n/                  # 多语言词典（zh.json、en.json 等）
├── src-tauri/                 # Tauri 2 + Rust 核心业务与 CLI
├── docs/                      # 上游架构审计与 Skill 格式检测规范
└── scripts/                   # check-ui-spec.mjs、check-i18n.mjs 等校验脚本
```

---

## 演进路线（Roadmap）

当前版本聚焦于跨 Agent 的 **Skills** 统一发现、安全纳管与同步；后续版本将在此中央仓库架构上逐步扩展管理：
- **MCP Servers** 配置与跨 Agent 分发同步
- **Rules 与 System Prompts** 统一模板库
- **Custom Tools** 跨编程与个人助理 Agent 管理

---

## 快速开始

### 环境要求

- **Node.js** `20.19+` 或 `22.12+`
- **Rust** `1.77.2+` 与对应系统的 [Tauri 2 前置依赖](https://v2.tauri.app/start/prerequisites/)（仅构建桌面端与 CLI 时需要）

### 1. 浏览器预览模式（Web 沙盒）

无需配置 Rust 环境，直接在 `http://localhost:3000` 体验完整界面与交互（数据保存在浏览器 `localStorage`）：

```bash
npm install
npm run dev
```

### 2. 桌面端开发模式（Tauri 2 + Rust）

```bash
npm install
npm run tauri:dev
```

### 3. 测试、校验与构建

```bash
npm test -- --run     # 运行 Vitest 单元测试与组件测试
npm run lint          # 运行 ESLint、UI 规范检查与 i18n 键一致性检查
npm run build         # TypeScript 类型检查与前端构建
npm run tauri:build   # 构建桌面端安装包
npm run cli:build     # 构建独立 Rust CLI 二进制
```

### 4. CLI 命令行

Rust CLI 与桌面端共用同一套 SQLite 数据库、中央仓库和同步引擎：

```bash
npm run cli -- skills list
npm run cli -- skills install ./my-skill
npm run cli -- skills deploy my-skill --agent claude_code --agent codex
npm run cli -- skills adopt ~/.claude/skills --dry-run
npm run cli -- presets list
```

---

## 致谢与许可证

- 基于 MIT 开源项目 [`xingkongliang/skills-manager`](https://github.com/xingkongliang/skills-manager) 改造。
- 本项目遵循 [MIT License](./LICENSE) 开源协议。

# CodeNexus

CodeNexus 是一个现代化的桌面代码管理和查看工具，基于 Electron 和 React 构建。它旨在为开发者提供一个统一的界面来管理本地项目、浏览远程仓库、执行 Git 操作以及进行全局代码搜索。

## ✨ 核心功能

### 1. 项目管理 (Project Management)
- **统一仪表盘**：集中管理所有本地项目，快速查看 Git 状态摘要（修改、新增、删除等）。
- **文件浏览**：内置文件资源管理器，支持树状视图浏览项目文件。
- **上下文集成**：支持直接从应用中在系统资源管理器、终端、VS Code 或其他自定义编辑器中打开项目。

### 2. 代码查看与预览 (Code Viewer)
- **语法高亮**：支持多种编程语言的语法高亮显示。
- **Markdown 预览**：实时预览 Markdown 文件，支持 GitHub Flavored Markdown (GFM)。
- **大文件支持**：智能处理大文件和二进制文件，避免界面卡顿。

### 3. Git 集成 (Git Client)
- **状态监控**：实时查看文件变更状态（暂存、未暂存、冲突）。
- **版本控制**：支持 `init`, `add`, `commit`, `checkout`, `push`, `pull` 等常用 Git 操作。
- **分支管理**：轻松创建、切换和删除本地分支。
- **历史记录**：查看提交历史日志。

### 4. 远程仓库浏览 (Remote Browser)
- **多平台支持**：支持 GitHub 和 Gitee 账户集成。
- **在线浏览**：无需克隆即可浏览远程仓库的文件结构、README、分支和标签。
- **远程搜索**：支持在远程仓库中搜索代码。

### 5. 全局搜索 (Global Search)
- **极速搜索**：集成 `ripgrep` (rg)，提供毫秒级的全局代码搜索体验。
- **精准定位**：显示匹配的文件路径、行号和代码上下文。

### 6. 其他功能
- **任务管理**：内置简单的待办事项列表。
- **个性化设置**：支持浅色/深色主题切换，自定义外部编辑器。

## � 应用截图

<!-- 请在此处替换为您的应用截图 -->
> 截图展示区域

## �🛠️ 技术栈

- **桌面框架**: [Electron](https://www.electronjs.org/)
- **前端框架**: [React](https://react.dev/)
- **构建工具**: [Vite](https://vitejs.dev/)
- **语言**: [TypeScript](https://www.typescriptlang.org/)
- **样式**: [Tailwind CSS](https://tailwindcss.com/)
- **图标**: [Lucide React](https://lucide.dev/)
- **核心依赖**:
  - `simple-git`: Git 操作处理
  - `@vscode/ripgrep`: 高性能代码搜索
  - `@octokit/rest`: GitHub API 客户端
  - `electron-store`: 本地配置持久化

## 🚀 快速开始

### 前置要求
- Node.js (推荐 v18+)
- pnpm (推荐) 或 npm/yarn

### 安装依赖

```bash
cd CodeNexus
pnpm install
```

### 开发模式运行

启动开发服务器（包含热重载）：

```bash
pnpm dev
```

### 构建生产版本

构建应用：

```bash
pnpm build
```

预览构建后的应用：

```bash
pnpm preview
```

打包应用（生成安装包）：

```bash
pnpm dist
```

## 📂 项目结构

```
CodeNexus/
├── electron/        # Electron 主进程和预加载脚本
│   ├── main.ts      # 主进程入口，API 实现
│   └── preload.ts   # 预加载脚本，暴露 API 给渲染进程
├── src/             # React 渲染进程代码
│   ├── components/  # UI 组件 (CodeViewer, GitView, etc.)
│   ├── lib/         # 工具函数
│   ├── mock/        # 开发环境 Mock 数据
│   ├── shared/      # 前后端共享类型定义
│   ├── App.tsx      # 应用根组件
│   └── main.tsx     # React 入口
├── resources/       # 静态资源 (如 rg.exe)
└── package.json     # 项目配置和依赖
```

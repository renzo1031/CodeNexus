import type { DirEntry, Project, ReadTextResult, RgMatch, EditorConfig, GitStatus, Account, RemoteRepo, DownloadItem, RemoteBranch, RemoteTag, Task, GitCommit, LocalBranch } from './shared/types'
import { IpcRendererEvent } from 'electron'

type Api = {
  projects: {
    list: () => Promise<Project[]>
    add: () => Promise<Project | null>
    clone: (url: string, name: string) => Promise<string | null>
    remove: (projectId: string) => Promise<boolean>
    openInExplorer: (projectId: string) => Promise<boolean>
    openInTerminal: (projectId: string) => Promise<boolean>
    openInVSCode: (projectId: string) => Promise<boolean>
    openInEditor: (projectId: string, editorId: string) => Promise<boolean>
    getGitStatus: (projectId: string) => Promise<GitStatus | null>
  }
  git: {
    init: (projectId: string) => Promise<boolean>
    getStatus: (projectId: string) => Promise<GitStatus | null>
    add: (projectId: string, files: string[]) => Promise<boolean>
    unstage: (projectId: string, files: string[]) => Promise<boolean>
    commit: (projectId: string, message: string) => Promise<boolean>
    getLog: (projectId: string) => Promise<GitCommit[]>
    getBranches: (projectId: string) => Promise<LocalBranch[]>
    checkout: (projectId: string, branch: string) => Promise<boolean>
    createBranch: (projectId: string, branch: string) => Promise<boolean>
    deleteBranch: (projectId: string, branch: string) => Promise<boolean>
    push: (projectId: string) => Promise<boolean>
    pull: (projectId: string) => Promise<boolean>
  }
  downloads: {
    list: () => Promise<DownloadItem[]>
    clear: () => Promise<void>
    onProgress: (callback: (event: IpcRendererEvent, item: DownloadItem) => void) => () => void
  }
  tasks: {
    list: (projectId?: string) => Promise<Task[]>
    add: (content: string, projectId?: string, status?: Task['status']) => Promise<Task>
    update: (id: string, updates: Partial<Omit<Task, 'id' | 'createdAt'>>) => Promise<Task | null>
    delete: (id: string) => Promise<boolean>
  }
  settings: {
    getEditors: () => Promise<EditorConfig[]>
    saveEditors: (editors: EditorConfig[]) => Promise<boolean>
    autoDetectEditors: () => Promise<EditorConfig[]>
    getAppIcon: (path: string) => Promise<string | undefined>
    getAccounts: () => Promise<Account[]>
      saveAccounts: (accounts: Account[]) => Promise<boolean>
      setTheme: (theme: 'light' | 'dark' | 'system') => Promise<boolean>
    }
    remote: {
    listRepos: (accountId: string) => Promise<RemoteRepo[]>
    verifyToken: (provider: 'github' | 'gitee', token: string) => Promise<{ name: string; avatar_url: string }>
    getBranches: (accountId: string, repoFullName: string) => Promise<RemoteBranch[]>
    getTags: (accountId: string, repoFullName: string) => Promise<RemoteTag[]>
    getDir: (accountId: string, repoFullName: string, path: string, branch?: string) => Promise<DirEntry[]>
    getFile: (accountId: string, repoFullName: string, path: string, branch?: string) => Promise<ReadTextResult>
    getReadme: (accountId: string, repoFullName: string, branch?: string) => Promise<string | null>
    search: (accountId: string, repoFullName: string, query: string) => Promise<RgMatch[]>
  }
  dialog: {
    selectFile: (options?: { title?: string; filters?: Electron.FileFilter[] }) => Promise<string | null>
  }
  shell: {
    openExternal: (url: string) => Promise<boolean>
  }
  fs: {
    listDir: (projectId: string, relPath: string) => Promise<DirEntry[]>
    readText: (projectId: string, relPath: string, maxBytes?: number) => Promise<ReadTextResult>
  }
  search: {
    rg: (projectId: string, query: string, maxResults?: number) => Promise<RgMatch[]>
  }
  windowControls: {
    minimize: () => void
    maximize: () => void
    close: () => void
  }
}

declare global {
  interface Window {
    api: Api
  }
}

export {}


import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron'
import type { DirEntry, Project, ReadTextResult, RgMatch, EditorConfig, GitStatus, Account, RemoteRepo, DownloadItem, Task, RemoteBranch, RemoteTag, GitCommit, LocalBranch } from '../src/shared/types'

type Api = {
  projects: {
    list: () => Promise<Project[]>
    add: () => Promise<Project | null>
    clone: (url: string, name: string) => Promise<string | null> // Returns downloadId or null if cancelled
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

const api: Api = {
  projects: {
    list: () => ipcRenderer.invoke('projects:list'),
    add: () => ipcRenderer.invoke('projects:add'),
    clone: (url: string, name: string) => ipcRenderer.invoke('git:clone', { url, name }),
    remove: (projectId) => ipcRenderer.invoke('projects:remove', projectId),
    openInExplorer: (projectId) => ipcRenderer.invoke('projects:openInExplorer', projectId),
    openInTerminal: (projectId) => ipcRenderer.invoke('projects:openInTerminal', projectId),
    openInVSCode: (projectId) => ipcRenderer.invoke('projects:openInVSCode', projectId),
    openInEditor: (projectId, editorId) => ipcRenderer.invoke('projects:openInEditor', { projectId, editorId }),
    getGitStatus: (projectId) => ipcRenderer.invoke('projects:getGitStatus', projectId),
  },
  git: {
    init: (projectId) => ipcRenderer.invoke('git:init', projectId),
    getStatus: (projectId) => ipcRenderer.invoke('git:getStatus', projectId),
    add: (projectId, files) => ipcRenderer.invoke('git:add', { projectId, files }),
    unstage: (projectId, files) => ipcRenderer.invoke('git:unstage', { projectId, files }),
    commit: (projectId, message) => ipcRenderer.invoke('git:commit', { projectId, message }),
    getLog: (projectId) => ipcRenderer.invoke('git:getLog', projectId),
    getBranches: (projectId) => ipcRenderer.invoke('git:getBranches', projectId),
    checkout: (projectId, branch) => ipcRenderer.invoke('git:checkout', { projectId, branch }),
    createBranch: (projectId, branch) => ipcRenderer.invoke('git:createBranch', { projectId, branch }),
    deleteBranch: (projectId, branch) => ipcRenderer.invoke('git:deleteBranch', { projectId, branch }),
    push: (projectId) => ipcRenderer.invoke('git:push', projectId),
    pull: (projectId) => ipcRenderer.invoke('git:pull', projectId),
  },
  downloads: {
    list: () => ipcRenderer.invoke('downloads:list'),
    clear: () => ipcRenderer.invoke('downloads:clear'),
    onProgress: (callback) => {
      const subscription = (event: any, item: any) => callback(event, item)
      ipcRenderer.on('download:progress', subscription)
      return () => ipcRenderer.removeListener('download:progress', subscription)
    }
  },
  tasks: {
    list: (projectId) => ipcRenderer.invoke('tasks:list', projectId),
    add: (content, projectId, status) => ipcRenderer.invoke('tasks:add', { content, projectId, status }),
    update: (id, updates) => ipcRenderer.invoke('tasks:update', { id, ...updates }),
    delete: (id) => ipcRenderer.invoke('tasks:delete', id),
  },
  settings: {
    getEditors: () => ipcRenderer.invoke('settings:getEditors'),
    saveEditors: (editors) => ipcRenderer.invoke('settings:saveEditors', editors),
    autoDetectEditors: () => ipcRenderer.invoke('settings:autoDetectEditors'),
    getAppIcon: (path) => ipcRenderer.invoke('settings:getAppIcon', path),
    getAccounts: () => ipcRenderer.invoke('settings:getAccounts'),
    saveAccounts: (accounts) => ipcRenderer.invoke('settings:saveAccounts', accounts),
    setTheme: (theme) => ipcRenderer.invoke('settings:setTheme', theme),
  },
  remote: {
    listRepos: (accountId: string) => ipcRenderer.invoke('remote:listRepos', accountId),
    verifyToken: (provider: string, token: string) => ipcRenderer.invoke('remote:verifyToken', { provider, token }),
    getBranches: (accountId: string, repoFullName: string) => ipcRenderer.invoke('remote:getBranches', { accountId, repoFullName }),
    getTags: (accountId: string, repoFullName: string) => ipcRenderer.invoke('remote:getTags', { accountId, repoFullName }),
    getDir: (accountId: string, repoFullName: string, path: string, branch?: string) => ipcRenderer.invoke('remote:getDir', { accountId, repoFullName, path, branch }),
    getFile: (accountId: string, repoFullName: string, path: string, branch?: string) => ipcRenderer.invoke('remote:getFile', { accountId, repoFullName, path, branch }),
    getReadme: (accountId: string, repoFullName: string, branch?: string) => ipcRenderer.invoke('remote:getReadme', { accountId, repoFullName, branch }),
    search: (accountId: string, repoFullName: string, query: string) => ipcRenderer.invoke('remote:search', { accountId, repoFullName, query }),
  },
  dialog: {
    selectFile: (options) => ipcRenderer.invoke('dialog:selectFile', options),
  },
  shell: {
    openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  },
  fs: {
    listDir: (projectId, relPath) => ipcRenderer.invoke('fs:listDir', { projectId, relPath }),
    readText: (projectId, relPath, maxBytes = 2_000_000) =>
      ipcRenderer.invoke('fs:readText', { projectId, relPath, maxBytes }),
  },
  search: {
    rg: (projectId, query, maxResults = 500) =>
      ipcRenderer.invoke('search:rg', { projectId, query, maxResults }),
  },
  windowControls: {
    minimize: () => ipcRenderer.send('window:minimize'),
    maximize: () => ipcRenderer.send('window:maximize'),
    close: () => ipcRenderer.send('window:close'),
  },
}

contextBridge.exposeInMainWorld('api', api)


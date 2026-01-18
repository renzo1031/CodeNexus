import { BrowserWindow, Menu, app, dialog, ipcMain, shell, nativeImage, nativeTheme } from 'electron'
import Store from 'electron-store'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import { randomUUID } from 'node:crypto'
import { spawn, exec } from 'node:child_process'
import { promisify } from 'node:util'
import { simpleGit } from 'simple-git'
import { Octokit } from '@octokit/rest'
import axios from 'axios'
import type { DirEntry, Project, ReadTextResult, RgMatch, EditorConfig, GitStatus, Account, RemoteRepo, DownloadItem, Task, GitCommit, LocalBranch, GitFileStatus } from '../src/shared/types'

const execAsync = promisify(exec)

type StoreShape = {
  projects: Project[]
  editors: EditorConfig[]
  accounts: Account[]
  downloads: DownloadItem[]
  tasks: Task[]
}

const store = new Store<StoreShape>({
  name: 'code-nexus',
  defaults: { projects: [], editors: [], accounts: [], downloads: [], tasks: [] },
})

function getProjects(): Project[] {
  return store.get('projects', [])
}

function setProjects(projects: Project[]) {
  store.set('projects', projects)
}

function getDownloads(): DownloadItem[] {
  return store.get('downloads', [])
}

function setDownloads(downloads: DownloadItem[]) {
  store.set('downloads', downloads)
}

function getTasks(): Task[] {
  return store.get('tasks', [])
}

function setTasks(tasks: Task[]) {
  store.set('tasks', tasks)
}

function getEditors(): EditorConfig[] {
  return store.get('editors', [])
}

function setEditors(editors: EditorConfig[]) {
  store.set('editors', editors)
}

function normalizeRootPath(rootPath: string) {
  return path.resolve(rootPath)
}

function resolveInProject(project: Project, relPath: string) {
  const root = normalizeRootPath(project.rootPath)
  const fullPath = path.resolve(root, relPath)
  if (fullPath === root) return { root, fullPath }
  if (!fullPath.startsWith(root + path.sep)) {
    throw new Error('Invalid path')
  }
  return { root, fullPath }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    title: 'CodeNexus',
    frame: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  win.setMenuBarVisibility(false)

  const devUrl = process.env.VITE_DEV_SERVER_URL
  if (devUrl) {
    win.loadURL(devUrl)
    win.webContents.openDevTools({ mode: 'detach' })
  } else {
    win.loadFile(path.join(app.getAppPath(), 'dist', 'index.html'))
  }

  // Handle external links
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  win.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env.VITE_DEV_SERVER_URL
    if (devUrl && url.startsWith(devUrl)) return
    if (url.startsWith('file://')) return
    
    event.preventDefault()
    shell.openExternal(url)
  })
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

ipcMain.on('window:minimize', () => {
  const win = BrowserWindow.getFocusedWindow()
  win?.minimize()
})

ipcMain.on('window:maximize', () => {
  const win = BrowserWindow.getFocusedWindow()
  if (win?.isMaximized()) {
    win.unmaximize()
  } else {
    win?.maximize()
  }
})

ipcMain.on('window:close', () => {
  if (process.env.VITE_DEV_SERVER_URL) {
    app.quit()
    return
  }
  const win = BrowserWindow.getFocusedWindow()
  win?.close()
})

ipcMain.handle('projects:list', async () => {
  return getProjects().sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
})

ipcMain.handle('projects:add', async () => {
  const result = await dialog.showOpenDialog({
    properties: ['openDirectory'],
    title: '选择项目目录',
  })
  if (result.canceled || result.filePaths.length === 0) return null

  const rootPath = normalizeRootPath(result.filePaths[0]!)
  const existing = getProjects().find((p) => normalizeRootPath(p.rootPath) === rootPath)
  if (existing) {
    const updated = getProjects().map((p) =>
      p.id === existing.id ? { ...p, lastOpenedAt: Date.now() } : p,
    )
    setProjects(updated)
    return updated.find((p) => p.id === existing.id) ?? existing
  }

  const project: Project = {
    id: randomUUID(),
    name: path.basename(rootPath),
    rootPath,
    createdAt: Date.now(),
    lastOpenedAt: Date.now(),
  }
  setProjects([project, ...getProjects()])
  return project
})

ipcMain.handle('projects:remove', async (_evt, projectId: string) => {
  const projects = getProjects().filter((p) => p.id !== projectId)
  setProjects(projects)
  return true
})

ipcMain.handle('fs:listDir', async (_evt, args: { projectId: string; relPath: string }) => {
  const project = getProjects().find((p) => p.id === args.projectId)
  if (!project) throw new Error('Project not found')
  const { fullPath } = resolveInProject(project, args.relPath || '.')
  const dirents = await fs.readdir(fullPath, { withFileTypes: true })

  const entries: DirEntry[] = await Promise.all(
    dirents.map(async (d) => {
      const p = path.join(fullPath, d.name)
      const st = await fs.stat(p)
      return { name: d.name, isDir: d.isDirectory(), size: st.size, mtimeMs: st.mtimeMs }
    }),
  )

  entries.sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1
    return a.name.localeCompare(b.name)
  })

  return entries
})

ipcMain.handle(
  'fs:readText',
  async (_evt, args: { projectId: string; relPath: string; maxBytes: number }) => {
    const project = getProjects().find((p) => p.id === args.projectId)
    if (!project) throw new Error('Project not found')
    const { fullPath } = resolveInProject(project, args.relPath)
    const maxBytes = Math.max(1, Math.min(args.maxBytes ?? 2_000_000, 10_000_000))
    const buf = await fs.readFile(fullPath)
    const sliced = buf.length > maxBytes ? buf.subarray(0, maxBytes) : buf
    const isBinary = sliced.includes(0)
    const result: ReadTextResult = isBinary
      ? { content: '', truncated: buf.length > maxBytes, isBinary: true }
      : { content: sliced.toString('utf8'), truncated: buf.length > maxBytes, isBinary: false }
    return result
  },
)

function getRgPath() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'bin', 'rg.exe')
  }
  return path.join(app.getAppPath(), 'resources', 'rg.exe')
}

ipcMain.handle(
  'search:rg',
  async (_evt, args: { projectId: string; query: string; maxResults: number }) => {
    const project = getProjects().find((p) => p.id === args.projectId)
    if (!project) throw new Error('Project not found')
    const root = normalizeRootPath(project.rootPath)
    const query = (args.query ?? '').trim()
    const maxResults = Math.max(1, Math.min(args.maxResults ?? 500, 2000))
    if (!query) return []

    const rgArgs = ['--line-number', '--column', '--no-heading', '--color', 'never', '-S', query, '.']
    const rgPath = getRgPath()

    const matches = await new Promise<RgMatch[]>((resolve, reject) => {
      const child = spawn(rgPath, rgArgs, { cwd: root, windowsHide: true })
      const chunks: Buffer[] = []
      const errChunks: Buffer[] = []

      child.stdout.on('data', (d) => chunks.push(Buffer.from(d)))
      child.stderr.on('data', (d) => errChunks.push(Buffer.from(d)))
      child.on('error', (e: NodeJS.ErrnoException) => {
        if (e.code === 'ENOENT') {
          reject(new Error(`rg not found at ${rgPath}`))
          return
        }
        reject(e)
      })
      child.on('close', (code) => {
        if (code !== 0 && code !== 1) {
          reject(new Error(Buffer.concat(errChunks).toString('utf8') || `rg exit ${code}`))
          return
        }
        const text = Buffer.concat(chunks).toString('utf8')
        const lines = text.split(/\r?\n/).filter(Boolean)
        const out: RgMatch[] = []
        for (const line of lines) {
          const m = /^(.+?):(\d+):(\d+):(.*)$/.exec(line)
          if (!m) continue
          const filePath = m[1] ?? ''
          const lineNum = Number(m[2])
          const colNum = Number(m[3])
          const text = m[4] ?? ''
          out.push({ filePath, line: lineNum, column: colNum, text })
          if (out.length >= maxResults) break
        }
        resolve(out)
      })
    })

    return matches
  },
)

ipcMain.handle('projects:openInExplorer', async (_evt, projectId: string) => {
  const project = getProjects().find((p) => p.id === projectId)
  if (!project) return false
  await shell.openPath(project.rootPath)
  return true
})

ipcMain.handle('projects:openInTerminal', async (_evt, projectId: string) => {
  const project = getProjects().find((p) => p.id === projectId)
  if (!project) return false
  // Windows specific: open PowerShell in the project directory
  if (process.platform === 'win32') {
    spawn('powershell', ['-NoExit', '-Command', `cd '${project.rootPath}'`], {
      cwd: project.rootPath,
      detached: true,
      stdio: 'ignore'
    })
  } else {
    // Fallback for other platforms (simplified)
    await shell.openPath(project.rootPath) 
  }
  return true
})

ipcMain.handle('projects:openInVSCode', async (_evt, projectId: string) => {
  const project = getProjects().find((p) => p.id === projectId)
  if (!project) return false
  
  // Try to open with code command
  spawn('code', ['.'], {
    cwd: project.rootPath,
    detached: true,
    stdio: 'ignore',
    shell: true
  }).on('error', () => {
    // If code command fails, just open directory
    shell.openPath(project.rootPath)
  })
  
  return true
})

ipcMain.handle('projects:openInEditor', async (_evt, { projectId, editorId }: { projectId: string; editorId: string }) => {
  const project = getProjects().find((p) => p.id === projectId)
  if (!project) return false

  const editor = getEditors().find((e) => e.id === editorId)
  if (!editor) return false

  spawn(editor.path, [project.rootPath], {
    cwd: project.rootPath,
    detached: true,
    stdio: 'ignore',
  }).unref()

  return true
})

ipcMain.handle('settings:getEditors', async () => {
  return getEditors()
})

ipcMain.handle('settings:saveEditors', async (_evt, editors: EditorConfig[]) => {
  setEditors(editors)
  return true
})

ipcMain.handle('settings:getAppIcon', async (_evt, path: string) => {
  return getAppIcon(path)
})

ipcMain.handle('dialog:selectFile', async (_evt, { title, filters }: { title?: string, filters?: Electron.FileFilter[] }) => {
  const result = await dialog.showOpenDialog({
    title: title || '选择文件',
    properties: ['openFile'],
    filters: filters || []
  })
  
  if (result.canceled || result.filePaths.length === 0) {
    return null
  }
  
  return result.filePaths[0]
})

ipcMain.handle('shell:openPath', async (_evt, filePath: string) => {
  await shell.openPath(filePath)
  return true
})

ipcMain.handle('shell:openExternal', async (_evt, url: string) => {
  await shell.openExternal(url)
  return true
})

ipcMain.handle('projects:getGitStatus', async (_evt, projectId: string) => {
  const project = getProjects().find(p => p.id === projectId)
  if (!project) return null

  try {
    const git = simpleGit(project.rootPath)
    if (!await git.checkIsRepo()) return null

    const status = await git.status()
    const result: GitStatus = {
      branch: status.current || 'HEAD',
      modified: status.modified.length,
      added: status.created.length + status.not_added.length,
      deleted: status.deleted.length,
      ahead: status.ahead,
      behind: status.behind,
      isClean: status.isClean()
    }
    return result
  } catch (e) {
    console.error('Git status error:', e)
    return null
  }
})

// --- New Git Handlers ---

ipcMain.handle('git:init', async (_evt, projectId: string) => {
  const project = getProjects().find(p => p.id === projectId)
  if (!project) throw new Error('Project not found')
  
  const git = simpleGit(project.rootPath)
  await git.init()
  return true
})

ipcMain.handle('git:getStatus', async (_evt, projectId: string) => {
  const project = getProjects().find(p => p.id === projectId)
  if (!project) throw new Error('Project not found')
  
  const git = simpleGit(project.rootPath)
  if (!await git.checkIsRepo()) return null
  
  const status = await git.status()
  
  const files: GitFileStatus[] = status.files.map(f => ({
    path: f.path,
    status: f.index === '?' ? 'new' : 
            f.index === 'D' || f.working_dir === 'D' ? 'deleted' :
            f.index === 'M' || f.working_dir === 'M' ? 'modified' :
            f.index === 'R' ? 'renamed' : 'modified', // fallback
    staged: f.index !== '?' && f.index !== ' '
  }))

  const result: GitStatus = {
    branch: status.current || 'HEAD',
    modified: status.modified.length,
    added: status.created.length + status.not_added.length,
    deleted: status.deleted.length,
    ahead: status.ahead,
    behind: status.behind,
    isClean: status.isClean(),
    files
  }
  return result
})

ipcMain.handle('git:add', async (_evt, { projectId, files }: { projectId: string, files: string[] }) => {
  const project = getProjects().find(p => p.id === projectId)
  if (!project) throw new Error('Project not found')
  
  const git = simpleGit(project.rootPath)
  await git.add(files)
  return true
})

ipcMain.handle('git:unstage', async (_evt, { projectId, files }: { projectId: string, files: string[] }) => {
  const project = getProjects().find(p => p.id === projectId)
  if (!project) throw new Error('Project not found')
  
  const git = simpleGit(project.rootPath)
  await git.reset(['--', ...files])
  return true
})

ipcMain.handle('git:commit', async (_evt, { projectId, message }: { projectId: string, message: string }) => {
  const project = getProjects().find(p => p.id === projectId)
  if (!project) throw new Error('Project not found')
  
  const git = simpleGit(project.rootPath)
  await git.commit(message)
  return true
})

ipcMain.handle('git:getLog', async (_evt, projectId: string) => {
  const project = getProjects().find(p => p.id === projectId)
  if (!project) throw new Error('Project not found')
  
  const git = simpleGit(project.rootPath)
  try {
    const log = await git.log()
    return log.all.map((c: any) => ({
      hash: c.hash,
      date: c.date,
      message: c.message,
      author_name: c.author_name,
      author_email: c.author_email
    }))
  } catch (e) {
    return [] // Empty log for fresh repo
  }
})

ipcMain.handle('git:getBranches', async (_evt, projectId: string) => {
  const project = getProjects().find(p => p.id === projectId)
  if (!project) throw new Error('Project not found')
  
  const git = simpleGit(project.rootPath)
  const branches = await git.branchLocal()
  
  return branches.all.map((b: string) => ({
    name: b,
    current: b === branches.current,
    commit: branches.branches[b].commit,
    label: branches.branches[b].label
  }))
})

ipcMain.handle('git:checkout', async (_evt, { projectId, branch }: { projectId: string, branch: string }) => {
  const project = getProjects().find(p => p.id === projectId)
  if (!project) throw new Error('Project not found')
  
  const git = simpleGit(project.rootPath)
  await git.checkout(branch)
  return true
})

ipcMain.handle('git:createBranch', async (_evt, { projectId, branch }: { projectId: string, branch: string }) => {
  const project = getProjects().find(p => p.id === projectId)
  if (!project) throw new Error('Project not found')
  
  const git = simpleGit(project.rootPath)
  await git.checkoutLocalBranch(branch)
  return true
})

ipcMain.handle('git:deleteBranch', async (_evt, { projectId, branch }: { projectId: string, branch: string }) => {
  const project = getProjects().find(p => p.id === projectId)
  if (!project) throw new Error('Project not found')
  
  const git = simpleGit(project.rootPath)
  await git.deleteLocalBranch(branch)
  return true
})

ipcMain.handle('git:push', async (_evt, projectId: string) => {
  const project = getProjects().find(p => p.id === projectId)
  if (!project) throw new Error('Project not found')
  
  const git = simpleGit(project.rootPath)
  await git.push()
  return true
})

ipcMain.handle('git:pull', async (_evt, projectId: string) => {
  const project = getProjects().find(p => p.id === projectId)
  if (!project) throw new Error('Project not found')
  
  const git = simpleGit(project.rootPath)
  await git.pull()
  return true
})

ipcMain.handle('settings:saveAccounts', (_evt, accounts: Account[]) => {
  store.set('accounts', accounts)
  return true
})

ipcMain.handle('settings:setTheme', (_evt, theme: 'light' | 'dark' | 'system') => {
  nativeTheme.themeSource = theme
  return true
})

ipcMain.handle('settings:getAccounts', () => {
  return store.get('accounts', [])
})

ipcMain.handle('remote:listRepos', async (_evt, accountId: string) => {
  const account = store.get('accounts', []).find(a => a.id === accountId)
  if (!account) throw new Error('Account not found')

  if (account.provider === 'github') {
     try {
       const octokit = new Octokit({ auth: account.token })
       const { data } = await octokit.rest.repos.listForAuthenticatedUser({
          sort: 'updated',
          per_page: 100
       })
       return data.map((repo: any) => ({
          id: repo.id,
          name: repo.name,
          full_name: repo.full_name,
          description: repo.description,
          html_url: repo.html_url,
          clone_url: repo.clone_url,
          language: repo.language,
          stargazers_count: repo.stargazers_count,
          updated_at: repo.updated_at,
          private: repo.private,
          owner: {
             login: repo.owner.login,
             avatar_url: repo.owner.avatar_url
          }
       }))
     } catch (e) {
       console.error('GitHub API error:', e)
       throw e
     }
  } else if (account.provider === 'gitee') {
    try {
      const response = await axios.get('https://gitee.com/api/v5/user/repos', {
        params: {
          access_token: account.token,
          sort: 'updated',
          per_page: 100,
          type: 'all'
        }
      })
      return response.data.map((repo: any) => ({
        id: repo.id,
        name: repo.name,
        full_name: repo.full_name,
        description: repo.description,
        html_url: repo.html_url,
        clone_url: repo.html_url + '.git',
        language: repo.language,
        stargazers_count: repo.stargazers_count,
        updated_at: repo.updated_at,
        private: repo.private,
        default_branch: repo.default_branch,
        owner: {
          login: repo.owner.login,
          avatar_url: repo.owner.avatar_url
        }
      }))
    } catch (e) {
      console.error('Gitee API error:', e)
      throw e
    }
  }
  return []
})

ipcMain.handle('remote:verifyToken', async (_evt, { provider, token }: { provider: 'github' | 'gitee'; token: string }) => {
  if (provider === 'github') {
    try {
      const octokit = new Octokit({ auth: token })
      const { data } = await octokit.rest.users.getAuthenticated()
      return {
        name: data.login,
        avatar_url: data.avatar_url
      }
    } catch (e) {
      console.error('GitHub Token Verification Failed:', e)
      throw new Error('Invalid GitHub token')
    }
  } else if (provider === 'gitee') {
    try {
      const response = await axios.get('https://gitee.com/api/v5/user', {
        params: { access_token: token }
      })
      return {
        name: response.data.login, // Gitee returns 'login' as username, 'name' as display name. Using login is safer for ID.
        avatar_url: response.data.avatar_url
      }
    } catch (e) {
      console.error('Gitee Token Verification Failed:', e)
      throw new Error('Invalid Gitee token')
    }
  }
  throw new Error('Unknown provider')
})

ipcMain.handle('remote:getRepo', async (_evt, args: { accountId: string; owner: string; repo: string }) => {
  const account = store.get('accounts', []).find((a) => a.id === args.accountId)
  if (!account) throw new Error('Account not found')

  if (account.provider === 'github') {
    const octokit = new Octokit({ auth: account.token })
    try {
      const { data } = await octokit.rest.repos.get(args)
      return {
        id: data.id,
        name: data.name,
        full_name: data.full_name,
        description: data.description,
        html_url: data.html_url,
        clone_url: data.clone_url,
        language: data.language,
        stargazers_count: data.stargazers_count,
        updated_at: data.updated_at,
        private: data.private,
        default_branch: data.default_branch,
        owner: {
          login: data.owner.login,
          avatar_url: data.owner.avatar_url
        }
      }
    } catch (e) {
      console.error('GitHub getRepo error:', e)
      throw e
    }
  }
  // ... Gitee implementation
  return null
})

// --- Cache Implementation ---
const apiCache = new Map<string, { data: any; timestamp: number }>()
const CACHE_TTL = 1000 * 60 * 5 // 5 minutes

function getFromCache(key: string) {
  const item = apiCache.get(key)
  if (item && Date.now() - item.timestamp < CACHE_TTL) {
    return item.data
  }
  return null
}

function setCache(key: string, data: any) {
  apiCache.set(key, { data, timestamp: Date.now() })
}

ipcMain.handle('remote:getDir', async (_, { accountId, repoFullName, path: dirPath, branch }) => {
  const cacheKey = `dir:${accountId}:${repoFullName}:${branch}:${dirPath || 'root'}`
  const cached = getFromCache(cacheKey)
  if (cached) return cached

  const account = store.get('accounts', []).find((a) => a.id === accountId)
  if (!account) throw new Error('Account not found')

  const [owner, repo] = repoFullName.split('/')

  if (account.provider === 'github') {
    const octokit = new Octokit({ auth: account.token })
    try {
      const { data } = await octokit.rest.repos.getContent({
        owner,
        repo,
        path: dirPath || '',
        ref: branch
      })

      if (!Array.isArray(data)) {
         throw new Error('Not a directory')
      }

      const result = data.map((item: any) => ({
        name: item.name,
        isDir: item.type === 'dir',
        size: item.size,
        mtimeMs: 0
      }))
      
      setCache(cacheKey, result)
      return result
    } catch (e) {
      console.error('GitHub getDir error:', e)
      throw e
    }
  } else if (account.provider === 'gitee') {
    try {
       const response = await axios.get(`https://gitee.com/api/v5/repos/${owner}/${repo}/contents/${dirPath || ''}`, {
         params: {
           access_token: account.token,
           ref: branch
         }
       })
       
       const data = response.data
       if (!Array.isArray(data)) {
          throw new Error('Not a directory')
       }
       
       const result = data.map((item: any) => ({
         name: item.name,
         isDir: item.type === 'dir',
         size: item.size,
         mtimeMs: 0
       }))

       setCache(cacheKey, result)
       return result
    } catch (e) {
      console.error('Gitee getDir error:', e)
      throw e
    }
  }
  return []
})

ipcMain.handle('remote:getFile', async (_, { accountId, repoFullName, path: filePath, branch }) => {
  const cacheKey = `file:${accountId}:${repoFullName}:${branch}:${filePath}`
  const cached = getFromCache(cacheKey)
  if (cached) return cached

  const account = store.get('accounts', []).find((a) => a.id === accountId)
  if (!account) throw new Error('Account not found')

  const [owner, repo] = repoFullName.split('/')

  if (account.provider === 'github') {
    const octokit = new Octokit({ auth: account.token })
    try {
      const { data } = await octokit.rest.repos.getContent({
        owner,
        repo,
        path: filePath,
        ref: branch
      })
      
      if (Array.isArray(data) || !(data as any).content) {
         throw new Error('Not a file')
      }
      
      const buffer = Buffer.from((data as any).content, 'base64')
      const content = buffer.toString('utf-8')
      const isBinary = buffer.includes(0)

      const result = {
        content: isBinary ? '' : content,
        truncated: false,
        isBinary
      }

      setCache(cacheKey, result)
      return result
    } catch (e) {
      console.error('GitHub getFile error:', e)
      throw e
    }
  } else if (account.provider === 'gitee') {
    try {
       const response = await axios.get(`https://gitee.com/api/v5/repos/${owner}/${repo}/contents/${filePath}`, {
         params: {
           access_token: account.token,
           ref: branch
         }
       })
       
       const data = response.data
       if (Array.isArray(data) || !data.content) {
          throw new Error('Not a file')
       }

       const buffer = Buffer.from(data.content, 'base64')
       const content = buffer.toString('utf-8')
       const isBinary = buffer.includes(0)

       const result = {
         content: isBinary ? '' : content,
         truncated: false,
         isBinary
       }

       setCache(cacheKey, result)
       return result
    } catch (e) {
      console.error('Gitee getFile error:', e)
      throw e
    }
  }
  throw new Error('Unknown provider')
})

ipcMain.handle('remote:getReadme', async (_, { accountId, repoFullName, branch }) => {
  const cacheKey = `readme:${accountId}:${repoFullName}:${branch}`
  const cached = getFromCache(cacheKey)
  if (cached) return cached

  const account = store.get('accounts', []).find((a) => a.id === accountId)
  if (!account) throw new Error('Account not found')

  const [owner, repo] = repoFullName.split('/')

  if (account.provider === 'github') {
    const octokit = new Octokit({ auth: account.token })
    try {
      const { data } = await octokit.rest.repos.getReadme({
        owner,
        repo,
        ref: branch
      })
      
      const buffer = Buffer.from(data.content, 'base64')
      const result = buffer.toString('utf-8')
      setCache(cacheKey, result)
      return result
    } catch (e: any) {
      if (e.status === 404) return null
      console.error('GitHub getReadme error:', e)
      throw e
    }
  } else if (account.provider === 'gitee') {
    try {
      const response = await axios.get(`https://gitee.com/api/v5/repos/${owner}/${repo}/readme`, {
        params: {
          access_token: account.token,
          ref: branch
        }
      })
      
      const buffer = Buffer.from(response.data.content, 'base64')
      const result = buffer.toString('utf-8')
      setCache(cacheKey, result)
      return result
    } catch (e: any) {
      if (e.response?.status === 404) return null
      console.error('Gitee getReadme error:', e)
      throw e
    }
  }
  return null
})

ipcMain.handle('remote:getBranches', async (_, { accountId, repoFullName }) => {
  const cacheKey = `branches:${accountId}:${repoFullName}`
  const cached = getFromCache(cacheKey)
  if (cached) return cached

  const account = store.get('accounts', []).find((a) => a.id === accountId)
  if (!account) throw new Error('Account not found')

  const [owner, repo] = repoFullName.split('/')

  if (account.provider === 'github') {
    const octokit = new Octokit({ auth: account.token })
    try {
      const { data } = await octokit.rest.repos.listBranches({
        owner,
        repo,
        per_page: 100
      })
      const branches = data.map((b: any) => b.name)
      setCache(cacheKey, branches)
      return branches
    } catch (e) {
      console.error('GitHub getBranches error:', e)
      throw e
    }
  } else if (account.provider === 'gitee') {
     try {
       const response = await axios.get(`https://gitee.com/api/v5/repos/${owner}/${repo}/branches`, {
         params: {
           access_token: account.token
         }
       })
       const branches = response.data.map((b: any) => b.name)
       setCache(cacheKey, branches)
       return branches
     } catch (e) {
       console.error('Gitee getBranches error:', e)
       throw e
     }
  }
  return []
})

ipcMain.handle('remote:getTags', async (_, { accountId, repoFullName }) => {
  const cacheKey = `tags:${accountId}:${repoFullName}`
  const cached = getFromCache(cacheKey)
  if (cached) return cached

  const account = store.get('accounts', []).find((a) => a.id === accountId)
  if (!account) throw new Error('Account not found')

  const [owner, repo] = repoFullName.split('/')

  if (account.provider === 'github') {
    const octokit = new Octokit({ auth: account.token })
    try {
      const { data } = await octokit.rest.repos.listTags({
        owner,
        repo,
        per_page: 100
      })
      const tags = data.map((t: any) => ({ name: t.name, commit: { sha: t.commit.sha } }))
      setCache(cacheKey, tags)
      return tags
    } catch (e) {
      console.error('GitHub getTags error:', e)
      throw e
    }
  } else if (account.provider === 'gitee') {
     try {
       const response = await axios.get(`https://gitee.com/api/v5/repos/${owner}/${repo}/tags`, {
         params: {
           access_token: account.token
         }
       })
       const tags = response.data.map((t: any) => ({ name: t.name, commit: { sha: t.commit.sha } }))
       setCache(cacheKey, tags)
       return tags
     } catch (e) {
       console.error('Gitee getTags error:', e)
       throw e
     }
  }
  return []
})

ipcMain.handle('remote:search', async (_, { accountId, repoFullName, query }) => {
  const account = store.get('accounts', []).find((a) => a.id === accountId)
  if (!account) throw new Error('Account not found')

  const [owner, repo] = repoFullName.split('/')

  if (account.provider === 'github') {
    const octokit = new Octokit({ auth: account.token })
    try {
      const { data } = await octokit.rest.search.code({
        q: `${query} repo:${repoFullName}`,
        per_page: 20
      })
      
      // Transform to RgMatch-like structure for frontend compatibility
      return data.items.map((item: any) => ({
        filePath: item.path,
        line: 1,
        column: 1,
        text: 'Click to view file'
      }))
    } catch (e) {
      console.error('GitHub search error:', e)
      return []
    }
  } else if (account.provider === 'gitee') {
    try {
      const response = await axios.get('https://gitee.com/api/v5/search/code', {
        params: {
          access_token: account.token,
          q: query,
          owner,
          repo,
          per_page: 20
        }
      })
      
      return response.data.map((item: any) => ({
        filePath: item.path || 'Unknown',
        line: 1,
        column: 1,
        text: 'Click to view file'
      }))
    } catch (e) {
      console.error('Gitee search error:', e)
      return []
    }
  }
  return []
})

ipcMain.handle('git:clone', async (evt, { url, name }: { url: string; name: string }) => {
  // 1. Select directory
  const result = await dialog.showOpenDialog({
    properties: ['openDirectory'],
    title: `选择 "${name}" 的保存位置`,
    buttonLabel: '在此处克隆'
  })
  
  if (result.canceled || result.filePaths.length === 0) return null

  const parentDir = result.filePaths[0]
  const targetPath = path.join(parentDir, name)

  // 2. Check if exists
  try {
    await fs.access(targetPath)
    throw new Error('目标文件夹已存在')
  } catch (e: any) {
    if (e.message === '目标文件夹已存在') throw e
  }

  // 3. Prepare Download Item
  const downloadId = randomUUID()
  const downloadItem: DownloadItem = {
    id: downloadId,
    name,
    url,
    status: 'pending',
    progress: 0,
    path: targetPath,
    createdAt: Date.now()
  }

  const downloads = getDownloads()
  setDownloads([downloadItem, ...downloads])

  // Emit initial event
  evt.sender.send('download:progress', downloadItem)

  // 4. Start async clone
  const runClone = async () => {
    try {
      // Update status to downloading
      let currentItem = getDownloads().find(d => d.id === downloadId)
      if (currentItem) {
        currentItem.status = 'downloading'
        setDownloads(getDownloads().map(d => d.id === downloadId ? currentItem! : d))
        evt.sender.send('download:progress', currentItem)
      }

      const git = simpleGit({ 
        baseDir: parentDir,
        progress: ({ progress, total, processed }) => {
          const percentage = progress
          const current = getDownloads().find(d => d.id === downloadId)
          if (current) {
            current.progress = percentage
            current.total = total
            current.transferred = processed
            setDownloads(getDownloads().map(d => d.id === downloadId ? current! : d))
            evt.sender.send('download:progress', current)
          }
        }
      })
      
      await git.clone(url, targetPath, ['--progress'])
      
      // Success
      const rootPath = normalizeRootPath(targetPath)
      const project: Project = {
        id: randomUUID(),
        name: path.basename(rootPath),
        rootPath,
        createdAt: Date.now(),
        lastOpenedAt: Date.now(),
      }
      
      // Add to projects if not exists
      const existing = getProjects().find((p) => normalizeRootPath(p.rootPath) === rootPath)
      if (!existing) {
        setProjects([project, ...getProjects()])
      } else {
        // Just update timestamp
        const updated = getProjects().map((p) =>
          p.id === existing.id ? { ...p, lastOpenedAt: Date.now() } : p,
        )
        setProjects(updated)
      }

      // Update download status
      const completedItem = getDownloads().find(d => d.id === downloadId)
      if (completedItem) {
        completedItem.status = 'completed'
        completedItem.progress = 100
        setDownloads(getDownloads().map(d => d.id === downloadId ? completedItem! : d))
        evt.sender.send('download:progress', completedItem)
      }

    } catch (e: any) {
      console.error('Clone failed:', e)
      const failedItem = getDownloads().find(d => d.id === downloadId)
      if (failedItem) {
        failedItem.status = 'failed'
        failedItem.error = e.message || 'Unknown error'
        setDownloads(getDownloads().map(d => d.id === downloadId ? failedItem! : d))
        evt.sender.send('download:progress', failedItem)
      }
    }
  }

  // Start without awaiting
  runClone()
  
  return downloadId
})

ipcMain.handle('downloads:list', () => {
  return getDownloads()
})

ipcMain.handle('downloads:clear', () => {
  // Only clear completed or failed
  const active = getDownloads().filter(d => d.status === 'pending' || d.status === 'downloading')
  // Or just clear all except active? Usually users want to clear history.
  // Let's clear everything that is not active.
  setDownloads(active)
  return
})

// --- Task Management ---
ipcMain.handle('tasks:list', (_, projectId?: string) => {
  const allTasks = getTasks()
  if (projectId) {
    return allTasks.filter(t => t.projectId === projectId)
  }
  return allTasks
})

ipcMain.handle('tasks:add', (_, { content, projectId, status = 'todo' }: { content: string, projectId?: string, status?: Task['status'] }) => {
  const tasks = getTasks()
  const newTask: Task = {
    id: randomUUID(),
    content,
    projectId,
    status,
    createdAt: Date.now(),
    updatedAt: Date.now()
  }
  setTasks([...tasks, newTask])
  return newTask
})

ipcMain.handle('tasks:update', (_, { id, ...updates }: { id: string } & Partial<Omit<Task, 'id' | 'createdAt'>>) => {
  const tasks = getTasks()
  const index = tasks.findIndex(t => t.id === id)
  if (index === -1) return null
  
  const updatedTask = {
    ...tasks[index],
    ...updates,
    updatedAt: Date.now()
  }
  tasks[index] = updatedTask
  setTasks(tasks)
  return updatedTask
})

ipcMain.handle('tasks:delete', (_, id: string) => {
  const tasks = getTasks()
  const filtered = tasks.filter(t => t.id !== id)
  if (filtered.length !== tasks.length) {
    setTasks(filtered)
    return true
  }
  return false
})


// --- Editor Detection Logic ---

function expandEnvVars(p: string) {
  return p.replace(/%([^%]+)%/g, (_, n) => process.env[n] || '')
}

async function getAppIcon(path: string): Promise<string | undefined> {
  try {
    const icon = await app.getFileIcon(path)
    return icon.toDataURL()
  } catch {
    return undefined
  }
}

async function findJetBrainsEditors(): Promise<EditorConfig[]> {
  const editors: EditorConfig[] = []
  const toolboxPath = expandEnvVars('%LOCALAPPDATA%\\JetBrains\\Toolbox\\apps')
  
  try {
    const apps = await fs.readdir(toolboxPath, { withFileTypes: true })
    
    for (const appDir of apps) {
      if (!appDir.isDirectory()) continue
      
      // Map folder names to friendly names
      let name = appDir.name
      if (name === 'IDEA-U') name = 'IntelliJ IDEA Ultimate'
      else if (name === 'IDEA-C') name = 'IntelliJ IDEA Community'
      else if (name === 'PyCharm-P') name = 'PyCharm Professional'
      else if (name === 'PyCharm-C') name = 'PyCharm Community'
      else if (name === 'WebStorm') name = 'WebStorm'
      else if (name === 'Goland') name = 'GoLand'
      else if (name === 'CLion') name = 'CLion'
      else if (name === 'Rider') name = 'Rider'
      else if (name === 'RustRover') name = 'RustRover'

      const channelsPath = path.join(toolboxPath, appDir.name)
      try {
        const channels = await fs.readdir(channelsPath, { withFileTypes: true })
        // Usually 'ch-0' is the main channel
        for (const channel of channels) {
          if (!channel.isDirectory()) continue
          
          const versionsPath = path.join(channelsPath, channel.name)
          const versions = await fs.readdir(versionsPath, { withFileTypes: true })
          
          // Get latest version (naive sort)
          const latestVersion = versions
            .filter(v => v.isDirectory())
            .sort((a, b) => b.name.localeCompare(a.name))[0]
            
          if (!latestVersion) continue

          const binPath = path.join(versionsPath, latestVersion.name, 'bin')
          try {
            const binFiles = await fs.readdir(binPath)
            // Look for likely executable
            const exe = binFiles.find(f => f.endsWith('64.exe') && !f.includes('jbr') && !f.includes('fsnotifier'))
            if (exe) {
              const fullPath = path.join(binPath, exe)
              editors.push({
                id: randomUUID(),
                name: `${name} (${latestVersion.name})`,
                path: fullPath,
                icon: await getAppIcon(fullPath),
                isDefault: false
              })
              break // Found one version, move to next app
            }
          } catch {
            // ignore
          }
        }
      } catch {
        // ignore
      }
    }
  } catch {
    // Toolbox not found or error reading
  }
  
  return editors
}

async function getRegistryApps(): Promise<any[]> {
  const psCommand = `
    $paths = @(
      'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
      'HKLM:\\Software\\Wow6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
      'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
    );
    $items = Get-ItemProperty $paths -ErrorAction SilentlyContinue | Select-Object DisplayName, InstallLocation, DisplayIcon, UninstallString;
    @($items) | ConvertTo-Json -Compress
  `

  try {
    const { stdout } = await execAsync(`powershell -NoProfile -NonInteractive -Command "${psCommand.replace(/\n/g, ' ')}"`, {
      maxBuffer: 1024 * 1024 * 5 // 5MB buffer just in case
    })
    
    if (!stdout || stdout.trim() === '') return []
    return JSON.parse(stdout)
  } catch (error) {
    console.error('Registry scan failed:', error)
    return []
  }
}

ipcMain.handle('settings:autoDetectEditors', async () => {
  console.log('Starting editor detection (Registry method)...')
  const found: EditorConfig[] = []
  const foundIds = new Set<string>()

  // 1. Registry Scan
  const registryApps = await getRegistryApps()
  console.log(`Registry scan returned ${registryApps.length} entries`)

  const knownEditors = [
    { name: 'VS Code', pattern: /Microsoft Visual Studio Code/i, exe: 'Code.exe' },
    { name: 'Trae', pattern: /Trae/i, exe: 'Trae.exe' },
    { name: 'Trae CN', pattern: /Trae-CN/i, exe: 'Trae.exe' },
    { name: 'Cursor', pattern: /Cursor/i, exe: 'Cursor.exe' },
    { name: 'Sublime Text', pattern: /Sublime Text/i, exe: 'subl.exe' },
    { name: 'Notepad++', pattern: /Notepad\+\+/i, exe: 'notepad++.exe' },
    { name: 'IntelliJ IDEA', pattern: /IntelliJ IDEA/i, exe: 'idea64.exe' },
    { name: 'PyCharm', pattern: /PyCharm/i, exe: 'pycharm64.exe' },
    { name: 'WebStorm', pattern: /WebStorm/i, exe: 'webstorm64.exe' },
    { name: 'GoLand', pattern: /GoLand/i, exe: 'goland64.exe' },
    { name: 'CLion', pattern: /CLion/i, exe: 'clion64.exe' },
    { name: 'Rider', pattern: /Rider/i, exe: 'rider64.exe' },
    { name: 'RustRover', pattern: /RustRover/i, exe: 'rustrover64.exe' },
  ]

  for (const app of registryApps) {
    if (!app.DisplayName) continue

    for (const editor of knownEditors) {
      if (editor.pattern.test(app.DisplayName)) {
        let exePath = ''

        // Strategy A: Check DisplayIcon
        if (app.DisplayIcon) {
          // DisplayIcon can be "C:\Path\To\exe,0"
          const cleanIconPath = app.DisplayIcon.split(',')[0].replace(/"/g, '')
          if (cleanIconPath.toLowerCase().endsWith('.exe')) {
            try {
               await fs.access(cleanIconPath)
               exePath = cleanIconPath
            } catch {}
          }
        }

        // Strategy B: Check InstallLocation + Exe Name
        if (!exePath && app.InstallLocation) {
          const location = app.InstallLocation.replace(/"/g, '')
          // Recursively search? No, usually in bin or root.
          // Let's try root and bin/
          const candidates = [
            path.join(location, editor.exe),
            path.join(location, 'bin', editor.exe)
          ]
          
          for (const cand of candidates) {
            try {
              await fs.access(cand)
              exePath = cand
              break
            } catch {}
          }
        }
        
        if (exePath && !foundIds.has(exePath.toLowerCase())) {
          console.log(`Found Registry editor: ${app.DisplayName} at ${exePath}`)
          found.push({
            id: randomUUID(),
            name: app.DisplayName, // Use registry name for better version info
            path: exePath,
            icon: await getAppIcon(exePath),
            isDefault: false
          })
          foundIds.add(exePath.toLowerCase())
        }
      }
    }
  }

  // 2. JetBrains Toolbox Fallback (for portable/toolbox managed apps)
  const jbEditors = await findJetBrainsEditors()
  if (jbEditors.length > 0) {
      console.log(`Found ${jbEditors.length} JetBrains Toolbox editors`)
      for (const jb of jbEditors) {
        if (!foundIds.has(jb.path.toLowerCase())) {
          found.push(jb)
          foundIds.add(jb.path.toLowerCase())
        }
      }
  }

  console.log(`Total editors found: ${found.length}`)
  return found
})

import { FileText, Folder, Plus, Search, Trash2, LayoutGrid, Settings, GitBranch, ArrowUp, ArrowDown, Cloud, ArrowLeft, Loader2, ListTodo } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { cn } from './lib/cn'
import type { DirEntry, Project, RgMatch, EditorConfig } from './shared/types'
import { TitleBar } from './components/TitleBar'
import { CodeViewer } from './components/CodeViewer'
import { SettingsView } from './components/SettingsView'
import { RemoteView } from './components/RemoteView'
import { DownloadView } from './components/DownloadView'
import { MarkdownViewer } from './components/MarkdownViewer'
import { TasksView } from './components/TasksView'
import { GitView } from './components/GitView'
import { RemoteRepo } from './shared/types'

type TreeNode = {
  relPath: string
  name: string
  isDir: boolean
  children?: TreeNode[]
  loaded?: boolean
  expanded?: boolean
}

function joinRelPath(base: string, name: string) {
  if (!base || base === '.' || base === '/') return name
  return `${base.replace(/\/+$/, '')}/${name}`
}

function normalizeRelPath(p: string) {
  return p.replaceAll('\\', '/').replace(/^\.\/+/, '').replace(/^\/+/, '') || '.'
}

function useTheme() {
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(() => {
    const v = localStorage.getItem('theme')
    return (v === 'dark' || v === 'light' || v === 'system') ? v : 'system'
  })
  
  const [activeTheme, setActiveTheme] = useState<'light' | 'dark'>('light')

  useEffect(() => {
    const root = document.documentElement
    
    const applyTheme = (t: 'light' | 'dark') => {
      if (t === 'dark') root.classList.add('dark')
      else root.classList.remove('dark')
      setActiveTheme(t)
    }

    if (theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
      applyTheme(mediaQuery.matches ? 'dark' : 'light')

      const handler = (e: MediaQueryListEvent) => {
        applyTheme(e.matches ? 'dark' : 'light')
      }
      mediaQuery.addEventListener('change', handler)
      return () => mediaQuery.removeEventListener('change', handler)
    } else {
      applyTheme(theme)
    }
  }, [theme])

  useEffect(() => {
    localStorage.setItem('theme', theme)
    window.api.settings.setTheme(theme)
  }, [theme])

  return { theme, setTheme, activeTheme }
}

export default function App() {
  const { theme, setTheme, activeTheme } = useTheme()
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
  const [treeRoot, setTreeRoot] = useState<TreeNode | null>(null)
  const [selectedFile, setSelectedFile] = useState<{ relPath: string; name: string } | null>(null)
  const [fileContent, setFileContent] = useState<string>('')
  const [fileMeta, setFileMeta] = useState<{ truncated: boolean; isBinary: boolean } | null>(null)
  const [readme, setReadme] = useState<string | null>(null)
  const [loadingFile, setLoadingFile] = useState(false)
  const [expanding, setExpanding] = useState(false)

  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [matches, setMatches] = useState<RgMatch[]>([])
  
  const [remoteBrowserState, setRemoteBrowserState] = useState<{ 
    accountId: string
    repo: RemoteRepo
    fileToOpen?: { relPath: string; name: string }
  } | null>(null)

  const [activeView, setActiveView] = useState<'explorer' | 'search' | 'settings' | 'remote' | 'downloads' | 'remote-browser' | 'tasks' | 'git'>('explorer')
  const [remoteViewKey, setRemoteViewKey] = useState(0)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; projectId: string } | null>(null)
  const [editors, setEditors] = useState<EditorConfig[]>([])

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  )

  useEffect(() => {
    loadProjects()
    loadEditors()

    const handleClickOutside = () => setContextMenu(null)
    document.addEventListener('click', handleClickOutside)
    return () => document.removeEventListener('click', handleClickOutside)
  }, [])

  // Load readme for remote repo
  useEffect(() => {
    async function loadReadme() {
      if (!remoteBrowserState) return
      try {
        const content = await window.api.remote.getReadme(
          remoteBrowserState.accountId, 
          remoteBrowserState.repo.full_name, 
          remoteBrowserState.repo.default_branch
        )
        setReadme(content)
      } catch (e) {
        console.error(e)
        setReadme(null)
      }
    }
    loadReadme()
  }, [remoteBrowserState?.accountId, remoteBrowserState?.repo.full_name])

  const loadProjects = async () => {
    const list = await window.api.projects.list()
    setProjects(list)
    
    // Fetch git status for each project
    list.forEach(async (p) => {
      try {
        const status = await window.api.projects.getGitStatus(p.id)
        if (status) {
          setProjects(prev => prev.map(curr => curr.id === p.id ? { ...curr, gitStatus: status } : curr))
        }
      } catch (e) {
        // ignore
      }
    })
  }

  const loadEditors = async () => {
    const list = await window.api.settings.getEditors()
    setEditors(list)
  }

  const handleContextMenu = (e: React.MouseEvent, projectId: string) => {
    e.preventDefault()
    setContextMenu({ x: e.clientX, y: e.clientY, projectId })
    loadEditors() // Refresh editors on context menu open
  }

  const handleContextMenuAction = async (action: 'explorer' | 'terminal' | 'vscode' | string) => {
    if (!contextMenu) return
    const { projectId } = contextMenu
    
    switch (action) {
      case 'explorer':
        await window.api.projects.openInExplorer(projectId)
        break
      case 'terminal':
        await window.api.projects.openInTerminal(projectId)
        break
      case 'vscode':
        await window.api.projects.openInVSCode(projectId)
        break
      default:
        // Handle custom editor
        if (editors.find(e => e.id === action)) {
          await window.api.projects.openInEditor(projectId, action)
        }
        break
    }
    setContextMenu(null)
  }

  // Auto-select removed to support dashboard view by default
  // useEffect(() => {
  //   if (!selectedProjectId && projects.length > 0) {
  //     setSelectedProjectId(projects[0]!.id)
  //     return
  //   }
  //   if (selectedProjectId && !projects.some((p) => p.id === selectedProjectId)) {
  //     setSelectedProjectId(projects[0]?.id ?? null)
  //   }
  // }, [projects, selectedProjectId])

  useEffect(() => {
    // Handle local project change
    if (selectedProjectId) {
      const p = projects.find((x) => x.id === selectedProjectId)
      if (p) {
        setTreeRoot({ relPath: '.', name: p.name, isDir: true, expanded: true, loaded: false })
        setSelectedFile(null)
        setFileContent('')
        setMatches([])
        setReadme(null)
        setRemoteBrowserState(null) // Clear remote state
      }
    } else if (remoteBrowserState) {
      // Handle remote repo change (initial load)
      setTreeRoot({ 
        relPath: '', 
        name: remoteBrowserState.repo.name, 
        isDir: true, 
        expanded: true, 
        loaded: false 
      })
      setSelectedFile(null)
      setFileContent('')
      setMatches([])
      // Readme is handled by separate effect
    } else {
      // Clear everything
      setTreeRoot(null)
      setSelectedFile(null)
      setFileContent('')
      setMatches([])
    }
  }, [projects, selectedProjectId, remoteBrowserState?.repo.id])

  const reloadProjects = useCallback(async () => {
    const list = await window.api.projects.list()
    setProjects(list)
  }, [])

  async function onAddProject() {
    await window.api.projects.add()
    await reloadProjects()
  }

  async function onRemoveProject(projectId: string) {
    await window.api.projects.remove(projectId)
    await reloadProjects()
  }

  async function loadChildren(node: TreeNode): Promise<TreeNode> {
    if (remoteBrowserState) {
      const entries = await window.api.remote.getDir(
        remoteBrowserState.accountId, 
        remoteBrowserState.repo.full_name, 
        node.relPath, 
        remoteBrowserState.repo.default_branch
      )
      // sort: directories first, then alphabetical
      entries.sort((a: DirEntry, b: DirEntry) => {
          if (a.isDir === b.isDir) return a.name.localeCompare(b.name)
          return a.isDir ? -1 : 1
      })
      const children: TreeNode[] = entries.map((e: DirEntry) => ({
        relPath: node.relPath ? `${node.relPath}/${e.name}` : e.name,
        name: e.name,
        isDir: e.isDir,
        expanded: false,
        loaded: false,
      }))
      return { ...node, children, loaded: true }
    }

    if (!selectedProject) return node
    const entries = await window.api.fs.listDir(selectedProject.id, node.relPath)
    const children: TreeNode[] = entries
      .filter((e) => e.name !== '.git')
      .map((e: DirEntry) => ({
        relPath: normalizeRelPath(joinRelPath(node.relPath, e.name)),
        name: e.name,
        isDir: e.isDir,
        expanded: false,
        loaded: false,
      }))
    return { ...node, children, loaded: true }
  }

  async function expandDeep(targetRelPath: string) {
    if (!treeRoot) return

    const parts = targetRelPath.split('/')
    const dirPaths = new Set<string>()
    
    let current = ''
    for (let i = 0; i < parts.length - 1; i++) {
       current = current ? `${current}/${parts[i]}` : parts[i]
       dirPaths.add(current)
    }

    async function walk(node: TreeNode): Promise<TreeNode> {
       if (dirPaths.has(node.relPath) || node.relPath === '') {
          let currentNode = node
          if (!currentNode.loaded && currentNode.isDir) {
             currentNode = await loadChildren(currentNode)
          }
          
          const expandedNode = { ...currentNode, expanded: true }
          
          if (expandedNode.children) {
             const children = await Promise.all(expandedNode.children.map(walk))
             return { ...expandedNode, children }
          }
          return expandedNode
       }

       if (node.relPath === '.' || node.relPath === '') {
          const expandedNode = { ...node, expanded: true }
          if (expandedNode.children) {
             const children = await Promise.all(expandedNode.children.map(walk))
             return { ...expandedNode, children }
          }
          return expandedNode
       }
       
       return node
    }
    
    setTreeRoot(await walk(treeRoot))
  }

  useEffect(() => {
    if (remoteBrowserState?.fileToOpen && treeRoot && !expanding) {
      const { fileToOpen } = remoteBrowserState
      if (selectedFile?.relPath === fileToOpen.relPath) return
      
      setExpanding(true)
      expandDeep(fileToOpen.relPath)
        .then(() => {
           onSelectFile(fileToOpen.relPath, fileToOpen.name)
        })
        .finally(() => {
           setExpanding(false)
        })
    }
  }, [remoteBrowserState?.fileToOpen, treeRoot, expanding, selectedFile])

  async function toggleNode(relPath: string) {
    if (!treeRoot) return
    async function walk(node: TreeNode): Promise<TreeNode> {
      if (node.relPath === relPath) {
        if (!node.isDir) return node
        if (!node.loaded) {
          const loaded = await loadChildren(node)
          return { ...loaded, expanded: true }
        }
        return { ...node, expanded: !node.expanded }
      }
      if (!node.children) return node
      const children = await Promise.all(node.children.map(walk))
      return { ...node, children }
    }
    setTreeRoot(await walk(treeRoot))
  }

  async function onSelectFile(relPath: string, name: string) {
    if (selectedFile?.relPath === relPath) return
    setSelectedFile({ relPath, name })
    
    if (remoteBrowserState) {
      // Remote file loading
      setLoadingFile(true)
      setFileContent('')
      setFileMeta(null)
      try {
        const result = await window.api.remote.getFile(
          remoteBrowserState.accountId, 
          remoteBrowserState.repo.full_name, 
          relPath, 
          remoteBrowserState.repo.default_branch
        )
        setFileContent(result.content)
        setFileMeta({ truncated: false, isBinary: result.isBinary })
      } catch (e) {
        console.error(e)
        setFileContent('Failed to load file content')
      } finally {
        setLoadingFile(false)
      }
      return
    }

    if (!selectedProject) return
    const res = await window.api.fs.readText(selectedProject.id, relPath, 2_000_000)
    setFileMeta({ truncated: res.truncated, isBinary: res.isBinary })
    setFileContent(res.isBinary ? '' : res.content)
  }

  async function onSearch() {
    if (remoteBrowserState) {
      const q = query.trim()
      if (!q) return
      setSearching(true)
      setSearchError(null)
      try {
        const r = await window.api.remote.search(remoteBrowserState.accountId, remoteBrowserState.repo.full_name, q)
        setMatches(r)
      } catch (e) {
        console.error(e)
        setMatches([])
      } finally {
        setSearching(false)
      }
      return
    }

    if (!selectedProject) return
    const q = query.trim()
    if (!q) return
    setSearching(true)
    setSearchError(null)
    try {
      const r = await window.api.search.rg(selectedProject.id, q, 500)
      setMatches(r)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setMatches([])
      setSearchError(msg === 'rg not found' ? '未检测到 ripgrep（rg）。请先安装 rg 并加入 PATH。' : msg)
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className="flex h-screen w-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 overflow-hidden font-sans selection:bg-blue-100 dark:selection:bg-blue-900/30">
      <TitleBar />

      {/* Context Menu */}
      {contextMenu && (
        <div 
            className="fixed z-50 min-w-[160px] rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-800 dark:bg-slate-900"
            style={{ top: contextMenu.y, left: contextMenu.x }}
          >
            <button 
              onClick={() => handleContextMenuAction('vscode')}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <div className="h-4 w-4" /> 
              <span>在 VS Code 中打开</span>
            </button>
            {editors.map((editor) => (
              <button 
                key={editor.id}
                onClick={() => handleContextMenuAction(editor.id)}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {editor.icon ? (
                  <img src={editor.icon} alt="" className="h-4 w-4 object-contain" />
                ) : (
                  <div className="h-4 w-4" />
                )}
                <span>在 {editor.name} 中打开</span>
              </button>
            ))}
            <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
            <button 
              onClick={() => handleContextMenuAction('explorer')}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Folder className="h-4 w-4" />
              <span>在资源管理器中打开</span>
            </button>
            <button 
              onClick={() => handleContextMenuAction('terminal')}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <div className="h-4 w-4" />
              <span>在终端中打开</span>
            </button>
          </div>
      )}

      <div className="flex flex-1 min-h-0 w-full overflow-hidden">
        {/* Activity Bar */}
        <div className="flex w-14 flex-col items-center border-r border-slate-200 bg-slate-50 py-4 dark:border-slate-800 dark:bg-slate-950 z-20">
        <div className="mb-6">
           <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm shadow-blue-500/30">
              <FileText className="h-5 w-5" />
           </div>
        </div>
        
        <button
          onClick={() => {
            setSelectedProjectId(null)
            setRemoteBrowserState(null)
            setActiveView('explorer')
          }}
          className={cn(
            "mb-3 flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200 relative group",
            (!selectedProjectId && !remoteBrowserState && activeView !== 'settings' && activeView !== 'remote' && activeView !== 'downloads')
              ? "bg-white text-blue-600 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:text-blue-400 dark:ring-slate-700" 
              : "text-slate-500 hover:bg-slate-200/50 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-200"
          )}
          title="项目面板"
        >
          <LayoutGrid className="h-5 w-5" />
          {(!selectedProjectId && !remoteBrowserState && activeView !== 'settings' && activeView !== 'remote' && activeView !== 'downloads') && (
            <div className="absolute -left-2 top-1/2 h-8 w-1 -translate-y-1/2 rounded-r-full bg-blue-600 dark:bg-blue-500" />
          )}
        </button>

        <button
          onClick={() => {
            setActiveView('remote')
            setSelectedProjectId(null)
            setRemoteBrowserState(null)
            setRemoteViewKey(k => k + 1)
          }}
          className={cn(
            "mb-3 flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200 relative group",
            (activeView === 'remote')
              ? "bg-white text-blue-600 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:text-blue-400 dark:ring-slate-700" 
              : "text-slate-500 hover:bg-slate-200/50 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-200"
          )}
          title="远程仓库"
        >
          <Cloud className="h-5 w-5" />
          {(activeView === 'remote') && (
            <div className="absolute -left-2 top-1/2 h-8 w-1 -translate-y-1/2 rounded-r-full bg-blue-600 dark:bg-blue-500" />
          )}
        </button>

        <div className="my-2 h-px w-8 bg-slate-200 dark:bg-slate-800" />

        <button
          onClick={() => {
            if (selectedProjectId || remoteBrowserState) setActiveView('explorer')
          }}
          className={cn(
            "mb-3 flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200 relative group",
            (activeView === 'explorer' && (selectedProjectId || remoteBrowserState))
              ? "bg-white text-blue-600 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:text-blue-400 dark:ring-slate-700" 
              : "text-slate-500 hover:bg-slate-200/50 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-200",
            (!selectedProjectId && !remoteBrowserState) && "opacity-50 cursor-not-allowed"
          )}
          title="资源管理器"
          disabled={!selectedProjectId && !remoteBrowserState}
        >
          <Folder className="h-5 w-5" />
          {(activeView === 'explorer' && (selectedProjectId || remoteBrowserState)) && (
            <div className="absolute -left-2 top-1/2 h-8 w-1 -translate-y-1/2 rounded-r-full bg-blue-600 dark:bg-blue-500" />
          )}
        </button>
        <button
          onClick={() => {
            if (selectedProjectId || remoteBrowserState) setActiveView('search')
          }}
          className={cn(
            "mb-3 flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200 relative group",
            (activeView === 'search' && (selectedProjectId || remoteBrowserState))
              ? "bg-white text-blue-600 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:text-blue-400 dark:ring-slate-700" 
              : "text-slate-500 hover:bg-slate-200/50 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-200",
            (!selectedProjectId && !remoteBrowserState) && "opacity-50 cursor-not-allowed"
          )}
          title="全局搜索"
          disabled={!selectedProjectId && !remoteBrowserState}
        >
          <Search className="h-5 w-5" />
          {(activeView === 'search' && (selectedProjectId || remoteBrowserState)) && (
            <div className="absolute -left-2 top-1/2 h-8 w-1 -translate-y-1/2 rounded-r-full bg-blue-600 dark:bg-blue-500" />
          )}
        </button>

        <button
          onClick={() => {
            if (selectedProjectId) setActiveView('git')
          }}
          className={cn(
            "mb-3 flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200 relative group",
            (activeView === 'git' && selectedProjectId)
              ? "bg-white text-blue-600 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:text-blue-400 dark:ring-slate-700" 
              : "text-slate-500 hover:bg-slate-200/50 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-200",
            (!selectedProjectId) && "opacity-50 cursor-not-allowed"
          )}
          title="源代码管理"
          disabled={!selectedProjectId}
        >
          <GitBranch className="h-5 w-5" />
          {(activeView === 'git' && selectedProjectId) && (
            <div className="absolute -left-2 top-1/2 h-8 w-1 -translate-y-1/2 rounded-r-full bg-blue-600 dark:bg-blue-500" />
          )}
        </button>



        <button
          onClick={() => {
            if (selectedProjectId || remoteBrowserState) setActiveView('tasks')
          }}
          className={cn(
            "mb-3 flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200 relative group",
            (activeView === 'tasks' && (selectedProjectId || remoteBrowserState))
              ? "bg-white text-blue-600 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:text-blue-400 dark:ring-slate-700" 
              : "text-slate-500 hover:bg-slate-200/50 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-200",
            (!selectedProjectId && !remoteBrowserState) && "opacity-50 cursor-not-allowed"
          )}
          title="任务管理"
          disabled={!selectedProjectId && !remoteBrowserState}
        >
          <ListTodo className="h-5 w-5" />
          {(activeView === 'tasks' && (selectedProjectId || remoteBrowserState)) && (
            <div className="absolute -left-2 top-1/2 h-8 w-1 -translate-y-1/2 rounded-r-full bg-blue-600 dark:bg-blue-500" />
          )}
        </button>
        
        <div className="mt-auto flex flex-col gap-3">
          <button
            onClick={() => setActiveView('settings')}
            className={cn(
              "flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200 relative group",
              activeView === 'settings'
                ? "bg-white text-blue-600 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:text-blue-400 dark:ring-slate-700" 
                : "text-slate-500 hover:bg-slate-200/50 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-200"
            )}
            title="设置"
          >
            <Settings className="h-5 w-5" />
            {activeView === 'settings' && (
              <div className="absolute -left-2 top-1/2 h-8 w-1 -translate-y-1/2 rounded-r-full bg-blue-600 dark:bg-blue-500" />
            )}
          </button>
        </div>
      </div>

      {/* Primary Sidebar */}
      {(selectedProjectId || (remoteBrowserState)) && activeView !== 'settings' && activeView !== 'remote' && activeView !== 'downloads' && (
      <div className="flex w-80 flex-col border-r border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-900/30 backdrop-blur-sm">
        {activeView === 'explorer' ? (
          <>
            <div className="flex h-12 items-center justify-between px-4 border-b border-slate-200/50 dark:border-slate-800/50">
              <span className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">EXPLORER</span>
            </div>
            
            <div className="px-4 py-3 border-b border-slate-200/50 dark:border-slate-800/50 bg-slate-100/50 dark:bg-slate-800/30">
               <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate" title={selectedProject?.name ?? remoteBrowserState?.repo.name}>
                 {selectedProject?.name ?? remoteBrowserState?.repo.name}
               </h2>
               <p className="text-[10px] text-slate-500 font-mono truncate opacity-70 mt-0.5" title={selectedProject?.rootPath ?? remoteBrowserState?.repo.full_name}>
                 {selectedProject?.rootPath ?? remoteBrowserState?.repo.full_name}
               </p>
            </div>

            <div className="flex-1 overflow-auto p-2">
              {treeRoot ? (
                <Tree
                  node={treeRoot}
                  selectedFileRelPath={selectedFile?.relPath ?? null}
                  onToggle={toggleNode}
                  onSelectFile={onSelectFile}
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-400 p-4 text-center">
                  <div className="p-3 bg-slate-100 rounded-full dark:bg-slate-800">
                    <Folder className="h-6 w-6 opacity-50" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-slate-600 dark:text-slate-300">暂无打开的项目</p>
                    <p className="text-xs">点击上方 + 号添加项目文件夹</p>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : activeView === 'search' ? (
          <>
            <div className="flex h-12 items-center px-4 border-b border-slate-200/50 dark:border-slate-800/50">
              <span className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">SEARCH</span>
            </div>
            
            <div className="p-3 border-b border-slate-200/50 dark:border-slate-800/50 space-y-3">
               <div className="relative group">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                  <input
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-700 shadow-sm outline-none transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600 dark:focus:border-blue-500"
                    placeholder="输入关键词..."
                    disabled={!selectedProject && !remoteBrowserState}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onSearch()
                    }}
                    autoFocus
                  />
               </div>
               <button
                  className="w-full inline-flex h-8 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-medium text-white shadow-sm transition-all hover:bg-blue-500 active:scale-95 disabled:opacity-50 disabled:bg-slate-200 disabled:text-slate-400 disabled:active:scale-100 dark:disabled:bg-slate-800 dark:disabled:text-slate-600"
                  disabled={(!selectedProject && !remoteBrowserState) || searching}
                  onClick={onSearch}
                >
                  {searching ? (
                    <>
                      <div className="h-3 w-3 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                      搜索中...
                    </>
                  ) : '开始搜索'}
                </button>
            </div>

            <div className="flex-1 overflow-auto">
               {searchError ? (
                  <div className="m-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-600 dark:border-red-900/30 dark:bg-red-900/10 dark:text-red-400">
                    {searchError}
                  </div>
               ) : matches.length > 0 ? (
                  <div className="flex flex-col">
                    <div className="px-3 py-2 text-xs font-medium text-slate-500 border-b border-slate-100 dark:border-slate-800">
                      找到 {matches.length} 个结果
                    </div>
                    {matches.slice(0, 200).map((m, idx) => (
                      <button
                        key={`${m.filePath}:${m.line}:${m.column}:${idx}`}
                        className="group flex flex-col gap-1 border-b border-slate-100 px-4 py-3 text-left transition-colors hover:bg-blue-50 dark:border-slate-800/50 dark:hover:bg-blue-900/10"
                        onClick={() => onSelectFile(normalizeRelPath(m.filePath), pathBasename(m.filePath))}
                        title={`${m.filePath}:${m.line}:${m.column}`}
                      >
                        <div className="flex items-center gap-2 w-full">
                           <FileText className="h-3.5 w-3.5 flex-shrink-0 text-slate-400 group-hover:text-blue-500" />
                           <span className="truncate text-xs font-medium text-slate-700 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                             {pathBasename(m.filePath)}
                           </span>
                           <span className="text-[10px] text-slate-400 ml-auto font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                             {m.line}
                           </span>
                        </div>
                        <div className="line-clamp-2 break-all text-xs text-slate-500 font-mono mt-0.5 pl-5.5 border-l-2 border-transparent group-hover:border-blue-200 dark:group-hover:border-blue-800">
                           {m.text}
                        </div>
                        <div className="truncate text-[10px] text-slate-400 mt-1">
                           {m.filePath}
                        </div>
                      </button>
                    ))}
                    {matches.length > 200 && (
                      <div className="py-3 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-900">
                        仅展示前 200 条
                      </div>
                    )}
                  </div>
               ) : (
                  <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-400 px-4 text-center">
                     {query ? (
                       <>
                         <Search className="h-8 w-8 opacity-20" />
                         <p className="text-xs">未找到匹配结果</p>
                       </>
                     ) : (
                       <>
                         <div className="p-3 bg-slate-100 rounded-full dark:bg-slate-800">
                           <Search className="h-6 w-6 opacity-50" />
                         </div>
                         <div className="space-y-1">
                           <p className="text-sm font-medium text-slate-600 dark:text-slate-300">全局文本搜索</p>
                           <p className="text-xs">支持正则表达式 (ripgrep)</p>
                         </div>
                       </>
                     )}
                  </div>
               )}
            </div>
          </>
        ) : activeView === 'git' ? (
          <GitView projectId={selectedProjectId} />
        ) : (
          <TasksView projectId={selectedProjectId} />
        )}
      </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col bg-white dark:bg-slate-950">
        {activeView === 'settings' ? (
          <SettingsView theme={theme} setTheme={setTheme} />
        ) : activeView === 'remote' ? (
          <RemoteView 
            key={remoteViewKey} 
            onBrowse={(accountId, repo) => {
              setRemoteBrowserState({ accountId, repo })
              setSelectedProjectId(null)
              setActiveView('explorer')
            }}
          />
        ) : activeView === 'downloads' ? (
          <DownloadView />
        ) : !selectedProjectId && !remoteBrowserState ? (
          <div className="flex-1 overflow-auto bg-slate-50/50 dark:bg-slate-950 p-8">
              <div className="max-w-7xl mx-auto">
                 <h1 className="text-2xl font-bold mb-6 text-slate-800 dark:text-slate-100 flex items-center gap-3">
                   <LayoutGrid className="h-8 w-8 text-blue-600 dark:text-blue-400" />
                   项目列表
                 </h1>
                 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {projects.map(p => (
                      <div 
                        key={p.id} 
                        onClick={() => setSelectedProjectId(p.id)} 
                        onContextMenu={(e) => handleContextMenu(e, p.id)}
                        className="group relative flex flex-col p-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md hover:border-blue-500 dark:hover:border-blue-500 transition-all cursor-pointer h-40"
                      >
                        <div className="flex items-start justify-between mb-auto">
                           <div className="p-2.5 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 rounded-lg group-hover:scale-110 transition-transform duration-300">
                             <Folder className="h-6 w-6" />
                           </div>
                           <button 
                             onClick={(e) => { e.stopPropagation(); onRemoveProject(p.id); }}
                             className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-md transition-all opacity-0 group-hover:opacity-100 transform translate-x-2 group-hover:translate-x-0"
                             title="删除项目"
                           >
                             <Trash2 className="h-4 w-4" />
                           </button>
                        </div>
                        <div>
                          <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-1 truncate text-base" title={p.name}>{p.name}</h3>
                          <p className="text-xs text-slate-500 font-mono truncate opacity-70" title={p.rootPath}>{p.rootPath}</p>
                        </div>
                        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-[10px] text-slate-400">
                          {p.gitStatus ? (
                            <div className="flex items-center gap-2">
                              <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                                <GitBranch className="h-3 w-3" />
                                <span className="font-mono">{p.gitStatus.branch}</span>
                              </div>
                              {!p.gitStatus.isClean && (
                                <div className="h-2 w-2 rounded-full bg-yellow-500" title="Uncommitted changes" />
                              )}
                              {(p.gitStatus.ahead > 0 || p.gitStatus.behind > 0) && (
                                <div className="flex items-center gap-0.5">
                                  {p.gitStatus.ahead > 0 && (
                                    <span title={`Ahead ${p.gitStatus.ahead}`}>
                                      <ArrowUp className="h-3 w-3 text-green-500" />
                                    </span>
                                  )}
                                  {p.gitStatus.behind > 0 && (
                                    <span title={`Behind ${p.gitStatus.behind}`}>
                                      <ArrowDown className="h-3 w-3 text-red-500" />
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span>最后打开</span>
                          )}
                          <span className="font-mono">{new Date(p.lastOpenedAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    ))}
                    <button 
                      onClick={onAddProject} 
                      className="group flex flex-col items-center justify-center p-5 h-40 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl hover:border-blue-500 dark:hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-900/10 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 transition-all gap-3"
                    >
                       <div className="p-3 rounded-full bg-slate-100 dark:bg-slate-800 group-hover:bg-blue-100 dark:group-hover:bg-blue-900/30 transition-colors">
                         <Plus className="h-6 w-6" />
                       </div>
                       <span className="font-medium text-sm">添加新项目</span>
                    </button>
                 </div>
              </div>
           </div>
        ) : selectedFile ? (
          <div className="flex h-full flex-col">
             {/* Sticky Header */}
             <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-4 py-2 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/80 sticky top-0 z-10">
                <div className="flex items-center gap-3 min-w-0">
                   <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-white border border-slate-200 text-blue-600 shadow-sm dark:bg-slate-800 dark:border-slate-700 dark:text-blue-400">
                      <FileText className="h-4 w-4" />
                   </div>
                   <div className="flex flex-col min-w-0">
                      <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{pathBasename(selectedFile.name)}</span>
                      <span className="truncate text-xs text-slate-500 dark:text-slate-400 font-mono">{selectedFile.relPath}</span>
                   </div>
                </div>
                {fileMeta && (
                   <div className="flex items-center gap-3 text-xs font-medium text-slate-500">
                     {fileMeta.isBinary && <span className="rounded-md bg-amber-50 px-2 py-1 text-amber-700 border border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-900/50">Binary</span>}
                     {fileMeta.truncated && <span className="rounded-md bg-red-50 px-2 py-1 text-red-700 border border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-900/50">Truncated</span>}
                     {!fileMeta.isBinary && <span className="font-mono bg-slate-200/50 px-2 py-1 rounded-md dark:bg-slate-800">{formatBytes(fileContent.length)}</span>}
                   </div>
                )}
             </div>
             
             {/* Editor */}
             <div className="flex-1 overflow-hidden bg-white dark:bg-slate-950 relative">
                <CodeViewer 
                  content={fileContent} 
                  fileName={selectedFile.name} 
                  isBinary={fileMeta?.isBinary} 
                  theme={activeTheme}
                />
             </div>
          </div>
        ) : (
          readme ? (
            <div className="flex-1 overflow-auto bg-white p-8 dark:bg-slate-950">
               <div className="mx-auto max-w-4xl">
                  <MarkdownViewer 
                    content={readme} 
                    theme={activeTheme}
                    repo={remoteBrowserState?.repo}
                  />
               </div>
            </div>
          ) : (
          <div className="flex h-full flex-col items-center justify-center gap-6 text-slate-400 bg-slate-50/30 dark:bg-slate-900/30">
             <div className="relative">
                <div className="absolute -inset-4 rounded-full bg-blue-500/5 blur-xl dark:bg-blue-400/5" />
                <div className="relative rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-200/50 dark:bg-slate-900 dark:ring-slate-800">
                  <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-900/20 dark:text-blue-400">
                     <FileText className="h-8 w-8" />
                  </div>
                  <div className="text-center">
                     <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Ready to Code</h3>
                     <p className="mt-2 max-w-xs text-sm text-slate-500 leading-relaxed">
                       从左侧资源管理器选择文件<br/>或使用搜索功能查找代码
                     </p>
                  </div>
                </div>
             </div>
          </div>
          )
        )}
      </div>
    </div>
  </div>
  )
}

function pathBasename(p: string) {
  const n = p.replaceAll('\\', '/')
  const idx = n.lastIndexOf('/')
  return idx >= 0 ? n.slice(idx + 1) : n
}

function formatBytes(bytes: number, decimals = 2) {
  if (!+bytes) return '0 Bytes'
  const k = 1024
  const dm = decimals < 0 ? 0 : decimals
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`
}

function Tree(props: {
  node: TreeNode
  selectedFileRelPath: string | null
  onToggle: (relPath: string) => void
  onSelectFile: (relPath: string, name: string) => void
}) {
  const { node, selectedFileRelPath, onToggle, onSelectFile } = props
  return (
    <div className="select-none text-sm">
      <TreeRow
        node={node}
        depth={0}
        selectedFileRelPath={selectedFileRelPath}
        onToggle={onToggle}
        onSelectFile={onSelectFile}
      />
    </div>
  )
}

function TreeRow(props: {
  node: TreeNode
  depth: number
  selectedFileRelPath: string | null
  onToggle: (relPath: string) => void
  onSelectFile: (relPath: string, name: string) => void
}) {
  const { node, depth, selectedFileRelPath, onToggle, onSelectFile } = props
  const isSelected = !node.isDir && selectedFileRelPath === node.relPath
  const indent = depth * 12
  return (
    <div>
      <div
        className={cn(
          'group flex h-8 items-center gap-2.5 rounded-lg px-2 text-sm transition-colors cursor-pointer',
          isSelected
            ? 'bg-blue-100 text-blue-700 font-medium dark:bg-blue-900/30 dark:text-blue-300'
            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
        )}
        style={{ paddingLeft: 8 + indent }}
        onClick={() => {
          if (node.isDir) onToggle(node.relPath)
          else onSelectFile(node.relPath, node.name)
        }}
      >
        {node.isDir ? (
           <Folder className={cn("h-4 w-4 shrink-0 transition-colors", isSelected ? "text-blue-600 dark:text-blue-400" : "text-blue-400 dark:text-blue-500/70 group-hover:text-blue-500")} />
        ) : (
           <FileText className={cn("h-4 w-4 shrink-0 transition-colors", isSelected ? "text-blue-600 dark:text-blue-400" : "text-slate-400 group-hover:text-slate-500")} />
        )}
        <div className="min-w-0 flex-1 truncate">{node.name}</div>
      </div>

      {node.isDir && node.expanded && node.children ? (
        <div>
          {node.children.map((c) => (
            <TreeRow
              key={c.relPath}
              node={c}
              depth={depth + 1}
              selectedFileRelPath={selectedFileRelPath}
              onToggle={onToggle}
              onSelectFile={onSelectFile}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

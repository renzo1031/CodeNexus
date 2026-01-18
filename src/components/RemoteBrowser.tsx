import { useState, useEffect, useRef } from 'react'
import { FileText, Folder, ArrowLeft, Loader2, GitBranch, Search, ChevronDown, Tag, Check } from 'lucide-react'
import { RemoteRepo, DirEntry, RemoteBranch, RemoteTag } from '../shared/types'
import { CodeViewer } from './CodeViewer'
import { MarkdownViewer } from './MarkdownViewer'
import { cn } from '../lib/cn'

type TreeNode = {
  relPath: string
  name: string
  isDir: boolean
  children?: TreeNode[]
  loaded?: boolean
  expanded?: boolean
}

interface RemoteBrowserProps {
  accountId: string
  repo: RemoteRepo
  onBack: () => void
  theme: 'light' | 'dark'
  fileToOpen?: { relPath: string; name: string }
}

export function RemoteBrowser({ accountId, repo, onBack, theme, fileToOpen }: RemoteBrowserProps) {
  const [treeRoot, setTreeRoot] = useState<TreeNode | null>(null)
  const [selectedFile, setSelectedFile] = useState<{ relPath: string; name: string } | null>(null)
  const [fileContent, setFileContent] = useState<string>('')
  const [loadingFile, setLoadingFile] = useState(false)
  const [fileMeta, setFileMeta] = useState<{ isBinary: boolean } | null>(null)
  const [readme, setReadme] = useState<string | null>(null)
  const [expanding, setExpanding] = useState(false)
  const [loadingNodes, setLoadingNodes] = useState<Set<string>>(new Set())
  
  const [branches, setBranches] = useState<RemoteBranch[]>([])
  const [tags, setTags] = useState<RemoteTag[]>([])
  const [currentRef, setCurrentRef] = useState(repo.default_branch)
  const [isRefDropdownOpen, setIsRefDropdownOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<'branches' | 'tags'>('branches')
  const refDropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    loadRefs()
    const handleClickOutside = (event: MouseEvent) => {
      if (refDropdownRef.current && !refDropdownRef.current.contains(event.target as Node)) {
        setIsRefDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [repo.full_name])

  useEffect(() => {
    loadRoot()
    loadReadme()
  }, [repo.id, currentRef])

  useEffect(() => {
    if (fileToOpen && treeRoot && !expanding) {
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
  }, [fileToOpen, treeRoot, expanding, selectedFile])

  async function loadRefs() {
    try {
      const [bList, tList] = await Promise.all([
        window.api.remote.getBranches(accountId, repo.full_name),
        window.api.remote.getTags(accountId, repo.full_name)
      ])
      setBranches(bList)
      setTags(tList)
    } catch (e) {
      console.error('Failed to load refs', e)
    }
  }

  async function expandDeep(targetRelPath: string) {
    if (!treeRoot) return

    const parts = targetRelPath.split('/')
    const dirPaths = new Set<string>()
    dirPaths.add('')
    
    let current = ''
    for (let i = 0; i < parts.length - 1; i++) {
       current = current ? `${current}/${parts[i]}` : parts[i]
       dirPaths.add(current)
    }

    async function walk(node: TreeNode): Promise<TreeNode> {
       if (dirPaths.has(node.relPath)) {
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
       return node
    }
    
    setTreeRoot(await walk(treeRoot))
  }

  async function loadReadme() {
    try {
      const content = await window.api.remote.getReadme(accountId, repo.full_name, currentRef)
      setReadme(content)
    } catch (e) {
      console.error(e)
    }
  }

  async function loadRoot() {
    try {
      const root: TreeNode = { 
        relPath: '', 
        name: repo.name, 
        isDir: true, 
        expanded: true, 
        loaded: false 
      }
      const loaded = await loadChildren(root)
      setTreeRoot({ ...loaded, expanded: true })
    } catch (e) {
      console.error('Failed to load root', e)
    }
  }

  async function loadChildren(node: TreeNode): Promise<TreeNode> {
    const entries = await window.api.remote.getDir(accountId, repo.full_name, node.relPath, currentRef)
    // sort: directories first, then alphabetical
    entries.sort((a, b) => {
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

  async function toggleNode(relPath: string) {
    if (!treeRoot) return
    
    setLoadingNodes(prev => new Set(prev).add(relPath))

    async function walk(node: TreeNode): Promise<TreeNode> {
      if (node.relPath === relPath) {
        if (!node.isDir) return node
        if (!node.loaded) {
          try {
            const loaded = await loadChildren(node)
            return { ...loaded, expanded: true }
          } catch (e) {
            console.error(e)
            return node 
          }
        }
        return { ...node, expanded: !node.expanded }
      }
      if (!node.children) return node
      const children = await Promise.all(node.children.map(walk))
      return { ...node, children }
    }

    try {
      setTreeRoot(await walk(treeRoot))
    } finally {
      setLoadingNodes(prev => {
        const next = new Set(prev)
        next.delete(relPath)
        return next
      })
    }
  }

  async function onSelectFile(relPath: string, name: string) {
    setSelectedFile({ relPath, name })
    setLoadingFile(true)
    setFileContent('')
    setFileMeta(null)
    try {
      const result = await window.api.remote.getFile(accountId, repo.full_name, relPath, currentRef)
      setFileContent(result.content)
      setFileMeta({ isBinary: result.isBinary })
    } catch (e) {
      console.error(e)
      setFileContent('Failed to load file content')
    } finally {
      setLoadingFile(false)
    }
  }

  return (
    <div className="flex h-full bg-slate-50 dark:bg-slate-950 flex-col">
      {/* Header */}
      <div className="flex items-center gap-4 px-6 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-sm z-10">
        <button 
          onClick={onBack}
          className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 transition-colors"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h2 className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
            {repo.full_name}
            {repo.private && <span className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-500 px-1.5 py-0.5 rounded">Private</span>}
          </h2>
          <div className="flex items-center gap-3 text-xs text-slate-500 font-mono mt-0.5">
             <div className="relative" ref={refDropdownRef}>
               <button 
                 onClick={() => setIsRefDropdownOpen(!isRefDropdownOpen)}
                 className="flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-300 transition-colors rounded px-1 -ml-1"
               >
                 {activeTab === 'tags' ? <Tag className="h-3 w-3" /> : <GitBranch className="h-3 w-3" />}
                 {currentRef || 'HEAD'}
                 <ChevronDown className="h-3 w-3 opacity-50" />
               </button>
               
               {isRefDropdownOpen && (
                 <div className="absolute top-full left-0 mt-1 w-64 max-h-80 overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg dark:border-slate-800 dark:bg-slate-900 z-50 flex flex-col">
                   <div className="flex border-b border-slate-200 dark:border-slate-800">
                     <button
                       className={cn(
                         "flex-1 px-3 py-2 text-xs font-medium transition-colors",
                         activeTab === 'branches' 
                           ? "text-blue-600 border-b-2 border-blue-600 dark:text-blue-400" 
                           : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                       )}
                       onClick={() => setActiveTab('branches')}
                     >
                       Branches
                     </button>
                     <button
                       className={cn(
                         "flex-1 px-3 py-2 text-xs font-medium transition-colors",
                         activeTab === 'tags' 
                           ? "text-blue-600 border-b-2 border-blue-600 dark:text-blue-400" 
                           : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                       )}
                       onClick={() => setActiveTab('tags')}
                     >
                       Tags
                     </button>
                   </div>
                   
                   <div className="overflow-y-auto flex-1 py-1">
                     {activeTab === 'branches' ? (
                       branches.length > 0 ? (
                         branches.map(branch => (
                           <button
                             key={branch.name}
                             className={cn(
                               "w-full text-left px-3 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2",
                               branch.name === currentRef ? "text-blue-500 font-medium bg-blue-50 dark:bg-blue-900/20" : "text-slate-700 dark:text-slate-300"
                             )}
                             onClick={() => {
                               setCurrentRef(branch.name)
                               setIsRefDropdownOpen(false)
                               setSelectedFile(null)
                               setFileContent('')
                             }}
                           >
                             <GitBranch className="h-3 w-3 opacity-50" />
                             {branch.name}
                             {branch.name === currentRef && <Check className="h-3 w-3 ml-auto" />}
                           </button>
                         ))
                       ) : (
                         <div className="px-3 py-2 text-slate-400 text-xs text-center">
                           No branches found
                         </div>
                       )
                     ) : (
                       tags.length > 0 ? (
                         tags.map(tag => (
                           <button
                             key={tag.name}
                             className={cn(
                               "w-full text-left px-3 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2",
                               tag.name === currentRef ? "text-blue-500 font-medium bg-blue-50 dark:bg-blue-900/20" : "text-slate-700 dark:text-slate-300"
                             )}
                             onClick={() => {
                               setCurrentRef(tag.name)
                               setIsRefDropdownOpen(false)
                               setSelectedFile(null)
                               setFileContent('')
                             }}
                           >
                             <Tag className="h-3 w-3 opacity-50" />
                             {tag.name}
                             {tag.name === currentRef && <Check className="h-3 w-3 ml-auto" />}
                           </button>
                         ))
                       ) : (
                         <div className="px-3 py-2 text-slate-400 text-xs text-center">
                           No tags found
                         </div>
                       )
                     )}
                   </div>
                 </div>
               )}
             </div>
             <span>•</span>
             <span>Updated {new Date(repo.updated_at).toLocaleDateString()}</span>
          </div>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <div className="w-80 border-r border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-900/30 backdrop-blur-sm flex flex-col">
          <div className="flex-1 overflow-auto p-2">
             {treeRoot ? (
                <Tree 
                  node={treeRoot} 
                  selectedFileRelPath={selectedFile?.relPath ?? null}
                  loadingNodes={loadingNodes}
                  loadingFile={loadingFile}
                  onToggle={toggleNode}
                  onSelectFile={onSelectFile}
                />
             ) : (
                <div className="flex justify-center p-8">
                  <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
                </div>
             )}
          </div>
        </div>

        {/* Editor Area */}
        <div className="flex-1 overflow-hidden bg-white dark:bg-slate-950 relative flex flex-col">
           {selectedFile ? (
             <>
               <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/80 px-4 py-2 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/80">
                  <div className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                    <FileText className="h-4 w-4 text-blue-500" />
                    <span className="font-medium">{selectedFile.name}</span>
                  </div>
                  {loadingFile && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
               </div>
               <div className="flex-1 overflow-hidden relative">
                 {loadingFile ? (
                  <div className="absolute inset-0 flex items-center justify-center bg-white/50 dark:bg-slate-950/50 z-20">
                    <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
                  </div>
                ) : null}
                 <CodeViewer 
                   content={fileContent} 
                   fileName={selectedFile.name} 
                   isBinary={fileMeta?.isBinary}
                   theme={theme}
                   repo={repo}
                   branch={currentRef}
                />
               </div>
             </>
           ) : readme ? (
             <div className="flex-1 overflow-auto bg-white dark:bg-slate-950 p-8">
               <MarkdownViewer content={readme} theme={theme} repo={repo} branch={currentRef} />
             </div>
           ) : (
             <div className="flex flex-col items-center justify-center h-full text-slate-400">
               <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-full mb-4">
                 <FileText className="h-8 w-8 opacity-50" />
               </div>
               <p>Select a file to view content</p>
             </div>
           )}
        </div>
      </div>
    </div>
  )
}

function Tree(props: {
  node: TreeNode
  selectedFileRelPath: string | null
  loadingNodes: Set<string>
  loadingFile: boolean
  onToggle: (relPath: string) => void
  onSelectFile: (relPath: string, name: string) => void
}) {
  const { node, selectedFileRelPath, loadingNodes, loadingFile, onToggle, onSelectFile } = props
  if (!node.children) return null
  
  return (
    <div className="select-none text-sm">
      {node.children.map(child => (
        <TreeRow
          key={child.relPath}
          node={child}
          depth={0}
          selectedFileRelPath={selectedFileRelPath}
          loadingNodes={loadingNodes}
          loadingFile={loadingFile}
          onToggle={onToggle}
          onSelectFile={onSelectFile}
        />
      ))}
    </div>
  )
}

function TreeRow(props: {
  node: TreeNode
  depth: number
  selectedFileRelPath: string | null
  loadingNodes: Set<string>
  loadingFile: boolean
  onToggle: (relPath: string) => void
  onSelectFile: (relPath: string, name: string) => void
}) {
  const { node, depth, selectedFileRelPath, loadingNodes, loadingFile, onToggle, onSelectFile } = props
  const isSelected = !node.isDir && selectedFileRelPath === node.relPath
  const isLoading = (node.isDir && loadingNodes.has(node.relPath)) || (isSelected && loadingFile)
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
        onClick={(e) => {
          e.stopPropagation()
          if (node.isDir) onToggle(node.relPath)
          else onSelectFile(node.relPath, node.name)
        }}
      >
        {isLoading ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-500" />
        ) : node.isDir ? (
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
              loadingNodes={loadingNodes}
              loadingFile={loadingFile}
              onToggle={onToggle}
              onSelectFile={onSelectFile}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

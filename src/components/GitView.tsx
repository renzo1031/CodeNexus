import { useState, useEffect } from 'react'
import { GitBranch, RefreshCw, Upload, Download, Check, Plus, Trash2, History, Play, FolderGit2, AlertCircle, X } from 'lucide-react'
import { GitStatus, GitCommit, LocalBranch, GitFileStatus } from '../shared/types'
import { cn } from '../lib/cn'

interface GitViewProps {
  projectId: string | null
}

export function GitView({ projectId }: GitViewProps) {
  const [isRepo, setIsRepo] = useState<boolean | null>(null)
  const [status, setStatus] = useState<GitStatus | null>(null)
  const [branches, setBranches] = useState<LocalBranch[]>([])
  const [commits, setCommits] = useState<GitCommit[]>([])
  const [commitMessage, setCommitMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<'changes' | 'history'>('changes')
  const [newBranchName, setNewBranchName] = useState('')
  const [showNewBranchInput, setShowNewBranchInput] = useState(false)
  const [showBranchDropdown, setShowBranchDropdown] = useState(false)

  useEffect(() => {
    if (projectId) {
      checkRepo()
    } else {
      setIsRepo(false)
    }
  }, [projectId])

  const checkRepo = async () => {
    if (!projectId) return
    const s = await window.api.git.getStatus(projectId)
    setIsRepo(!!s)
    if (s) {
      setStatus(s)
      loadData()
    }
  }

  const loadData = async () => {
    if (!projectId) return
    setLoading(true)
    try {
      const [s, b, c] = await Promise.all([
        window.api.git.getStatus(projectId),
        window.api.git.getBranches(projectId),
        window.api.git.getLog(projectId)
      ])
      setStatus(s)
      setBranches(b)
      setCommits(c)
    } finally {
      setLoading(false)
    }
  }

  const handleInit = async () => {
    if (!projectId) return
    await window.api.git.init(projectId)
    checkRepo()
  }

  const handleStage = async (files: string[]) => {
    if (!projectId) return
    await window.api.git.add(projectId, files)
    loadData()
  }

  const handleUnstage = async (files: string[]) => {
    if (!projectId) return
    await window.api.git.unstage(projectId, files)
    loadData()
  }

  const handleCommit = async () => {
    if (!projectId || !commitMessage.trim()) return
    setLoading(true)
    try {
      await window.api.git.commit(projectId, commitMessage)
      setCommitMessage('')
      loadData()
    } finally {
      setLoading(false)
    }
  }

  const handlePush = async () => {
    if (!projectId) return
    setLoading(true)
    try {
      await window.api.git.push(projectId)
    } catch (e) {
      alert('推送失败')
    } finally {
      setLoading(false)
    }
  }

  const handlePull = async () => {
    if (!projectId) return
    setLoading(true)
    try {
      await window.api.git.pull(projectId)
      loadData()
    } catch (e) {
      alert('拉取失败')
    } finally {
      setLoading(false)
    }
  }

  const handleCreateBranch = async () => {
    if (!projectId || !newBranchName.trim()) return
    await window.api.git.createBranch(projectId, newBranchName)
    setNewBranchName('')
    setShowNewBranchInput(false)
    loadData()
  }

  const handleCheckout = async (branch: string) => {
    if (!projectId) return
    await window.api.git.checkout(projectId, branch)
    loadData()
  }

  const handleDeleteBranch = async (branch: string) => {
    if (!projectId) return
    if (confirm(`确定要删除分支 ${branch} 吗?`)) {
      await window.api.git.deleteBranch(projectId, branch)
      loadData()
    }
  }

  if (!projectId) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-slate-500">
        <FolderGit2 className="h-12 w-12 mb-2 opacity-20" />
        <p>未选择项目</p>
      </div>
    )
  }

  if (isRepo === false) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-slate-500 p-4 text-center">
        <FolderGit2 className="h-12 w-12 mb-4 opacity-20" />
        <p className="mb-4 text-sm">当前文件夹不是 Git 仓库。</p>
        <button
          onClick={handleInit}
          className="px-4 py-2 bg-blue-500 text-white rounded-md text-sm hover:bg-blue-600 transition-colors"
        >
          初始化仓库
        </button>
      </div>
    )
  }

  const stagedFiles = status?.files?.filter(f => f.staged) || []
  const unstagedFiles = status?.files?.filter(f => !f.staged) || []

  return (
    <div className="flex flex-col h-full bg-slate-50/50 dark:bg-slate-900/30">
      {/* Header */}
      <div className="flex h-12 items-center px-4 border-b border-slate-200/50 dark:border-slate-800/50 gap-2">
        <span className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">源代码管理</span>
        <div className="ml-auto flex items-center gap-1">
          <button onClick={() => loadData()} className="p-1.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800">
            <RefreshCw className={cn("h-3.5 w-3.5 text-slate-500", loading && "animate-spin")} />
          </button>
          <button onClick={handlePull} title="拉取" className="p-1.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800">
            <Download className="h-3.5 w-3.5 text-slate-500" />
          </button>
          <button onClick={handlePush} title="推送" className="p-1.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-800">
            <Upload className="h-3.5 w-3.5 text-slate-500" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200/50 dark:border-slate-800/50">
        <button
          className={cn("flex-1 py-2 text-xs font-medium border-b-2 transition-colors", activeTab === 'changes' ? "border-blue-500 text-blue-500" : "border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300")}
          onClick={() => setActiveTab('changes')}
        >
          更改
        </button>
        <button
          className={cn("flex-1 py-2 text-xs font-medium border-b-2 transition-colors", activeTab === 'history' ? "border-blue-500 text-blue-500" : "border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300")}
          onClick={() => setActiveTab('history')}
        >
          历史记录
        </button>
      </div>

      {/* Branch Switcher Bar */}
      <div className="px-2 py-2 border-b border-slate-100 dark:border-slate-800/50 relative z-20">
        {showNewBranchInput ? (
          <div className="flex gap-1 items-center px-2 py-0.5 animate-in fade-in duration-200">
            <GitBranch className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
            <input 
              autoFocus
              value={newBranchName}
              onChange={e => setNewBranchName(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') handleCreateBranch()
                if (e.key === 'Escape') {
                  setShowNewBranchInput(false)
                  setNewBranchName('')
                }
              }}
              className="flex-1 text-xs bg-transparent border-b border-blue-500 focus:outline-none px-1 min-w-0 py-1"
              placeholder="新分支名称..."
            />
            <button onClick={() => {
                setShowNewBranchInput(false)
                setNewBranchName('')
            }} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="relative">
            <div 
              className="flex items-center gap-2 px-2 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer transition-colors group select-none"
              onClick={() => setShowBranchDropdown(!showBranchDropdown)}
              title="切换分支"
            >
              <GitBranch className="h-3.5 w-3.5 text-slate-500 group-hover:text-slate-700 dark:text-slate-400 dark:group-hover:text-slate-300" />
              <span className="font-medium flex-1 truncate text-slate-700 dark:text-slate-300">{status?.branch || '...'}</span>
              <div className="text-[10px] text-slate-400 transition-transform duration-200" style={{ transform: showBranchDropdown ? 'rotate(180deg)' : 'rotate(0deg)' }}>▼</div>
            </div>
            
            {showBranchDropdown && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setShowBranchDropdown(false)} />
                <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl overflow-hidden z-20 animate-in fade-in zoom-in-95 duration-100 origin-top">
                  <div className="max-h-60 overflow-y-auto py-1 custom-scrollbar">
                    {branches.map(branch => (
                      <div 
                        key={branch.name}
                        className={cn(
                          "px-3 py-2 text-xs cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-between group",
                          branch.current && "bg-blue-50 dark:bg-blue-900/20"
                        )}
                        onClick={() => {
                          handleCheckout(branch.name)
                          setShowBranchDropdown(false)
                        }}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <GitBranch className={cn("h-3.5 w-3.5", branch.current ? "text-blue-500" : "text-slate-400 group-hover:text-slate-500")} />
                          <span className={cn("truncate", branch.current ? "text-blue-600 font-medium dark:text-blue-400" : "text-slate-600 dark:text-slate-300")}>{branch.name}</span>
                        </div>
                        {branch.current && <Check className="h-3.5 w-3.5 text-blue-500" />}
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-slate-100 dark:border-slate-700/50 p-1 bg-slate-50/50 dark:bg-slate-800/50">
                    <div 
                      className="flex items-center gap-2 px-2 py-1.5 text-xs cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-900/20 text-blue-600 dark:text-blue-400 rounded-md transition-colors"
                      onClick={() => {
                        setShowBranchDropdown(false)
                        setShowNewBranchInput(true)
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>创建新分支...</span>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-auto">
        {activeTab === 'changes' ? (
          <div className="p-2 space-y-4">
            {/* Staged Changes */}
            <div>
              <div className="flex items-center justify-between px-2 mb-1 text-xs font-medium text-slate-500">
                <span>暂存的更改</span>
                {stagedFiles.length > 0 && (
                  <button onClick={() => handleUnstage(stagedFiles.map(f => f.path))} className="hover:text-slate-700 dark:hover:text-slate-300">
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
              <div className="space-y-0.5">
                {stagedFiles.map(file => (
                  <div key={file.path} className="group flex items-center justify-between px-2 py-1 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer">
                    <span className="truncate flex-1">{file.path}</span>
                    <span className="text-[10px] text-green-500 uppercase mr-2">{file.status}</span>
                    <button onClick={() => handleUnstage([file.path])} className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded">
                      <Trash2 className="h-3 w-3 text-slate-500" />
                    </button>
                  </div>
                ))}
                {stagedFiles.length === 0 && (
                  <div className="px-2 text-xs text-slate-400 italic">暂无暂存的更改</div>
                )}
              </div>
            </div>

            {/* Unstaged Changes */}
            <div>
              <div className="flex items-center justify-between px-2 mb-1 text-xs font-medium text-slate-500">
                <span>更改</span>
                {unstagedFiles.length > 0 && (
                  <button onClick={() => handleStage(unstagedFiles.map(f => f.path))} className="hover:text-slate-700 dark:hover:text-slate-300">
                    <Plus className="h-3 w-3" />
                  </button>
                )}
              </div>
              <div className="space-y-0.5">
                {unstagedFiles.map(file => (
                  <div key={file.path} className="group flex items-center justify-between px-2 py-1 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer">
                    <span className="truncate flex-1" title={file.path}>{file.path}</span>
                    <span className="text-[10px] text-amber-500 uppercase mr-2">{file.status}</span>
                    <button onClick={() => handleStage([file.path])} className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700 rounded">
                      <Plus className="h-3 w-3 text-slate-500" />
                    </button>
                  </div>
                ))}
                {unstagedFiles.length === 0 && (
                  <div className="px-2 text-xs text-slate-400 italic">暂无更改</div>
                )}
              </div>
            </div>

            {/* Commit Box */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <textarea
                value={commitMessage}
                onChange={e => setCommitMessage(e.target.value)}
                placeholder="提交信息"
                className="w-full h-20 p-2 text-xs rounded border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800 resize-none focus:outline-none focus:border-blue-500"
              />
              <button
                onClick={handleCommit}
                disabled={stagedFiles.length === 0 || !commitMessage.trim()}
                className="w-full mt-2 py-1.5 bg-blue-500 text-white text-xs font-medium rounded hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                提交
              </button>
            </div>
          </div>
        ) : (
          <div className="p-2 space-y-2">
             <div className="mb-4">
              <h3 className="text-xs font-bold text-slate-500 mb-2 px-2">分支</h3>
              <div className="space-y-0.5">
                {branches.map(branch => (
                  <div key={branch.name} className="flex items-center justify-between px-2 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 rounded group">
                    <div className="flex items-center gap-2 truncate" onClick={() => handleCheckout(branch.name)}>
                      <GitBranch className={cn("h-3 w-3", branch.current ? "text-blue-500" : "text-slate-400")} />
                      <span className={cn(branch.current && "font-medium text-blue-500")}>{branch.name}</span>
                    </div>
                    {!branch.current && (
                      <button onClick={() => handleDeleteBranch(branch.name)} className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-red-100 dark:hover:bg-red-900/30 text-red-500 rounded">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold text-slate-500 mb-2 px-2">提交记录</h3>
              <div className="space-y-2">
                {commits.map(commit => (
                  <div key={commit.hash} className="px-2 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded">
                    <div className="text-xs font-medium truncate mb-0.5" title={commit.message}>{commit.message}</div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>{commit.author_name}</span>
                      <span>{new Date(commit.date).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

import { useState, useEffect } from 'react'
import { Plus, Github, ExternalLink, Search, RefreshCw, Star, Lock, Cloud, Settings, Download, FileText } from 'lucide-react'
import { cn } from '../lib/cn'
import type { Account, RemoteRepo } from '../shared/types'

export function RemoteView({ onBrowse }: { onBrowse?: (accountId: string, repo: RemoteRepo) => void }) {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null)
  const [repos, setRepos] = useState<RemoteRepo[]>([])
  const [loading, setLoading] = useState(false)
  const [filter, setFilter] = useState('')

  useEffect(() => {
    loadAccounts()
  }, [])

  useEffect(() => {
    if (!selectedAccountId && accounts.length > 0) {
      setSelectedAccountId(accounts[0].id)
    }
  }, [accounts, selectedAccountId])

  useEffect(() => {
    if (selectedAccountId) {
      loadRepos(selectedAccountId)
    }
  }, [selectedAccountId])

  const loadAccounts = async () => {
    const list = await window.api.settings.getAccounts()
    setAccounts(list)
  }

  const loadRepos = async (accountId: string) => {
    setLoading(true)
    try {
      const list = await window.api.remote.listRepos(accountId)
      setRepos(list)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const handleClone = async (repo: RemoteRepo) => {
    const account = accounts.find(a => a.id === selectedAccountId)
    if (!account) return

    let cloneUrl = repo.clone_url
    try {
      // Inject token for private repositories
      if (account.provider === 'github') {
        cloneUrl = cloneUrl.replace('https://', `https://${account.token}@`)
      } else if (account.provider === 'gitee') {
        // Gitee often requires oauth2:token format
        cloneUrl = cloneUrl.replace('https://', `https://oauth2:${account.token}@`)
      }

      const downloadId = await window.api.projects.clone(cloneUrl, repo.name)
      if (downloadId) {
        console.log('Download started:', downloadId)
        // Optionally notify user
        // We could switch to the download view here
        const downloadBtn = document.querySelector('button[title="下载管理"]') as HTMLButtonElement
        if (downloadBtn) downloadBtn.click()
      }
    } catch (e) {
      console.error('Clone failed:', e)
    }
  }

  const filteredRepos = repos.filter(r => 
    r.name.toLowerCase().includes(filter.toLowerCase()) || 
    (r.description && r.description.toLowerCase().includes(filter.toLowerCase()))
  )

  const selectedAccount = accounts.find(a => a.id === selectedAccountId)

  if (accounts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-slate-500 bg-slate-50/50 dark:bg-slate-950">
        <Cloud className="h-16 w-16 mb-4 opacity-20" />
        <h2 className="text-xl font-semibold text-slate-700 dark:text-slate-300 mb-2">未连接远程账号</h2>
        <p className="max-w-md text-center mb-6 text-sm">
          请在设置中添加 GitHub 或 Gitee 账号以管理远程仓库。
        </p>
        <button 
          onClick={() => {
             // Ideally we should switch tab, but for now user can click settings icon
             // We can simulate a click or just guide them
             const settingsBtn = document.querySelector('button[title="设置"]') as HTMLButtonElement
             if (settingsBtn) settingsBtn.click()
          }}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors"
        >
          <Settings className="h-4 w-4" />
          前往设置添加账号
        </button>
      </div>
    )
  }

  return (
    <div className="flex h-full bg-slate-50 dark:bg-slate-950 flex-col">
       {/* Top Bar */}
       <div className="flex items-center gap-4 px-6 py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-sm z-10">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h2 className="font-semibold text-slate-800 dark:text-slate-200">远程仓库</h2>
          </div>
          
          <div className="h-6 w-px bg-slate-200 dark:bg-slate-700 mx-2" />

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar" style={{ maxWidth: '400px' }}>
            {accounts.map(acc => (
              <button
                key={acc.id}
                onClick={() => setSelectedAccountId(acc.id)}
                className={cn(
                  "flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all whitespace-nowrap border",
                  selectedAccountId === acc.id 
                    ? "bg-white border-slate-200 text-blue-600 shadow-sm dark:bg-slate-800 dark:border-slate-700 dark:text-blue-400" 
                    : "border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                )}
              >
                {acc.provider === 'github' ? (
                  <Github className="h-3.5 w-3.5" />
                ) : (
                  <span className="font-bold text-red-600 text-[10px] leading-none">G</span>
                )}
                {acc.user.name}
              </button>
            ))}
          </div>

          <div className="flex-1 max-w-md relative group">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
            <input 
              type="text" 
              placeholder="搜索仓库..." 
              className="w-full pl-9 pr-4 py-2 bg-slate-100 dark:bg-slate-800 border-transparent focus:bg-white dark:focus:bg-slate-950 border focus:border-blue-500 rounded-lg text-sm outline-none transition-all"
              value={filter}
              onChange={e => setFilter(e.target.value)}
            />
          </div>

          <div className="ml-auto">
             <button 
               onClick={() => selectedAccountId && loadRepos(selectedAccountId)}
               className="p-2 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded-lg dark:text-slate-400 dark:hover:bg-slate-800 transition-colors"
               title="刷新列表"
             >
               <RefreshCw className={cn("h-5 w-5", loading && "animate-spin")} />
             </button>
          </div>
       </div>

       {/* Repo Grid */}
       <div className="flex-1 overflow-auto p-6">
         {loading && repos.length === 0 ? (
           <div className="flex flex-col items-center justify-center h-64 text-slate-400">
             <RefreshCw className="h-8 w-8 animate-spin mb-3 opacity-50" />
             <p>正在加载仓库列表...</p>
           </div>
         ) : (
           <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
             {filteredRepos.map(repo => (
               <div key={repo.id} className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 hover:shadow-md hover:border-blue-500/50 dark:hover:border-blue-500/50 transition-all duration-200 flex flex-col">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                       {selectedAccount?.provider === 'github' ? (
                         <Github className="h-5 w-5 text-slate-700 dark:text-slate-300 flex-shrink-0" />
                       ) : (
                         <span className="font-bold text-red-600 text-lg leading-none flex-shrink-0">G</span>
                       )}
                       <h3 className="font-semibold text-slate-800 dark:text-slate-200 truncate" title={repo.full_name}>
                         {repo.name}
                       </h3>
                    </div>
                    {repo.private && <Lock className="h-4 w-4 text-amber-500 flex-shrink-0" />}
                  </div>
                  
                  <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-2 mb-4 h-10">
                    {repo.description || '暂无描述'}
                  </p>
                  
                  <div className="mt-auto flex items-center justify-between text-xs text-slate-500">
                     <div className="flex items-center gap-3">
                       {repo.language && (
                         <span className="flex items-center gap-1">
                           <span className="h-2 w-2 rounded-full bg-blue-500" />
                           {repo.language}
                         </span>
                       )}
                       <span className="flex items-center gap-1">
                         <Star className="h-3 w-3" />
                         {repo.stargazers_count}
                     </span>
                   </div>
                   <div className="flex items-center gap-1">
                     <button 
                       onClick={() => selectedAccountId && onBrowse?.(selectedAccountId, repo)}
                       className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 transition-all"
                       title="查看代码"
                     >
                       <FileText className="h-4 w-4" />
                     </button>
                     <button 
                       onClick={() => handleClone(repo)}
                       className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 transition-all"
                       title="克隆到本地"
                     >
                       <Download className="h-4 w-4" />
                     </button>
                     <button 
                       onClick={() => window.open(repo.html_url, '_blank')}
                       className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-blue-600 dark:text-blue-400 transition-all"
                       title="在浏览器中打开"
                     >
                       <ExternalLink className="h-4 w-4" />
                     </button>
                   </div>
                </div>
             </div>
             ))}
           </div>
         )}
         
         {!loading && repos.length === 0 && (
           <div className="text-center py-12 text-slate-400">
             <p>未找到仓库</p>
           </div>
         )}
       </div>
    </div>
  )
}

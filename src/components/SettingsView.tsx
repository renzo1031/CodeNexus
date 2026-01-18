import React, { useState, useEffect } from 'react'
import { Plus, Trash, Check, X, Edit2, Monitor, Search, Loader2, Github, Cloud, ExternalLink, Sun, Moon, Laptop, Palette } from 'lucide-react'
import type { EditorConfig, Account } from '../shared/types'
import { cn } from '../lib/cn'

type Theme = 'light' | 'dark' | 'system'

interface Props {
  theme: Theme
  setTheme: (theme: Theme) => void
}

export function SettingsView({ theme, setTheme }: Props) {
  const [activeTab, setActiveTab] = useState('general')
  const [editors, setEditors] = useState<EditorConfig[]>([])
  const [accounts, setAccounts] = useState<Account[]>([])
  const [isEditing, setIsEditing] = useState<string | null>(null)
  const [editForm, setEditForm] = useState<Partial<EditorConfig>>({})
  const [isScanning, setIsScanning] = useState(false)
  
  // Account Form State
  const [isAddingAccount, setIsAddingAccount] = useState(false)
  const [isVerifying, setIsVerifying] = useState(false)
  const [newAccountToken, setNewAccountToken] = useState('')
  const [newAccountProvider, setNewAccountProvider] = useState<'github' | 'gitee'>('github')

  useEffect(() => {
    loadEditors()
    loadAccounts()
  }, [])

  const loadEditors = async () => {
    const list = await window.api.settings.getEditors()
    setEditors(list)
  }

  const loadAccounts = async () => {
    const list = await window.api.settings.getAccounts()
    setAccounts(list)
  }

  // ... Editor Handlers ...
  const handleAddEditor = async () => {
    const path = await window.api.dialog.selectFile({
      title: '选择编辑器可执行文件',
      filters: [{ name: 'Executables', extensions: ['exe', 'cmd', 'bat', 'sh'] }]
    })

    if (path) {
      const name = path.split('\\').pop()?.split('/').pop()?.replace(/\.(exe|cmd|bat|sh)$/i, '') || 'Unknown Editor'
      const icon = await window.api.settings.getAppIcon(path)
      const newEditor: EditorConfig = {
        id: crypto.randomUUID(),
        name,
        path,
        icon,
        isDefault: editors.length === 0
      }
      const newEditors = [...editors, newEditor]
      setEditors(newEditors)
      await window.api.settings.saveEditors(newEditors)
    }
  }

  const handleAutoDetect = async () => {
    setIsScanning(true)
    try {
      const detected = await window.api.settings.autoDetectEditors()
      console.log('Detected editors:', detected)
      
      // Merge with existing
      const existingPaths = new Set(editors.map(e => e.path.toLowerCase()))
      const newEditors = detected.filter(e => !existingPaths.has(e.path.toLowerCase()))
      
      if (newEditors.length > 0) {
        const updatedEditors = [...editors, ...newEditors]
        // If no default, set first one as default
        if (!updatedEditors.some(e => e.isDefault) && updatedEditors.length > 0) {
            updatedEditors[0].isDefault = true
        }
        setEditors(updatedEditors)
        await window.api.settings.saveEditors(updatedEditors)
        alert(`扫描完成，发现了 ${newEditors.length} 个新编辑器。`)
      } else {
        alert('扫描完成，未发现新编辑器。')
      }
    } catch (error) {
      console.error('Failed to scan editors:', error)
      alert('扫描过程中发生错误，请查看控制台日志。')
    } finally {
      setIsScanning(false)
    }
  }

  const handleDeleteEditor = async (id: string) => {
    const newEditors = editors.filter(e => e.id !== id)
    setEditors(newEditors)
    await window.api.settings.saveEditors(newEditors)
  }

  const handleStartEdit = (editor: EditorConfig) => {
    setIsEditing(editor.id)
    setEditForm(editor)
  }

  const handleSaveEdit = async () => {
    if (!isEditing || !editForm.name) return

    const newEditors = editors.map(e => 
      e.id === isEditing ? { ...e, ...editForm } as EditorConfig : e
    )
    setEditors(newEditors)
    await window.api.settings.saveEditors(newEditors)
    setIsEditing(null)
    setEditForm({})
  }

  const handleCancelEdit = () => {
    setIsEditing(null)
    setEditForm({})
  }

  // ... Account Handlers ...
  const handleAddAccount = async () => {
    if (!newAccountToken) return

    setIsVerifying(true)
    try {
      // Verify token and fetch user info
      const userInfo = await window.api.remote.verifyToken(newAccountProvider, newAccountToken)

      const newAccount: Account = {
        id: crypto.randomUUID(),
        provider: newAccountProvider,
        token: newAccountToken,
        user: {
          name: userInfo.name,
          avatar_url: userInfo.avatar_url
        }
      }

      const newAccounts = [...accounts, newAccount]
      await window.api.settings.saveAccounts(newAccounts)
      setAccounts(newAccounts)
      setIsAddingAccount(false)
      setNewAccountToken('')
    } catch (error) {
      console.error('Account verification failed:', error)
      alert(`验证失败: ${error instanceof Error ? error.message : '未知错误'}`)
    } finally {
      setIsVerifying(false)
    }
  }

  const handleRemoveAccount = async (id: string) => {
    const newAccounts = accounts.filter(a => a.id !== id)
    await window.api.settings.saveAccounts(newAccounts)
    setAccounts(newAccounts)
  }

  return (
    <div className="flex h-full bg-slate-50 dark:bg-slate-950">
      {/* Sidebar */}
      <div className="w-48 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-semibold text-slate-800 dark:text-slate-200">设置</h2>
        </div>
        <div className="p-2 space-y-1">
          <button
            onClick={() => setActiveTab('general')}
            className={cn(
              "w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
              activeTab === 'general' 
                ? "bg-blue-50 text-blue-600 dark:bg-blue-900/20 dark:text-blue-400" 
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            )}
          >
            <Palette className="h-4 w-4" />
            外观设置
          </button>
          <button
            onClick={() => setActiveTab('editors')}
            className={cn(
              "w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
              activeTab === 'editors' 
                ? "bg-blue-50 text-blue-600 dark:bg-blue-900/20 dark:text-blue-400" 
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            )}
          >
            <Monitor className="h-4 w-4" />
            本地编辑器
          </button>
          <button
            onClick={() => setActiveTab('accounts')}
            className={cn(
              "w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
              activeTab === 'accounts' 
                ? "bg-blue-50 text-blue-600 dark:bg-blue-900/20 dark:text-blue-400" 
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            )}
          >
            <Cloud className="h-4 w-4" />
            账号管理
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-8">
        <div className="max-w-4xl mx-auto">
          {activeTab === 'general' && (
            <>
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">外观设置</h1>
                  <p className="text-slate-500 text-sm mt-1">自定义应用程序的外观和主题</p>
                </div>
              </div>

              <div className="space-y-6">
                <div className="p-6 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
                   <h3 className="font-medium text-slate-800 dark:text-slate-200 mb-4 flex items-center gap-2">
                     <Palette className="h-4 w-4" />
                     主题模式
                   </h3>
                   <div className="grid grid-cols-3 gap-4">
                     <button
                       onClick={() => setTheme('light')}
                       className={cn(
                         "flex flex-col items-center gap-3 p-4 rounded-xl border-2 transition-all",
                         theme === 'light'
                           ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20"
                           : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
                       )}
                     >
                       <div className="p-3 rounded-full bg-white border border-slate-200 shadow-sm text-yellow-500">
                         <Sun className="h-6 w-6" />
                       </div>
                       <div className="text-center">
                         <div className="font-medium text-sm text-slate-900 dark:text-slate-100">浅色模式</div>
                         <div className="text-xs text-slate-500 mt-1">清晰明亮</div>
                       </div>
                       {theme === 'light' && (
                         <div className="absolute top-2 right-2 text-blue-500">
                           <Check className="h-4 w-4" />
                         </div>
                       )}
                     </button>

                     <button
                       onClick={() => setTheme('dark')}
                       className={cn(
                         "flex flex-col items-center gap-3 p-4 rounded-xl border-2 transition-all",
                         theme === 'dark'
                           ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20"
                           : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
                       )}
                     >
                       <div className="p-3 rounded-full bg-slate-800 border border-slate-700 shadow-sm text-blue-400">
                         <Moon className="h-6 w-6" />
                       </div>
                       <div className="text-center">
                         <div className="font-medium text-sm text-slate-900 dark:text-slate-100">深色模式</div>
                         <div className="text-xs text-slate-500 mt-1">护眼舒适</div>
                       </div>
                       {theme === 'dark' && (
                         <div className="absolute top-2 right-2 text-blue-500">
                           <Check className="h-4 w-4" />
                         </div>
                       )}
                     </button>

                     <button
                       onClick={() => setTheme('system')}
                       className={cn(
                         "flex flex-col items-center gap-3 p-4 rounded-xl border-2 transition-all",
                         theme === 'system'
                           ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20"
                           : "border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600"
                       )}
                     >
                       <div className="p-3 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm text-slate-600 dark:text-slate-400">
                         <Laptop className="h-6 w-6" />
                       </div>
                       <div className="text-center">
                         <div className="font-medium text-sm text-slate-900 dark:text-slate-100">跟随系统</div>
                         <div className="text-xs text-slate-500 mt-1">自动切换</div>
                       </div>
                       {theme === 'system' && (
                         <div className="absolute top-2 right-2 text-blue-500">
                           <Check className="h-4 w-4" />
                         </div>
                       )}
                     </button>
                   </div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'editors' && (
            <>
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">编辑器配置</h1>
                  <p className="text-slate-500 text-sm mt-1">配置用于打开项目的本地编辑器</p>
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={handleAutoDetect}
                    disabled={isScanning}
                    className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-medium transition-colors dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 disabled:opacity-50"
                  >
                    {isScanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                    {isScanning ? '扫描中...' : '自动扫描'}
                  </button>
                  <button 
                    onClick={handleAddEditor}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                    添加编辑器
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {editors.map((editor) => (
                  <div key={editor.id} className="group flex items-center justify-between p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm hover:border-blue-500 transition-colors">
                    <div className="flex items-center gap-4">
                      <div className="h-10 w-10 bg-slate-100 dark:bg-slate-800 rounded-lg flex items-center justify-center text-slate-500">
                        {editor.icon ? (
                          <img src={editor.icon} alt="" className="h-6 w-6 object-contain" />
                        ) : (
                          <Monitor className="h-6 w-6" />
                        )}
                      </div>
                      <div>
                         {isEditing === editor.id ? (
                           <input 
                              className="font-medium text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                              value={editForm.name}
                              onChange={e => setEditForm({...editForm, name: e.target.value})}
                              autoFocus
                           />
                         ) : (
                           <h3 className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                             {editor.name}
                             {editor.isDefault && (
                               <span className="text-[10px] bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 px-1.5 py-0.5 rounded-full font-bold">DEFAULT</span>
                             )}
                           </h3>
                         )}
                         <p className="text-xs text-slate-500 font-mono mt-0.5">{editor.path}</p>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      {isEditing === editor.id ? (
                        <>
                          <button onClick={handleSaveEdit} className="p-2 text-green-600 hover:bg-green-50 rounded-lg dark:hover:bg-green-900/20" title="保存">
                            <Check className="h-4 w-4" />
                          </button>
                          <button onClick={handleCancelEdit} className="p-2 text-slate-400 hover:bg-slate-100 rounded-lg dark:hover:bg-slate-800" title="取消">
                            <X className="h-4 w-4" />
                          </button>
                        </>
                      ) : (
                        <>
                          {!editor.isDefault && (
                             <button 
                               onClick={async () => {
                                 const newEditors = editors.map(e => ({ ...e, isDefault: e.id === editor.id }))
                                 setEditors(newEditors)
                                 await window.api.settings.saveEditors(newEditors)
                               }}
                               className="px-2 py-1 text-xs font-medium text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded dark:hover:bg-blue-900/20 dark:hover:text-blue-400"
                             >
                               设为默认
                             </button>
                          )}
                          <button onClick={() => handleStartEdit(editor)} className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg dark:hover:bg-blue-900/20 dark:hover:text-blue-400" title="重命名">
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button onClick={() => handleDeleteEditor(editor.id)} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg dark:hover:bg-red-900/20 dark:hover:text-red-400" title="删除">
                            <Trash className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
                
                {editors.length === 0 && (
                  <div className="text-center py-12 text-slate-400 bg-slate-100/50 dark:bg-slate-900/50 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
                    <Monitor className="h-12 w-12 mx-auto mb-3 opacity-20" />
                    <p>暂无已配置的编辑器</p>
                    <button onClick={handleAddEditor} className="mt-4 text-sm text-blue-600 hover:underline">手动添加一个</button>
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'accounts' && (
            <>
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">账号管理</h1>
                  <p className="text-slate-500 text-sm mt-1">管理 GitHub 和 Gitee 访问令牌</p>
                </div>
                <button 
                  onClick={() => setIsAddingAccount(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  添加账号
                </button>
              </div>

              {isAddingAccount && (
                <div className="mb-6 p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
                   <h3 className="font-medium text-slate-800 dark:text-slate-200 mb-4">添加新账号</h3>
                   <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-500 mb-1">平台</label>
                        <div className="flex gap-4">
                           <label className="flex items-center gap-2 cursor-pointer">
                              <input 
                                type="radio" 
                                name="provider" 
                                value="github" 
                                checked={newAccountProvider === 'github'}
                                onChange={() => setNewAccountProvider('github')}
                                className="text-blue-600 focus:ring-blue-500"
                              />
                              <span className="text-sm text-slate-700 dark:text-slate-300">GitHub</span>
                           </label>
                           <label className="flex items-center gap-2 cursor-pointer">
                              <input 
                                type="radio" 
                                name="provider" 
                                value="gitee" 
                                checked={newAccountProvider === 'gitee'}
                                onChange={() => setNewAccountProvider('gitee')}
                                className="text-blue-600 focus:ring-blue-500"
                              />
                              <span className="text-sm text-slate-700 dark:text-slate-300">Gitee</span>
                           </label>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-500 mb-1">Personal Access Token</label>
                        <input
                          type="password"
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          placeholder={`输入 ${newAccountProvider === 'github' ? 'GitHub' : 'Gitee'} 访问令牌`}
                          value={newAccountToken}
                          onChange={e => setNewAccountToken(e.target.value)}
                        />
                        <div className="flex justify-between items-center mt-1">
                          <p className="text-[10px] text-slate-400">
                            {newAccountProvider === 'github' 
                              ? "Settings > Developer settings > Tokens (Classic)" 
                              : "设置 > 安全设置 > 私人令牌"}
                          </p>
                          <button
                            onClick={() => {
                              const url = newAccountProvider === 'github'
                                ? 'https://github.com/settings/tokens/new?scopes=repo,read:user&description=CodeNexus'
                                : 'https://gitee.com/profile/personal_access_tokens/new'
                              window.api.shell.openExternal(url)
                            }}
                            className="text-[10px] text-blue-600 hover:underline flex items-center gap-1"
                          >
                            去获取 Token <ExternalLink className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                         <button 
                           onClick={() => setIsAddingAccount(false)}
                           className="px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 rounded-lg dark:text-slate-400 dark:hover:bg-slate-800"
                         >
                           取消
                         </button>
                         <button 
                           onClick={handleAddAccount}
                           disabled={!newAccountToken || isVerifying}
                           className="flex items-center gap-2 px-3 py-1.5 text-sm bg-blue-600 text-white hover:bg-blue-500 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
                         >
                           {isVerifying && <Loader2 className="h-3 w-3 animate-spin" />}
                           {isVerifying ? '验证中...' : '确认添加'}
                         </button>
                      </div>
                   </div>
                </div>
              )}

              <div className="space-y-3">
                {accounts.map(account => (
                  <div key={account.id} className="flex items-center justify-between p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
                    <div className="flex items-center gap-4">
                       <div className="h-10 w-10 bg-slate-100 dark:bg-slate-800 rounded-lg flex items-center justify-center text-slate-500 overflow-hidden">
                          {account.user.avatar_url ? (
                            <img src={account.user.avatar_url} alt="" className="h-full w-full object-cover" />
                          ) : (
                            account.provider === 'github' ? <Github className="h-6 w-6" /> : <span className="font-bold text-red-600">G</span>
                          )}
                       </div>
                       <div>
                          <h3 className="font-medium text-slate-900 dark:text-slate-100">
                            {account.user.name || (account.provider === 'github' ? 'GitHub User' : 'Gitee User')}
                          </h3>
                          <p className="text-xs text-slate-500 font-mono mt-0.5">{account.provider} • Token: ••••••••••••</p>
                       </div>
                    </div>
                    <button 
                      onClick={() => handleRemoveAccount(account.id)}
                      className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg dark:hover:bg-red-900/20 dark:hover:text-red-400 transition-colors"
                      title="删除账号"
                    >
                      <Trash className="h-4 w-4" />
                    </button>
                  </div>
                ))}

                {accounts.length === 0 && !isAddingAccount && (
                  <div className="text-center py-12 text-slate-400 bg-slate-100/50 dark:bg-slate-900/50 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
                    <Cloud className="h-12 w-12 mx-auto mb-3 opacity-20" />
                    <p>暂无已绑定账号</p>
                    <button onClick={() => setIsAddingAccount(true)} className="mt-4 text-sm text-blue-600 hover:underline">绑定账号</button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}


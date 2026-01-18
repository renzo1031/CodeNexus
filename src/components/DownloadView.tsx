import React, { useEffect, useState } from 'react'
import { Download, Trash2, CheckCircle, AlertCircle, Clock, FileDown, Folder } from 'lucide-react'
import { DownloadItem } from '../shared/types'
import { cn } from '../lib/cn'

export function DownloadView() {
  const [downloads, setDownloads] = useState<DownloadItem[]>([])

  useEffect(() => {
    loadDownloads()
    
    // Subscribe to progress events
    const unsubscribe = window.api.downloads.onProgress((_event, updatedItem) => {
      setDownloads(prev => {
        const index = prev.findIndex(d => d.id === updatedItem.id)
        if (index === -1) {
          return [updatedItem, ...prev]
        }
        const newDownloads = [...prev]
        newDownloads[index] = updatedItem
        return newDownloads
      })
    })

    return () => {
      unsubscribe()
    }
  }, [])

  const loadDownloads = async () => {
    const list = await window.api.downloads.list()
    // Sort by created time desc
    setDownloads(list.sort((a, b) => b.createdAt - a.createdAt))
  }

  const clearHistory = async () => {
    await window.api.downloads.clear()
    loadDownloads()
  }

  const formatSize = (bytes?: number) => {
    if (!bytes) return '-'
    const units = ['B', 'KB', 'MB', 'GB']
    let size = bytes
    let unitIndex = 0
    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024
      unitIndex++
    }
    return `${size.toFixed(1)} ${units[unitIndex]}`
  }

  return (
    <div className="flex h-full bg-slate-50 dark:bg-slate-950 flex-col">
      <div className="flex items-center justify-between px-6 py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-sm z-10">
        <div className="flex items-center gap-2">
          <Download className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          <h2 className="font-semibold text-slate-800 dark:text-slate-200">下载管理</h2>
        </div>
        
        {downloads.length > 0 && (
          <button 
            onClick={clearHistory}
            className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
            清除记录
          </button>
        )}
      </div>

      <div className="flex-1 overflow-auto p-6">
        {downloads.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-400">
            <FileDown className="h-16 w-16 mb-4 opacity-20" />
            <p>暂无下载记录</p>
          </div>
        ) : (
          <div className="space-y-4 max-w-4xl mx-auto">
            {downloads.map(item => (
              <div 
                key={item.id}
                className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 p-4 shadow-sm"
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "p-2 rounded-lg",
                      item.status === 'completed' ? "bg-green-100 text-green-600 dark:bg-green-900/20 dark:text-green-400" :
                      item.status === 'failed' ? "bg-red-100 text-red-600 dark:bg-red-900/20 dark:text-red-400" :
                      "bg-blue-100 text-blue-600 dark:bg-blue-900/20 dark:text-blue-400"
                    )}>
                      {item.status === 'completed' ? <CheckCircle className="h-5 w-5" /> :
                       item.status === 'failed' ? <AlertCircle className="h-5 w-5" /> :
                       <Download className="h-5 w-5 animate-bounce" />}
                    </div>
                    <div>
                      <h3 className="font-medium text-slate-800 dark:text-slate-200">{item.name}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate max-w-md">{item.url}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className={cn(
                      "text-xs font-medium px-2 py-1 rounded-full",
                      item.status === 'completed' ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300" :
                      item.status === 'failed' ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300" :
                      "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                    )}>
                      {item.status === 'completed' ? '已完成' :
                       item.status === 'failed' ? '失败' :
                       item.status === 'downloading' ? '下载中' : '等待中'}
                    </span>
                    <div className="mt-1 flex items-center justify-end gap-1 text-xs text-slate-400">
                      <Clock className="h-3 w-3" />
                      {new Date(item.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>

                {(item.status === 'downloading' || item.status === 'pending') && (
                  <div className="mt-3">
                    <div className="flex justify-between text-xs text-slate-500 mb-1">
                      <span>{item.progress}%</span>
                      <span>{formatSize(item.transferred)} / {formatSize(item.total)}</span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-blue-500 transition-all duration-300 ease-out"
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>
                  </div>
                )}

                {item.status === 'failed' && item.error && (
                  <div className="mt-3 text-xs text-red-600 bg-red-50 dark:bg-red-900/10 p-2 rounded">
                    错误: {item.error}
                  </div>
                )}

                {item.status === 'completed' && (
                  <div className="mt-3 flex items-center gap-2">
                     <div className="flex items-center gap-1 text-xs text-slate-500 bg-slate-50 dark:bg-slate-700/50 px-2 py-1 rounded">
                       <Folder className="h-3 w-3" />
                       <span className="truncate max-w-xs">{item.path}</span>
                     </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
